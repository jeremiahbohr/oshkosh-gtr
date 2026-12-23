/**
 * WorldSimulation — Top-level deep module for all game logic in Bohr Bay.
 *
 * Orchestrates:
 * - 24-hour real-time temporal cycle (24 game hours = 30 real minutes)
 * - Weighty GTA carjacking (pulling NPC drivers out, occasional fight-back draining Energy,
 *   weapon intimidation scaring drivers away)
 * - Swimming, sinking cars (ocean, Cypress River, park pond & Vault Plaza Fountain)
 * - Neon Mart enterable grocery & Street Market food stalls restoring Energy & Health
 * - Balanced civilian traffic + dismounting arresting Neon PD Officers -> Neon PD HQ respawn
 */

import { angleDiff, clamp, dist, lerp, resolveCircleVsRect } from '../shared/math';
import type {
  ActiveInteriorShop,
  CityId,
  DrawbridgeState,
  InputState,
  MissionId,
  NpcEntity,
  PlayerAvatarConfig,
  PlayerState,
  PointOfInterest,
  PropertyId,
  SavedGarageVehicle,
  SaveSnapshot,
  VehicleEntity,
  VehicleKind,
  WeaponId,
  WeatherKind,
  WorldEvent,
  WorldState,
} from '../shared/types';
import {
  ARCADE_INTERIOR,
  BOUTIQUE_INTERIOR,
  BOUTIQUE_OUTFITS,
  BULLSEYE_INTERIOR,
  CAMPAIGN_MISSION_MAP,
  CITY_META,
  CITY_RIVALS,
  CORNER_STORE_INTERIOR,
  createEmptyCompletedMissions,
  DEBS_TAVERN_INTERIOR,
  DEFAULT_PLAYER_AVATAR,
  DINER_INTERIOR,
  DISTRICT_META,
  GAS_STATION_INTERIOR,
  getCivicProminenceStatus,
  getFoodEmoji,
  getGunShopDiscount,
  getParkingGarageElevation,
  getPoliceAgencyName,
  getPoliceHqName,
  getStreetRepTier,
  GUN_SHOP_INTERIOR,
  HIDDEN_CITY_PICKUPS,
  HOME_SAFE_PRICES,
  type InteriorObstacle,
  isBoatVehicle,
  isPlaneVehicle,
  JON_JON_HOUSE_INTERIOR,
  normalizePlayerAvatar,
  PARKING_GARAGE_INTERIOR,
  PROPERTY_ORDER,
  PROPERTY_SPECS,
  SHOP_PRICES,
  VEHICLE_PAINT_OPTIONS,
  VEHICLE_SPECS,
  WEAPON_ORDER,
  WEAPON_SPECS,
} from './Catalog';
import { createLectureHallProps, LECTURE_HALL_INTERIOR, lectureFloorHeightAt, stepLectureHallProps } from './LectureHall';
import { CityMap } from './CityMap';
import { CombatSystem, findExternalWitness } from './CombatSystem';
import { MissionSystem } from './MissionSystem';
import {
  isAirborneVehicle,
  ROOF_STEP,
  resolveVehicleCollisions,
  resolveVehicleVsNpcCollisions,
  stepDynamicProps,
  stepPlayerOnFoot,
  stepVehiclePhysics,
} from './Physics';
import { RivalSystem } from './RivalSystem';
import { TrafficSystem } from './TrafficSystem';
import { WantedSystem } from './WantedSystem';

export interface SimulationCallbacks {
  onOpenPoiModal?: (poi: PointOfInterest) => void;
}

/** 24 in-game hours pass in 30 real-world minutes (1800 seconds). */
export const GAME_HOURS_PER_REAL_SECOND = 24 / 1800;

/** Returns true for Upper Midwest snow months (Nov–Mar: 10, 11, 0, 1, 2). */
export function isWinterMonth(monthIndex: number): boolean {
  const m = ((Math.floor(monthIndex) % 12) + 12) % 12;
  return m >= 10 || m <= 2;
}

export class WorldSimulation {
  city: CityMap;
  readonly state: WorldState;

  private readonly traffic = new TrafficSystem();
  private readonly wantedSystem = new WantedSystem();
  private readonly combat = new CombatSystem();
  private readonly missions = new MissionSystem();
  private readonly rivals = new RivalSystem();
  private readonly callbacks: SimulationCallbacks;
  private pendingUiEvents: WorldEvent[] = [];
  private seasonMonthOverride: number | null = null;
  private simDayCount = 0;
  private cityTransitionCooldown = 0;
  private freeBratCooldown = 0;

  private isProminent(): boolean {
    return getCivicProminenceStatus(this.state.ownedProperties).isProminent;
  }

  private handleRivalEliminated(events: WorldEvent[]): void {
    const spec = this.rivals.getSpec();
    this.awardStreetRep(spec.repRewardPerKill, events);
    events.push({
      type: 'toast',
      text: `+${spec.repRewardPerKill} STREET REP — ${spec.shortName} ENFORCER DOWN!`,
      tone: 'gold',
    });
  }

  drainUiEvents(): WorldEvent[] {
    if (this.pendingUiEvents.length === 0) return [];
    const out = this.pendingUiEvents;
    this.pendingUiEvents = [];
    return out;
  }

  constructor(callbacks: SimulationCallbacks = {}, initialCityId: CityId = 'leonida_bay') {
    this.callbacks = callbacks;
    this.city = new CityMap(3052026, initialCityId);
    this.wantedSystem.setCityId(this.city.cityId);
    this.rivals.reset(CITY_RIVALS[this.city.cityId]);
    this.state = this.createFreshState();
    this.traffic.seedInitialPopulation(
      this.city,
      this.state.player.x,
      this.state.player.y,
      this.state.vehicles,
      this.state.npcs,
      this.state.timeOfDay,
    );
    this.seedHiddenWorldPickups();
    this.seedDynamicProps();
  }

  step(rawDt: number, input: InputState): WorldEvent[] {
    const events: WorldEvent[] = this.drainUiEvents();
    if (this.state.paused) return events;

    const dt = clamp(rawDt, 0.001, 0.05);
    const { player, vehicles, npcs, projectiles, pickups, wanted, stats } = this.state;

    // Accrue passive business income from owned properties smoothly over the 24h cycle (caps at 3 days)
    if (this.state.ownedProperties.length > 0) {
      let dailyTotal = 0;
      for (const pid of this.state.ownedProperties) {
        dailyTotal += PROPERTY_SPECS[pid]?.dailyIncome ?? 0;
      }
      const maxPending = dailyTotal * 3;
      const earnedNow = (dailyTotal / 24) * (dt * GAME_HOURS_PER_REAL_SECOND);
      this.state.pendingPropertyIncome = Math.min(
        maxPending,
        this.state.pendingPropertyIncome + earnedNow,
      );
    }

    // Smooth fade-to-black screen transition when entering/exiting Jon Jon's House or taking a nap!
    if (this.state.interiorTransition) {
      this.state.interiorTransition.elapsed += dt;
      if (this.state.interiorTransition.elapsed >= this.state.interiorTransition.duration) {
        this.state.interiorTransition = null;
      }
    }

    // Dramatic cinematic "BUSTED" arrest & fade-to-black sequence!
    if (this.state.bustedSequence) {
      this.stepBustedSequence(dt, events);
      return events;
    }

    // Tick store restock & shift replacement timers continuously
    this.tickShopCooldowns(dt);

    // Inside Jon Jon's Palm Heights House interior
    if (this.state.interior === 'jon_jon_house') {
      this.stepHouseInterior(dt, input, events);
      return events;
    }

    // Inside the 3-Story Interactive Parking Garage interior
    if (this.state.interior === 'parking_garage') {
      this.stepParkingGarageInterior(dt, input, events);
      return events;
    }

    // Inside enterable Gas Station, Corner Store / Bodega, Diner, or Gun Shop interior
    if (this.state.interior !== 'none') {
      this.stepShopInterior(dt, input, events);
      return events;
    }

    stats.playTimeSec += dt;
    const deltaHours = dt * GAME_HOURS_PER_REAL_SECOND;
    this.advanceTimeOfDay(deltaHours);
    this.advanceWeatherClock(deltaHours, dt);
    this.stepDrawbridge(dt, events);
    player.intimidateTimer = Math.max(0, player.intimidateTimer - dt);
    if (this.cityTransitionCooldown > 0) {
      this.cityTransitionCooldown = Math.max(0, this.cityTransitionCooldown - dt);
    }
    if (this.freeBratCooldown > 0) {
      this.freeBratCooldown = Math.max(0, this.freeBratCooldown - dt);
    }

    this.handleWeaponSelectionInput(input);

    this.updateProximityTargets();

    const autoPortal = this.state.nearbyPoi;
    const flyingNow = Boolean(
      player.vehicleId && vehicles.some((v) => v.id === player.vehicleId && v.airborne),
    );
    if (
      !flyingNow &&
      autoPortal?.autoTriggerOnEnter &&
      autoPortal.targetCityId &&
      this.cityTransitionCooldown <= 0 &&
      dist(player.x, player.y, autoPortal.x, autoPortal.y) <= autoPortal.radius
    ) {
      this.switchCity(autoPortal.targetCityId, events, autoPortal.targetSpawn);
      return events;
    }

    if (input.interactPressed) {
      this.handleInteract(events);
    }

    // Step active carjacking pull-out / scuffle animation if Jon Jon is hijacking a car
    if (player.jacking) {
      this.stepCarjacking(dt, events);
    }

    const activeCar = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId) ?? null
      : null;

    const snowGripMult =
      this.state.weather === 'snow' && this.state.weatherRainBlend > 0.12
        ? lerp(1, 0.54, this.state.weatherRainBlend)
        : 1;

    if (activeCar) {
      const prevX = activeCar.x;
      const prevY = activeCar.y;
      const speedMult = 1 + player.upgrades.speedLevel * 0.07;
      const nitroDrainMult = Math.max(0.55, 1 - player.upgrades.nitroLevel * 0.14);

      const { impactSpeed, wreckedNow, sunkNow } = stepVehiclePhysics(
        activeCar,
        {
          throttle: -input.moveY,
          steer: input.moveX,
          handbrake: isPlaneVehicle(activeCar.kind) ? false : input.handbrake,
          boost: isPlaneVehicle(activeCar.kind) ? false : input.boost,
          pitch: input.pitchInput ?? 0,
          speedBonusMult: speedMult,
          nitroDrainMult,
          laneAssist: this.state.drivingAssistEnabled,
          gripMult: snowGripMult,
        },
        this.city,
        dt,
        events,
      );

      player.x = activeCar.x;
      player.y = activeCar.y;
      player.z = activeCar.z;
      player.vx = activeCar.vx;
      player.vy = activeCar.vy;
      player.angle = activeCar.angle;
      player.isSwimming = false;
      stats.distanceDriven += dist(prevX, prevY, activeCar.x, activeCar.y) * 0.05;

      // Slowly recover energy while cruising inside a car
      player.energy = Math.min(player.maxEnergy, player.energy + 6 * dt);
      player.stamina = player.energy;

      if (impactSpeed > 240 && player.invulnTimer <= 0) {
        const jolt = Math.min(22, (impactSpeed - 220) * 0.08);
        player.health = Math.max(1, player.health - jolt);
      }

      if (sunkNow || activeCar.sinking) {
        this.exitVehicle(events, true);
        events.push({
          type: 'toast',
          text: 'CAR SINKING! BAILED OUT — SWIM BACK TO SHORE!',
          tone: 'alert',
        });
      } else if (wreckedNow || activeCar.wrecked) {
        const wasPlane = isPlaneVehicle(activeCar.kind);
        this.exitVehicle(events, false);
        player.health = Math.max(1, player.health - 24);
        player.invulnTimer = 1.2;
        events.push({
          type: 'toast',
          text: wasPlane
            ? `PLANE CRASHED! ${player.name.toUpperCase()} WALKED AWAY FROM IT. NEW PLANES WAIT AT EAA.`
            : `VEHICLE WRECKED! ${player.name.toUpperCase()} BAILED OUT!`,
          tone: 'alert',
        });
      }

      // Classic GTA Drive-By Shooting: automatically uses Hyper-Pulse SMG or Pulse Sidearm from the car window!
      if (input.fire && player.vehicleId && !isPlaneVehicle(activeCar.kind)) {
        const driveByWeapon =
          player.unlockedWeapons.includes('plasma_smg') && (player.ammo.plasma_smg ?? 0) > 0
            ? 'plasma_smg'
            : player.unlockedWeapons.includes('pulse_pistol')
              ? 'pulse_pistol'
              : null;
        if (driveByWeapon) {
          const prevWeapon = player.activeWeapon;
          player.activeWeapon = driveByWeapon;
          const aimAngle = Math.atan2(input.aimWorldY - player.y, input.aimWorldX - player.x);
          this.combat.tryPlayerFire(
            player,
            aimAngle,
            npcs,
            vehicles,
            projectiles,
            wanted,
            stats,
            this.traffic,
            this.wantedSystem,
            events,
            this.city,
            undefined,
            input.aimZone ?? 'upper',
            this.isProminent(),
            () => this.handleRivalEliminated(events),
          );
          player.activeWeapon = prevWeapon;
        }
      }
    } else {
      player.vehicleId = null;
      const lockedInStruggle = Boolean(player.jacking || player.arrestStruggle);
      stepPlayerOnFoot(
        player,
        lockedInStruggle ? 0 : input.moveX,
        lockedInStruggle ? 0 : input.moveY,
        input.boost,
        input.aimWorldX,
        input.aimWorldY,
        Boolean(input.fire || input.isAiming),
        this.city,
        vehicles,
        dt,
        events,
      );

      if (input.fire && !lockedInStruggle) {
        const aimAngle = Math.atan2(input.aimWorldY - player.y, input.aimWorldX - player.x);
        this.combat.tryPlayerFire(
          player,
          aimAngle,
          npcs,
          vehicles,
          projectiles,
          wanted,
          stats,
          this.traffic,
          this.wantedSystem,
          events,
          this.city,
          undefined,
          input.aimZone ?? 'upper',
          this.isProminent(),
          () => this.handleRivalEliminated(events),
        );
      }
    }

    // Decrement brief immunity window after shoving an arresting officer off a car door
    if (player.arrestEscapeCooldown && player.arrestEscapeCooldown > 0) {
      player.arrestEscapeCooldown = Math.max(0, player.arrestEscapeCooldown - dt);
    }
    if (player.arrestStruggle) {
      this.stepArrestStruggle(dt, events);
    }

    // Step ambient civilian traffic (with traffic lights, stop signs, weather response & 24h density curve!) & pedestrians
    this.traffic.step(
      this.city,
      player.x,
      player.y,
      vehicles,
      npcs,
      dt,
      events,
      stats.playTimeSec,
      this.state.timeOfDay,
      this.isStormWeather(),
      this.state.weather === 'snow',
      wanted.stars,
    );

    // Step coasting, burning, spinning, or sinking un-driven vehicles
    for (const v of vehicles) {
      if (
        v.driver === 'none' &&
        (v.speed > 2 ||
          Math.abs(v.angularVelocity) > 0.05 ||
          v.sinking ||
          v.onFire ||
          Boolean(v.airborne))
      ) {
        stepVehiclePhysics(
          v,
          { throttle: 0, steer: 0, handbrake: false, boost: false, gripMult: snowGripMult },
          this.city,
          dt,
          events,
        );
      }
    }

    // Step police cruisers, 3★ roadblocks/spike strips, 4★ SWAT vans, 5★ pursuit chopper & officers!
    const wantedStep = this.wantedSystem.step(
      wanted,
      player,
      vehicles,
      npcs,
      projectiles,
      this.city,
      this.traffic,
      dt,
      events,
      this.state.spikeStrips,
      this.state.chopper,
    );
    const busted = wantedStep.busted;
    this.state.chopper = wantedStep.chopper;

    const isProminent = this.isProminent();
    let rivalKnockedOut = false;
    this.rivals.step(
      this.city,
      player,
      npcs,
      projectiles,
      wanted,
      this.state.streetRep,
      isProminent,
      dt,
      events,
      (dmg) => {
        if (this.combat.damagePlayer(player, dmg)) {
          rivalKnockedOut = true;
        }
      },
    );

    const impacts = resolveVehicleCollisions(vehicles, events);
    for (const hit of impacts) {
      const involvesPlayer = hit.a.driver === 'player' || hit.b.driver === 'player';
      const involvesPolice = hit.a.driver === 'police' || hit.b.driver === 'police';
      if (involvesPlayer && involvesPolice && hit.impact > 100) {
        this.wantedSystem.addHeat(wanted, 18, player.x, player.y, stats, events, 1);
      } else if (involvesPlayer && hit.impact > 160 && !isProminent) {
        this.wantedSystem.addHeat(wanted, 10, player.x, player.y, stats, events);
      }
    }

    if (player.vehicleId) {
      const currentCar = vehicles.find((v) => v.id === player.vehicleId);
      if (currentCar?.wrecked) {
        this.exitVehicle(events, false);
        player.health = Math.max(1, player.health - 22);
        player.invulnTimer = 1.2;
        events.push({
          type: 'toast',
          text: 'VEHICLE TOTALED IN CRASH! BAILED OUT!',
          tone: 'alert',
        });
      }
    }

    const pedHits = resolveVehicleVsNpcCollisions(vehicles, npcs, events);
    const propEventStart = events.length;
    stepDynamicProps(this.state.dynamicProps, vehicles, player, dt, events);
    let screamedOnSmash = false;
    for (let ei = propEventStart; ei < events.length; ei++) {
      const ev = events[ei];
      if (ev.type !== 'prop_smash') continue;
      this.traffic.alertCiviliansNear(npcs, ev.x, ev.y, 240);
      if (!screamedOnSmash) {
        screamedOnSmash = true;
        events.push({
          type: 'npc_yelp',
          x: ev.x,
          y: ev.y,
          pitch: 0.9 + Math.random() * 0.3,
          kind: 'panic',
        });
      }
    }
    for (const hit of pedHits) {
      this.traffic.alertCiviliansNear(npcs, hit.x, hit.y, 260);
      if (hit.role === 'rival' || Math.random() < 0.65) {
        pickups.push({
          id: `pk_ped_${Math.random().toString(36).slice(2, 9)}`,
          kind: 'cash',
          x: hit.x,
          y: hit.y,
          amount: hit.role === 'rival' ? 45 : 25 + Math.floor(Math.random() * 4) * 10,
          life: 22,
        });
      }
      if (hit.vehicle.driver === 'player') {
        if (hit.role === 'rival') {
          this.handleRivalEliminated(events);
          if (!isProminent) {
            this.wantedSystem.addHeat(wanted, 12, hit.x, hit.y, stats, events, 1);
          }
        } else if (hit.role === 'cashier') {
          const w = findExternalWitness(hit.x, hit.y, null, false, npcs, vehicles, this.city);
          if (w.witnessed) {
            this.wantedSystem.addHeat(
              wanted,
              w.isPolice ? 28 : 18,
              hit.x,
              hit.y,
              stats,
              events,
              w.isPolice ? 2 : 1,
            );
          }
        } else {
          this.wantedSystem.addHeat(
            wanted,
            hit.role === 'officer' ? 28 : 18,
            hit.x,
            hit.y,
            stats,
            events,
            hit.role === 'officer' ? 2 : 1,
          );
        }
      }
    }

    const { playerKnockedOut } = this.combat.step(
      player,
      npcs,
      vehicles,
      projectiles,
      pickups,
      wanted,
      stats,
      this.city,
      this.traffic,
      this.wantedSystem,
      dt,
      events,
      this.state.chopper,
      this.state.destroyedMarketStallIds,
      this.state.dynamicProps,
      isProminent,
      () => this.handleRivalEliminated(events),
    );

    // Auto-clear custom click-to-drop GPS waypoint when arriving at destination!
    if (this.state.gpsWaypoint && this.state.interior === 'none') {
      const gps = this.state.gpsWaypoint;
      const arriveRadius = player.vehicleId ? 105 : 78;
      if (dist(player.x, player.y, gps.x, gps.y) <= arriveRadius) {
        this.state.gpsWaypoint = null;
        events.push({
          type: 'toast',
          text: `📍 ARRIVED AT ${gps.label ? gps.label.toUpperCase() : 'GPS WAYPOINT'}!`,
          tone: 'success',
        });
      }
    }

    // Keep intact (non-destroyed) Farmers Market stalls solid on foot; blown-up stalls vanish cleanly!
    if (!player.vehicleId) {
      for (const st of this.city.marketStalls) {
        if (this.state.destroyedMarketStallIds.includes(st.id)) continue;
        const minX = st.x - 26;
        const maxX = st.x + 26;
        const minY = st.y - 12;
        const maxY = st.y + 12;
        const closestX = Math.max(minX, Math.min(player.x, maxX));
        const closestY = Math.max(minY, Math.min(player.y, maxY));
        const dx = player.x - closestX;
        const dy = player.y - closestY;
        const d2 = dx * dx + dy * dy;
        const r = 10;
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 0.001;
          player.x = closestX + (dx / d) * r;
          player.y = closestY + (dy / d) * r;
        }
      }
    }

    this.state.activeMission = this.missions.step(
      this.state.activeMission,
      player,
      vehicles,
      npcs,
      wanted,
      this.state.completedMissions,
      stats,
      this.wantedSystem,
      dt,
      events,
      (rep, evs) => this.awardStreetRep(rep, evs),
    );
    this.stepPizzaDeliveryJob(dt, events);

    if (wantedStep.pullOutOfficerId && player.vehicleId && !player.arrestStruggle) {
      this.startArrestStruggle(wantedStep.pullOutOfficerId, player.vehicleId, events);
    }

    if (busted) {
      this.startBustedSequence('busted', events, wantedStep.arrestingOfficerId);
    } else if (playerKnockedOut || rivalKnockedOut) {
      this.startBustedSequence('knocked_out', events);
    } else if (!this.state.bustedSequence && !player.vehicleId && player.energy <= 0) {
      this.startBustedSequence('exhausted', events);
    }

    this.state.currentDistrict = this.city.getDistrictAt(player.x, player.y);
    return events;
  }

  performShopAction(action: string): { ok: boolean; message: string } {
    const { player, vehicles, npcs } = this.state;
    const car = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId)
      : this.findNearestVehicle(170);

    switch (action) {
      case 'heal': {
        if (player.health >= player.maxHealth && player.energy >= player.maxEnergy) {
          return { ok: false, message: `${player.name} is already fully rested and energized.` };
        }
        if (player.cash < SHOP_PRICES.healFull) {
          return { ok: false, message: `Need $${SHOP_PRICES.healFull} to rest & recover.` };
        }
        player.cash -= SHOP_PRICES.healFull;
        player.health = player.maxHealth;
        player.energy = player.maxEnergy;
        player.stamina = player.energy;
        return { ok: true, message: `${player.name} fully restored (100% HP & Energy)!` };
      }

      case 'rest_6h': {
        this.advanceTimeOfDay(6);
        this.resolveNapWeather(6);
        player.energy = player.maxEnergy;
        player.stamina = player.energy;
        const hrs = Math.floor(this.state.timeOfDay);
        const mins = Math.floor((this.state.timeOfDay % 1) * 60);
        const skyNote =
          this.state.weather === 'snow'
            ? 'Light snow outside'
            : this.state.weather === 'rain'
              ? 'Light rain outside'
              : 'Clear skies outside';
        return {
          ok: true,
          message: `Rested 6 hours — Time is now ${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}, Energy full! (${skyNote})`,
        };
      }

      case 'armor': {
        if (player.armor >= player.maxArmor) {
          return { ok: false, message: 'Neon Kevlar Vest is already full.' };
        }
        if (player.cash < SHOP_PRICES.refillArmor) {
          return { ok: false, message: `Need $${SHOP_PRICES.refillArmor} for Armor.` };
        }
        player.cash -= SHOP_PRICES.refillArmor;
        player.armor = player.maxArmor;
        return { ok: true, message: 'Armor refilled to 100%!' };
      }

      case 'repair_car': {
        if (!car) return { ok: false, message: 'Park a vehicle near the Garage first.' };
        if (player.cash < SHOP_PRICES.repairVehicle) {
          return { ok: false, message: `Need $${SHOP_PRICES.repairVehicle} for Pay 'N' Spray respray.` };
        }
        player.cash -= SHOP_PRICES.repairVehicle;
        car.health = car.maxHealth;
        car.onFire = false;
        car.fireTimer = 0;
        car.tiresPoppedTimer = 0;
        car.nitro = 100;
        const paintColors = ['#9f1239', '#1d4ed8', '#0f766e', '#b45309', '#4c1d95', '#14532d'];
        car.color = paintColors[Math.floor(Math.random() * paintColors.length)];
        if (this.state.wanted.stars > 0) {
          this.wantedSystem.clearWanted(
            this.state.wanted,
            vehicles,
            npcs,
            [],
            this.state.spikeStrips,
            this.state.chopper,
          );
          this.state.chopper = null;
          return { ok: true, message: "PAY 'N' SPRAY COMPLETE — Fresh Paint, Full Repair & ALL Heat Wiped!" };
        }
        return { ok: true, message: "Pay 'N' Spray complete — repaired, fresh paint & nitro topped up!" };
      }

      case 'upgrade_speed': {
        const lvl = player.upgrades.speedLevel;
        if (lvl >= 3) return { ok: false, message: 'Turbo Engine is already maxed (Lv 3).' };
        const cost = SHOP_PRICES.speedUpgradeBase * (lvl + 1);
        if (player.cash < cost) return { ok: false, message: `Need $${cost} for Speed Upgrade.` };
        player.cash -= cost;
        player.upgrades.speedLevel += 1;
        return { ok: true, message: `Speed & Turbo upgraded to Level ${player.upgrades.speedLevel}!` };
      }

      case 'upgrade_nitro': {
        const lvl = player.upgrades.nitroLevel;
        if (lvl >= 3) return { ok: false, message: 'Neon Nitro Core is already maxed (Lv 3).' };
        const cost = SHOP_PRICES.nitroUpgradeBase * (lvl + 1);
        if (player.cash < cost) return { ok: false, message: `Need $${cost} for Nitro Upgrade.` };
        player.cash -= cost;
        player.upgrades.nitroLevel += 1;
        return { ok: true, message: `Nitro Efficiency upgraded to Level ${player.upgrades.nitroLevel}!` };
      }

      case 'spawn_supercar': {
        if (player.cash < SHOP_PRICES.spawnSuperCar) {
          return { ok: false, message: `Need $${SHOP_PRICES.spawnSuperCar} to deliver Vipera GT.` };
        }
        player.cash -= SHOP_PRICES.spawnSuperCar;
        const newCar = this.traffic.createVehicle(
          'neon_coupe',
          player.x + 64,
          player.y + 10,
          0,
          'none',
          '#00f0ff',
          '#ff2e93',
        );
        vehicles.push(newCar);
        return { ok: true, message: 'Custom Vipera GT Neon delivered outside!' };
      }

      case 'buy_baton':
        return this.buyWeaponOrAmmo('stun_baton');

      case 'buy_pistol':
        return this.buyWeaponOrAmmo('pulse_pistol');

      case 'buy_shotgun':
        return this.buyWeaponOrAmmo('scatter_shotgun');

      case 'buy_smg':
        return this.buyWeaponOrAmmo('plasma_smg');

      case 'buy_carbine':
        return this.buyWeaponOrAmmo('pulse_carbine');

      case 'buy_grenade':
        return this.buyWeaponOrAmmo('frag_grenade');

      case 'buy_emp':
        return this.buyWeaponOrAmmo('emp_launcher');

      case 'diner_coffee_pancakes':
        return this.orderDinerMeal('Coffee & Stack of Pancakes', 10, 35, 20);

      case 'diner_burger_fries':
        return this.orderDinerMeal('Classic Cheeseburger & Fries', 16, 55, 40);

      case 'diner_shake_pie':
        return this.orderDinerMeal('Vanilla Malt & Cherry Pie', 12, 40, 25);

      case 'diner_full_platter':
        return this.orderDinerMeal('Starlight All-Day Breakfast Platter', 22, 100, 100);

      case 'debs_gallon_pitcher': {
        if (player.cash < 10) return { ok: false, message: 'Need $10.' };
        player.cash -= 10;
        player.energy = Math.min(player.maxEnergy, player.energy + 45);
        player.stamina = player.energy;
        player.health = Math.min(player.maxHealth, player.health + 30);
        this.pendingUiEvents.push({
          type: 'reward_icons',
          icons: ['🍺', '⚡', '❤️'],
          isSpecial: false,
        });
        return { ok: true, message: '' };
      }

      case 'boutique_shades': {
        const nextShades = !player.avatar.shades;
        if (nextShades) {
          if (player.cash < 32) return { ok: false, message: 'Need $32 for polarized designer shades.' };
          player.cash -= 32;
        }
        player.avatar = normalizePlayerAvatar({ ...player.avatar, shades: nextShades });
        return {
          ok: true,
          message: nextShades
            ? 'Equipped Designer Aviator Shades (-$32)!'
            : 'Removed sunglasses and stashed them away.',
        };
      }

      case 'arcade_play_outrun':
        return this.playArcadeMachine('Vice Wave Turbo Cabinet', 15, 16, 15, 30);

      case 'arcade_play_fighter':
        return this.playArcadeMachine('San Bohr Street Brawler IX', 25, 22, 25, 55);

      case 'arcade_play_claw':
        return this.playArcadeMachine('High-Stakes Neon Claw', 35, 18, 35, 95);

      case 'arcade_snack': {
        const ownsArcade = this.state.ownedProperties.includes('ocean_arcade');
        return this.orderDinerMeal('Boardwalk Pretzel & Slushie', ownsArcade ? 0 : 10, 35, 15);
      }

      case 'upgrade_armor': {
        const lvl = player.upgrades.armorLevel;
        if (lvl >= 3) return { ok: false, message: 'Reinforced Chassis Armor is already maxed (Lv 3).' };
        const cost = 400 * (lvl + 1);
        if (player.cash < cost) return { ok: false, message: `Need $${cost} for Chassis Armor Lv ${lvl + 1}.` };
        player.cash -= cost;
        player.upgrades.armorLevel += 1;
        if (car && !car.wrecked) {
          car.maxHealth = Math.round(VEHICLE_SPECS[car.kind].maxHealth * (1 + player.upgrades.armorLevel * 0.2));
          car.health = car.maxHealth;
        }
        return { ok: true, message: `Reinforced Chassis Armor upgraded to Level ${player.upgrades.armorLevel}!` };
      }

      case 'collect_income': {
        const payout = Math.floor(this.state.pendingPropertyIncome);
        if (payout <= 0) {
          return { ok: false, message: 'No business income ready yet — profits accrue over time!' };
        }
        this.state.pendingPropertyIncome -= payout;
        player.cash += payout;
        this.state.stats.totalCashEarned += payout;
        this.pendingUiEvents.push({
          type: 'pickup',
          kind: 'cash',
          amount: payout,
          x: player.x,
          y: player.y,
        });
        return { ok: true, message: `Collected $${payout.toLocaleString()} in passive empire income!` };
      }

      default: {
        // Boutique Outfits (`boutique_outfit_*`)
        if (action.startsWith('boutique_outfit_')) {
          const outfitId = action.slice('boutique_outfit_'.length);
          const outfit = BOUTIQUE_OUTFITS.find((o) => o.id === outfitId);
          if (!outfit) return { ok: false, message: 'Unknown outfit.' };
          if (player.cash < outfit.cost) {
            return { ok: false, message: `Need $${outfit.cost} for ${outfit.name}.` };
          }
          player.cash -= outfit.cost;
          player.avatar = normalizePlayerAvatar({
            ...player.avatar,
            jacketColor: outfit.jacketColor,
            shirtColor: outfit.shirtColor,
            pantsColor: outfit.pantsColor,
            shoeColor: outfit.shoeColor,
            shades: outfit.shades,
          });
          return {
            ok: true,
            message: `Purchased & equipped ${outfit.name} (-$${outfit.cost})!`,
          };
        }

        // Two-step Friday Fish Fry at Deb's Spare Time (`debs_order_<fish>_<side>`)
        if (action.startsWith('debs_order_')) {
          const rest = action.slice('debs_order_'.length);
          const fishPrices = { whitefish: 12, perch: 12, cod: 15 } as const;
          const sideIcons: Record<string, string> = {
            fresh_fries: '🍟',
            criss_cuts: '🧇',
            tater_tots: '🧆',
            baked_potato: '🥔',
            sweet_potato_fries: '🍠',
            cole_slaw: '🥗',
          };
          const fish = (['whitefish', 'perch', 'cod'] as const).find((f) => rest.startsWith(`${f}_`));
          if (!fish) return { ok: false, message: '' };
          const side = rest.slice(fish.length + 1);
          const sideIcon = sideIcons[side];
          if (!sideIcon) return { ok: false, message: '' };
          const cost = fishPrices[fish];
          if (player.cash < cost) {
            return { ok: false, message: `Need $${cost}.` };
          }
          if (fish === 'whitefish' && side === 'cole_slaw') {
            // Secret Oshkosh regular's order: meal is on the house + $100 bonus + full stat max!
            const bonusCash = 100;
            player.cash += bonusCash;
            player.energy = player.maxEnergy;
            player.stamina = player.maxEnergy;
            player.health = player.maxHealth;
            player.armor = player.maxArmor;
            this.awardStreetRep(150, this.pendingUiEvents);
            let clearedHeat = false;
            if (this.state.wanted.stars > 0 && this.state.wanted.stars <= 2) {
              this.state.wanted.stars = 0;
              this.state.wanted.heat = 0;
              this.state.wanted.evadeTimer = 0;
              this.state.wanted.inPoliceSight = false;
              clearedHeat = true;
            }
            const perks = ['+$100 BONUS', 'MAX HEALTH', 'MAX ARMOR', 'MAX ENERGY', '+150 REP'];
            if (clearedHeat) perks.push('HEAT CLEARED');
            this.pendingUiEvents.push({
              type: 'reward_icons',
              icons: clearedHeat
                ? ['✨', '🐟', '🥗', '💵', '❤️', '⚡', '🛡️', '👑', '🕊️']
                : ['✨', '🐟', '🥗', '💵', '❤️', '⚡', '🛡️', '👑'],
              isSpecial: true,
              title: '★ SECRET OSHKOSH ORDER FOUND! ★',
              subtitle: 'Luke: "Whitefish & Cole Slaw?! True Deb\'s regular — dinner\'s on the house!"',
              cashBonus: bonusCash,
              perks,
            });
            return { ok: true, message: '' };
          }
          player.cash -= cost;
          player.energy = Math.min(player.maxEnergy, player.energy + 70);
          player.stamina = player.energy;
          player.health = Math.min(player.maxHealth, player.health + 55);
          this.pendingUiEvents.push({
            type: 'reward_icons',
            icons: ['🐟', sideIcon, '❤️', '⚡'],
            isSpecial: false,
          });
          return { ok: true, message: '' };
        }

        // Custom Paint Jobs at Vex's Garage (`paint_*`)
        if (action.startsWith('paint_')) {
          const paint = VEHICLE_PAINT_OPTIONS.find((p) => p.id === action);
          if (!paint) return { ok: false, message: 'Unknown paint option.' };
          if (!car) return { ok: false, message: 'Drive or park a vehicle nearby to repaint it.' };
          if (player.cash < paint.cost) return { ok: false, message: `Need $${paint.cost} for ${paint.label}.` };
          player.cash -= paint.cost;
          car.color = paint.color;
          return { ok: true, message: `Repainted ${VEHICLE_SPECS[car.kind].name} in ${paint.label}!` };
        }

        // Personal Garage Store / Summon / Clear (`garage_store_0`, `garage_summon_0`, `garage_clear_0`)
        if (action.startsWith('garage_store_')) {
          const slotIndex = Number(action.slice('garage_store_'.length));
          if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
            return { ok: false, message: 'Invalid garage slot.' };
          }
          const nearCar = this.findNearestVehicle(260) ?? car;
          if (!nearCar || nearCar.wrecked) {
            return { ok: false, message: 'Drive or park a vehicle outside your Safehouse first!' };
          }
          if (isBoatVehicle(nearCar.kind)) {
            return { ok: false, message: 'Boats stay moored at Oshkosh Marina, not in the indoor car garage!' };
          }
          if (isPlaneVehicle(nearCar.kind)) {
            return { ok: false, message: 'Airplanes live on the EAA apron, not in the car garage!' };
          }
          const entry: SavedGarageVehicle = {
            slotIndex,
            kind: nearCar.kind,
            color: nearCar.color,
            neonColor: nearCar.neonColor,
            savedAt: new Date().toISOString(),
          };
          this.state.personalGarage = this.state.personalGarage
            .filter((g) => g.slotIndex !== slotIndex)
            .concat(entry)
            .sort((a, b) => a.slotIndex - b.slotIndex);
          return {
            ok: true,
            message: `Stored ${VEHICLE_SPECS[nearCar.kind].name} in Personal Garage Slot ${slotIndex + 1}!`,
          };
        }

        if (action.startsWith('garage_summon_')) {
          const slotIndex = Number(action.slice('garage_summon_'.length));
          const saved = this.state.personalGarage.find((g) => g.slotIndex === slotIndex);
          if (!saved) return { ok: false, message: `Garage Slot ${slotIndex + 1} is empty.` };
          const spawnX =
            this.state.interior === 'jon_jon_house'
              ? this.city.safehousePorch.x + 125
              : player.x + 68;
          const spawnY =
            this.state.interior === 'jon_jon_house'
              ? this.city.safehousePorch.y - 52
              : player.y + 18;
          // Clear any existing unoccupied vehicle sitting right on the driveway pad
          for (let i = vehicles.length - 1; i >= 0; i--) {
            if (vehicles[i].driver === 'none' && dist(vehicles[i].x, vehicles[i].y, spawnX, spawnY) < 42) {
              vehicles.splice(i, 1);
            }
          }
          const summoned = this.traffic.createVehicle(
            saved.kind,
            spawnX,
            spawnY,
            0,
            'none',
            saved.color,
            saved.neonColor,
          );
          if (player.upgrades.armorLevel > 0) {
            summoned.maxHealth = Math.round(
              VEHICLE_SPECS[saved.kind].maxHealth * (1 + player.upgrades.armorLevel * 0.2),
            );
            summoned.health = summoned.maxHealth;
          }
          vehicles.push(summoned);
          return {
            ok: true,
            message: `Summoned ${VEHICLE_SPECS[saved.kind].name} to your driveway (100% tuned & nitro full)!`,
          };
        }

        if (action.startsWith('garage_clear_')) {
          const slotIndex = Number(action.slice('garage_clear_'.length));
          this.state.personalGarage = this.state.personalGarage.filter((g) => g.slotIndex !== slotIndex);
          return { ok: true, message: `Cleared Personal Garage Slot ${slotIndex + 1}.` };
        }

        // Buyable Properties & Businesses (`buy_prop_*` & `fast_travel_*`)
        if (action.startsWith('buy_prop_')) {
          const propId = action.slice('buy_prop_'.length) as PropertyId;
          const spec = PROPERTY_SPECS[propId];
          if (!spec) return { ok: false, message: 'Unknown property.' };
          if (this.state.ownedProperties.includes(propId)) {
            return { ok: false, message: `You already own ${spec.name}!` };
          }
          if (player.cash < spec.cost) {
            return { ok: false, message: `Need $${spec.cost.toLocaleString()} to buy ${spec.name}.` };
          }
          player.cash -= spec.cost;
          const wasProminent = this.isProminent();
          this.state.ownedProperties.push(propId);
          const nowProminent = getCivicProminenceStatus(this.state.ownedProperties);
          if (!wasProminent && nowProminent.isProminent) {
            this.pendingUiEvents.push({
              type: 'toast',
              text: `★ PROMINENT CITIZEN — ${getPoliceAgencyName(this.city.cityId)} NOW BACKS YOU AGAINST RIVALS!`,
              tone: 'gold',
            });
          }
          return {
            ok: true,
            message: `PURCHASED ${spec.name.toUpperCase()}! Earns $${spec.dailyIncome}/day passive income!`,
          };
        }

        if (action.startsWith('fast_travel_')) {
          const propId = action.slice('fast_travel_'.length) as PropertyId;
          const spec = PROPERTY_SPECS[propId];
          if (!spec || !this.state.ownedProperties.includes(propId)) {
            return { ok: false, message: 'Purchase this property first to fast-travel there.' };
          }
          this.state.interior = 'none';
          this.state.activeInteriorShop = null;
          this.state.interiorPrompt = null;
          player.vehicleId = null;
          player.x = spec.x;
          player.y = spec.y;
          player.z = 0;
          player.vx = 0;
          player.vy = 0;
          this.state.currentDistrict = this.city.getDistrictAt(player.x, player.y);
          if (propId === 'downtown_penthouse') {
            this.wantedSystem.clearWanted(this.state.wanted, vehicles, npcs, this.pendingUiEvents);
          }
          if (propId === 'taxi_depot') {
            vehicles.push(this.traffic.createVehicle('city_cab', spec.x + 56, spec.y, 0, 'none'));
          }
          this.pendingUiEvents.push({ type: 'interior_transition', label: spec.name.toUpperCase() });
          return { ok: true, message: `Fast-traveled to ${spec.name}!` };
        }

        if (action.startsWith('safe_')) {
          return this.performSafeAction(action);
        }

        return { ok: false, message: 'Unknown action.' };
      }
    }
  }

  /** Manages protected cash, weapon storage, and backup vests/medkits inside Palm Heights Home Safe. */
  performSafeAction(action: string): { ok: boolean; message: string } {
    const { player, homeSafe } = this.state;

    if (action === 'safe_deposit_all' || action.startsWith('safe_deposit_')) {
      const pocket = Math.floor(player.cash);
      if (pocket <= 0) return { ok: false, message: 'No pocket cash available to deposit.' };
      const req =
        action === 'safe_deposit_all'
          ? pocket
          : Number.parseInt(action.replace('safe_deposit_', ''), 10) || 0;
      const amt = Math.min(pocket, Math.max(0, req));
      if (amt <= 0) return { ok: false, message: 'Invalid deposit amount.' };
      player.cash -= amt;
      homeSafe.cash += amt;
      return { ok: true, message: `Secured $${amt.toLocaleString()} in Home Safe (Protected: $${homeSafe.cash.toLocaleString()}).` };
    }

    if (action === 'safe_withdraw_all' || action.startsWith('safe_withdraw_')) {
      const stored = Math.floor(homeSafe.cash);
      if (stored <= 0) return { ok: false, message: 'Your Home Safe cash drawer is empty.' };
      const req =
        action === 'safe_withdraw_all'
          ? stored
          : Number.parseInt(action.replace('safe_withdraw_', ''), 10) || 0;
      const amt = Math.min(stored, Math.max(0, req));
      if (amt <= 0) return { ok: false, message: 'Invalid withdraw amount.' };
      homeSafe.cash -= amt;
      player.cash += amt;
      return { ok: true, message: `Withdrew $${amt.toLocaleString()} from Home Safe.` };
    }

    if (action.startsWith('safe_stash_weapon_')) {
      const wid = action.replace('safe_stash_weapon_', '') as WeaponId;
      if (wid === 'fists' || !WEAPON_SPECS[wid]) {
        return { ok: false, message: 'Cannot store bare fists in the safe.' };
      }
      if (!player.unlockedWeapons.includes(wid)) {
        return { ok: false, message: `You are not carrying a ${WEAPON_SPECS[wid].name}.` };
      }
      player.unlockedWeapons = player.unlockedWeapons.filter((w) => w !== wid);
      if (!player.unlockedWeapons.includes('fists')) player.unlockedWeapons.unshift('fists');
      if (!homeSafe.weapons.includes(wid)) homeSafe.weapons.push(wid);
      const spec = WEAPON_SPECS[wid];
      if (!spec.isMelee && wid !== 'pulse_pistol') {
        const carriedAmmo = Math.max(0, Math.floor(player.ammo[wid] ?? 0));
        homeSafe.ammo[wid] = (homeSafe.ammo[wid] ?? 0) + carriedAmmo;
        player.ammo[wid] = 0;
      }
      if (player.activeWeapon === wid) {
        player.activeWeapon = player.unlockedWeapons[player.unlockedWeapons.length - 1] ?? 'fists';
      }
      return { ok: true, message: `Locked ${spec.name} safely in Home Vault.` };
    }

    if (action.startsWith('safe_take_weapon_')) {
      const wid = action.replace('safe_take_weapon_', '') as WeaponId;
      if (!homeSafe.weapons.includes(wid) || !WEAPON_SPECS[wid]) {
        return { ok: false, message: 'That weapon is not stored in your safe.' };
      }
      homeSafe.weapons = homeSafe.weapons.filter((w) => w !== wid);
      if (!player.unlockedWeapons.includes(wid)) player.unlockedWeapons.push(wid);
      const spec = WEAPON_SPECS[wid];
      if (wid === 'stun_baton' || wid === 'pulse_pistol') {
        player.ammo[wid] = 999;
      } else if (!spec.isMelee) {
        const storedAmmo = Math.max(0, Math.floor(homeSafe.ammo[wid] ?? 0));
        player.ammo[wid] = (player.ammo[wid] ?? 0) + storedAmmo;
        homeSafe.ammo[wid] = 0;
      }
      player.activeWeapon = wid;
      return { ok: true, message: `Equipped ${spec.name} from Home Safe.` };
    }

    if (action === 'safe_buy_vest') {
      if (homeSafe.backupArmorVests >= HOME_SAFE_PRICES.maxVests) {
        return { ok: false, message: `Locker already full (${HOME_SAFE_PRICES.maxVests}/${HOME_SAFE_PRICES.maxVests} vests).` };
      }
      if (player.cash < HOME_SAFE_PRICES.backupVest) {
        return { ok: false, message: `Need $${HOME_SAFE_PRICES.backupVest} pocket cash for a spare Kevlar vest.` };
      }
      player.cash -= HOME_SAFE_PRICES.backupVest;
      homeSafe.backupArmorVests += 1;
      return { ok: true, message: `Stored spare Neon Kevlar Vest (${homeSafe.backupArmorVests}/${HOME_SAFE_PRICES.maxVests}).` };
    }

    if (action === 'safe_equip_vest') {
      if (homeSafe.backupArmorVests <= 0) return { ok: false, message: 'No backup Kevlar vests in safe.' };
      if (player.armor >= player.maxArmor) return { ok: false, message: 'Armor is already 100%.' };
      homeSafe.backupArmorVests -= 1;
      player.armor = player.maxArmor;
      return { ok: true, message: 'Equipped spare Kevlar Vest from Home Safe (100% Armor)!' };
    }

    if (action === 'safe_buy_medkit') {
      if (homeSafe.medkits >= HOME_SAFE_PRICES.maxMedkits) {
        return { ok: false, message: `Medical locker full (${HOME_SAFE_PRICES.maxMedkits}/${HOME_SAFE_PRICES.maxMedkits} kits).` };
      }
      if (player.cash < HOME_SAFE_PRICES.medkit) {
        return { ok: false, message: `Need $${HOME_SAFE_PRICES.medkit} pocket cash for an Emergency Medkit.` };
      }
      player.cash -= HOME_SAFE_PRICES.medkit;
      homeSafe.medkits += 1;
      return { ok: true, message: `Stored Emergency Medkit (${homeSafe.medkits}/${HOME_SAFE_PRICES.maxMedkits}).` };
    }

    if (action === 'safe_use_medkit') {
      if (homeSafe.medkits <= 0) return { ok: false, message: 'No Medkits in safe.' };
      if (player.health >= player.maxHealth && player.energy >= player.maxEnergy) {
        return { ok: false, message: `${player.name} is already at 100% Health & Energy.` };
      }
      homeSafe.medkits -= 1;
      player.health = Math.min(player.maxHealth, player.health + 60);
      player.energy = Math.min(player.maxEnergy, player.energy + 60);
      player.stamina = player.energy;
      return { ok: true, message: 'Used Emergency Medkit from safe (+60 HP & +60 Energy)!' };
    }

    return { ok: false, message: 'Unknown safe action.' };
  }

  exportSaveSnapshot(slotName: string): SaveSnapshot {
    const { player, vehicles } = this.state;
    const activeCar = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId) ?? null
      : this.findNearestVehicle(140);

    const saveX =
      this.state.interior === 'jon_jon_house'
        ? this.city.safehousePorch.x
        : this.state.activeInteriorShop
          ? this.state.activeInteriorShop.exitX
          : player.x;
    const saveY =
      this.state.interior === 'jon_jon_house'
        ? this.city.safehousePorch.y
        : this.state.activeInteriorShop
          ? this.state.activeInteriorShop.exitY
          : player.y;

    return {
      schemaVersion: 1,
      cityId: this.city.cityId,
      savedAt: new Date().toISOString(),
      slotName,
      timeOfDay: this.state.timeOfDay,
      player: structuredClone({
        ...player,
        x: saveX,
        y: saveY,
        // Saved in the air or up on a roof: the game loads you back on the street below.
        z: (activeCar && isAirborneVehicle(activeCar)) || this.isUpOnRoof(player) ? 0 : player.z,
        fallVz: 0,
        vehicleId: null,
        vx: 0,
        vy: 0,
        jacking: null,
      }),
      completedMissions: { ...this.state.completedMissions },
      stats: { ...this.state.stats },
      currentDistrict: this.state.currentDistrict,
      savedVehicle: activeCar && !isPlaneVehicle(activeCar.kind)
        ? {
            kind: activeCar.kind,
            x: activeCar.x,
            y: activeCar.y,
            angle: activeCar.angle,
            color: activeCar.color,
            neonColor: activeCar.neonColor,
            health: activeCar.health,
          }
        : null,
      personalGarage: structuredClone(this.state.personalGarage),
      ownedProperties: [...this.state.ownedProperties],
      pendingPropertyIncome: Math.round(this.state.pendingPropertyIncome * 100) / 100,
      streetRep: this.state.streetRep,
      homeSafe: structuredClone(this.state.homeSafe),
    };
  }

  loadSaveSnapshot(snapshot: SaveSnapshot): void {
    this.missions.abortMission(this.state.activeMission, this.state.npcs);
    const targetCityId: CityId =
      snapshot.cityId === 'oshkosh' || snapshot.cityId === 'lambeau_north'
        ? snapshot.cityId
        : 'leonida_bay';
    if (this.city.cityId !== targetCityId) {
      this.city = new CityMap(3052026, targetCityId);
      this.traffic.resetCityCache();
    }
    this.cityTransitionCooldown = 1.8;
    this.state.cityId = this.city.cityId;
    this.wantedSystem.setCityId(this.city.cityId);
    this.state.isWinterSeason = this.computeIsWinterSeason();
    this.simDayCount = 0;
    this.state.drawbridge = this.createInitialDrawbridgeState();
    this.syncDrawbridgeCityFlags();
    this.rivals.reset(CITY_RIVALS[this.city.cityId]);
    this.state.activeMission = null;
    this.state.pizzaJob = null;
    this.state.projectiles.length = 0;
    this.state.pickups.length = 0;
    this.state.vehicles.length = 0;
    this.state.npcs.length = 0;

    this.state.timeOfDay = snapshot.timeOfDay ?? 19.2;
    this.state.weather = 'clear';
    this.state.weatherRainBlend = 0;
    this.state.weatherHoursRemaining = this.sampleClearDurationHours();
    const loadedPlayer = structuredClone(snapshot.player);
    // Backwards-compatible defaults for saves created before Energy/Swimming/Avatar were added
    loadedPlayer.name = (loadedPlayer.name || '').trim() || 'Player';
    loadedPlayer.avatar = normalizePlayerAvatar(loadedPlayer.avatar);
    loadedPlayer.energy = loadedPlayer.energy ?? loadedPlayer.stamina ?? 100;
    loadedPlayer.maxEnergy = loadedPlayer.maxEnergy ?? 100;
    loadedPlayer.isSwimming = false;
    loadedPlayer.intimidateTimer = 0;
    loadedPlayer.jacking = null;
    loadedPlayer.vehicleId = null;
    loadedPlayer.vx = 0;
    loadedPlayer.vy = 0;

    this.state.player = loadedPlayer;
    this.state.completedMissions = {
      ...createEmptyCompletedMissions(),
      ...(snapshot.completedMissions ?? {}),
    };
    this.state.stats = { ...snapshot.stats };
    this.state.streetRep =
      typeof snapshot.streetRep === 'number' && Number.isFinite(snapshot.streetRep)
        ? Math.max(0, Math.floor(snapshot.streetRep))
        : Math.max(0, (snapshot.stats?.missionsCompleted ?? 0) * 150);
    this.state.wanted = this.wantedSystem.createInitialState();
    this.state.bustedSequence = null;
    this.state.interior = 'none';
    this.state.activeInteriorShop = null;
    this.state.interiorPrompt = null;
    this.state.interiorTransition = null;
    this.state.spikeStrips = [];
    this.state.chopper = null;
    this.state.gasStationRobCooldowns = {};
    this.state.cornerStoreRobCooldowns = {};
    this.state.eliminatedShopClerks = {};
    this.state.destroyedMarketStallIds = [];
    this.state.gpsWaypoint = null;
    this.state.personalGarage = Array.isArray(snapshot.personalGarage)
      ? structuredClone(snapshot.personalGarage).filter(
          (g) => g && g.slotIndex >= 0 && g.slotIndex <= 2 && Boolean(VEHICLE_SPECS[g.kind]),
        )
      : [];
    this.state.ownedProperties = Array.isArray(snapshot.ownedProperties)
      ? snapshot.ownedProperties.filter((p): p is PropertyId => PROPERTY_ORDER.includes(p))
      : [];
    this.state.pendingPropertyIncome =
      typeof snapshot.pendingPropertyIncome === 'number' && Number.isFinite(snapshot.pendingPropertyIncome)
        ? Math.max(0, snapshot.pendingPropertyIncome)
        : 0;
    const rawSafe = snapshot.homeSafe;
    this.state.homeSafe = {
      cash: typeof rawSafe?.cash === 'number' && Number.isFinite(rawSafe.cash) ? Math.max(0, rawSafe.cash) : 0,
      weapons: Array.isArray(rawSafe?.weapons)
        ? rawSafe.weapons.filter((w): w is WeaponId => Boolean(WEAPON_SPECS[w]) && w !== 'fists')
        : [],
      ammo: rawSafe?.ammo ? { ...rawSafe.ammo } : {},
      backupArmorVests:
        typeof rawSafe?.backupArmorVests === 'number' && Number.isFinite(rawSafe.backupArmorVests)
          ? clamp(Math.floor(rawSafe.backupArmorVests), 0, HOME_SAFE_PRICES.maxVests)
          : 0,
      medkits:
        typeof rawSafe?.medkits === 'number' && Number.isFinite(rawSafe.medkits)
          ? clamp(Math.floor(rawSafe.medkits), 0, HOME_SAFE_PRICES.maxMedkits)
          : 0,
    };
    // Backwards-compatible hydration for saves created before the 8-weapon wheel!
    if (!loadedPlayer.unlockedWeapons.includes('fists')) {
      loadedPlayer.unlockedWeapons.unshift('fists');
    }
    const oldAmmo = (loadedPlayer.ammo ?? {}) as Partial<Record<WeaponId, number>>;
    loadedPlayer.ammo = {
      fists: oldAmmo.fists ?? 999,
      stun_baton: oldAmmo.stun_baton ?? 999,
      pulse_pistol: oldAmmo.pulse_pistol ?? 999,
      scatter_shotgun: oldAmmo.scatter_shotgun ?? 0,
      plasma_smg: oldAmmo.plasma_smg ?? 0,
      pulse_carbine: oldAmmo.pulse_carbine ?? 0,
      frag_grenade: oldAmmo.frag_grenade ?? 0,
      emp_launcher: oldAmmo.emp_launcher ?? 0,
    };
    this.state.currentDistrict = this.city.getDistrictAt(this.state.player.x, this.state.player.y);

    if (snapshot.savedVehicle) {
      const sv = snapshot.savedVehicle;
      const restored = this.traffic.createVehicle(
        sv.kind as VehicleKind,
        sv.x,
        sv.y,
        sv.angle,
        'none',
        sv.color,
        sv.neonColor,
      );
      restored.health = sv.health;
      this.state.vehicles.push(restored);
    } else if (this.state.personalGarage.length > 0) {
      // Park Slot 1 Personal Garage vehicle gleaming in the Safehouse driveway!
      const fav = this.state.personalGarage[0];
      const parked = this.traffic.createVehicle(
        fav.kind,
        this.city.safehousePorch.x + 125,
        this.city.safehousePorch.y - 52,
        0,
        'none',
        fav.color,
        fav.neonColor,
      );
      this.state.vehicles.push(parked);
    }

    this.traffic.seedInitialPopulation(
      this.city,
      this.state.player.x,
      this.state.player.y,
      this.state.vehicles,
      this.state.npcs,
      this.state.timeOfDay,
    );
    this.seedHiddenWorldPickups();
    this.seedDynamicProps();
  }

  setDrivingAssist(enabled: boolean): void {
    this.state.drivingAssistEnabled = enabled;
  }

  toggleDrivingAssist(): boolean {
    this.state.drivingAssistEnabled = !this.state.drivingAssistEnabled;
    return this.state.drivingAssistEnabled;
  }

  /** Clear spells between storms average ~72 game hours (54–90h ≈ once every 3 game days), varying start time & length. */
  private sampleClearDurationHours(): number {
    return 54 + Math.random() * 36;
  }

  /** Rainstorms & winter snowstorms vary in length (~1.6 to 5.4 game hours ≈ 2 to 6.75 real minutes). */
  private sampleRainDurationHours(): number {
    return 1.6 + Math.random() * 3.8;
  }

  private getEffectiveMonth(): number {
    return this.seasonMonthOverride ?? new Date().getMonth();
  }

  private computeIsWinterSeason(): boolean {
    return (
      (this.city.cityId === 'oshkosh' || this.city.cityId === 'lambeau_north') &&
      isWinterMonth(this.getEffectiveMonth())
    );
  }

  private getActiveStormKind(): 'rain' | 'snow' {
    return this.computeIsWinterSeason() ? 'snow' : 'rain';
  }

  private isStormWeather(weather: WeatherKind = this.state.weather): boolean {
    return weather === 'rain' || weather === 'snow';
  }

  setSeasonMonth(monthIndex: number | null): void {
    this.seasonMonthOverride = monthIndex;
    this.state.isWinterSeason = this.computeIsWinterSeason();
    if (this.isStormWeather()) {
      this.state.weather = this.getActiveStormKind();
    }
  }

  private advanceTimeOfDay(hours: number): void {
    const next = this.state.timeOfDay + hours;
    if (next >= 24) {
      this.simDayCount += Math.floor(next / 24);
    }
    this.state.timeOfDay = ((next % 24) + 24) % 24;
  }

  private createInitialDrawbridgeState(): DrawbridgeState | null {
    const br = this.city.bridges.find((b) => b.isDrawbridge);
    if (!br) return null;
    return {
      bridgeId: br.id,
      phase: 'closed',
      liftProgress: 0,
      gateProgress: 0,
      scheduledHour: 8.5 + Math.random() * 8.0,
      lastRaisedDay: -1,
      phaseTimer: 0,
      barge: null,
    };
  }

  private syncDrawbridgeCityFlags(): void {
    const db = this.state.drawbridge;
    this.city.drawbridgeOpenFraction = db?.liftProgress ?? 0;
    this.city.drawbridgeGatesDown = (db?.gateProgress ?? 0) > 0.35;
  }

  /**
   * Where the river barge is when it is `along` units downstream of the drawbridge (negative =
   * upstream), following the river's bends and pointing downstream.
   */
  private bargeOnRiver(br: { x: number; y: number }, along: number): { x: number; y: number; angle: number } {
    const at = (s: number): { x: number; y: number } =>
      this.city.getRiverCourse(br.x, br.y, s >= 0 ? 0 : Math.PI, Math.abs(s)) ?? { x: br.x + s, y: br.y };
    const p = at(along);
    const q = at(along + 8);
    return { x: p.x, y: p.y, angle: Math.atan2(q.y - p.y, q.x - p.x) };
  }

  /** Manually starts a drawbridge lift cycle in Oshkosh if currently closed. */
  triggerDrawbridgeCycle(events: WorldEvent[] = this.pendingUiEvents): boolean {
    const db = this.state.drawbridge;
    if (!db || db.phase !== 'closed') return false;
    db.phase = 'warning';
    db.phaseTimer = 0;
    db.lastRaisedDay = this.simDayCount;
    db.barge = null;
    this.syncDrawbridgeCityFlags();
    events.push({
      type: 'toast',
      text: '🌉 MAIN ST DRAWBRIDGE RAISING — RIVER BARGE PASSING!',
      tone: 'alert',
    });
    return true;
  }

  private stepDrawbridge(dt: number, events: WorldEvent[]): void {
    const db = this.state.drawbridge;
    if (!db) {
      this.city.drawbridgeOpenFraction = 0;
      this.city.drawbridgeGatesDown = false;
      return;
    }

    const br = this.city.bridges.find((b) => b.id === db.bridgeId);
    if (!br) return;

    const WARN_SEC = 5.0;
    const LIFT_SEC = 6.0;
    const OPEN_SEC = 12.0;
    const LOWER_SEC = 6.0;

    if (db.phase === 'closed') {
      db.liftProgress = 0;
      db.gateProgress = Math.max(0, db.gateProgress - dt / 2.0);
      db.barge = null;
      if (
        db.lastRaisedDay < this.simDayCount &&
        this.state.timeOfDay >= db.scheduledHour &&
        this.state.timeOfDay < 18.5
      ) {
        this.triggerDrawbridgeCycle(events);
      }
      this.syncDrawbridgeCityFlags();
      return;
    }

    db.phaseTimer += dt;

    // Gently clear the center drawbridge span during warning so player/parked cars aren't stuck on the hinge
    if (db.phase === 'warning') {
      db.gateProgress = clamp(db.phaseTimer / 2.2, 0, 1);
      db.liftProgress = 0;
      if (db.phaseTimer > 1.2) {
        const pushEntityOffSpan = (ent: { x: number; y: number }): void => {
          if (Math.abs(ent.x - br.x) < br.w * 0.48 && Math.abs(ent.y - br.y) < br.h * 0.48) {
            ent.y = ent.y < br.y ? br.y - br.h * 0.5 - 30 : br.y + br.h * 0.5 + 30;
          }
        };
        const { player } = this.state;
        const activeCar = player.vehicleId
          ? this.state.vehicles.find((v) => v.id === player.vehicleId)
          : null;
        if (activeCar) {
          if (!isBoatVehicle(activeCar.kind)) {
            pushEntityOffSpan(activeCar);
            player.x = activeCar.x;
            player.y = activeCar.y;
          }
        } else if (!player.isSwimming) {
          pushEntityOffSpan(player);
        }
        for (const v of this.state.vehicles) {
          if (v.id !== player.vehicleId && !isBoatVehicle(v.kind)) pushEntityOffSpan(v);
        }
      }
      if (db.phaseTimer >= WARN_SEC) {
        db.phase = 'raising';
        db.phaseTimer = 0;
        db.gateProgress = 1;
        db.barge = this.bargeOnRiver(br, -420);
      }
    } else if (db.phase === 'raising') {
      db.gateProgress = 1;
      db.liftProgress = clamp(db.phaseTimer / LIFT_SEC, 0, 1);
      db.barge = this.bargeOnRiver(br, lerp(-420, -210, db.liftProgress));
      if (db.phaseTimer >= LIFT_SEC) {
        db.phase = 'open';
        db.phaseTimer = 0;
        db.liftProgress = 1;
      }
    } else if (db.phase === 'open') {
      db.gateProgress = 1;
      db.liftProgress = 1;
      const t = clamp(db.phaseTimer / OPEN_SEC, 0, 1);
      db.barge = this.bargeOnRiver(br, lerp(-210, 250, t));
      if (db.phaseTimer >= OPEN_SEC) {
        db.phase = 'lowering';
        db.phaseTimer = 0;
      }
    } else if (db.phase === 'lowering') {
      db.gateProgress = 1;
      const t = clamp(db.phaseTimer / LOWER_SEC, 0, 1);
      db.liftProgress = 1 - t;
      db.barge = this.bargeOnRiver(br, lerp(250, 480, t));
      if (db.phaseTimer >= LOWER_SEC) {
        db.phase = 'closed';
        db.phaseTimer = 0;
        db.liftProgress = 0;
        db.barge = null;
        db.scheduledHour = 8.5 + Math.random() * 8.0;
        events.push({
          type: 'toast',
          text: '🌉 MAIN ST DRAWBRIDGE LOWERED — ROADWAY OPEN!',
          tone: 'success',
        });
      }
    }

    this.syncDrawbridgeCityFlags();
  }

  private advanceWeatherClock(deltaHours: number, realDt = 0): void {
    this.state.weatherHoursRemaining -= deltaHours;
    while (this.state.weatherHoursRemaining <= 0) {
      const currentlyStorm = this.isStormWeather();
      this.state.weather = currentlyStorm ? 'clear' : this.getActiveStormKind();
      this.state.weatherHoursRemaining += this.isStormWeather()
        ? this.sampleRainDurationHours()
        : this.sampleClearDurationHours();
    }
    const targetRain = this.isStormWeather() ? 1 : 0;
    if (realDt <= 0) {
      this.state.weatherRainBlend = targetRain;
    } else {
      this.state.weatherRainBlend +=
        (targetRain - this.state.weatherRainBlend) * Math.min(1, realDt * 0.45);
      if (Math.abs(this.state.weatherRainBlend - targetRain) < 0.005) {
        this.state.weatherRainBlend = targetRain;
      }
    }
  }

  /**
   * Advances weather over a 6-hour nap / rest:
   * storms typically last 1.6–5.4h, so sleeping during rain/snow clears skies ~90% of the time
   * instead of improbably staying stormy across multi-hour sleeps.
   */
  private resolveNapWeather(hours = 6): void {
    const wasStorm = this.isStormWeather();
    this.advanceWeatherClock(hours, 0);
    if (wasStorm && this.isStormWeather()) {
      if (Math.random() < 0.9) {
        this.state.weather = 'clear';
        this.state.weatherHoursRemaining = this.sampleClearDurationHours();
      } else {
        this.state.weatherHoursRemaining = 0.6 + Math.random() * 1.1;
      }
    }
    this.state.weatherRainBlend = this.isStormWeather() ? 1 : 0;
  }

  toggleWeather(): WeatherKind {
    this.state.weather = this.isStormWeather() ? 'clear' : this.getActiveStormKind();
    this.state.weatherHoursRemaining = this.isStormWeather()
      ? this.sampleRainDurationHours()
      : this.sampleClearDurationHours();
    return this.state.weather;
  }

  setWeather(weather: WeatherKind, durationHours?: number): void {
    this.state.weather = weather;
    const isStorm = this.isStormWeather(weather);
    this.state.weatherHoursRemaining =
      durationHours ?? (isStorm ? this.sampleRainDurationHours() : this.sampleClearDurationHours());
    this.state.weatherRainBlend = isStorm ? 1 : 0;
  }

  setGpsWaypoint(x: number, y: number, label?: string): void {
    const cx = clamp(x, 60, this.city.width - 60);
    const cy = clamp(y, 60, this.city.height - 60);
    this.state.gpsWaypoint = {
      x: cx,
      y: cy,
      label: label?.trim() || DISTRICT_META[this.city.getDistrictAt(cx, cy)].name,
    };
  }

  clearGpsWaypoint(): void {
    this.state.gpsWaypoint = null;
  }

  resetNewGame(profile?: {
    name?: string;
    avatar?: Partial<PlayerAvatarConfig>;
    cityId?: CityId;
  }): void {
    const keepAssist = this.state.drivingAssistEnabled;
    if (profile?.cityId && profile.cityId !== this.city.cityId) {
      this.city = new CityMap(3052026, profile.cityId);
      this.traffic.resetCityCache();
    }
    this.simDayCount = 0;
    this.cityTransitionCooldown = 0;
    this.freeBratCooldown = 0;
    const fresh = this.createFreshState();
    if (profile?.name && profile.name.trim().length > 0) {
      fresh.player.name = profile.name.trim().slice(0, 24);
    }
    if (profile?.avatar) {
      fresh.player.avatar = normalizePlayerAvatar({
        ...fresh.player.avatar,
        ...profile.avatar,
      });
    }
    Object.assign(this.state, fresh);
    this.state.drivingAssistEnabled = keepAssist;
    this.wantedSystem.setCityId(this.city.cityId);
    this.rivals.reset(CITY_RIVALS[this.city.cityId]);
    this.traffic.seedInitialPopulation(
      this.city,
      this.state.player.x,
      this.state.player.y,
      this.state.vehicles,
      this.state.npcs,
      this.state.timeOfDay,
    );
    this.seedHiddenWorldPickups();
    this.seedDynamicProps();
  }

  /** Travels seamlessly between Oshkosh, Lambeau North & Bohr Bay while carrying over protagonist progression & current vehicle. */
  switchCity(
    targetCityId: CityId,
    events: WorldEvent[] = this.pendingUiEvents,
    spawnOverride?: { x: number; y: number; angle: number },
  ): void {
    if (this.city.cityId === targetCityId) return;
    const prevCityId = this.city.cityId;
    const { player } = this.state;
    const activeCar = player.vehicleId
      ? this.state.vehicles.find((v) => v.id === player.vehicleId) ?? null
      : null;
    const prevSpeed = activeCar ? activeCar.speed : 0;

    this.missions.abortMission(this.state.activeMission, this.state.npcs);
    this.state.activeMission = null;
    this.state.pizzaJob = null;
    this.state.projectiles.length = 0;
    this.state.pickups.length = 0;
    this.state.vehicles.length = 0;
    this.state.npcs.length = 0;
    this.state.spikeStrips = [];
    this.state.chopper = null;
    this.state.destroyedMarketStallIds = [];
    this.state.gpsWaypoint = null;
    this.state.interior = 'none';
    this.state.activeInteriorShop = null;
    this.state.interiorPrompt = null;
    this.state.interiorTransition = null;
    this.wantedSystem.clearWanted(this.state.wanted, this.state.vehicles, this.state.npcs, events);

    this.city = new CityMap(3052026, targetCityId);
    this.cityTransitionCooldown = 1.8;
    this.freeBratCooldown = 0;
    this.traffic.resetCityCache();
    this.wantedSystem.setCityId(this.city.cityId);
    this.rivals.reset(CITY_RIVALS[this.city.cityId]);
    this.state.cityId = this.city.cityId;
    this.state.isWinterSeason = this.computeIsWinterSeason();
    if (this.isStormWeather()) {
      this.state.weather = this.getActiveStormKind();
    }
    this.state.drawbridge = this.createInitialDrawbridgeState();
    this.syncDrawbridgeCityFlags();

    const gatePoi =
      this.city.pois.find((poi) => poi.kind === 'highway_gate' && poi.targetCityId === prevCityId) ??
      this.city.pois.find((poi) => poi.kind === 'highway_gate' && !poi.autoTriggerOnEnter) ??
      this.city.pois.find((poi) => poi.kind === 'highway_gate');
    const spawnX = spawnOverride ? spawnOverride.x : gatePoi ? gatePoi.x : this.city.safehouseSpawn.x;
    const spawnY = spawnOverride
      ? spawnOverride.y
      : gatePoi
        ? gatePoi.y - 95
        : this.city.safehouseSpawn.y;
    const spawnAngle = spawnOverride ? spawnOverride.angle : -Math.PI / 2;
    player.x = spawnX;
    player.y = spawnY;
    player.z = 0;
    player.vx = 0;
    player.vy = 0;
    player.angle = spawnAngle;
    player.isSwimming = false;
    player.jacking = null;
    player.vehicleId = null;

    if (activeCar && !activeCar.wrecked && !activeCar.sinking) {
      const carryCar = this.traffic.createVehicle(
        activeCar.kind,
        spawnX,
        spawnY,
        spawnAngle,
        'player',
        activeCar.color,
        activeCar.neonColor,
      );
      carryCar.health = activeCar.health;
      carryCar.nitro = activeCar.nitro;
      if (spawnOverride && prevSpeed > 35) {
        const carrySpeed = clamp(prevSpeed, 95, 220);
        carryCar.vx = Math.cos(spawnAngle) * carrySpeed;
        carryCar.vy = Math.sin(spawnAngle) * carrySpeed;
        carryCar.speed = carrySpeed;
        player.vx = carryCar.vx;
        player.vy = carryCar.vy;
      }
      this.state.vehicles.push(carryCar);
      player.vehicleId = carryCar.id;
    }

    this.traffic.seedInitialPopulation(
      this.city,
      player.x,
      player.y,
      this.state.vehicles,
      this.state.npcs,
      this.state.timeOfDay,
    );
    this.seedHiddenWorldPickups();
    this.seedDynamicProps();
    this.state.currentDistrict = this.city.getDistrictAt(player.x, player.y);

    const cityInfo = CITY_META[this.city.cityId];
    events.push({ type: 'interior_transition', label: cityInfo.name });
    events.push({
      type: 'toast',
      text: `🛣️ WELCOMED TO ${cityInfo.name} — ${cityInfo.subtitle.toUpperCase()}`,
      tone: 'gold',
    });
  }

  updatePlayerProfile(profile: { name?: string; avatar?: Partial<PlayerAvatarConfig> }): void {
    if (typeof profile.name === 'string') {
      const cleaned = profile.name.trim().slice(0, 24);
      if (cleaned.length > 0) {
        this.state.player.name = cleaned;
      }
    }
    if (profile.avatar) {
      this.state.player.avatar = normalizePlayerAvatar({
        ...this.state.player.avatar,
        ...profile.avatar,
      });
    }
  }

  awardStreetRep(amount: number, events: WorldEvent[] = this.pendingUiEvents): void {
    if (amount <= 0) return;
    const prevTier = getStreetRepTier(this.state.streetRep);
    this.state.streetRep = Math.max(0, Math.round(this.state.streetRep + amount));
    const nextTier = getStreetRepTier(this.state.streetRep);
    if (nextTier.tier > prevTier.tier) {
      events.push({
        type: 'rep_rank_up',
        tier: nextTier.tier,
        title: nextTier.title,
        rep: this.state.streetRep,
        perk: nextTier.perk,
      });
      events.push({
        type: 'toast',
        text: `STREET REP UP: TIER ${nextTier.tier} — ${nextTier.title.toUpperCase()} (${nextTier.perk})`,
        tone: 'gold',
      });
    }
  }

  startCampaignMission(missionId: MissionId): { ok: boolean; message: string } {
    if (this.state.activeMission) {
      return {
        ok: false,
        message: `Finish or abort "${this.state.activeMission.title}" first!`,
      };
    }
    if (this.state.interior !== 'none') {
      return {
        ok: false,
        message: 'Step outside onto the street before starting a Phone contract!',
      };
    }
    const spec = CAMPAIGN_MISSION_MAP[missionId];
    if (!spec) {
      return { ok: false, message: 'Unknown mission contract.' };
    }
    if (this.state.streetRep < spec.minRep) {
      return {
        ok: false,
        message: `Need ${spec.minRep} Street Rep (currently ${this.state.streetRep}) to unlock "${spec.title}".`,
      };
    }
    if (spec.prereqMissionId && (this.state.completedMissions[spec.prereqMissionId] ?? 0) === 0) {
      const preTitle = CAMPAIGN_MISSION_MAP[spec.prereqMissionId]?.title ?? spec.prereqMissionId;
      return {
        ok: false,
        message: `Complete "${preTitle}" first.`,
      };
    }

    const events: WorldEvent[] = [];
    this.state.activeMission = this.missions.startMission(
      missionId,
      this.state.player,
      this.state.vehicles,
      this.state.npcs,
      this.state.wanted,
      this.state.stats,
      this.wantedSystem,
      this.traffic,
      events,
    );
    this.pendingUiEvents.push(...events);
    return {
      ok: true,
      message: `Contract accepted: ${spec.title}!`,
    };
  }

  abortActiveMission(): { ok: boolean; message: string } {
    if (!this.state.activeMission) {
      return { ok: false, message: 'No active mission to abort.' };
    }
    const title = this.state.activeMission.title;
    this.missions.abortMission(this.state.activeMission, this.state.npcs);
    this.state.activeMission = null;
    this.pendingUiEvents.push({
      type: 'toast',
      text: `CONTRACT ABORTED: ${title}`,
      tone: 'alert',
    });
    return { ok: true, message: `Aborted "${title}".` };
  }

  private buyWeaponOrAmmo(weaponId: WeaponId): { ok: boolean; message: string } {
    const { player } = this.state;
    const spec = WEAPON_SPECS[weaponId];
    const discount = getGunShopDiscount(this.state.streetRep);
    const unlockCost = Math.round(spec.cost * (1 - discount));
    const ammoCost = Math.round(spec.ammoCost * (1 - discount));

    if (!player.unlockedWeapons.includes(weaponId)) {
      if (player.cash < unlockCost) {
        return { ok: false, message: `Need $${unlockCost} to unlock ${spec.name}.` };
      }
      player.cash -= unlockCost;
      player.unlockedWeapons.push(weaponId);
      player.ammo[weaponId] = spec.ammoPack;
      player.activeWeapon = weaponId;
      return {
        ok: true,
        message:
          discount > 0
            ? `Unlocked ${spec.name} (+${spec.ammoPack} cells, ${Math.round(discount * 100)}% Rep discount)!`
            : `Unlocked ${spec.name} (+${spec.ammoPack} cells)!`,
      };
    }

    if (player.cash < ammoCost) {
      return { ok: false, message: `Need $${ammoCost} for ${spec.name} ammo.` };
    }
    player.cash -= ammoCost;
    player.ammo[weaponId] = (player.ammo[weaponId] ?? 0) + spec.ammoPack;
    return { ok: true, message: `Loaded +${spec.ammoPack} cells for ${spec.name}.` };
  }

  private handleInteract(events: WorldEvent[]): void {
    const { player, nearbyPoi } = this.state;
    if (player.jacking) return;

    if (player.vehicleId) {
      const ride = this.state.vehicles.find((v) => v.id === player.vehicleId);
      if (ride && isPlaneVehicle(ride.kind)) {
        if (ride.airborne) {
          events.push({ type: 'toast', text: '✈ LAND THE PLANE BEFORE YOU GET OUT!', tone: 'alert' });
          return;
        }
        if (ride.speed > 90) {
          events.push({ type: 'toast', text: '✈ SLOW DOWN BEFORE YOU HOP OUT (PULL THE STICK BACK)', tone: 'alert' });
          return;
        }
        this.exitVehicle(events, false);
        return;
      }
      if (
        nearbyPoi &&
        (nearbyPoi.kind === 'garage' ||
          nearbyPoi.kind === 'parking_garage_door' ||
          nearbyPoi.kind === 'mission_giver' ||
          nearbyPoi.kind === 'gas_station' ||
          nearbyPoi.kind === 'highway_gate')
      ) {
        if (nearbyPoi.kind === 'highway_gate') {
          const dest: CityId =
            nearbyPoi.targetCityId ?? (this.city.cityId === 'oshkosh' ? 'leonida_bay' : 'oshkosh');
          this.switchCity(dest, events, nearbyPoi.targetSpawn);
          return;
        }
        if (nearbyPoi.kind === 'mission_giver' && nearbyPoi.missionId && !this.state.activeMission) {
          this.state.activeMission = this.missions.startMission(
            nearbyPoi.missionId,
            this.state.player,
            this.state.vehicles,
            this.state.npcs,
            this.state.wanted,
            this.state.stats,
            this.wantedSystem,
            this.traffic,
            events,
          );
          return;
        }
        if (nearbyPoi.kind === 'garage') {
          this.callbacks.onOpenPoiModal?.(nearbyPoi);
          return;
        }
        if (nearbyPoi.kind === 'parking_garage_door') {
          this.enterParkingGarage(nearbyPoi, events);
          return;
        }
        if (nearbyPoi.kind === 'gas_station') {
          this.handleSupplyOrRefuelPoi(nearbyPoi, events);
          return;
        }
      }
      this.exitVehicle(events, false);
      return;
    }

    // On foot: enter interactive stores, or use Grocery aisles, Market stalls & Gas pumps
    if (
      nearbyPoi &&
      (nearbyPoi.kind === 'grocery' ||
        nearbyPoi.kind === 'market_stall' ||
        nearbyPoi.kind === 'gas_station')
    ) {
      this.handleSupplyOrRefuelPoi(nearbyPoi, events);
      return;
    }

    if (nearbyPoi) {
      if (nearbyPoi.kind === 'safehouse') {
        this.enterJonJonHouse(events);
        return;
      }
      if (nearbyPoi.kind === 'gas_store_door') {
        this.enterShopInterior('gas_station', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'corner_store_door') {
        this.enterShopInterior('corner_store', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'armory') {
        this.enterShopInterior('gun_shop', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'diner_door') {
        this.enterShopInterior('diner', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'boutique_door') {
        this.enterShopInterior('boutique', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'arcade_door') {
        this.enterShopInterior('arcade', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'bullseye_door') {
        this.enterShopInterior('bullseye_market', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'debs_door') {
        this.enterShopInterior('debs_tavern', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'lecture_hall_door') {
        this.enterShopInterior('lecture_hall', nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'pizza_job') {
        this.startPizzaDeliveryJob(events);
        return;
      }
      if (nearbyPoi.kind === 'parking_garage_door') {
        this.enterParkingGarage(nearbyPoi, events);
        return;
      }
      if (nearbyPoi.kind === 'highway_gate') {
        const dest: CityId =
          nearbyPoi.targetCityId ?? (this.city.cityId === 'oshkosh' ? 'leonida_bay' : 'oshkosh');
        this.switchCity(dest, events, nearbyPoi.targetSpawn);
        return;
      }
      if (nearbyPoi.kind === 'mission_giver' && nearbyPoi.missionId) {
        if (this.state.activeMission) {
          events.push({
            type: 'toast',
            text: `FINISH "${this.state.activeMission.title}" FIRST!`,
            tone: 'alert',
          });
        } else {
          this.state.activeMission = this.missions.startMission(
            nearbyPoi.missionId,
            this.state.player,
            this.state.vehicles,
            this.state.npcs,
            this.state.wanted,
            this.state.stats,
            this.wantedSystem,
            this.traffic,
            events,
          );
        }
        return;
      }
      if (nearbyPoi.kind === 'tailgate_grill') {
        this.handleFreeBratGrill(events);
        return;
      }
      if (
        nearbyPoi.kind === 'cornhole_court' ||
        nearbyPoi.kind === 'ariens_tubing' ||
        nearbyPoi.kind === 'titletown_skating' ||
        nearbyPoi.kind === 'titletown_slide'
      ) {
        this.callbacks.onOpenPoiModal?.(nearbyPoi);
        return;
      }
      this.callbacks.onOpenPoiModal?.(nearbyPoi);
      return;
    }

    // Attempt to enter or hijack the nearest dry, working vehicle (or board a nearby boat while swimming!)
    if (player.isSwimming) {
      const nearbyBoat = this.findNearestVehicle(94, true);
      if (nearbyBoat) {
        this.beginVehicleEntry(nearbyBoat, events);
      }
      return;
    }
    const nearest = this.findNearestVehicle(78);
    if (nearest) {
      this.beginVehicleEntry(nearest, events);
      return;
    }

    // On foot with no nearby shop or car: mug/rob the nearest pedestrian ($0–$67, or they may fight back with a weapon!)
    const targetNpc = this.findNearestRobbableNpc(62);
    if (targetNpc) {
      this.robPedestrian(targetNpc, events);
    }
  }

  private robPedestrian(npc: NpcEntity, events: WorldEvent[]): void {
    const { player, npcs, vehicles, wanted, stats } = this.state;
    npc.robbed = true;
    this.state.nearbyRobbableNpcId = null;

    const w = player.activeWeapon;
    if (w === 'fists' || w === 'stun_baton') {
      events.push({
        type: 'melee_swing',
        x: player.x + Math.cos(player.angle) * 14,
        y: player.y + Math.sin(player.angle) * 14,
        weaponId: w,
      });
    }
    const fightBackChance = w === 'fists' ? 0.38 : w === 'stun_baton' ? 0.26 : 0.18;
    const fightsBack = Math.random() < fightBackChance;

    let pitchHash = 0;
    for (let i = 0; i < npc.id.length; i++) pitchHash = (pitchHash * 31 + npc.id.charCodeAt(i)) | 0;
    const pitch = 0.82 + (Math.abs(pitchHash) % 52) * 0.01;

    if (fightsBack) {
      npc.state = 'attack';
      npc.panicking = false;
      npc.stateTimer = 14.0;
      if (!npc.carriedWeapon && Math.random() < 0.55) {
        const roll = Math.random();
        npc.carriedWeapon =
          roll < 0.38
            ? 'stun_baton'
            : roll < 0.74
              ? 'pulse_pistol'
              : roll < 0.9
                ? 'plasma_smg'
                : 'scatter_shotgun';
      }
      events.push({ type: 'npc_yelp', x: npc.x, y: npc.y, pitch, kind: 'fight' });
      events.push({
        type: 'toast',
        text: npc.carriedWeapon ? 'ARMED PEDESTRIAN FIGHTS BACK!' : 'PEDESTRIAN FIGHTS BACK!',
        tone: 'alert',
      });
    } else {
      const payout = Math.random() < 0.16 ? 0 : 1 + Math.floor(Math.random() * 67);
      npc.state = 'flee';
      npc.panicking = true;
      npc.stateTimer = 8.0;
      events.push({ type: 'npc_yelp', x: npc.x, y: npc.y, pitch, kind: 'panic' });

      if (payout > 0) {
        player.cash += payout;
        stats.totalCashEarned += payout;
        events.push({ type: 'pickup', kind: 'cash', amount: payout, x: npc.x, y: npc.y });
        events.push({
          type: 'toast',
          text: `ROBBED PEDESTRIAN (+$${payout})`,
          tone: 'gold',
        });
      } else {
        events.push({ type: 'pickup', kind: 'cash', amount: 0, x: npc.x, y: npc.y });
        events.push({
          type: 'toast',
          text: 'EMPTY POCKETS — PEDESTRIAN HAD $0!',
          tone: 'neon',
        });
      }
    }

    // Witness check: direct LOS from a cop triggers instant 1★; nearby civilian witness may alert police
    let copSaw = false;
    let civSaw = false;
    for (const other of npcs) {
      if (other.id === npc.id || other.isIndoor) continue;
      const d = dist(other.x, other.y, npc.x, npc.y);
      if (other.role === 'officer' && d <= 300 && !this.city.rayHitsBuilding(other.x, other.y, npc.x, npc.y)) {
        copSaw = true;
        break;
      }
      if (other.role === 'civilian' && d <= 200 && !this.city.rayHitsBuilding(other.x, other.y, npc.x, npc.y)) {
        civSaw = true;
      }
    }
    if (!copSaw) {
      for (const v of vehicles) {
        if (v.driver !== 'police' || v.wrecked || v.sinking) continue;
        if (dist(v.x, v.y, npc.x, npc.y) <= 300 && !this.city.rayHitsBuilding(v.x, v.y, npc.x, npc.y)) {
          copSaw = true;
          break;
        }
      }
    }
    if (copSaw) {
      this.wantedSystem.addHeat(wanted, 22, npc.x, npc.y, stats, events, 1);
    } else if (civSaw && Math.random() < 0.55) {
      this.wantedSystem.addHeat(wanted, 15, npc.x, npc.y, stats, events, 1);
    }
  }

  private handleSupplyOrRefuelPoi(poi: PointOfInterest, events: WorldEvent[]): void {
    const { player, vehicles } = this.state;
    const ownsNeonMart = poi.kind === 'grocery' && this.state.ownedProperties.includes('neon_mart');
    const price = ownsNeonMart
      ? 0
      : (poi.itemCost ??
        (poi.kind === 'grocery' ? SHOP_PRICES.groceryMeal : SHOP_PRICES.marketFood));
    const energyGain = poi.energyGain ?? 65;
    const healthGain = poi.healthGain ?? 45;

    const activeOrNearCar = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId) ?? null
      : this.findNearestVehicle(110);

    const needsPlayer = player.energy < player.maxEnergy || player.health < player.maxHealth;
    const needsCar =
      poi.kind === 'gas_station' &&
      activeOrNearCar !== null &&
      !activeOrNearCar.wrecked &&
      (activeOrNearCar.nitro < 99 || activeOrNearCar.health < activeOrNearCar.maxHealth);

    if (!needsPlayer && !needsCar) {
      events.push({
        type: 'toast',
        text:
          poi.kind === 'gas_station'
            ? 'TANK, NITRO & ENERGY ARE ALREADY FULL!'
            : `${player.name.toUpperCase()} IS ALREADY FULL ENERGY & HEALTH!`,
        tone: 'neon',
      });
      return;
    }

    if (player.cash < price) {
      events.push({
        type: 'toast',
        text:
          poi.kind === 'gas_station'
            ? `NEED $${price} FOR FUEL & SNACKS AT ${poi.name}`
            : `NEED $${price} AT ${poi.name}`,
        tone: 'alert',
      });
      return;
    }

    const prevHp = player.health;
    const prevEn = player.energy;
    player.cash -= price;
    player.energy = Math.min(player.maxEnergy, player.energy + energyGain);
    player.stamina = player.energy;
    player.health = Math.min(player.maxHealth, player.health + healthGain);
    const actualHp = Math.max(0, Math.round(player.health - prevHp));
    const actualEn = Math.max(0, Math.round(player.energy - prevEn));

    if (poi.kind === 'gas_station' && activeOrNearCar && !activeOrNearCar.wrecked) {
      activeOrNearCar.nitro = 100;
      activeOrNearCar.health = Math.min(activeOrNearCar.maxHealth, activeOrNearCar.health + 20);
    }

    events.push({
      type: 'pickup',
      kind: 'health',
      amount: healthGain,
      x: player.x,
      y: player.y,
    });
    const foodLabel = poi.itemActionLabel ?? poi.name;
    events.push({
      type: 'food_eaten',
      icon: getFoodEmoji(`${poi.name} ${poi.subtitle} ${foodLabel}`),
      label: foodLabel,
      cost: price,
      healthGain: actualHp > 0 ? actualHp : healthGain,
      energyGain: actualEn > 0 ? actualEn : energyGain,
      x: player.x,
      y: player.y,
    });
    const label =
      poi.itemActionLabel ??
      (poi.kind === 'grocery' ? `NEON MART ITEM (-$${price})` : `${poi.name} (-$${price})`);
    events.push({
      type: 'toast',
      text: `${label} — +${energyGain} ENERGY & +${healthGain} HP!`,
      tone: 'success',
    });
  }

  private handleShopRobbery(
    shop: ActiveInteriorShop,
    regX: number,
    regY: number,
    minCash: number,
    maxCash: number,
    cooldownMap: Record<string, number>,
    events: WorldEvent[],
  ): void {
    const { player, npcs, vehicles, wanted, stats } = this.state;

    if ((cooldownMap[shop.shopId] ?? 0) > 0) {
      events.push({
        type: 'toast',
        text: `${shop.name} REGISTER IS EMPTY — RESTOCKING SOON`,
        tone: 'alert',
      });
      return;
    }

    const span = maxCash - minCash + 1;
    const payout = minCash + Math.floor(Math.random() * span);
    player.cash += payout;
    stats.totalCashEarned += payout;
    cooldownMap[shop.shopId] = 180;

    events.push({
      type: 'pickup',
      kind: 'cash',
      amount: payout,
      x: regX,
      y: regY,
    });

    const liveCashier = npcs.find(
      (n) => n.isIndoor && n.role === 'cashier' && n.stationId === shop.shopId && n.health > 0,
    );
    const outdoorNpcs = npcs.filter((n) => !n.isIndoor);
    const ext = findExternalWitness(
      shop.exitX,
      shop.exitY,
      liveCashier?.id ?? null,
      false,
      outdoorNpcs,
      vehicles,
      this.city,
    );

    if (ext.isPolice) {
      this.wantedSystem.addHeat(wanted, 36, shop.exitX, shop.exitY, stats, events, 2);
      events.push({
        type: 'toast',
        text: `ROBBED ${shop.name} FOR $${payout} — ${getPoliceAgencyName(this.city.cityId)} SPOTTED YOU!`,
        tone: 'alert',
      });
    } else if (liveCashier) {
      liveCashier.panicking = true;
      liveCashier.state = 'flee';
      liveCashier.stateTimer = 8.0;
      this.wantedSystem.addHeat(wanted, 20, shop.exitX, shop.exitY, stats, events, 1);
      events.push({
        type: 'toast',
        text: `ROBBED ${shop.name} FOR $${payout} — CASHIER HIT PANIC ALARM!`,
        tone: 'alert',
      });
    } else if (ext.witnessed) {
      this.traffic.alertCiviliansNear(outdoorNpcs, shop.exitX, shop.exitY, 260);
      this.wantedSystem.addHeat(wanted, 20, shop.exitX, shop.exitY, stats, events, 1);
      events.push({
        type: 'toast',
        text: `ROBBED ${shop.name} FOR $${payout} — ${ext.label} OUTSIDE CALLED ${getPoliceAgencyName(this.city.cityId)}!`,
        tone: 'alert',
      });
    } else {
      events.push({
        type: 'toast',
        text: `CLEAN HEIST AT ${shop.name}! STOLE $${payout} — NO WITNESSES!`,
        tone: 'gold',
      });
    }
  }

  private handleFreeBratGrill(events: WorldEvent[]): void {
    const { player } = this.state;
    if (this.freeBratCooldown > 0) {
      events.push({
        type: 'toast',
        text: `🍺 GORDY'S STILL FLIPPING MORE BRATS — READY IN ${Math.ceil(this.freeBratCooldown)}s!`,
        tone: 'gold',
      });
      return;
    }
    this.freeBratCooldown = 25;
    player.health = Math.min(player.maxHealth, player.health + 25);
    player.energy = Math.min(player.maxEnergy, player.energy + 30);
    player.stamina = player.energy;
    events.push({
      type: 'food_eaten',
      icon: '🌭',
      label: "GORDY'S FREE TAILGATE BRAT",
      cost: 0,
      healthGain: 25,
      energyGain: 30,
      x: player.x,
      y: player.y,
    });
    events.push({
      type: 'toast',
      text: '🍺 "HEY BUDDY, HAVE A FREE BRAT! GO PACK!" (+25 HP, +30 ENERGY)',
      tone: 'success',
    });
  }

  /**
   * Starts vehicle entry:
   * - Empty/parked car: instant clean entry.
   * - Occupied car: immediately spawns the visible Driver NPC right in the open doorway so you
   *   watch Jon Jon physically grapple/pull them out (or get shoved back in a fight-back!).
   */
  private beginVehicleEntry(v: VehicleEntity, events: WorldEvent[]): void {
    const { player, npcs } = this.state;
    const isOccupied = v.driver === 'traffic' || v.driver === 'police';
    const wasParkedTailgate = this.city.cityId === 'lambeau_north' && Boolean(v.isParkedAmbient);

    if (!isOccupied) {
      v.isParkedAmbient = false;
      v.parkingSpotId = undefined;
      this.completeVehicleEntry(v, false, false, events, wasParkedTailgate);
      return;
    }

    if (v.speed > 115) {
      events.push({
        type: 'toast',
        text: 'TOO FAST TO HIJACK — STEP IN FRONT OR FIRE A WARNING SHOT!',
        tone: 'alert',
      });
      return;
    }

    const wasPolice = v.driver === 'police';
    v.vx *= 0.2;
    v.vy *= 0.2;
    v.speed = Math.hypot(v.vx, v.vy);

    // Spawn the visible Driver NPC right beside the driver door facing Jon Jon!
    const doorAngle = v.angle - Math.PI / 2;
    const driverX = v.x + Math.cos(doorAngle) * 20;
    const driverY = v.y + Math.sin(doorAngle) * 20;
    const driverNpc = this.traffic.spawnPulledDriver(
      driverX,
      driverY,
      doorAngle,
      wasPolice,
      npcs,
      { grappling: true, fallen: false, panicking: false },
    );

    const intimidated = player.intimidateTimer > 0;
    const willFightBack =
      !intimidated && (wasPolice ? Math.random() < 0.45 : Math.random() < 0.3);

    player.jacking = {
      vehicleId: v.id,
      driverNpcId: driverNpc.id,
      progress: 0,
      duration: 1.15,
      isOccupied: true,
      willFightBack,
      wasPolice,
      shoveTriggered: false,
    };

    events.push({ type: 'carjack_start', x: v.x, y: v.y, occupied: true });
    events.push({
      type: 'toast',
      text: intimidated ? 'DRIVER TERRIFIED — YANKING THEM OUT!' : 'STRUGGLING WITH DRIVER...',
      tone: 'neon',
    });
  }

  private stepCarjacking(dt: number, events: WorldEvent[]): void {
    const { player, vehicles, npcs } = this.state;
    const jack = player.jacking;
    if (!jack) return;

    const v = vehicles.find((car) => car.id === jack.vehicleId);
    const driverNpc = npcs.find((n) => n.id === jack.driverNpcId);
    if (!v || v.wrecked || v.sinking || dist(player.x, player.y, v.x, v.y) > 105) {
      if (driverNpc) driverNpc.grappling = false;
      player.jacking = null;
      return;
    }

    const doorAngle = v.angle - Math.PI / 2;
    v.vx *= Math.exp(-8 * dt);
    v.vy *= Math.exp(-8 * dt);
    v.speed = Math.hypot(v.vx, v.vy);

    jack.progress += dt / jack.duration;

    // Phase 1 (0..0.62): Visible face-to-face tussle right beside the driver's door!
    if (jack.progress < 0.62) {
      const jitter = Math.sin(jack.progress * 38) * 3.5;
      player.x = v.x + Math.cos(doorAngle) * (35 + jitter);
      player.y = v.y + Math.sin(doorAngle) * (35 + jitter);
      player.angle = Math.atan2(v.y - player.y, v.x - player.x);

      if (driverNpc) {
        driverNpc.x = v.x + Math.cos(doorAngle) * (20 - jitter * 0.6);
        driverNpc.y = v.y + Math.sin(doorAngle) * (20 - jitter * 0.6);
        driverNpc.angle = Math.atan2(player.y - driverNpc.y, player.x - driverNpc.x);
      }
      return;
    }

    // Trigger decisive resolution at 0.62 so you WATCH the throw/shove play out before boarding!
    if (!jack.shoveTriggered) {
      jack.shoveTriggered = true;
      if (jack.willFightBack) {
        // Driver visibly shoves/punches Jon Jon back & climbs back into their car to speed away!
        player.energy = Math.max(0, player.energy - 36);
        player.stamina = player.energy;
        player.health = Math.max(5, player.health - 8);
        const knockX = Math.cos(doorAngle) * 44;
        const knockY = Math.sin(doorAngle) * 44;
        const safe = this.city.resolveCircleCollision(player.x + knockX, player.y + knockY, 12);
        player.x = safe.x;
        player.y = safe.y;
        player.vx = Math.cos(doorAngle) * 140;
        player.vy = Math.sin(doorAngle) * 140;

        if (driverNpc) {
          const idx = npcs.indexOf(driverNpc);
          if (idx >= 0) npcs.splice(idx, 1); // Driver hops back inside and speeds off!
        }
        v.vx = Math.cos(v.angle) * 210;
        v.vy = Math.sin(v.angle) * 210;
        v.speed = 210;

        player.jacking = null;
        events.push({ type: 'carjack_fought_off', x: player.x, y: player.y });
        events.push({
          type: 'toast',
          text: `DRIVER SHOVED ${player.name.toUpperCase()} BACK! (-36 ENERGY — SHOOT TO SCARE THEM!)`,
          tone: 'alert',
        });
        return;
      } else if (driverNpc) {
        // Jon Jon wins the struggle — throws the Driver visibly onto the pavement!
        driverNpc.grappling = false;
        driverNpc.fallTimer = 0.95;
        driverNpc.panicking = !jack.wasPolice;
        driverNpc.state = jack.wasPolice ? 'pursue' : 'flee';
        driverNpc.vx = Math.cos(doorAngle) * 155;
        driverNpc.vy = Math.sin(doorAngle) * 155;
        driverNpc.angle = doorAngle;
        events.push({ type: 'impact', x: driverNpc.x, y: driverNpc.y, color: '#facc15', intensity: 0.45 });
      }
    }

    // Phase 2 (0.62..1.0): Jon Jon steps into the open driver seat while the driver hits the street!
    player.x = v.x + Math.cos(doorAngle) * (34 * (1 - (jack.progress - 0.62) / 0.38));
    player.y = v.y + Math.sin(doorAngle) * (34 * (1 - (jack.progress - 0.62) / 0.38));

    if (jack.progress < 1) return;

    player.jacking = null;
    this.completeVehicleEntry(v, true, jack.wasPolice, events);
  }

  /** Returns true if any active Stadium Security officer or patrol car has unobstructed plain view of (x, y). */
  private isSecurityGuardInPlainView(x: number, y: number): boolean {
    for (const npc of this.state.npcs) {
      if (npc.isIndoor || npc.role !== 'officer' || npc.health <= 0 || npc.state === 'stunned') {
        continue;
      }
      const d = dist(npc.x, npc.y, x, y);
      if (d > 440) continue;
      if (this.city.rayHitsVisionBlocker(npc.x, npc.y, x, y)) continue;
      const toTarget = Math.atan2(y - npc.y, x - npc.x);
      if (d <= 120 || Math.abs(angleDiff(npc.angle, toTarget)) <= 1.25) {
        return true;
      }
    }
    for (const v of this.state.vehicles) {
      if (v.driver !== 'police' || v.wrecked || v.sinking) continue;
      const d = dist(v.x, v.y, x, y);
      if (d <= 440 && !this.city.rayHitsVisionBlocker(v.x, v.y, x, y)) {
        return true;
      }
    }
    return false;
  }

  private completeVehicleEntry(
    v: VehicleEntity,
    wasOccupied: boolean,
    wasPolice: boolean,
    events: WorldEvent[],
    wasParkedTailgate = false,
  ): void {
    const { player, wanted, stats } = this.state;

    v.driver = 'player';
    v.sirenOn = false;
    player.vehicleId = v.id;
    player.x = v.x;
    player.y = v.y;
    player.isSwimming = false;
    stats.vehiclesDriven += 1;

    const spec = VEHICLE_SPECS[v.kind];
    events.push({ type: 'vehicle_enter', vehicleId: v.id, vehicleName: spec.name });

    if (isBoatVehicle(v.kind)) {
      events.push({
        type: 'toast',
        text: `⚓ ABOARD ${spec.name.toUpperCase()} — CRUISE LAKE WINNEBAGO OR HEAD UP THE FOX RIVER!`,
        tone: 'neon',
      });
    } else if (isPlaneVehicle(v.kind)) {
      v.planeThrottle = v.planeThrottle ?? 0;
      events.push({
        type: 'toast',
        text: `✈ IN THE ${spec.name.toUpperCase()} — PUSH FORWARD FOR THROTTLE, HOLD CLIMB AT TAKEOFF SPEED`,
        tone: 'neon',
      });
    } else if (wasPolice) {
      this.wantedSystem.addHeat(wanted, 34, v.x, v.y, stats, events, 2);
    } else if (this.city.cityId === 'lambeau_north' && (wasOccupied || wasParkedTailgate)) {
      if (this.isProminent()) {
        events.push({
          type: 'toast',
          text: `★ PROMINENT STATUS — TOOK ${spec.name.toUpperCase()} WITHOUT HEAT!`,
          tone: 'neon',
        });
      } else if (this.isSecurityGuardInPlainView(v.x, v.y)) {
        this.wantedSystem.addHeat(wanted, 18, v.x, v.y, stats, events, 1);
        events.push({
          type: 'toast',
          text: `🚨 STADIUM SECURITY SPOTTED VEHICLE THEFT IN PLAIN VIEW!`,
          tone: 'alert',
        });
      } else {
        events.push({
          type: 'toast',
          text: `BOOSTED ${spec.name.toUpperCase()} — NO SECURITY IN SIGHT! (0★)`,
          tone: 'neon',
        });
      }
    } else if (wasOccupied) {
      if (this.isProminent()) {
        events.push({
          type: 'toast',
          text: `★ PROMINENT STATUS — SEIZED ${spec.name.toUpperCase()} WITHOUT HEAT!`,
          tone: 'neon',
        });
      } else {
        this.wantedSystem.addHeat(wanted, 16, v.x, v.y, stats, events, 1);
        events.push({
          type: 'toast',
          text: `HIJACKED ${spec.name.toUpperCase()} — WATCH FOR ${getPoliceAgencyName(this.city.cityId)}!`,
          tone: 'neon',
        });
      }
    }
  }

  private exitVehicle(events: WorldEvent[], intoWater: boolean): void {
    const { player, vehicles } = this.state;
    const car = vehicles.find((v) => v.id === player.vehicleId);
    if (!car) {
      player.vehicleId = null;
      return;
    }

    car.driver = 'none';
    car.sirenOn = false;
    player.vehicleId = null;

    if (isBoatVehicle(car.kind)) {
      const drySpot = intoWater ? null : this.city.findNearestDryDockOrShore(car.x, car.y, 118);
      if (drySpot) {
        player.x = drySpot.x;
        player.y = drySpot.y;
        player.vx = 0;
        player.vy = 0;
        player.isSwimming = false;
        player.z = 0;
      } else {
        const sideAngle = car.angle - Math.PI / 2;
        const splashX = clamp(car.x + Math.cos(sideAngle) * 32, 290, this.city.width - 100);
        const splashY = clamp(car.y + Math.sin(sideAngle) * 32, 300, this.city.height - 280);
        const waterAtDrop = this.city.getWaterInfoAt(splashX, splashY, 0).inWater;
        player.x = splashX;
        player.y = splashY;
        player.vx = 0;
        player.vy = 0;
        player.isSwimming = waterAtDrop;
        player.z = waterAtDrop ? -5.5 : 0;
      }
      events.push({ type: 'vehicle_exit', vehicleId: car.id });
      return;
    }

    const sideAngle = car.angle - Math.PI / 2;
    const exitDist = isPlaneVehicle(car.kind) ? 58 : 36;
    if (isPlaneVehicle(car.kind)) car.planeThrottle = 0;
    if (
      isPlaneVehicle(car.kind) &&
      !car.airborne &&
      car.z > this.city.getBridgeDeckElevation(car.x, car.y) + ROOF_STEP &&
      this.city.isFlatRoofAt(car.x, car.y, 4)
    ) {
      // Parked on a flat roof: step out onto the roof beside the plane (left side first, then
      // right, behind, ahead), or right where it stands if none of those is on the roof.
      let spot = { x: car.x, y: car.y };
      for (const a of [sideAngle, sideAngle + Math.PI, car.angle + Math.PI, car.angle]) {
        const sx = car.x + Math.cos(a) * exitDist;
        const sy = car.y + Math.sin(a) * exitDist;
        if (Math.abs(this.city.getStandingSurfaceAt(sx, sy) - car.z) <= ROOF_STEP) {
          spot = { x: sx, y: sy };
          break;
        }
      }
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.isSwimming = false;
      player.fallVz = 0;
      player.z = this.city.getStandingSurfaceAt(spot.x, spot.y);
      events.push({ type: 'vehicle_exit', vehicleId: car.id });
      return;
    }
    const exitX = car.x + Math.cos(sideAngle) * exitDist;
    const exitY = car.y + Math.sin(sideAngle) * exitDist;
    const safe = this.city.resolveCircleCollision(exitX, exitY, 12);
    player.x = safe.x;
    player.y = safe.y;
    player.vx = 0;
    player.vy = 0;
    player.isSwimming = intoWater;
    // Step out at the car's level: on a bridge deck that's the deck, not the river below it.
    // Out of a plane in the air or a car up on a roof you land on the street, as before.
    player.z = intoWater ? -5.5 : car.airborne || this.isUpOnRoof(car) ? 0 : car.z;

    events.push({ type: 'vehicle_exit', vehicleId: car.id });
  }

  /** Starts a dramatic driver-door pull-out struggle when an officer catches Jon Jon in a slow/stopped car. */
  private startArrestStruggle(officerId: string, vehicleId: string, events: WorldEvent[]): void {
    const { player, npcs, wanted } = this.state;
    const officer = npcs.find((n) => n.id === officerId);
    if (!officer) return;

    // Officer yanks the car door open and drags Jon Jon onto the driver-side pavement
    this.exitVehicle(events, false);
    player.vx = 0;
    player.vy = 0;

    const safe = this.city.resolveCircleCollision(player.x + 18, player.y + 4, 11);
    officer.x = safe.x;
    officer.y = safe.y;
    officer.vx = 0;
    officer.vy = 0;
    officer.grappling = true;
    officer.fallTimer = 0;
    officer.angle = Math.atan2(player.y - officer.y, player.x - officer.x);
    player.angle = Math.atan2(officer.y - player.y, officer.x - player.x);

    // Chance to shove the officer back and jump straight back into the driver's seat!
    const escapeChance = clamp(
      0.55 - wanted.stars * 0.06 + (player.energy / Math.max(1, player.maxEnergy)) * 0.12,
      0.28,
      0.65,
    );
    player.arrestStruggle = {
      officerId,
      vehicleId,
      elapsed: 0,
      duration: 1.15,
      willEscape: Math.random() < escapeChance,
    };
    events.push({
      type: 'toast',
      text: `⚠ OFFICER PULLING ${player.name.toUpperCase()} OUT OF THE CAR — RESISTING!`,
      tone: 'alert',
    });
  }

  /** Steps an active car-door arrest struggle: either Jon Jon shoves the cop off & re-enters, or gets thrown down & BUSTED! */
  private stepArrestStruggle(dt: number, events: WorldEvent[]): void {
    const { player, npcs, vehicles } = this.state;
    const st = player.arrestStruggle;
    if (!st) return;

    st.elapsed += dt;
    player.vx = 0;
    player.vy = 0;

    const officer = npcs.find((n) => n.id === st.officerId);
    if (!officer || officer.health <= 0) {
      player.arrestStruggle = null;
      return;
    }

    officer.grappling = true;
    officer.vx = 0;
    officer.vy = 0;
    officer.angle = Math.atan2(player.y - officer.y, player.x - officer.x);
    player.angle = Math.atan2(officer.y - player.y, officer.x - player.x);

    if (st.elapsed < st.duration) return;

    officer.grappling = false;
    player.arrestStruggle = null;

    if (st.willEscape) {
      // Jon Jon shoves the officer back onto the pavement & jumps straight back into the car!
      const pushAng = Math.atan2(officer.y - player.y, officer.x - player.x);
      const pushed = this.city.resolveCircleCollision(
        officer.x + Math.cos(pushAng) * 24,
        officer.y + Math.sin(pushAng) * 24,
        11,
      );
      officer.x = pushed.x;
      officer.y = pushed.y;
      officer.fallTimer = 2.6;
      player.energy = Math.max(0, player.energy - 18);
      player.stamina = player.energy;
      player.arrestEscapeCooldown = 3.2;

      const car = vehicles.find((v) => v.id === st.vehicleId && !v.wrecked && !v.sinking);
      if (car) {
        car.driver = 'player';
        player.vehicleId = car.id;
        player.x = car.x;
        player.y = car.y;
        player.angle = car.angle;
      }

      events.push({ type: 'carjack_fought_off', x: player.x, y: player.y });
      events.push({
        type: 'toast',
        text: '💪 SHOVED OFFICER OFF — BACK IN THE DRIVER SEAT! FLOOR IT!',
        tone: 'success',
      });
    } else {
      // Officer overpowers Jon Jon -> dramatic throw-down & kneel BUSTED sequence!
      this.startBustedSequence('busted', events, officer.id);
    }
  }

  private startBustedSequence(
    reason: 'busted' | 'knocked_out' | 'exhausted',
    events: WorldEvent[],
    preferredOfficerId?: string,
  ): void {
    const { player, vehicles, npcs } = this.state;
    player.jacking = null;
    player.arrestStruggle = null;

    // Yank Jon Jon out onto the pavement beside his car so the cutscene plays visibly on street level!
    if (player.vehicleId) {
      this.exitVehicle(events, false);
    }
    player.vx = 0;
    player.vy = 0;

    if (reason === 'exhausted') {
      player.health = Math.max(1, player.health);
      player.energy = 0;
      player.stamina = 0;
      this.state.projectiles = this.state.projectiles.filter((p) => p.owner !== 'enemy');
      const fine = Math.min(player.cash, 50);
      this.state.bustedSequence = {
        reason: 'exhausted',
        elapsed: 0,
        totalDuration: 3.8,
        fine,
        respawned: false,
        officerX: player.x,
        officerY: player.y,
      };
      events.push({ type: 'exhausted', fine });
      return;
    }

    if (reason === 'knocked_out') {
      player.health = 1; // Held alive through the 3.6s collapse sequence, restored to maxHealth on respawn
      this.state.projectiles = this.state.projectiles.filter((p) => p.owner !== 'enemy');
      const rivalFight =
        Boolean(this.state.activeMission) ||
        npcs.some(
          (n) =>
            !n.isIndoor &&
            n.health > 0 &&
            ((n.role === 'civilian' && n.state === 'attack') || n.role === 'rogue_drone' || n.role === 'rival') &&
            dist(n.x, n.y, player.x, player.y) <= 340,
        );
      const fine = rivalFight
        ? Math.min(player.cash, Math.max(Math.min(player.cash, 75), Math.min(500, Math.round(player.cash * 0.25))))
        : Math.min(player.cash, 100);
      this.state.bustedSequence = {
        reason: 'knocked_out',
        elapsed: 0,
        totalDuration: 3.6,
        fine,
        respawned: false,
        officerX: player.x,
        officerY: player.y,
        robbedByRivals: rivalFight,
      };
      events.push({ type: 'knocked_out', fine, robbedByRivals: rivalFight });
      return;
    }

    // Position nearest arresting officer right beside Jon Jon to throw him down & kneel on him!
    const officer =
      (preferredOfficerId ? npcs.find((n) => n.id === preferredOfficerId) : null) ??
      npcs.find((n) => n.role === 'officer');
    let offX = player.x + 12;
    let offY = player.y + 6;
    if (officer) {
      const safe = this.city.resolveCircleCollision(player.x + 12, player.y + 6, 10);
      officer.x = safe.x;
      officer.y = safe.y;
      officer.vx = 0;
      officer.vy = 0;
      officer.grappling = false;
      officer.fallTimer = 0;
      officer.kneelingArrest = true;
      offX = officer.x;
      offY = officer.y;
      officer.angle = Math.atan2(player.y - officer.y, player.x - officer.x);
      player.angle = Math.atan2(officer.y - player.y, officer.x - player.x);
    }
    for (const v of vehicles) {
      if (v.driver === 'police') {
        v.vx *= 0.2;
        v.vy *= 0.2;
      }
    }

    const fine = Math.min(player.cash, 200);
    this.state.bustedSequence = {
      reason: 'busted',
      elapsed: 0,
      totalDuration: 3.6,
      fine,
      respawned: false,
      officerX: offX,
      officerY: offY,
      arrestingOfficerId: officer?.id,
    };
    events.push({ type: 'busted', fine });
  }

  private stepBustedSequence(dt: number, events: WorldEvent[]): void {
    const seq = this.state.bustedSequence;
    if (!seq) return;

    seq.elapsed += dt;
    // At 3.05s (under full black screen curtain), relocate Jon Jon to Neon PD Precinct HQ or Palm Heights Clinic!
    if (!seq.respawned && seq.elapsed >= 3.05) {
      seq.respawned = true;
      this.respawnPlayer(seq.reason, events);
    }
    if (seq.elapsed >= seq.totalDuration) {
      this.state.bustedSequence = null;
    }
  }

  private respawnPlayer(reason: 'knocked_out' | 'busted' | 'exhausted', events: WorldEvent[]): void {
    const { player, vehicles, npcs } = this.state;
    const seqFine = this.state.bustedSequence?.fine;
    const robbedByRivals = Boolean(this.state.bustedSequence?.robbedByRivals);
    player.jacking = null;
    if (player.vehicleId) {
      const car = vehicles.find((v) => v.id === player.vehicleId);
      if (car) car.driver = 'none';
      player.vehicleId = null;
    }

    const defaultFine = reason === 'busted' ? 200 : reason === 'exhausted' ? 50 : 100;
    const fine = Math.min(player.cash, seqFine ?? defaultFine);
    player.cash = Math.max(0, player.cash - fine);
    player.isSwimming = false;
    player.z = 0;
    player.invulnTimer = 2.5;
    player.vx = 0;
    player.vy = 0;

    // Clear heat, missions & temporary city damage
    this.clearIndoorEntities();
    this.state.activeInteriorShop = null;
    this.state.interiorPrompt = null;
    this.state.destroyedMarketStallIds = [];
    this.wantedSystem.clearWanted(
      this.state.wanted,
      vehicles,
      npcs,
      [],
      this.state.spikeStrips,
      this.state.chopper,
    );
    this.state.chopper = null;
    this.state.pizzaJob = null;
    if (this.state.activeMission) {
      this.missions.abortMission(this.state.activeMission, npcs);
      this.state.activeMission = null;
    }

    if (reason === 'exhausted') {
      // Wakes up in bed inside Palm Heights Home after a $50 taxi cab ride — weapons & Home Safe stay intact!
      player.energy = 75;
      player.stamina = 75;
      player.health = Math.max(player.health, 65);
      this.advanceTimeOfDay(1.5);
      this.advanceWeatherClock(1.5, 0);
      this.state.interior = 'jon_jon_house';
      player.x = JON_JON_HOUSE_INTERIOR.bedSpot.x + 12;
      player.y = JON_JON_HOUSE_INTERIOR.bedSpot.y + 8;
      player.angle = 0;
      const cabName = this.city.cityId === 'leonida_bay' ? 'SAN BOHR CAB' : 'OSHKOSH CAB';
      events.push({
        type: 'toast',
        text: `EXHAUSTED! ${cabName} BROUGHT YOU HOME TO BED (-$${fine} FARE)`,
        tone: 'alert',
      });
      events.push({ type: 'respawn', reason });
      return;
    }

    player.health = player.maxHealth;
    player.energy = player.maxEnergy;
    player.stamina = player.energy;

    // REAL GTA STAKES: Getting BUSTED confiscates CARRIED weapons — weapons in Home Safe remain untouched!
    if (reason === 'busted') {
      player.unlockedWeapons = ['fists'];
      player.activeWeapon = 'fists';
      player.ammo = {
        fists: 999,
        stun_baton: 0,
        pulse_pistol: 0,
        scatter_shotgun: 0,
        plasma_smg: 0,
        pulse_carbine: 0,
        frag_grenade: 0,
        emp_launcher: 0,
      };
    }

    // Getting BUSTED releases player outside Neon PD Precinct HQ across Cypress River
    this.state.interior = 'none';
    const spawn = reason === 'busted' ? this.city.policeHqSpawn : this.city.safehouseSpawn;
    player.x = spawn.x;
    player.y = spawn.y;

    if (reason === 'busted') {
      events.push({
        type: 'toast',
        text: `RELEASED BARE-HANDED FROM ${getPoliceHqName(this.city.cityId)} (-$${fine} BAIL • CARRIED WEAPONS CONFISCATED!)`,
        tone: 'alert',
      });
    } else if (robbedByRivals) {
      events.push({
        type: 'toast',
        text: `RIVALS LIFTED $${fine} FROM YOUR POCKETS (HOME SAFE UNTOUCHED!)`,
        tone: 'alert',
      });
    } else {
      events.push({
        type: 'toast',
        text: `RECOVERED AT PALM HEIGHTS (-$${fine} CLINIC FEE)`,
        tone: 'alert',
      });
    }
    events.push({ type: 'respawn', reason });
  }

  private updateProximityTargets(): void {
    const { player } = this.state;

    let closestPoi: PointOfInterest | null = null;
    let closestPoiDist = Infinity;
    // Doors, counters and portals are all down on the street, out of reach from a roof.
    const upOnRoof = !player.vehicleId && this.isUpOnRoof(player);
    for (const poi of upOnRoof ? [] : this.city.pois) {
      if (
        poi.kind === 'market_stall' &&
        poi.stationId &&
        this.state.destroyedMarketStallIds.includes(poi.stationId)
      ) {
        continue;
      }
      if (
        player.vehicleId &&
        (poi.kind === 'gas_store_door' ||
          poi.kind === 'corner_store_door' ||
          poi.kind === 'diner_door' ||
          poi.kind === 'boutique_door' ||
          poi.kind === 'arcade_door' ||
          poi.kind === 'bullseye_door' ||
          poi.kind === 'debs_door' ||
          poi.kind === 'lecture_hall_door' ||
          poi.kind === 'armory' ||
          poi.kind === 'cornhole_court' ||
          poi.kind === 'tailgate_grill' ||
          poi.kind === 'ariens_tubing' ||
          poi.kind === 'titletown_skating' ||
          poi.kind === 'titletown_slide')
      ) {
        continue;
      }
      const d = dist(player.x, player.y, poi.x, poi.y);
      if (d <= poi.radius + 14 && d < closestPoiDist) {
        closestPoi = poi;
        closestPoiDist = d;
      }
    }
    this.state.nearbyPoi = closestPoi;

    const v = player.vehicleId
      ? null
      : player.isSwimming
        ? this.findNearestVehicle(94, true)
        : this.findNearestVehicle(78);
    this.state.nearbyVehicleId = v ? v.id : null;

    const robTarget =
      player.vehicleId || player.isSwimming || this.state.interior !== 'none' || closestPoi || v
        ? null
        : this.findNearestRobbableNpc(62);
    this.state.nearbyRobbableNpcId = robTarget ? robTarget.id : null;
  }

  private findNearestRobbableNpc(maxRange: number): NpcEntity | null {
    const { player, npcs } = this.state;
    let best: NpcEntity | null = null;
    let bestDist = maxRange;
    for (const npc of npcs) {
      if (
        npc.role !== 'civilian' ||
        npc.isIndoor ||
        npc.robbed ||
        npc.state === 'stunned' ||
        npc.tailgateRole === 'scalper'
      ) {
        continue;
      }
      const d = dist(player.x, player.y, npc.x, npc.y);
      if (d < bestDist) {
        best = npc;
        bestDist = d;
      }
    }
    return best;
  }

  /** True for someone or something standing well above the street or bridge below, i.e. on a roof. */
  private isUpOnRoof(e: { x: number; y: number; z: number }): boolean {
    return e.z > this.city.getBridgeDeckElevation(e.x, e.y) + ROOF_STEP;
  }

  private findNearestVehicle(maxRange: number, boatsOnly = false): VehicleEntity | null {
    const { player, vehicles } = this.state;
    let best: VehicleEntity | null = null;
    let bestDist = Infinity;
    for (const v of vehicles) {
      if (v.wrecked || v.sinking) continue;
      const isBoat = isBoatVehicle(v.kind);
      if (boatsOnly && !isBoat) continue;
      const reach = isBoat
        ? Math.max(maxRange, 94)
        : isPlaneVehicle(v.kind)
          ? v.airborne
            ? 0
            : Math.max(maxRange, 112)
          : maxRange;
      // On a roof you can only reach what is up there with you, and vice versa; the same goes for
      // a car on a bridge deck above you when you're down by the water.
      if (Math.abs(v.z - player.z) > 20) continue;
      const d = dist(player.x, player.y, v.x, v.y);
      if (d < reach && d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    return best;
  }

  private createFreshState(): WorldState {
    const player: PlayerState = {
      name: 'Player',
      avatar: { ...DEFAULT_PLAYER_AVATAR },
      x: this.city.safehouseSpawn.x,
      y: this.city.safehouseSpawn.y,
      z: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      health: 100,
      maxHealth: 100,
      armor: 50,
      maxArmor: 100,
      energy: 100,
      maxEnergy: 100,
      cash: 500,
      vehicleId: null,
      activeWeapon: 'pulse_pistol',
      unlockedWeapons: ['fists', 'stun_baton', 'pulse_pistol', 'frag_grenade'],
      ammo: {
        fists: 999,
        stun_baton: 999,
        pulse_pistol: 999,
        scatter_shotgun: 0,
        plasma_smg: 0,
        pulse_carbine: 0,
        frag_grenade: 2,
        emp_launcher: 0,
      },
      upgrades: {
        speedLevel: 0,
        armorLevel: 0,
        nitroLevel: 0,
      },
      fireCooldown: 0,
      invulnTimer: 0,
      stamina: 100,
      stepPhase: 0,
      isSwimming: false,
      intimidateTimer: 0,
      jacking: null,
    };

    return {
      cityId: this.city.cityId,
      isWinterSeason: this.computeIsWinterSeason(),
      drawbridge: this.createInitialDrawbridgeState(),
      // Randomize starting time of day so every new launch can begin at Dawn, Day, Sunset, or Night!
      timeOfDay: Math.random() * 24,
      weather: 'clear',
      weatherRainBlend: 0,
      weatherHoursRemaining: this.sampleClearDurationHours(),
      paused: false,
      player,
      vehicles: [],
      npcs: [],
      projectiles: [],
      pickups: [],
      wanted: this.wantedSystem.createInitialState(),
      activeMission: null,
      pizzaJob: null,
      completedMissions: createEmptyCompletedMissions(),
      stats: {
        playTimeSec: 0,
        missionsCompleted: 0,
        vehiclesDriven: 0,
        distanceDriven: 0,
        maxWantedReached: 0,
        dronesNeutralized: 0,
        totalCashEarned: 500,
      },
      currentDistrict: this.city.getDistrictAt(player.x, player.y),
      nearbyPoi: null,
      nearbyVehicleId: null,
      nearbyRobbableNpcId: null,
      bustedSequence: null,
      interior: 'none',
      activeInteriorShop: null,
      interiorPrompt: null,
      interiorTransition: null,
      spikeStrips: [],
      chopper: null,
      gasStationRobCooldowns: {},
      cornerStoreRobCooldowns: {},
      eliminatedShopClerks: {},
      dynamicProps: [],
      destroyedMarketStallIds: [],
      gpsWaypoint: null,
      personalGarage: [],
      ownedProperties: [],
      pendingPropertyIncome: 0,
      streetRep: 0,
      drivingAssistEnabled: true,
      homeSafe: {
        cash: 0,
        weapons: [],
        ammo: {},
        backupArmorVests: 0,
        medkits: 0,
      },
    };
  }

  /** Seeds launchable outdoor props (beach umbrellas, beach chairs, lifeguard stands, benches). */
  private seedDynamicProps(): void {
    this.state.dynamicProps = [];
    let idx = 1;
    for (const pr of this.city.props) {
      if (
        pr.kind !== 'umbrella' &&
        pr.kind !== 'lifeguard' &&
        pr.kind !== 'beach_chair' &&
        pr.kind !== 'bench' &&
        pr.kind !== 'tailgate_canopy' &&
        pr.kind !== 'tailgate_grill_prop' &&
        pr.kind !== 'tailgate_cooler' &&
        pr.kind !== 'tailgate_table' &&
        pr.kind !== 'tailgate_speaker' &&
        pr.kind !== 'tailgate_chair'
      ) {
        continue;
      }
      this.state.dynamicProps.push({
        id: `dprop_${idx++}`,
        kind: pr.kind,
        color: pr.color,
        homeX: pr.x,
        homeY: pr.y,
        homeAngle: pr.angle,
        x: pr.x,
        y: pr.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        angle: pr.angle,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        rotVx: 0,
        rotVy: 0,
        rotVz: 0,
        knocked: false,
        settled: false,
        resetTimer: 0,
      });
    }
  }

  /** Seeds the 10 hidden world exploration weapon & armor pickups across Bohr Bay. */
  private seedHiddenWorldPickups(): void {
    if (this.city.cityId !== 'leonida_bay') return;
    for (const spot of HIDDEN_CITY_PICKUPS) {
      if (this.state.pickups.some((p) => p.worldSpotId === spot.id)) continue;
      this.state.pickups.push({
        id: `world_${spot.id}`,
        kind: spot.kind,
        x: spot.x,
        y: spot.y,
        amount: spot.amount,
        life: 999999,
        weaponId: spot.weaponId,
        label: spot.label,
        worldSpotId: spot.id,
      });
    }
  }

  /** Transitions Jon Jon smoothly into his 3-room Palm Heights House interior! */
  private enterJonJonHouse(events: WorldEvent[]): void {
    const I = JON_JON_HOUSE_INTERIOR;
    const { player } = this.state;
    player.vehicleId = null;
    player.x = I.entrySpawn.x;
    player.y = I.entrySpawn.y;
    player.z = 0;
    player.vx = 0;
    player.vy = 0;
    player.angle = I.entrySpawn.angle;
    player.isSwimming = false;
    player.jacking = null;

    this.state.interior = 'jon_jon_house';
    this.state.nearbyPoi = null;
    this.state.nearbyVehicleId = null;
    const safehouseDistrict =
      DISTRICT_META[this.city.getDistrictAt(this.city.safehouseSpawn.x, this.city.safehouseSpawn.y)].name;
    const villaLabel = `${player.name.toUpperCase()}'S SAFEHOUSE`;
    this.state.interiorTransition = {
      label: `${villaLabel} — ${safehouseDistrict}`,
      elapsed: 0,
      duration: 0.75,
    };
    if (this.state.wanted.stars <= 1) {
      this.wantedSystem.clearWanted(this.state.wanted, this.state.vehicles, this.state.npcs, events);
    }
    events.push({ type: 'interior_transition', label: villaLabel });
  }

  /** Exits the Safehouse back onto its outdoor front porch in the current city. */
  private exitJonJonHouse(events: WorldEvent[]): void {
    const I = JON_JON_HOUSE_INTERIOR;
    const { player } = this.state;
    player.x = this.city.safehousePorch.x;
    player.y = this.city.safehousePorch.y;
    player.z = 0;
    player.vx = 0;
    player.vy = 0;
    player.angle = I.outdoorPorch.angle;

    const safehouseDistrict = DISTRICT_META[this.city.getDistrictAt(player.x, player.y)].name;
    this.state.interior = 'none';
    this.state.interiorPrompt = null;
    this.state.weatherRainBlend = this.isStormWeather() ? 1 : 0;
    this.state.interiorTransition = {
      label: safehouseDistrict,
      elapsed: 0,
      duration: 0.65,
    };
    events.push({ type: 'interior_transition', label: safehouseDistrict });
  }

  /** Steps indoor walking, wall/furniture bounds, Bed Nap (+6h, +50% Energy), Save Desk & Exit Door! */
  private stepHouseInterior(dt: number, input: InputState, events: WorldEvent[]): void {
    const I = JON_JON_HOUSE_INTERIOR;
    const { player, stats } = this.state;
    stats.playTimeSec += dt;
    const deltaHours = dt * GAME_HOURS_PER_REAL_SECOND;
    this.advanceTimeOfDay(deltaHours);
    this.advanceWeatherClock(deltaHours, dt);

    const len = Math.hypot(input.moveX, input.moveY);
    const speed = input.boost ? 145 : 108;
    if (len > 0.08) {
      const nx = input.moveX / len;
      const ny = input.moveY / len;
      player.vx = nx * speed;
      player.vy = ny * speed;
      player.angle = Math.atan2(ny, nx);

      let nextX = clamp(player.x + player.vx * dt, I.minX + 16, I.maxX - 16);
      let nextY = clamp(player.y + player.vy * dt, I.minY + 18, I.maxY - 14);

      // Partition wall between Living Room & Bedroom (open doorway between doorwayMinY..doorwayMaxY)
      const inDoorway = nextY >= I.doorwayMinY + 8 && nextY <= I.doorwayMaxY - 8;
      if (!inDoorway) {
        if (player.x <= I.partitionX && nextX > I.partitionX - 14) nextX = I.partitionX - 14;
        if (player.x >= I.partitionX && nextX < I.partitionX + 14) nextX = I.partitionX + 14;
      }

      // Simple indoor furniture collision bounds (bed, safe vault & kitchenette counter)
      if (nextX < -2492 && nextY < -2402) {
        nextX = Math.max(nextX, -2492);
      }
      if (nextX < -2534 && nextY > -2338 && nextY < -2308) {
        nextX = Math.max(nextX, -2534);
      }
      if (nextX > I.maxX - 34 && nextY > -2440 && nextY < -2320) {
        nextX = Math.min(nextX, I.maxX - 34);
      }

      player.x = nextX;
      player.y = nextY;
      player.stepPhase += speed * dt * 0.085;
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    // Gentle indoor energy recovery
    player.energy = Math.min(player.maxEnergy, player.energy + 6 * dt);
    player.stamina = player.energy;

    // Context prompts inside House
    const nearBed = dist(player.x, player.y, I.bedSpot.x, I.bedSpot.y) < 58;
    const nearSafe = dist(player.x, player.y, I.safeSpot.x, I.safeSpot.y) < 48;
    const nearDesk = dist(player.x, player.y, I.saveDeskSpot.x, I.saveDeskSpot.y) < 50;
    const nearExit = dist(player.x, player.y, I.exitDoor.x, I.exitDoor.y) < 42;

    if (nearBed) {
      this.state.interiorPrompt = '[E] Take a Nap (+6 Hours • Restores +50% Energy)';
    } else if (nearSafe) {
      this.state.interiorPrompt = '[E] Open Home Safe (Protected Cash, Weapons & Gear)';
    } else if (nearDesk) {
      this.state.interiorPrompt = '[E] Open Save & Rest Menu';
    } else if (nearExit) {
      this.state.interiorPrompt = '[E] Exit to Palm Heights';
    } else {
      this.state.interiorPrompt = null;
    }

    if (input.interactPressed) {
      if (nearBed) {
        // Nap advances in-game clock by +6 hours, clears likely storms, and restores +50% Energy (+20 HP)!
        this.advanceTimeOfDay(6);
        this.resolveNapWeather(6);
        player.energy = Math.min(player.maxEnergy, player.energy + player.maxEnergy * 0.5);
        player.stamina = player.energy;
        player.health = Math.min(player.maxHealth, player.health + 20);
        this.wantedSystem.clearWanted(this.state.wanted, this.state.vehicles, this.state.npcs, events);
        const skyNote =
          this.state.weather === 'snow'
            ? 'LIGHT SNOW OUTSIDE'
            : this.state.weather === 'rain'
              ? 'LIGHT RAIN OUTSIDE'
              : 'CLEAR SKIES OUTSIDE';
        this.state.interiorTransition = {
          label: `TAKING A NAP — 6 HOURS LATER (${skyNote})`,
          elapsed: 0,
          duration: 1.35,
        };
        events.push({
          type: 'toast',
          text: `REFRESHED FROM NAP! +50% ENERGY RESTORED • 6 HOURS PASSED • ${skyNote}`,
          tone: 'success',
        });
      } else if (nearSafe) {
        this.callbacks.onOpenPoiModal?.({
          id: 'poi_home_safe',
          kind: 'safehouse',
          stationId: 'home_safe',
          name: 'HOME SAFE',
          subtitle: 'Protected Vault',
          x: I.safeSpot.x,
          y: I.safeSpot.y,
          radius: 48,
          color: '#34d399',
        });
      } else if (nearDesk) {
        const safehousePoi = this.city.pois.find((p) => p.kind === 'safehouse');
        if (safehousePoi) this.callbacks.onOpenPoiModal?.(safehousePoi);
      } else if (nearExit) {
        this.exitJonJonHouse(events);
      }
    }
  }

  private tickShopCooldowns(dt: number): void {
    const tickMap = (map: Record<string, number>): void => {
      for (const id of Object.keys(map)) {
        const rem = map[id] - dt;
        if (rem <= 0) delete map[id];
        else map[id] = rem;
      }
    };
    tickMap(this.state.gasStationRobCooldowns);
    tickMap(this.state.cornerStoreRobCooldowns);
    tickMap(this.state.eliminatedShopClerks);
  }

  private handleWeaponSelectionInput(input: InputState): void {
    const { player } = this.state;
    if (input.weaponSlotPressed !== null) {
      const candidate = WEAPON_ORDER[input.weaponSlotPressed - 1];
      if (candidate && player.unlockedWeapons.includes(candidate)) {
        player.activeWeapon = candidate;
      }
    }
    if (input.weaponCycleDelta && input.weaponCycleDelta !== 0) {
      const owned = WEAPON_ORDER.filter((id) => player.unlockedWeapons.includes(id));
      if (owned.length > 1) {
        const curIdx = Math.max(0, owned.indexOf(player.activeWeapon));
        const nextIdx = (curIdx + input.weaponCycleDelta + owned.length) % owned.length;
        player.activeWeapon = owned[nextIdx];
      }
    }
  }

  private clearIndoorEntities(): void {
    this.state.npcs = this.state.npcs.filter((n) => !n.isIndoor);
    // Remove any leftover indoor garage vehicles when clearing indoor state
    this.state.vehicles = this.state.vehicles.filter((v) => !v.isIndoorGarage);
  }

  /** Enters the 3-Story Interactive Parking Garage (on foot or driving!), spawning stealable cars & the signature yellow Solaris Apex GT! */
  private enterParkingGarage(poi: PointOfInterest, events: WorldEvent[]): void {
    const G = PARKING_GARAGE_INTERIOR;
    const { player, vehicles } = this.state;

    // Remove stale indoor garage cars before repopulating fresh showcase decks
    this.clearIndoorEntities();
    this.state.vehicles = vehicles.filter((v) => !v.isIndoorGarage || v.id === player.vehicleId);

    const carriedCar = player.vehicleId
      ? this.state.vehicles.find((v) => v.id === player.vehicleId) ?? null
      : null;

    if (carriedCar) {
      carriedCar.isIndoorGarage = true;
      carriedCar.isParkedAmbient = false;
      carriedCar.x = G.entrySpawn.x + 28;
      carriedCar.y = G.entrySpawn.y;
      carriedCar.z = 0;
      carriedCar.vx = 0;
      carriedCar.vy = 0;
      carriedCar.speed = 0;
      carriedCar.angle = G.entrySpawn.angle;
      player.x = carriedCar.x;
      player.y = carriedCar.y;
      player.z = 0;
      player.angle = carriedCar.angle;
    } else {
      player.x = G.entrySpawn.x;
      player.y = G.entrySpawn.y;
      player.z = 0;
      player.vx = 0;
      player.vy = 0;
      player.angle = G.entrySpawn.angle;
    }
    player.isSwimming = false;
    player.jacking = null;

    // Populate all 3 garage decks with varied stealable cars + the city's signature yellow Solaris Apex GT on Level 3 VIP!
    for (const sp of G.carSpawns) {
      const car = this.traffic.createVehicle(
        sp.kind,
        sp.x,
        sp.y,
        sp.angle,
        'none',
        'color' in sp ? sp.color : undefined,
      );
      car.z = sp.z;
      car.isIndoorGarage = true;
      this.state.vehicles.push(car);
    }

    this.state.interior = 'parking_garage';
    this.state.nearbyPoi = null;
    this.state.nearbyVehicleId = null;
    this.state.activeInteriorShop = {
      kind: 'parking_garage',
      shopId: poi.stationId ?? poi.id,
      name: poi.name,
      primaryColor: '#38bdf8',
      accentColor: '#facc15',
      exitX: poi.x,
      exitY: poi.y,
      exitAngle: poi.exitAngle ?? Math.PI / 2,
    };
    this.state.interiorTransition = {
      label: poi.name,
      elapsed: 0,
      duration: 0.55,
    };
    events.push({ type: 'interior_transition', label: poi.name });
    events.push({
      type: 'toast',
      text: '3-STORY PARKING GARAGE • STEAL ANY CAR — RARE YELLOW SOLARIS APEX GT ON LEVEL 3 VIP!',
      tone: 'gold',
    });
  }

  /** Exits the Parking Garage back onto the Downtown street — bringing Jon Jon AND any stolen car straight out! */
  private exitParkingGarage(events: WorldEvent[]): void {
    const shop = this.state.activeInteriorShop;
    const { player } = this.state;
    const exitX = shop?.exitX ?? 2860;
    const exitY = shop?.exitY ?? 2040;
    const exitAngle = shop?.exitAngle ?? Math.PI / 2;

    const drivenCar = player.vehicleId
      ? this.state.vehicles.find((v) => v.id === player.vehicleId) ?? null
      : null;

    if (drivenCar) {
      drivenCar.isIndoorGarage = false;
      drivenCar.isParkedAmbient = false;
      drivenCar.x = exitX + Math.cos(exitAngle) * 28;
      drivenCar.y = exitY + Math.sin(exitAngle) * 28;
      drivenCar.z = 0;
      drivenCar.vx = 0;
      drivenCar.vy = 0;
      drivenCar.speed = 0;
      drivenCar.angle = exitAngle;
      player.x = drivenCar.x;
      player.y = drivenCar.y;
      player.z = 0;
      player.angle = exitAngle;
    } else {
      player.x = exitX;
      player.y = exitY;
      player.z = 0;
      player.vx = 0;
      player.vy = 0;
      player.angle = exitAngle;
    }

    // Clean up un-stolen indoor garage vehicles so outdoor memory stays spotless
    this.state.vehicles = this.state.vehicles.filter((v) => !v.isIndoorGarage);
    this.state.interior = 'none';
    this.state.activeInteriorShop = null;
    this.state.interiorPrompt = null;
    this.state.weatherRainBlend = this.isStormWeather() ? 1 : 0;
    this.state.currentDistrict = this.city.getDistrictAt(player.x, player.y);
    const distName = DISTRICT_META[this.state.currentDistrict].name;
    this.state.interiorTransition = {
      label: distName,
      elapsed: 0,
      duration: 0.5,
    };
    events.push({ type: 'interior_transition', label: distName });
  }

  /** Steps walking, driving across 3 concrete decks/ramps, car stealing & effortless exit inside the Parking Garage. */
  private stepParkingGarageInterior(dt: number, input: InputState, events: WorldEvent[]): void {
    const G = PARKING_GARAGE_INTERIOR;
    const { player, vehicles, stats } = this.state;
    stats.playTimeSec += dt;
    const deltaHours = dt * GAME_HOURS_PER_REAL_SECOND;
    this.advanceTimeOfDay(deltaHours);
    this.advanceWeatherClock(deltaHours, dt);
    this.handleWeaponSelectionInput(input);

    const activeCar = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId && v.isIndoorGarage) ?? null
      : null;

    if (activeCar) {
      // Smooth indoor garage driving across Level 1, Level 2 & Level 3 ramps!
      const spec = VEHICLE_SPECS[activeCar.kind];
      const throttle = clamp(-input.moveY, -1, 1);
      const steer = clamp(input.moveX, -1, 1);
      const maxGarageSpd = Math.min(spec.maxSpeed * 0.62, 265);

      if (throttle > 0.05) {
        activeCar.speed = Math.min(maxGarageSpd, activeCar.speed + spec.acceleration * 0.85 * throttle * dt);
      } else if (throttle < -0.05) {
        activeCar.speed = Math.max(-spec.reverseSpeed * 0.7, activeCar.speed + spec.brakeForce * 0.7 * throttle * dt);
      } else {
        activeCar.speed *= Math.exp(-3.5 * dt);
        if (Math.abs(activeCar.speed) < 3) activeCar.speed = 0;
      }

      if (input.handbrake) {
        activeCar.speed *= Math.exp(-7 * dt);
      }

      // Effortless tight-turning inside the garage (turns smoothly even at low crawl speeds!)
      const turnFactor = clamp(Math.abs(activeCar.speed) / 28, 0.25, 1);
      const dirSign = activeCar.speed >= -2 ? 1 : -1;
      activeCar.angle += steer * spec.turnRate * 1.15 * turnFactor * dirSign * dt;
      activeCar.steerAngle = steer * 0.52;
      activeCar.vx = Math.cos(activeCar.angle) * activeCar.speed;
      activeCar.vy = Math.sin(activeCar.angle) * activeCar.speed;
      activeCar.x = clamp(activeCar.x + activeCar.vx * dt, G.minX + 26, G.maxX - 26);
      activeCar.y = clamp(activeCar.y + activeCar.vy * dt, G.minY + 26, G.maxY - 26);
      activeCar.z = getParkingGarageElevation(activeCar.x, activeCar.y, activeCar.z);

      player.x = activeCar.x;
      player.y = activeCar.y;
      player.z = activeCar.z;
      player.angle = activeCar.angle;
      player.vx = activeCar.vx;
      player.vy = activeCar.vy;

      // Effortless drive-out exit: driving into the big glowing green ground-floor exit pad exits straight to the street!
      const atExit =
        activeCar.z < 12 && dist(activeCar.x, activeCar.y, G.exitZone.x, G.exitZone.y) < G.exitZone.radius;
      if (atExit && Math.abs(activeCar.speed) > 8) {
        this.exitParkingGarage(events);
        return;
      }

      const deckNum = activeCar.z >= 84 ? 3 : activeCar.z >= 28 ? 2 : 1;
      this.state.interiorPrompt = atExit
        ? `[E] Drive ${spec.name} Out to Street`
        : `LEVEL ${deckNum} • DRIVING ${spec.name.toUpperCase()} • [E] Exit Car • Head to Green EXIT Pad on Level 1`;

      if (input.interactPressed) {
        if (atExit) {
          this.exitParkingGarage(events);
          return;
        }
        // Step out of the car onto the deck
        activeCar.driver = 'none';
        activeCar.vx = 0;
        activeCar.vy = 0;
        activeCar.speed = 0;
        player.vehicleId = null;
        player.x = clamp(activeCar.x - Math.sin(activeCar.angle) * 26, G.minX + 16, G.maxX - 16);
        player.y = clamp(activeCar.y + Math.cos(activeCar.angle) * 26, G.minY + 16, G.maxY - 16);
        player.z = getParkingGarageElevation(player.x, player.y, activeCar.z);
        events.push({ type: 'vehicle_exit', vehicleId: activeCar.id });
      }
      return;
    }

    // Walking on foot inside the 3-Story Parking Garage
    const len = Math.hypot(input.moveX, input.moveY);
    if (len > 0.08) {
      const spd = input.boost ? 205 : 140;
      player.vx = (input.moveX / len) * spd;
      player.vy = (input.moveY / len) * spd;
      player.angle = Math.atan2(player.vy, player.vx);
      player.stepPhase += spd * dt * 0.08;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    player.x = clamp(player.x + player.vx * dt, G.minX + 16, G.maxX - 16);
    player.y = clamp(player.y + player.vy * dt, G.minY + 16, G.maxY - 16);
    player.z = getParkingGarageElevation(player.x, player.y, player.z);

    // Find nearest stealable parked car on the same garage deck
    let nearCar: VehicleEntity | null = null;
    let bestD = 66;
    for (const v of vehicles) {
      if (!v.isIndoorGarage || v.wrecked) continue;
      if (Math.abs(v.z - player.z) > 14) continue;
      const d = dist(player.x, player.y, v.x, v.y);
      if (d < bestD) {
        bestD = d;
        nearCar = v;
      }
    }

    const nearExit =
      player.z < 12 && dist(player.x, player.y, G.exitZone.x, G.exitZone.y) < G.exitZone.radius;
    const deckNum = player.z >= 84 ? 3 : player.z >= 28 ? 2 : 1;

    if (nearCar) {
      this.state.interiorPrompt = `[E] Steal ${VEHICLE_SPECS[nearCar.kind].name} (Level ${deckNum})`;
    } else if (nearExit) {
      this.state.interiorPrompt = '[E] Exit Parking Garage to Downtown Street';
    } else {
      this.state.interiorPrompt = `LEVEL ${deckNum} OF 3 • WALK UP EAST RAMPS FOR LEVEL 3 VIP SOLARIS APEX GT`;
    }

    if (input.interactPressed) {
      if (nearCar) {
        nearCar.driver = 'player';
        player.vehicleId = nearCar.id;
        player.x = nearCar.x;
        player.y = nearCar.y;
        player.z = nearCar.z;
        player.angle = nearCar.angle;
        events.push({
          type: 'vehicle_enter',
          vehicleId: nearCar.id,
          vehicleName: VEHICLE_SPECS[nearCar.kind].name,
        });
      } else if (nearExit) {
        this.exitParkingGarage(events);
      }
    }
  }

  private resolveCircleVsObstacles(
    x: number,
    y: number,
    radius: number,
    obstacles: InteriorObstacle[],
  ): { x: number; y: number } {
    let nx = x;
    let ny = y;
    for (const obs of obstacles) {
      const res = resolveCircleVsRect(
        nx,
        ny,
        radius,
        obs.minX,
        obs.minY,
        obs.maxX - obs.minX,
        obs.maxY - obs.minY,
      );
      if (res.hit) {
        nx += res.dx;
        ny += res.dy;
      }
    }
    return { x: nx, y: ny };
  }

  private enterShopInterior(
    kind:
      | 'gas_station'
      | 'corner_store'
      | 'gun_shop'
      | 'diner'
      | 'boutique'
      | 'arcade'
      | 'bullseye_market'
      | 'debs_tavern'
      | 'lecture_hall',
    poi: PointOfInterest,
    events: WorldEvent[],
  ): void {
    const { player, vehicles, npcs, wanted } = this.state;
    const I =
      kind === 'gas_station'
        ? GAS_STATION_INTERIOR
        : kind === 'corner_store'
          ? CORNER_STORE_INTERIOR
          : kind === 'diner'
            ? DINER_INTERIOR
            : kind === 'boutique'
              ? BOUTIQUE_INTERIOR
              : kind === 'arcade'
                ? ARCADE_INTERIOR
                : kind === 'bullseye_market'
                  ? BULLSEYE_INTERIOR
                  : kind === 'debs_tavern'
                    ? DEBS_TAVERN_INTERIOR
                    : kind === 'lecture_hall'
                      ? LECTURE_HALL_INTERIOR
                      : GUN_SHOP_INTERIOR;

    const shopId = poi.stationId ?? poi.id;
    let name = poi.name;
    let primaryColor = poi.color;
    let accentColor = '#facc15';
    if (kind === 'gas_station') {
      const gs = this.city.gasStations.find((g) => g.id === shopId);
      if (gs) {
        name = gs.name;
        primaryColor = gs.primaryColor;
        accentColor = gs.accentColor;
      }
    } else if (kind === 'gun_shop') {
      name =
        this.city.cityId === 'leonida_bay' ? 'SAN BOHR GUN & TACTICAL' : 'OSHKOSH GUN & TACTICAL';
      primaryColor = '#ef4444';
      accentColor = '#f59e0b';
    } else if (kind === 'diner') {
      primaryColor = '#14b8a6';
      accentColor = '#fb7185';
    } else if (kind === 'boutique') {
      name = 'VICE THREADS BOUTIQUE';
      primaryColor = '#c084fc';
      accentColor = '#f472b6';
    } else if (kind === 'arcade') {
      name = 'BOARDWALK NEON ARCADE';
      primaryColor = '#ff3ea5';
      accentColor = '#00f0ff';
    } else if (kind === 'bullseye_market') {
      name = 'BULLSEYE MARKET';
      primaryColor = '#f8fafc';
      accentColor = '#dc2626';
    } else if (kind === 'debs_tavern') {
      name = "DEB'S SPARE TIME";
      primaryColor = '#6e262b';
      accentColor = '#fbbf24';
    } else if (kind === 'lecture_hall') {
      name = 'FOX VALLEY CAMPUS LECTURE HALL';
      primaryColor = '#111827';
      accentColor = '#facc15';
    }

    // Check if police directly saw Jon Jon duck into the Diner before clearing indoor state
    let dinerHiddenFromPolice: boolean | undefined;
    let dinerHideTimer: number | undefined;
    if (kind === 'diner' && wanted.stars > 0) {
      const outdoorNpcs = npcs.filter((n) => !n.isIndoor);
      const seenByOfficer = outdoorNpcs.some(
        (o) =>
          o.role === 'officer' &&
          o.health > 0 &&
          dist(o.x, o.y, poi.x, poi.y) < 420 &&
          !this.city.rayHitsBuilding(o.x, o.y, poi.x, poi.y),
      );
      const seenByCruiser = vehicles.some(
        (v) =>
          v.driver === 'police' &&
          !v.wrecked &&
          !v.sinking &&
          dist(v.x, v.y, poi.x, poi.y) < 440 &&
          !this.city.rayHitsBuilding(v.x, v.y, poi.x, poi.y),
      );
      const seenByChopper = Boolean(
        this.state.chopper?.active &&
          dist(this.state.chopper.x, this.state.chopper.y, poi.x, poi.y) < 460,
      );
      const directlySeen = seenByOfficer || seenByCruiser || seenByChopper;
      if (!directlySeen) {
        dinerHiddenFromPolice = true;
        dinerHideTimer = 5.5 + wanted.stars * 2.0;
        wanted.inPoliceSight = false;
        events.push({
          type: 'toast',
          text: `SLIPPED INTO THE DINER UNSEEN! SIT IN A BOOTH OR LAY LOW TO LOSE ${getPoliceAgencyName(this.city.cityId)}...`,
          tone: 'success',
        });
      } else {
        dinerHiddenFromPolice = false;
        wanted.inPoliceSight = true;
        events.push({
          type: 'toast',
          text: `${getPoliceAgencyName(this.city.cityId)} SAW YOU ENTER THE DINER — THEY'RE WAITING OUTSIDE!`,
          tone: 'alert',
        });
      }
    }

    this.clearIndoorEntities();
    player.vehicleId = null;
    player.x = I.entrySpawn.x;
    player.y = I.entrySpawn.y;
    player.z = 0;
    player.vx = 0;
    player.vy = 0;
    player.angle = I.entrySpawn.angle;
    player.isSwimming = false;
    player.jacking = null;

    this.state.interior = kind;
    this.state.nearbyPoi = null;
    this.state.nearbyVehicleId = null;
    this.state.activeInteriorShop = {
      kind,
      shopId,
      name,
      primaryColor,
      accentColor,
      exitX: poi.x,
      exitY: poi.y,
      exitAngle: poi.exitAngle ?? Math.PI / 2,
      dinerHiddenFromPolice,
      dinerHideTimer,
      dinerSeated: false,
      debsSeated: false,
      debsWaiterState: 'idle',
      lectureProps: kind === 'lecture_hall' ? createLectureHallProps() : undefined,
    };
    if (kind === 'lecture_hall') {
      player.z = lectureFloorHeightAt(player.x, player.y);
    }

    // Staff the counter clerk/server unless recently knocked out or already robbed this shift
    if (kind === 'gun_shop') {
      this.state.npcs.push({
        id: `clerk_gun_shop`,
        role: 'cashier',
        stationId: 'gun_shop_clerk',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: GUN_SHOP_INTERIOR.clerkSpot.x,
        y: GUN_SHOP_INTERIOR.clerkSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: GUN_SHOP_INTERIOR.clerkSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#1e293b',
        accentColor: '#ef4444',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });
    } else if (kind === 'diner') {
      this.state.npcs.push({
        id: `clerk_diner_staff`,
        role: 'cashier',
        stationId: 'diner_staff',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: DINER_INTERIOR.staffSpot.x,
        y: DINER_INTERIOR.staffSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: DINER_INTERIOR.staffSpot.angle,
        health: 60,
        maxHealth: 60,
        color: '#14b8a6',
        accentColor: '#f8fafc',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });
      this.seedDinerPatrons();
    } else if (kind === 'boutique') {
      this.state.npcs.push({
        id: 'clerk_boutique_stylist',
        role: 'cashier',
        stationId: 'boutique_stylist',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: BOUTIQUE_INTERIOR.clerkSpot.x,
        y: BOUTIQUE_INTERIOR.clerkSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: BOUTIQUE_INTERIOR.clerkSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#c084fc',
        accentColor: '#f472b6',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });
      this.seedBoutiqueShoppers();
    } else if (kind === 'arcade') {
      this.state.npcs.push({
        id: 'clerk_arcade_attendant',
        role: 'cashier',
        stationId: 'arcade_attendant',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: ARCADE_INTERIOR.clerkSpot.x,
        y: ARCADE_INTERIOR.clerkSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: ARCADE_INTERIOR.clerkSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#ff3ea5',
        accentColor: '#00f0ff',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });

      const patrons: Array<{
        x: number;
        y: number;
        angle: number;
        color: string;
        accent: string;
        behavior: NonNullable<NpcEntity['indoorBehavior']>;
      }> = [
        // Pair 1: Side-by-side bowlers on the 3D Maple Skee-Ball alleys (East wall)
        { x: -2308, y: 5995, angle: 0, color: '#2563eb', accent: '#facc15', behavior: 'skeeball_player' },
        { x: -2308, y: 6035, angle: 0, color: '#db2777', accent: '#38bdf8', behavior: 'skeeball_player' },
        // Pair 2: Competitive Neon Air Hockey match (North-West corner)
        { x: -2492, y: 5918, angle: 0, color: '#0ea5e9', accent: '#fde047', behavior: 'airhockey_player' },
        { x: -2410, y: 5918, angle: Math.PI, color: '#f97316', accent: '#f8fafc', behavior: 'airhockey_player' },
        // Trio: Social group cheering high scores at the West CRT bank
        { x: -2485, y: 5962, angle: Math.PI, color: '#7c3aed', accent: '#34d399', behavior: 'arcade_watcher' },
        { x: -2471, y: 5977, angle: Math.PI * 0.85, color: '#ec4899', accent: '#fde047', behavior: 'arcade_watcher' },
        { x: -2472, y: 5948, angle: -Math.PI * 0.82, color: '#10b981', accent: '#38bdf8', behavior: 'arcade_watcher' },
        // Duo: Strolling patrons checking out aisles & socializing
        { x: -2376, y: 6048, angle: -Math.PI / 2, color: '#dc2626', accent: '#00f0ff', behavior: 'arcade_roamer' },
        { x: -2342, y: 6028, angle: Math.PI, color: '#eab308', accent: '#f43f5e', behavior: 'arcade_roamer' },
      ];
      patrons.forEach((pt, idx) => {
        this.state.npcs.push({
          id: `arcade_patron_${idx + 1}`,
          role: 'civilian',
          isIndoor: true,
          x: pt.x,
          y: pt.y,
          z: 0,
          vx: 0,
          vy: 0,
          angle: pt.angle,
          health: 9999,
          maxHealth: 9999,
          color: pt.color,
          accentColor: pt.accent,
          state: 'wander',
          stateTimer: (idx * 0.7) % 3,
          fireCooldown: 0,
          walkPhase: idx * 1.1,
          indoorBehavior: pt.behavior,
          indoorBaseX: pt.x,
          indoorBaseY: pt.y,
          indoorPauseTimer: 0.4 + (idx % 3) * 0.6,
        });
      });
    } else if (kind === 'bullseye_market') {
      // Northwoods Roast Café Barista behind the Starbucks-style counter
      this.state.npcs.push({
        id: 'clerk_bullseye_barista',
        role: 'cashier',
        stationId: 'bullseye_barista',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: BULLSEYE_INTERIOR.cafeBaristaSpot.x,
        y: BULLSEYE_INTERIOR.cafeBaristaSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: BULLSEYE_INTERIOR.cafeBaristaSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#065f46',
        accentColor: '#f8fafc',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });

      // 8 shopper moms with toddlers in strollers milling smoothly up & down the 12 aisles!
      const momColors: Array<[string, string]> = [
        ['#ec4899', '#fef3c7'],
        ['#0284c7', '#e0f2fe'],
        ['#7c3aed', '#fae8ff'],
        ['#059669', '#fef08a'],
        ['#e11d48', '#ffe4e6'],
        ['#0d9488', '#f8fafc'],
        ['#d97706', '#fef3c7'],
        ['#4f46e5', '#f1f5f9'],
      ];
      for (let mi = 0; mi < 8; mi++) {
        const aisleIdx = (mi * 2) % BULLSEYE_INTERIOR.aisleXs.length;
        const mx = BULLSEYE_INTERIOR.aisleXs[aisleIdx];
        const my = 6055 + ((mi * 47) % 210);
        const dirY = mi % 2 === 0 ? 1 : -1;
        const [col, acc] = momColors[mi % momColors.length];
        this.state.npcs.push({
          id: `bullseye_mom_${mi + 1}`,
          role: 'civilian',
          isIndoor: true,
          hasStroller: true,
          x: mx,
          y: my,
          z: 0,
          vx: 0,
          vy: 0,
          angle: dirY > 0 ? Math.PI / 2 : -Math.PI / 2,
          health: 9999,
          maxHealth: 9999,
          color: col,
          accentColor: acc,
          state: 'wander',
          stateTimer: mi * 0.8,
          fireCooldown: 0,
          walkPhase: mi * 1.3,
          indoorBehavior: 'bullseye_stroller',
          indoorBaseX: mx,
          indoorBaseY: my,
          indoorTargetX: mx,
          indoorTargetY: dirY > 0 ? 6300 : 6012,
          indoorPauseTimer: (mi % 3) * 0.45,
        });
      }
    } else if (kind === 'debs_tavern') {
      // Tavern Bartender behind the separate NW bar counter
      this.state.npcs.push({
        id: 'clerk_debs_bartender',
        role: 'cashier',
        stationId: 'debs_bartender',
        isIndoor: true,
        witnessX: poi.x,
        witnessY: poi.y,
        x: DEBS_TAVERN_INTERIOR.bartenderSpot.x,
        y: DEBS_TAVERN_INTERIOR.bartenderSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: DEBS_TAVERN_INTERIOR.bartenderSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#1e293b',
        accentColor: '#fbbf24',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
      });

      // Server Luke — blue buttondown flamingo shirt + thick black mustache; stays at waiter station until seated
      this.state.npcs.push({
        id: 'debs_waiter_luke',
        role: 'civilian',
        isIndoor: true,
        isDebsWaiter: true,
        indoorBehavior: 'debs_waiter',
        x: DEBS_TAVERN_INTERIOR.waiterHomeSpot.x,
        y: DEBS_TAVERN_INTERIOR.waiterHomeSpot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: DEBS_TAVERN_INTERIOR.waiterHomeSpot.angle,
        health: 9999,
        maxHealth: 9999,
        color: '#2563eb',
        accentColor: '#f472b6',
        state: 'wander',
        stateTimer: 99,
        fireCooldown: 0,
        walkPhase: 0,
        indoorBaseX: DEBS_TAVERN_INTERIOR.waiterHomeSpot.x,
        indoorBaseY: DEBS_TAVERN_INTERIOR.waiterHomeSpot.y,
      });

      // Lively compact tavern regulars with gallon pitchers across barstools, back-to-back booths, high-tops & pool table
      const tavernPatrons: Array<{
        x: number;
        y: number;
        angle: number;
        behavior: 'debs_bar' | 'debs_seated' | 'debs_pool';
        hasPitcher: boolean;
        color: string;
        accent: string;
      }> = [
        // 4 regulars shoulder-to-shoulder on barstools at the cozy NW bar
        { x: -2524, y: 7353, angle: -Math.PI / 2, behavior: 'debs_bar', hasPitcher: true, color: '#14532d', accent: '#facc15' },
        { x: -2500, y: 7353, angle: -Math.PI / 2, behavior: 'debs_bar', hasPitcher: true, color: '#7c2d12', accent: '#fde68a' },
        { x: -2452, y: 7353, angle: -Math.PI / 2, behavior: 'debs_bar', hasPitcher: true, color: '#1e3a8a', accent: '#cbd5e1' },
        { x: -2404, y: 7353, angle: -Math.PI / 2, behavior: 'debs_bar', hasPitcher: true, color: '#6e262b', accent: '#f8fafc' },
        // 5 regulars tucked into the back-to-back West & East booths (player side stays open in every booth!)
        { x: -2524, y: 7418.5, angle: -Math.PI / 2, behavior: 'debs_seated', hasPitcher: true, color: '#334155', accent: '#f59e0b' },
        { x: -2524, y: 7435.5, angle: Math.PI / 2, behavior: 'debs_seated', hasPitcher: true, color: '#3f6212', accent: '#fef08a' },
        { x: -2524, y: 7502.5, angle: -Math.PI / 2, behavior: 'debs_seated', hasPitcher: true, color: '#7f1d1d', accent: '#fbbf24' },
        { x: -2276, y: 7418.5, angle: -Math.PI / 2, behavior: 'debs_seated', hasPitcher: true, color: '#0369a1', accent: '#e0f2fe' },
        { x: -2276, y: 7435.5, angle: Math.PI / 2, behavior: 'debs_seated', hasPitcher: true, color: '#4c1d95', accent: '#fde047' },
        // 3 regulars at the central pub high-tops
        { x: -2458, y: 7416, angle: 0, behavior: 'debs_seated', hasPitcher: true, color: '#065f46', accent: '#fde68a' },
        { x: -2458, y: 7464, angle: 0, behavior: 'debs_seated', hasPitcher: true, color: '#9a3412', accent: '#fed7aa' },
        { x: -2342, y: 7464, angle: Math.PI, behavior: 'debs_seated', hasPitcher: true, color: '#1e40af', accent: '#bfdbfe' },
        // 2 buddies shooting pool in the NE corner alcove
        { x: -2292, y: 7282, angle: Math.PI / 2, behavior: 'debs_pool', hasPitcher: false, color: '#166534', accent: '#facc15' },
        { x: -2292, y: 7342, angle: -Math.PI / 2, behavior: 'debs_pool', hasPitcher: true, color: '#1e293b', accent: '#fb923c' },
      ];
      tavernPatrons.forEach((p, idx) => {
        this.state.npcs.push({
          id: `debs_patron_${idx + 1}`,
          role: 'civilian',
          isIndoor: true,
          hasPitcher: p.hasPitcher,
          x: p.x,
          y: p.y,
          z: 0,
          vx: 0,
          vy: 0,
          angle: p.angle,
          health: 9999,
          maxHealth: 9999,
          color: p.color,
          accentColor: p.accent,
          state: 'wander',
          stateTimer: idx * 0.9,
          fireCooldown: 0,
          walkPhase: idx * 1.4,
          indoorBehavior: p.behavior,
          indoorBaseX: p.x,
          indoorBaseY: p.y,
        });
      });
    } else {
      const robMap =
        kind === 'gas_station' ? this.state.gasStationRobCooldowns : this.state.cornerStoreRobCooldowns;
      const clerkSpot =
        kind === 'gas_station' ? GAS_STATION_INTERIOR.cashierSpot : CORNER_STORE_INTERIOR.clerkSpot;
      if ((this.state.eliminatedShopClerks[shopId] ?? 0) <= 0 && (robMap[shopId] ?? 0) <= 0) {
        this.state.npcs.push({
          id: `clerk_${shopId}`,
          role: 'cashier',
          stationId: shopId,
          isIndoor: true,
          witnessX: poi.x,
          witnessY: poi.y,
          x: clerkSpot.x,
          y: clerkSpot.y,
          z: 0,
          vx: 0,
          vy: 0,
          angle: clerkSpot.angle,
          health: 45,
          maxHealth: 45,
          color: primaryColor,
          accentColor,
          state: 'wander',
          stateTimer: 99,
          fireCooldown: 0,
          walkPhase: 0,
        });
      }
      if (kind === 'corner_store') {
        this.seedBodegaShoppers();
      }
    }

    this.state.interiorTransition = {
      label: name,
      elapsed: 0,
      duration: 0.65,
    };
    events.push({ type: 'interior_transition', label: name });
  }

  private exitShopInterior(events: WorldEvent[]): void {
    const shop = this.state.activeInteriorShop;
    const { player } = this.state;
    this.clearIndoorEntities();

    player.x = shop?.exitX ?? 3706;
    player.y = shop?.exitY ?? 3089;
    player.z = 0;
    player.vx = 0;
    player.vy = 0;
    player.angle = shop?.exitAngle ?? Math.PI / 2;

    this.state.interior = 'none';
    this.state.activeInteriorShop = null;
    this.state.interiorPrompt = null;
    this.state.weatherRainBlend = this.isStormWeather() ? 1 : 0;
    this.state.currentDistrict = this.city.getDistrictAt(player.x, player.y);
    const distName = DISTRICT_META[this.state.currentDistrict].name;
    this.state.interiorTransition = {
      label: distName,
      elapsed: 0,
      duration: 0.55,
    };
    events.push({ type: 'interior_transition', label: distName });
  }

  private handleIndoorFoodPurchase(
    itemLabel: string,
    cost: number,
    energyGain: number,
    healthGain: number,
    events: WorldEvent[],
  ): void {
    const { player } = this.state;
    if (player.energy >= player.maxEnergy && player.health >= player.maxHealth) {
      events.push({
        type: 'toast',
        text: `${player.name.toUpperCase()} IS ALREADY FULL ENERGY & HEALTH!`,
        tone: 'neon',
      });
      return;
    }
    if (player.cash < cost) {
      events.push({
        type: 'toast',
        text: `NEED $${cost} FOR ${itemLabel}`,
        tone: 'alert',
      });
      return;
    }
    player.cash -= cost;
    player.energy = Math.min(player.maxEnergy, player.energy + energyGain);
    player.stamina = player.energy;
    player.health = Math.min(player.maxHealth, player.health + healthGain);
    events.push({ type: 'pickup', kind: 'health', amount: healthGain, x: player.x, y: player.y });
    events.push({
      type: 'food_eaten',
      icon: getFoodEmoji(itemLabel),
      label: itemLabel,
      cost,
      healthGain,
      energyGain,
      x: player.x,
      y: player.y,
    });
    events.push({
      type: 'toast',
      text: `${itemLabel} (-$${cost}) — +${energyGain} ENERGY & +${healthGain} HP!`,
      tone: 'success',
    });
  }

  private orderDinerMeal(
    itemLabel: string,
    cost: number,
    energyGain: number,
    healthGain: number,
  ): { ok: boolean; message: string } {
    const { player } = this.state;
    if (player.energy >= player.maxEnergy && player.health >= player.maxHealth) {
      return { ok: false, message: `${player.name} is already full energy and health.` };
    }
    if (player.cash < cost) {
      return { ok: false, message: `Need $${cost} for ${itemLabel}.` };
    }
    player.cash -= cost;
    player.energy = Math.min(player.maxEnergy, player.energy + energyGain);
    player.stamina = player.energy;
    player.health = Math.min(player.maxHealth, player.health + healthGain);
    this.pendingUiEvents.push({
      type: 'food_eaten',
      icon: getFoodEmoji(itemLabel),
      label: itemLabel,
      cost,
      healthGain,
      energyGain,
      x: player.x,
      y: player.y,
    });
    return {
      ok: true,
      message: `Enjoyed ${itemLabel} (-$${cost}) — +${energyGain} Energy & +${healthGain} HP!`,
    };
  }

  startArcadeMinigame(cost = 1): { ok: boolean; message: string; freeOwnerPlay: boolean } {
    const { player } = this.state;
    const ownsArcade = this.state.ownedProperties.includes('ocean_arcade');
    const actualCost = ownsArcade ? 0 : cost;
    if (player.cash < actualCost) {
      return {
        ok: false,
        freeOwnerPlay: false,
        message: `Need $${actualCost} to insert a coin and play!`,
      };
    }
    player.cash -= actualCost;
    return {
      ok: true,
      freeOwnerPlay: ownsArcade,
      message: ownsArcade ? 'Owner VIP — Free Credit Inserted!' : `Inserted $${actualCost} — Good luck!`,
    };
  }

  completeArcadeMinigame(result: {
    gameTitle: string;
    won: boolean;
    prizeCash: number;
    repGain: number;
    energyGain: number;
  }): { ok: boolean; message: string } {
    const { player } = this.state;
    player.energy = Math.min(player.maxEnergy, player.energy + result.energyGain);
    player.stamina = player.energy;

    if (result.won && result.prizeCash > 0) {
      player.cash += result.prizeCash;
      this.state.stats.totalCashEarned += result.prizeCash;
      this.pendingUiEvents.push({
        type: 'pickup',
        kind: 'cash',
        amount: result.prizeCash,
        x: player.x,
        y: player.y,
      });
      this.awardStreetRep(result.repGain, this.pendingUiEvents);
      this.pendingUiEvents.push({
        type: 'toast',
        text: `🕹 ${result.gameTitle.toUpperCase()} WINNER! +$${result.prizeCash} • +${result.repGain} REP`,
        tone: 'gold',
      });
      return {
        ok: true,
        message: `YOU WON ${result.gameTitle}! Prize: +$${result.prizeCash} cash & +${result.repGain} Street Rep!`,
      };
    }

    const consRep = Math.max(5, Math.floor(result.repGain * 0.25));
    this.awardStreetRep(consRep, this.pendingUiEvents);
    return {
      ok: true,
      message: `${result.gameTitle} Over — Almost had it! (+${consRep} Street Rep for playing)`,
    };
  }

  private playArcadeMachine(
    title: string,
    cost: number,
    energyGain: number,
    repGain: number,
    maxPrize: number,
  ): { ok: boolean; message: string } {
    const { player } = this.state;
    const ownsArcade = this.state.ownedProperties.includes('ocean_arcade');
    const actualCost = ownsArcade ? 0 : cost;
    if (player.cash < actualCost) {
      return { ok: false, message: `Need $${actualCost} in tokens to play ${title}.` };
    }
    player.cash -= actualCost;
    player.energy = Math.min(player.maxEnergy, player.energy + energyGain);
    player.stamina = player.energy;

    const wonPrize = Math.random() < 0.72;
    const prizeCash = wonPrize ? Math.max(actualCost + 5, Math.round(maxPrize * (0.55 + Math.random() * 0.45))) : 0;
    if (prizeCash > 0) {
      player.cash += prizeCash;
      this.state.stats.totalCashEarned += prizeCash;
      this.pendingUiEvents.push({
        type: 'pickup',
        kind: 'cash',
        amount: prizeCash,
        x: player.x,
        y: player.y,
      });
    }
    this.awardStreetRep(repGain, this.pendingUiEvents);

    const costTag = actualCost === 0 ? 'FREE OWNER PLAY' : `-$${actualCost}`;
    const prizeTag = prizeCash > 0 ? ` • Won +$${prizeCash} ticket cash!` : ' • Missed high score.';
    return {
      ok: true,
      message: `Played ${title} (${costTag}): +${repGain} Street Rep, +${energyGain} Energy${prizeTag}`,
    };
  }

  private stepShopInterior(dt: number, input: InputState, events: WorldEvent[]): void {
    const shop = this.state.activeInteriorShop;
    if (!shop) {
      this.exitShopInterior(events);
      return;
    }

    const I =
      shop.kind === 'gas_station'
        ? GAS_STATION_INTERIOR
        : shop.kind === 'corner_store'
          ? CORNER_STORE_INTERIOR
          : shop.kind === 'diner'
            ? DINER_INTERIOR
            : shop.kind === 'boutique'
              ? BOUTIQUE_INTERIOR
              : shop.kind === 'arcade'
                ? ARCADE_INTERIOR
                : shop.kind === 'bullseye_market'
                  ? BULLSEYE_INTERIOR
                  : shop.kind === 'debs_tavern'
                    ? DEBS_TAVERN_INTERIOR
                    : shop.kind === 'lecture_hall'
                      ? LECTURE_HALL_INTERIOR
                      : GUN_SHOP_INTERIOR;

    const { player, npcs, vehicles, projectiles, pickups, wanted, stats } = this.state;
    stats.playTimeSec += dt;
    const deltaHours = dt * GAME_HOURS_PER_REAL_SECOND;
    this.advanceTimeOfDay(deltaHours);
    this.advanceWeatherClock(deltaHours, dt);
    player.intimidateTimer = Math.max(0, player.intimidateTimer - dt);
    this.handleWeaponSelectionInput(input);

    // Laying low unseen inside a Diner clears Wanted stars (1.5x faster while seated in a booth!)
    if (shop.kind === 'diner' && shop.dinerHiddenFromPolice && wanted.stars > 0) {
      wanted.inPoliceSight = false;
      const mult = shop.dinerSeated ? 1.5 : 1.0;
      shop.dinerHideTimer = Math.max(0, (shop.dinerHideTimer ?? 0) - dt * mult);
      if (shop.dinerHideTimer <= 0) {
        this.wantedSystem.clearWanted(
          wanted,
          vehicles,
          npcs,
          events,
          this.state.spikeStrips,
          this.state.chopper,
        );
        this.state.chopper = null;
        events.push({
          type: 'toast',
          text: `COAST IS CLEAR — ${getPoliceAgencyName(this.city.cityId)} DROVE RIGHT PAST THE DINER!`,
          tone: 'success',
        });
      }
    }

    const len = Math.hypot(input.moveX, input.moveY);
    if (shop.kind === 'diner' && shop.dinerSeated) {
      if (len > 0.15) {
        shop.dinerSeated = false;
        if (shop.dinerStandPos) {
          player.x = shop.dinerStandPos.x;
          player.y = shop.dinerStandPos.y;
        }
      } else if (shop.dinerSeatPos) {
        player.x = shop.dinerSeatPos.x;
        player.y = shop.dinerSeatPos.y;
        player.angle = shop.dinerSeatPos.angle;
        player.vx = 0;
        player.vy = 0;
      }
    } else if (shop.kind === 'debs_tavern' && shop.debsSeated) {
      if (len > 0.15) {
        shop.debsSeated = false;
        shop.debsSeatKind = undefined;
        shop.debsWaiterState = 'idle';
        shop.debsWaiterPos = undefined;
        if (shop.debsStandPos) {
          player.x = shop.debsStandPos.x;
          player.y = shop.debsStandPos.y;
        }
      } else if (shop.debsSeatPos) {
        player.x = shop.debsSeatPos.x;
        player.y = shop.debsSeatPos.y;
        player.angle = shop.debsSeatPos.angle;
        player.vx = 0;
        player.vy = 0;
      }
    } else if (len > 0.08) {
      const speed = input.boost ? 145 : 108;
      const nx = input.moveX / len;
      const ny = input.moveY / len;
      player.vx = nx * speed;
      player.vy = ny * speed;
      player.angle = Math.atan2(ny, nx);

      const rawX = clamp(player.x + player.vx * dt, I.minX + 14, I.maxX - 14);
      const rawY = clamp(player.y + player.vy * dt, I.minY + 14, I.maxY - 12);
      const pushed = this.resolveCircleVsObstacles(rawX, rawY, 11, I.obstacles);
      player.x = clamp(pushed.x, I.minX + 14, I.maxX - 14);
      player.y = clamp(pushed.y, I.minY + 14, I.maxY - 12);
      player.stepPhase += speed * dt * 0.085;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    if (shop.kind === 'lecture_hall') {
      // Step up and down the aisle stairs between the stage, the seating tiers and the landing
      const floorZ = lectureFloorHeightAt(player.x, player.y);
      player.z += (floorZ - player.z) * (1 - Math.exp(-18 * dt));
      if (Math.abs(floorZ - player.z) < 0.05) player.z = floorZ;
    }

    if (
      (input.isAiming || input.fire) &&
      !(shop.kind === 'diner' && shop.dinerSeated) &&
      !(shop.kind === 'debs_tavern' && shop.debsSeated)
    ) {
      player.angle = Math.atan2(input.aimWorldY - player.y, input.aimWorldX - player.x);
    }

    const hadCashier = npcs.some(
      (n) => n.isIndoor && n.role === 'cashier' && n.stationId === shop.shopId && n.health > 0,
    );
    if (input.fire) {
      if (
        shop.kind === 'gun_shop' ||
        shop.kind === 'boutique' ||
        shop.kind === 'arcade' ||
        shop.kind === 'debs_tavern' ||
        shop.kind === 'lecture_hall'
      ) {
        if (shop.kind === 'lecture_hall' && WEAPON_SPECS[player.activeWeapon]?.isMelee) {
          // Fists and the baton shove furniture around instead (handled with the props below)
        } else if (player.fireCooldown <= 0) {
          player.fireCooldown = 0.45;
          events.push({
            type: 'toast',
            text: `KEEP IT COOL — NO WEAPONS DISCHARGE INSIDE ${shop.name}`,
            tone: 'alert',
          });
        }
      } else {
        const aimAngle = Math.atan2(input.aimWorldY - player.y, input.aimWorldX - player.x);
        const fired = this.combat.tryPlayerFire(
          player,
          aimAngle,
          npcs,
          vehicles,
          projectiles,
          wanted,
          stats,
          this.traffic,
          this.wantedSystem,
          events,
          this.city,
          { x: shop.exitX, y: shop.exitY },
        );
        if (fired && shop.kind === 'diner') {
          shop.dinerHiddenFromPolice = false;
          shop.dinerHideTimer = 0;
          for (const n of npcs) {
            if (n.isIndoor && n.health > 0) {
              n.panicking = true;
              n.state = 'flee';
              n.stateTimer = 10;
            }
          }
          if (!shop.dinerAlarmTriggered) {
            shop.dinerAlarmTriggered = true;
            const targetMinStars = Math.min(5, Math.max(3, wanted.stars + 1));
            this.wantedSystem.addHeat(wanted, 70, shop.exitX, shop.exitY, stats, events, targetMinStars);
            events.push({
              type: 'toast',
              text: `DINER PANIC ALARM! WEAPONS INSIDE TRIGGERED ${wanted.stars}★ ESCALATED ${getPoliceAgencyName(this.city.cityId)} RESPONSE!`,
              tone: 'alert',
            });
          } else {
            this.wantedSystem.addHeat(wanted, 18, shop.exitX, shop.exitY, stats, events, 3);
          }
        }
      }
    }

    this.combat.stepIndoorProjectiles(
      player,
      npcs,
      vehicles,
      projectiles,
      pickups,
      wanted,
      stats,
      this.city,
      this.wantedSystem,
      dt,
      events,
      I,
      { x: shop.exitX, y: shop.exitY },
    );

    if (
      hadCashier &&
      !npcs.some(
        (n) => n.isIndoor && n.role === 'cashier' && n.stationId === shop.shopId && n.health > 0,
      )
    ) {
      this.state.eliminatedShopClerks[shop.shopId] = 180;
    }

    // Keep any panicking indoor cashier inside room bounds rather than clipping walls
    for (const npc of npcs) {
      if (!npc.isIndoor || !npc.panicking) continue;
      const awayA = Math.atan2(npc.y - player.y, npc.x - player.x);
      npc.angle = awayA;
      npc.vx = Math.cos(awayA) * 58;
      npc.vy = Math.sin(awayA) * 58;
      const rawNx = clamp(npc.x + npc.vx * dt, I.minX + 14, I.maxX - 14);
      const rawNy = clamp(npc.y + npc.vy * dt, I.minY + 14, I.maxY - 14);
      const safeNpc = this.resolveCircleVsObstacles(rawNx, rawNy, 10, I.obstacles);
      npc.x = clamp(safeNpc.x, I.minX + 14, I.maxX - 14);
      npc.y = clamp(safeNpc.y, I.minY + 14, I.maxY - 14);
      npc.walkPhase += dt * 7;
    }

    if (shop.kind === 'diner' || shop.kind === 'corner_store') {
      this.stepShopPatrons(dt, npcs, I);
    }

    const nearExit = dist(player.x, player.y, I.exitDoor.x, I.exitDoor.y) < 42;

    if (shop.kind === 'gas_station') {
      const gsI = GAS_STATION_INTERIOR;
      const nearReg = dist(player.x, player.y, gsI.registerSpot.x, gsI.registerSpot.y) < 44;
      const nearHotDog = dist(player.x, player.y, gsI.hotDogSpot.x, gsI.hotDogSpot.y) < 48;
      const cd = this.state.gasStationRobCooldowns[shop.shopId] ?? 0;

      if (nearReg) {
        this.state.interiorPrompt =
          cd > 0
            ? `REGISTER EMPTY — RESTOCKING (${Math.ceil(cd)}s)`
            : '[E] Rob Cash Register (??? Cash)';
      } else if (nearHotDog) {
        this.state.interiorPrompt = '[E] Buy Roller Hot Dog ($8 • +18 Energy, +8 HP)';
      } else if (nearExit) {
        this.state.interiorPrompt = `[E] Exit ${shop.name} to Street`;
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearReg) {
          this.handleShopRobbery(
            shop,
            gsI.registerSpot.x,
            gsI.registerSpot.y,
            50,
            327,
            this.state.gasStationRobCooldowns,
            events,
          );
        } else if (nearHotDog) {
          this.handleIndoorFoodPurchase('ROLLER HOT DOG', 8, 18, 8, events);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'corner_store') {
      const csI = CORNER_STORE_INTERIOR;
      const nearReg = dist(player.x, player.y, csI.registerSpot.x, csI.registerSpot.y) < 44;
      const nearDeli = dist(player.x, player.y, csI.deliSpot.x, csI.deliSpot.y) < 50;
      const cd = this.state.cornerStoreRobCooldowns[shop.shopId] ?? 0;

      if (nearReg) {
        this.state.interiorPrompt =
          cd > 0
            ? `REGISTER EMPTY — RESTOCKING (${Math.ceil(cd)}s)`
            : '[E] Rob Cash Register (??? Cash)';
      } else if (nearDeli) {
        this.state.interiorPrompt = '[E] Buy Fresh Deli Sandwich ($12 • +28 Energy, +16 HP)';
      } else if (nearExit) {
        this.state.interiorPrompt = `[E] Exit ${shop.name} to Street`;
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearReg) {
          this.handleShopRobbery(
            shop,
            csI.registerSpot.x,
            csI.registerSpot.y,
            25,
            135,
            this.state.cornerStoreRobCooldowns,
            events,
          );
        } else if (nearDeli) {
          this.handleIndoorFoodPurchase('FRESH DELI SANDWICH', 12, 28, 16, events);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'diner') {
      const dI = DINER_INTERIOR;
      const dinerPoi = this.city.pois.find(
        (p) => p.kind === 'diner_door' && p.stationId === shop.shopId,
      ) ?? this.city.pois.find((p) => p.kind === 'diner_door');

      if (shop.dinerSeated) {
        if (shop.dinerHiddenFromPolice && wanted.stars > 0) {
          this.state.interiorPrompt = `[E] Order Food • Laying Low (${Math.ceil(shop.dinerHideTimer ?? 0)}s) • [Arrows] Stand Up`;
        } else {
          this.state.interiorPrompt = '[E] Order from Diner Menu • [Arrow Keys] Stand Up';
        }
        if (input.interactPressed && dinerPoi) {
          this.callbacks.onOpenPoiModal?.(dinerPoi);
        }
        return;
      }

      const nearBooth = dI.boothSpots.find(
        (b) => dist(player.x, player.y, b.trigger.x, b.trigger.y) < 42,
      );
      const nearCounter = dist(player.x, player.y, dI.counterSpot.x, dI.counterSpot.y) < 50;

      if (nearBooth) {
        this.state.interiorPrompt = '[E] Sit in Booth & Order Food';
      } else if (nearCounter) {
        this.state.interiorPrompt = '[E] Order Food at the Counter';
      } else if (nearExit) {
        const warn = wanted.stars > 0 && !shop.dinerHiddenFromPolice ? ' (⚠ COPS OUTSIDE!)' : '';
        this.state.interiorPrompt = `[E] Exit ${shop.name} to Street${warn}`;
      } else if (shop.dinerHiddenFromPolice && wanted.stars > 0) {
        this.state.interiorPrompt = `LAYING LOW FROM ${getPoliceAgencyName(this.city.cityId)} — CLEARING IN ${Math.ceil(shop.dinerHideTimer ?? 0)}s (SIT IN A BOOTH FOR 1.5× FASTER)`;
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearBooth) {
          shop.dinerSeated = true;
          shop.dinerSeatPos = nearBooth.seatPos;
          shop.dinerStandPos = nearBooth.standPos;
          player.x = nearBooth.seatPos.x;
          player.y = nearBooth.seatPos.y;
          player.angle = nearBooth.seatPos.angle;
          player.vx = 0;
          player.vy = 0;
          if (dinerPoi) this.callbacks.onOpenPoiModal?.(dinerPoi);
        } else if (nearCounter) {
          if (dinerPoi) this.callbacks.onOpenPoiModal?.(dinerPoi);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'boutique') {
      const bI = BOUTIQUE_INTERIOR;
      this.stepBoutiqueShoppers(dt, npcs, bI);
      const nearRack = dist(player.x, player.y, bI.rackSpot.x, bI.rackSpot.y) < 58;
      const nearMirror = dist(player.x, player.y, bI.mirrorSpot.x, bI.mirrorSpot.y) < 52;
      const boutiquePoi = this.city.pois.find((p) => p.kind === 'boutique_door');

      if (nearRack) {
        this.state.interiorPrompt = '[E] Browse Designer Outfits & Shades';
      } else if (nearMirror) {
        this.state.interiorPrompt = '[E] Open 3D Fitting Room & Styles';
      } else if (nearExit) {
        this.state.interiorPrompt = '[E] Exit Vice Threads Boutique to Street';
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if ((nearRack || nearMirror) && boutiquePoi) {
          this.callbacks.onOpenPoiModal?.(boutiquePoi);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'arcade') {
      const aI = ARCADE_INTERIOR;
      this.stepArcadePatrons(dt, npcs, aI);
      const nearCab = dist(player.x, player.y, aI.cabinetSpot.x, aI.cabinetSpot.y) < 64;
      const nearEast = dist(player.x, player.y, aI.eastSpot.x, aI.eastSpot.y) < 58;
      const nearPrize = dist(player.x, player.y, aI.prizeSpot.x, aI.prizeSpot.y) < 56;
      const arcadePoi = this.city.pois.find((p) => p.kind === 'arcade_door');

      if (nearCab || nearEast) {
        this.state.interiorPrompt = '[E] Play Arcade Mini-Games ($1 to Play • Win $5!)';
      } else if (nearPrize) {
        this.state.interiorPrompt = '[E] Token Counter, Slushies & Mini-Game Cabinet';
      } else if (nearExit) {
        this.state.interiorPrompt = '[E] Exit Boardwalk Neon Arcade to Street';
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if ((nearCab || nearEast || nearPrize) && arcadePoi) {
          this.callbacks.onOpenPoiModal?.(arcadePoi);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'bullseye_market') {
      const bI = BULLSEYE_INTERIOR;
      this.stepBullseyeShoppers(dt, npcs, bI);
      const nearCafe = dist(player.x, player.y, bI.cafeSpot.x, bI.cafeSpot.y) < 54;

      if (nearCafe) {
        this.state.interiorPrompt = '[E] Buy Iced Caramel Latte & Cake Pop ($9 • +30 Energy, +15 HP)';
      } else if (nearExit) {
        this.state.interiorPrompt = '[E] Exit BULLSEYE MARKET to Street';
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearCafe) {
          this.handleIndoorFoodPurchase('ICED LATTE & CAKE POP', 9, 30, 15, events);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'debs_tavern') {
      const tI = DEBS_TAVERN_INTERIOR;
      this.stepDebsTavernNpcs(dt, npcs, tI, shop, events);
      const debsPoi = this.city.pois.find((p) => p.kind === 'debs_door');

      if (shop.debsSeated) {
        if (shop.debsWaiterState === 'at_table') {
          this.state.interiorPrompt = '[E] Order Friday Fish Fry & Gallon Pitchers from Luke • [Arrow Keys] Stand Up';
          if (input.interactPressed && debsPoi) {
            this.callbacks.onOpenPoiModal?.(debsPoi);
          }
        } else {
          this.state.interiorPrompt = 'Waiting for Luke to come take your order... • [Arrow Keys] Stand Up';
          if (input.interactPressed) {
            events.push({
              type: 'toast',
              text: 'Hang tight — Luke is walking over to take your order!',
              tone: 'neon',
            });
          }
        }
        return;
      }

      let nearTable: (typeof tI.tableSpots)[number] | null = null;
      let bestDist = 30;
      for (const tSpot of tI.tableSpots) {
        const d = dist(player.x, player.y, tSpot.trigger.x, tSpot.trigger.y);
        if (d < bestDist) {
          bestDist = d;
          nearTable = tSpot;
        }
      }
      const nearBar = dist(player.x, player.y, tI.barOrderSpot.x, tI.barOrderSpot.y) < 40;

      if (nearTable) {
        this.state.interiorPrompt = `[E] Sit Down at ${nearTable.label} (Luke will take your order)`;
      } else if (nearBar) {
        this.state.interiorPrompt = '[E] Pour Gallon Pitcher ($10)';
      } else if (nearExit) {
        this.state.interiorPrompt = "[E] Exit DEB'S SPARE TIME to Street";
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearTable) {
          shop.debsSeated = true;
          shop.debsSeatKind = nearTable.seatKind;
          shop.debsSeatPos = nearTable.seatPos;
          shop.debsStandPos = nearTable.standPos;
          shop.debsWaiterPos = nearTable.waiterPos;
          shop.debsWaiterState = 'approaching';
          player.x = nearTable.seatPos.x;
          player.y = nearTable.seatPos.y;
          player.angle = nearTable.seatPos.angle;
          player.vx = 0;
          player.vy = 0;
          events.push({
            type: 'toast',
            text: 'You took a seat! Luke is heading over to take your order...',
            tone: 'gold',
          });
        } else if (nearBar) {
          this.handleIndoorFoodPurchase('GALLON PITCHER OF AMBER', 10, 45, 30, events);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    } else if (shop.kind === 'lecture_hall') {
      const shove = input.fire && player.fireCooldown <= 0 && Boolean(WEAPON_SPECS[player.activeWeapon]?.isMelee);
      if (shove) player.fireCooldown = 0.4;
      if (shop.lectureProps) stepLectureHallProps(shop.lectureProps, player, dt, shove, events);
      this.state.interiorPrompt = nearExit ? '[E] Exit to the Quad' : null;
      if (input.interactPressed && nearExit) {
        this.exitShopInterior(events);
      }
    } else {
      const gunI = GUN_SHOP_INTERIOR;
      const nearCounter = dist(player.x, player.y, gunI.counterSpot.x, gunI.counterSpot.y) < 58;

      if (nearCounter) {
        this.state.interiorPrompt = '[E] Browse Weapons, Ammo & Armor';
      } else if (nearExit) {
        this.state.interiorPrompt = `[E] Exit ${this.state.activeInteriorShop?.name ?? 'Gun & Tactical'}`;
      } else {
        this.state.interiorPrompt = null;
      }

      if (input.interactPressed) {
        if (nearCounter) {
          const armoryPoi = this.city.pois.find((p) => p.kind === 'armory');
          if (armoryPoi) this.callbacks.onOpenPoiModal?.(armoryPoi);
        } else if (nearExit) {
          this.exitShopInterior(events);
        }
      }
    }
  }

  private stepArcadePatrons(
    dt: number,
    npcs: NpcEntity[],
    I: typeof ARCADE_INTERIOR,
  ): void {
    const waypoints: Array<{ x: number; y: number }> = [
      { x: -2376, y: 6048 },
      { x: -2376, y: 5964 },
      { x: -2464, y: 5944 },
      { x: -2462, y: 6034 },
      { x: -2342, y: 5980 },
      { x: -2324, y: 6032 },
    ];

    for (const npc of npcs) {
      if (!npc.isIndoor || npc.role !== 'civilian' || !npc.indoorBehavior) continue;
      npc.stateTimer += dt;
      const baseX = npc.indoorBaseX ?? npc.x;
      const baseY = npc.indoorBaseY ?? npc.y;

      if (npc.indoorBehavior === 'skeeball_player') {
        npc.walkPhase += dt * 3.1;
        const cycle = (npc.stateTimer % 3.2) / 3.2;
        const windup = cycle < 0.35 ? -Math.sin((cycle / 0.35) * Math.PI) * 5 : 0;
        npc.x = baseX + windup;
        npc.y = baseY + Math.sin(npc.stateTimer * 1.4) * 2;
        npc.angle = Math.sin(npc.stateTimer * 0.9) * 0.12;
        npc.vx = windup !== 0 ? -6 : 0;
        npc.vy = 0;
      } else if (npc.indoorBehavior === 'airhockey_player') {
        npc.walkPhase += dt * 4.4;
        const prevY = npc.y;
        npc.x = baseX + Math.sin(npc.stateTimer * 2.4) * 2.5;
        npc.y = baseY + Math.sin(npc.walkPhase * 0.85) * 6.5;
        npc.vx = 0;
        npc.vy = (npc.y - prevY) / Math.max(dt, 0.001);
        npc.angle = (baseX < -2450 ? 0 : Math.PI) + Math.sin(npc.stateTimer * 3.2) * 0.18;
      } else if (npc.indoorBehavior === 'arcade_watcher') {
        npc.walkPhase += dt * 2.7;
        npc.x = baseX + Math.sin(npc.stateTimer * 1.3) * 1.8;
        npc.y = baseY + Math.cos(npc.stateTimer * 1.7) * 1.8;
        npc.vx = 0;
        npc.vy = 0;
        const baseAim = Math.atan2(5962 - baseY, -2498 - baseX);
        npc.angle = baseAim + Math.sin(npc.stateTimer * 1.6) * 0.24;
      } else if (npc.indoorBehavior === 'arcade_roamer') {
        if ((npc.indoorPauseTimer ?? 0) > 0) {
          npc.indoorPauseTimer = Math.max(0, (npc.indoorPauseTimer ?? 0) - dt);
          npc.vx = 0;
          npc.vy = 0;
          npc.angle += Math.sin(npc.stateTimer * 1.5) * dt * 0.4;
          if (npc.indoorPauseTimer === 0 || npc.indoorTargetX === undefined) {
            const pick = waypoints[Math.floor(Math.random() * waypoints.length)];
            npc.indoorTargetX = pick.x;
            npc.indoorTargetY = pick.y;
          }
          continue;
        }
        const tx = npc.indoorTargetX ?? waypoints[0].x;
        const ty = npc.indoorTargetY ?? waypoints[0].y;
        const dx = tx - npc.x;
        const dy = ty - npc.y;
        const d = Math.hypot(dx, dy);
        if (d < 8) {
          npc.vx = 0;
          npc.vy = 0;
          npc.indoorPauseTimer = 1.4 + Math.random() * 1.4;
          npc.indoorTargetX = undefined;
          npc.indoorTargetY = undefined;
          continue;
        }
        const spd = 28;
        npc.vx = (dx / d) * spd;
        npc.vy = (dy / d) * spd;
        npc.angle = Math.atan2(dy, dx);
        const rawX = clamp(npc.x + npc.vx * dt, I.minX + 16, I.maxX - 16);
        const rawY = clamp(npc.y + npc.vy * dt, I.minY + 16, I.maxY - 16);
        const pushed = this.resolveCircleVsObstacles(rawX, rawY, 9, I.obstacles);
        npc.x = clamp(pushed.x, I.minX + 16, I.maxX - 16);
        npc.y = clamp(pushed.y, I.minY + 16, I.maxY - 16);
        npc.walkPhase += spd * dt * 0.095;
      }
    }
  }

  /** Populates enterable Retro Diners with booth & counter patrons based on time of day (~20%–68% occupancy). */
  private seedDinerPatrons(): void {
    const h = ((this.state.timeOfDay % 24) + 24) % 24;
    const isMealRush =
      (h >= 7 && h < 10.5) || (h >= 11.5 && h < 14.5) || (h >= 17.5 && h < 22.5);
    const isGraveyard = h >= 1 && h < 7;
    const chance = isMealRush ? 0.68 : isGraveyard ? 0.2 : 0.45;
    if (Math.random() > chance) return;

    const palette: Array<[string, string]> = [
      ['#2563eb', '#facc15'],
      ['#db2777', '#38bdf8'],
      ['#059669', '#fde047'],
      ['#7c3aed', '#f472b6'],
      ['#ea580c', '#e2e8f0'],
    ];

    // Reserve at least booth #3 so the player always has a booth to sit in
    const maxBooths = isMealRush ? 3 : isGraveyard ? 1 : 2;
    const boothCount = 1 + Math.floor(Math.random() * maxBooths);
    const availableBooths = [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, boothCount);

    availableBooths.forEach((bIdx, idx) => {
      const spot = DINER_INTERIOR.boothSpots[bIdx].seatPos;
      const [col, acc] = palette[idx % palette.length];
      this.state.npcs.push({
        id: `diner_patron_${idx + 1}`,
        role: 'civilian',
        isIndoor: true,
        x: spot.x,
        y: spot.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: spot.angle,
        health: 50,
        maxHealth: 50,
        color: col,
        accentColor: acc,
        state: 'wander',
        stateTimer: idx * 0.9,
        fireCooldown: 0,
        walkPhase: idx * 1.4,
        indoorBehavior: 'diner_seated',
        indoorBaseX: spot.x,
        indoorBaseY: spot.y,
      });
    });

    if (isMealRush && Math.random() < 0.65) {
      this.state.npcs.push({
        id: 'diner_patron_counter',
        role: 'civilian',
        isIndoor: true,
        x: -2436,
        y: 2368,
        z: 0,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        health: 50,
        maxHealth: 50,
        color: '#0284c7',
        accentColor: '#fbbf24',
        state: 'wander',
        stateTimer: 0.4,
        fireCooldown: 0,
        walkPhase: 0,
        indoorBehavior: 'diner_counter',
        indoorBaseX: -2436,
        indoorBaseY: 2368,
      });
    }
  }

  /** Populates Corner Bodegas with occasional aisle shoppers based on time of day (~25% night, ~55% day). */
  private seedBodegaShoppers(): void {
    const h = ((this.state.timeOfDay % 24) + 24) % 24;
    const isDayEvening = h >= 8 && h < 22;
    const chance = isDayEvening ? 0.55 : 0.25;
    if (Math.random() > chance) return;

    const slots: Array<{ x: number; y: number; angle: number; col: string; acc: string }> = [
      { x: -2428, y: 38, angle: Math.PI, col: '#0ea5e9', acc: '#facc15' },
      { x: -2383, y: 24, angle: 0, col: '#ec4899', acc: '#f8fafc' },
      { x: -2344, y: 42, angle: -Math.PI / 2, col: '#10b981', acc: '#fde047' },
    ];
    const count = isDayEvening ? 1 + Math.floor(Math.random() * 2) : 1;
    for (let i = 0; i < count; i++) {
      const s = slots[i];
      this.state.npcs.push({
        id: `bodega_shopper_${i + 1}`,
        role: 'civilian',
        isIndoor: true,
        x: s.x,
        y: s.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: s.angle,
        health: 50,
        maxHealth: 50,
        color: s.col,
        accentColor: s.acc,
        state: 'wander',
        stateTimer: i * 1.2,
        fireCooldown: 0,
        walkPhase: i * 0.8,
        indoorBehavior: 'shop_browser',
        indoorBaseX: s.x,
        indoorBaseY: s.y,
        indoorPauseTimer: 0.6 + i * 0.7,
      });
    }
  }

  private stepShopPatrons(
    dt: number,
    npcs: NpcEntity[],
    I: { minX: number; maxX: number; minY: number; maxY: number; obstacles: InteriorObstacle[] },
  ): void {
    const shopWaypoints: Array<{ x: number; y: number }> = [
      { x: -2428, y: 42 },
      { x: -2428, y: -6 },
      { x: -2383, y: 42 },
      { x: -2383, y: -12 },
      { x: -2344, y: 44 },
      { x: -2422, y: -56 },
    ];

    for (const npc of npcs) {
      if (!npc.isIndoor || npc.role !== 'civilian' || npc.panicking || !npc.indoorBehavior) continue;
      npc.stateTimer += dt;

      if (npc.indoorBehavior === 'diner_seated' || npc.indoorBehavior === 'diner_counter') {
        npc.vx = 0;
        npc.vy = 0;
        npc.walkPhase += dt * 1.4;
        const baseA = npc.indoorBehavior === 'diner_seated' ? Math.PI / 2 : -Math.PI / 2;
        npc.angle = baseA + Math.sin(npc.stateTimer * 0.9) * 0.14;
      } else if (npc.indoorBehavior === 'shop_browser') {
        if ((npc.indoorPauseTimer ?? 0) > 0) {
          npc.indoorPauseTimer = Math.max(0, (npc.indoorPauseTimer ?? 0) - dt);
          npc.vx = 0;
          npc.vy = 0;
          if (npc.indoorPauseTimer === 0 || npc.indoorTargetX === undefined) {
            const pick = shopWaypoints[Math.floor(Math.random() * shopWaypoints.length)];
            npc.indoorTargetX = pick.x;
            npc.indoorTargetY = pick.y;
          }
          continue;
        }
        const tx = npc.indoorTargetX ?? shopWaypoints[0].x;
        const ty = npc.indoorTargetY ?? shopWaypoints[0].y;
        const dx = tx - npc.x;
        const dy = ty - npc.y;
        const d = Math.hypot(dx, dy);
        if (d < 7) {
          npc.vx = 0;
          npc.vy = 0;
          npc.indoorPauseTimer = 1.6 + Math.random() * 1.8;
          npc.indoorTargetX = undefined;
          npc.indoorTargetY = undefined;
          continue;
        }
        const spd = 24;
        npc.vx = (dx / d) * spd;
        npc.vy = (dy / d) * spd;
        npc.angle = Math.atan2(dy, dx);
        const rawX = clamp(npc.x + npc.vx * dt, I.minX + 14, I.maxX - 14);
        const rawY = clamp(npc.y + npc.vy * dt, I.minY + 14, I.maxY - 14);
        const pushed = this.resolveCircleVsObstacles(rawX, rawY, 9, I.obstacles);
        npc.x = clamp(pushed.x, I.minX + 14, I.maxX - 14);
        npc.y = clamp(pushed.y, I.minY + 14, I.maxY - 14);
        npc.walkPhase += spd * dt * 0.095;
      }
    }
  }

  /** Populates Vice Threads Boutique with chic Tier-3 fashion shoppers browsing racks, eyewear & fitting salon. */
  private seedBoutiqueShoppers(): void {
    const shoppers: Array<{ x: number; y: number; angle: number; col: string; acc: string }> = [
      { x: -2332, y: 4750, angle: 0, col: '#db2777', acc: '#fef3c7' },
      { x: -2362, y: 4802, angle: Math.PI, col: '#b45309', acc: '#fde68a' },
      { x: -2454, y: 4844, angle: -Math.PI * 0.72, col: '#7c3aed', acc: '#f9a8d4' },
      { x: -2368, y: 4854, angle: -Math.PI * 0.6, col: '#0ea5e9', acc: '#f8fafc' },
    ];
    shoppers.forEach((s, idx) => {
      const id = `boutique_shopper_${idx}`;
      this.state.npcs.push({
        id,
        stationId: id,
        role: 'civilian',
        isIndoor: true,
        districtTheme: 'ocean_strip',
        x: s.x,
        y: s.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: s.angle,
        health: 9999,
        maxHealth: 9999,
        color: s.col,
        accentColor: s.acc,
        state: 'wander',
        stateTimer: idx * 0.9,
        fireCooldown: 0,
        walkPhase: idx * 1.1,
        indoorBehavior: 'shop_browser',
        indoorBaseX: s.x,
        indoorBaseY: s.y,
        indoorPauseTimer: 0.8 + idx * 0.65,
      });
    });
  }

  private stepBoutiqueShoppers(
    dt: number,
    npcs: NpcEntity[],
    I: typeof BOUTIQUE_INTERIOR,
  ): void {
    const waypoints: Array<{ x: number; y: number }> = [
      { x: -2332, y: 4750 },
      { x: -2332, y: 4828 },
      { x: -2362, y: 4802 },
      { x: -2368, y: 4740 },
      { x: -2454, y: 4846 },
      { x: -2454, y: 4792 },
      { x: -2368, y: 4854 },
    ];

    for (const npc of npcs) {
      if (!npc.isIndoor || npc.role !== 'civilian' || npc.panicking || npc.indoorBehavior !== 'shop_browser') {
        continue;
      }
      npc.stateTimer += dt;
      if ((npc.indoorPauseTimer ?? 0) > 0) {
        npc.indoorPauseTimer = Math.max(0, (npc.indoorPauseTimer ?? 0) - dt);
        npc.vx = 0;
        npc.vy = 0;
        npc.angle += Math.sin(npc.stateTimer * 1.2) * dt * 0.25;
        if (npc.indoorPauseTimer === 0 || npc.indoorTargetX === undefined) {
          const pick = waypoints[Math.floor(Math.random() * waypoints.length)];
          npc.indoorTargetX = pick.x;
          npc.indoorTargetY = pick.y;
        }
        continue;
      }
      const tx = npc.indoorTargetX ?? waypoints[0].x;
      const ty = npc.indoorTargetY ?? waypoints[0].y;
      const dx = tx - npc.x;
      const dy = ty - npc.y;
      const d = Math.hypot(dx, dy);
      if (d < 7) {
        npc.vx = 0;
        npc.vy = 0;
        npc.indoorPauseTimer = 1.8 + Math.random() * 1.8;
        npc.indoorTargetX = undefined;
        npc.indoorTargetY = undefined;
        continue;
      }
      const spd = 22;
      npc.vx = (dx / d) * spd;
      npc.vy = (dy / d) * spd;
      npc.angle = Math.atan2(dy, dx);
      const rawX = clamp(npc.x + npc.vx * dt, I.minX + 16, I.maxX - 16);
      const rawY = clamp(npc.y + npc.vy * dt, I.minY + 16, I.maxY - 16);
      const pushed = this.resolveCircleVsObstacles(rawX, rawY, 9, I.obstacles);
      npc.x = clamp(pushed.x, I.minX + 16, I.maxX - 16);
      npc.y = clamp(pushed.y, I.minY + 16, I.maxY - 16);
      npc.walkPhase += spd * dt * 0.095;
    }
  }

  /**
   * Guides mom shoppers pushing toddler strollers smoothly down Bullseye Market's 12 tight aisles
   * and along front/back cross-walkways without clipping shelving gondolas.
   */
  private stepBullseyeShoppers(
    dt: number,
    npcs: NpcEntity[],
    I: typeof BULLSEYE_INTERIOR,
  ): void {
    const aisles = I.aisleXs;
    const minCrossY = 6012;
    const maxCrossY = 6300;

    for (const npc of npcs) {
      if (
        !npc.isIndoor ||
        npc.role !== 'civilian' ||
        npc.panicking ||
        npc.indoorBehavior !== 'bullseye_stroller'
      ) {
        continue;
      }
      npc.stateTimer += dt;
      if ((npc.indoorPauseTimer ?? 0) > 0) {
        npc.indoorPauseTimer = Math.max(0, (npc.indoorPauseTimer ?? 0) - dt);
        npc.vx = 0;
        npc.vy = 0;
        continue;
      }

      const tx = npc.indoorTargetX ?? npc.x;
      const ty = npc.indoorTargetY ?? maxCrossY;
      const dx = tx - npc.x;
      const dy = ty - npc.y;
      const d = Math.hypot(dx, dy);

      if (d < 8) {
        npc.vx = 0;
        npc.vy = 0;
        const onCrosswalk = npc.y <= minCrossY + 18 || npc.y >= maxCrossY - 18;
        if (onCrosswalk && Math.abs(tx - npc.x) < 10) {
          // If finished traversing horizontally to a new aisle entrance, walk down/up that aisle next!
          const nextY = npc.y <= (minCrossY + maxCrossY) * 0.5 ? maxCrossY : minCrossY;
          if (Math.random() < 0.45) {
            const pickX = aisles[Math.floor(Math.random() * aisles.length)];
            npc.indoorTargetX = pickX;
            npc.indoorTargetY = npc.y <= (minCrossY + maxCrossY) * 0.5 ? minCrossY : maxCrossY;
          } else {
            npc.indoorTargetX = tx;
            npc.indoorTargetY = nextY;
          }
          npc.indoorPauseTimer = 0.7 + Math.random() * 1.1;
        } else {
          // Reached cross-aisle end: pick another aisle laterally along the open walkway
          const pickX = aisles[Math.floor(Math.random() * aisles.length)];
          npc.indoorTargetX = pickX;
          npc.indoorTargetY = npc.y <= (minCrossY + maxCrossY) * 0.5 ? minCrossY : maxCrossY;
          npc.indoorPauseTimer = 1.0 + Math.random() * 1.2;
        }
        continue;
      }

      const spd = 25;
      npc.vx = (dx / d) * spd;
      npc.vy = (dy / d) * spd;
      npc.angle = Math.atan2(dy, dx);
      const rawX = clamp(npc.x + npc.vx * dt, I.minX + 18, I.maxX - 18);
      const rawY = clamp(npc.y + npc.vy * dt, I.minY + 18, I.maxY - 18);
      const pushed = this.resolveCircleVsObstacles(rawX, rawY, 10, I.obstacles);
      npc.x = clamp(pushed.x, I.minX + 18, I.maxX - 18);
      npc.y = clamp(pushed.y, I.minY + 18, I.maxY - 18);
      npc.walkPhase += spd * dt * 0.09;
    }
  }

  /**
   * Animates Deb's Spare Time regulars sipping pitchers or shooting pool, and steers waiter Luke
   * cleanly from the bar pass to the player's table once seated.
   */
  private stepDebsTavernNpcs(
    dt: number,
    npcs: NpcEntity[],
    I: typeof DEBS_TAVERN_INTERIOR,
    shop: ActiveInteriorShop,
    events: WorldEvent[],
  ): void {
    const { player } = this.state;
    for (const npc of npcs) {
      if (!npc.isIndoor || npc.role !== 'civilian' || npc.panicking) continue;
      npc.stateTimer += dt;

      if (npc.isDebsWaiter) {
        const finalDest = shop.debsSeated && shop.debsWaiterPos ? shop.debsWaiterPos : I.waiterHomeSpot;
        // Route cleanly out of the bar pass-through into the open front-bar corridor (z=7374) and down the aisles
        const dest =
          finalDest.y > 7376 && npc.y < 7370
            ? { x: I.waiterHomeSpot.x, y: 7374 }
            : finalDest.y > 7390 && npc.y < 7384 && Math.abs(finalDest.x - npc.x) > 45
              ? { x: finalDest.x, y: 7374 }
              : finalDest.y < 7370 && npc.y > 7376 && Math.abs(I.waiterHomeSpot.x - npc.x) > 36
                ? { x: npc.x, y: 7374 }
                : finalDest.y < 7370 && npc.y > 7370 && Math.abs(I.waiterHomeSpot.x - npc.x) > 18
                  ? { x: I.waiterHomeSpot.x, y: 7374 }
                  : finalDest;
        const dx = dest.x - npc.x;
        const dy = dest.y - npc.y;
        const d = Math.hypot(dx, dy);

        if (d <= 14) {
          if (dest !== finalDest) {
            npc.x = dest.x;
            npc.y = dest.y;
            continue;
          }
          npc.vx = 0;
          npc.vy = 0;
          if (shop.debsSeated) {
            npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x);
            if (shop.debsWaiterState !== 'at_table') {
              shop.debsWaiterState = 'at_table';
              events.push({
                type: 'toast',
                text: 'Luke: "Hey there! Ready for a Friday Fish Fry or Gallon Pitcher?" [Press E to Order]',
                tone: 'success',
              });
            }
          } else {
            npc.angle = I.waiterHomeSpot.angle;
            shop.debsWaiterState = 'idle';
          }
          continue;
        }

        const spd = 58;
        npc.vx = (dx / d) * spd;
        npc.vy = (dy / d) * spd;
        npc.angle = Math.atan2(dy, dx);
        const stepX = clamp(npc.x + npc.vx * dt, I.minX + 16, I.maxX - 16);
        const stepY = clamp(npc.y + npc.vy * dt, I.minY + 16, I.maxY - 16);
        if (d > 20) {
          const pushed = this.resolveCircleVsObstacles(stepX, stepY, 8, I.obstacles);
          npc.x = clamp(pushed.x, I.minX + 16, I.maxX - 16);
          npc.y = clamp(pushed.y, I.minY + 16, I.maxY - 16);
        } else {
          npc.x = stepX;
          npc.y = stepY;
        }
        npc.walkPhase += spd * dt * 0.095;
      }
    }
  }

  /** Launches a legit 60-second Campus Pizza Delivery run from Titan Slice Pizza (`osh_poi_campus_pizza`). */
  private startPizzaDeliveryJob(events: WorldEvent[]): void {
    if (this.state.pizzaJob) {
      events.push({
        type: 'toast',
        text: `🍕 FINISH DELIVERING TO ${this.state.pizzaJob.customerName.toUpperCase()} FIRST! (${Math.ceil(this.state.pizzaJob.timeRemaining)}s LEFT)`,
        tone: 'alert',
      });
      return;
    }

    const dropLocations: Array<{
      x: number;
      y: number;
      customerName: string;
      addressLabel: string;
      districtName: string;
    }> = [
      { x: 2400, y: 1920, customerName: 'Coach Peterson', addressLabel: '214 W New York Ave', districtName: 'WEST SIDE' },
      { x: 4120, y: 1210, customerName: 'Maya Patel', addressLabel: '818 N Jackson St', districtName: 'ATHENS' },
      { x: 5020, y: 1930, customerName: 'Greg Kowalski', addressLabel: '412 E New York Ave', districtName: 'ATHENS' },
      { x: 5820, y: 2100, customerName: 'Deb & Luke', addressLabel: "102 N Jefferson St (By Deb's)", districtName: 'EAST LAKEFRONT' },
      { x: 5020, y: 3180, customerName: 'Chief Brody', addressLabel: '500 E Waugoo Ave', districtName: 'DOWNTOWN MAIN ST' },
      { x: 1520, y: 2520, customerName: 'Hank Nelson', addressLabel: '1420 W Irving Ave', districtName: 'WEST SIDE' },
      { x: 4120, y: 4580, customerName: 'Tasha Brooks', addressLabel: '719 S Jackson St', districtName: 'BROOKLYN' },
      { x: 5020, y: 4580, customerName: 'Sammy Olson', addressLabel: '608 E 6th Ave', districtName: 'BROOKLYN' },
      { x: 2400, y: 3180, customerName: 'Prof. Miller', addressLabel: '1880 W Waugoo Ave', districtName: 'WEST SIDE' },
      { x: 5820, y: 2520, customerName: 'Claire Lindqvist', addressLabel: '1122 E Irving Ave', districtName: 'EAST LAKEFRONT' },
    ];

    const valid = dropLocations.filter((loc) => !this.city.pointInsideBuilding(loc.x, loc.y, 6));
    const pool = valid.length > 0 ? valid : dropLocations;
    const drop = pool[Math.floor(Math.random() * pool.length)];

    this.state.pizzaJob = {
      shopName: 'TITAN SLICE PIZZA',
      customerName: drop.customerName,
      addressLabel: drop.addressLabel,
      districtName: drop.districtName,
      targetX: drop.x,
      targetY: drop.y,
      radius: 80,
      timeRemaining: 60,
      totalTime: 60,
      basePay: 85,
    };

    events.push({
      type: 'toast',
      text: `🍕 HOT PIZZA SHIFT! DELIVER TO ${drop.addressLabel.toUpperCase()} (${drop.districtName}) WITHIN 60s FOR $85+TIP!`,
      tone: 'gold',
    });
  }

  private stepPizzaDeliveryJob(dt: number, events: WorldEvent[]): void {
    const job = this.state.pizzaJob;
    if (!job || this.state.interior !== 'none' || this.state.bustedSequence) return;

    job.timeRemaining -= dt;
    const { player } = this.state;
    if (dist(player.x, player.y, job.targetX, job.targetY) <= job.radius) {
      const tip = Math.max(0, Math.round(Math.max(0, job.timeRemaining) * 0.7));
      const total = job.basePay + tip;
      player.cash += total;
      this.state.stats.totalCashEarned += total;
      this.awardStreetRep(15, events);
      events.push({ type: 'pickup', kind: 'cash', amount: total, x: player.x, y: player.y });
      events.push({
        type: 'toast',
        text: `🍕 DELIVERED HOT TO ${job.customerName.toUpperCase()}! +$${total} ($${job.basePay} PAY + $${tip} TIP) & +15 REP!`,
        tone: 'success',
      });
      this.state.pizzaJob = null;
      return;
    }

    if (job.timeRemaining <= 0) {
      events.push({
        type: 'toast',
        text: '🍕 TIME UP — PIZZA WENT COLD! RETURN TO TITAN SLICE ON CAMPUS FOR ANOTHER ORDER.',
        tone: 'alert',
      });
      this.state.pizzaJob = null;
    }
  }
}
