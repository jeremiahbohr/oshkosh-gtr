/**
 * Deep module managing the GTA-style 1-to-5 Star Neon PD Wanted, Smart Pursuit & Arrest system.
 *
 * Key design improvements:
 * - Balanced cop-to-traffic ratio: 1★ = 1 cruiser, 2★ = 2 cruisers, scaling up to 5★.
 * - Tactical cruiser spacing & obstacle/teammate avoidance so cop cars surround Jon Jon cleanly
 *   instead of mindlessly piling into each other!
 * - Reliable dismounting Neon PD Officers who sprint around obstacles to arrest Jon Jon ("BUSTED!")
 *   unless their cruiser was genuinely incapacitated by a major high-speed wreck (`crashDazeTimer`).
 */

import { angleDiff, clamp, dist } from '../shared/math';
import type {
  CityId,
  NpcEntity,
  PlayerState,
  ProjectileEntity,
  PursuitChopperState,
  SpikeStripEntity,
  VehicleEntity,
  WantedState,
  WorldEvent,
  WorldStats,
} from '../shared/types';
import { getPoliceAgencyName } from './Catalog';
import type { CityMap } from './CityMap';
import { getVehicleCollisionRadius, ROOF_STEP, stepVehiclePhysics } from './Physics';
import type { TrafficSystem } from './TrafficSystem';

const STAR_THRESHOLDS = [0, 14, 34, 58, 80, 96];

export class WantedSystem {
  private cityId: CityId = 'leonida_bay';
  private spawnCooldown = 0;
  private roadblockCooldown = 0;
  private nextProjId = 1;
  private nextStripId = 1;

  setCityId(cityId: CityId): void {
    this.cityId = cityId;
  }

  createInitialState(): WantedState {
    return {
      stars: 0,
      heat: 0,
      evadeTimer: 0,
      lastSeenX: 0,
      lastSeenY: 0,
      inPoliceSight: false,
      bustedProgress: 0,
    };
  }

  addHeat(
    wanted: WantedState,
    amount: number,
    playerX: number,
    playerY: number,
    stats: WorldStats,
    events: WorldEvent[],
    minStars = 0,
  ): void {
    const prevStars = wanted.stars;
    wanted.heat = clamp(wanted.heat + amount, 0, 100);
    wanted.lastSeenX = playerX;
    wanted.lastSeenY = playerY;
    wanted.evadeTimer = 0;
    wanted.inPoliceSight = true;

    let computed = 0;
    for (let s = 1; s <= 5; s++) {
      if (wanted.heat >= STAR_THRESHOLDS[s]) computed = s;
    }
    wanted.stars = Math.max(wanted.stars, computed, minStars);
    if (wanted.stars > prevStars) {
      wanted.heat = Math.max(wanted.heat, STAR_THRESHOLDS[wanted.stars]);
      stats.maxWantedReached = Math.max(stats.maxWantedReached, wanted.stars);
      events.push({ type: 'wanted_changed', stars: wanted.stars });
      events.push({
        type: 'toast',
        text: `WANTED LEVEL ${'★'.repeat(wanted.stars)} — ${getPoliceAgencyName(this.cityId)} DISPATCHED`,
        tone: 'alert',
      });
    }
  }

  clearWanted(
    wanted: WantedState,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    events: WorldEvent[],
    spikeStrips?: SpikeStripEntity[],
    chopper?: PursuitChopperState | null,
  ): void {
    const hadStars = wanted.stars > 0;
    wanted.stars = 0;
    wanted.heat = 0;
    wanted.evadeTimer = 0;
    wanted.inPoliceSight = false;
    wanted.bustedProgress = 0;

    if (spikeStrips) spikeStrips.length = 0;
    if (chopper) chopper.active = false;

    for (const v of vehicles) {
      v.sirenOn = false;
      if (v.driver === 'police') {
        v.officersDeployed = false;
      }
    }
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].role === 'officer' && !npcs[i].isPoliceAlly) {
        if (npcs[i].tailgateRole === 'security') {
          npcs[i].state = 'wander';
          npcs[i].fireCooldown = 0;
        } else {
          npcs.splice(i, 1);
        }
      }
    }

    if (hadStars) {
      events.push({ type: 'wanted_changed', stars: 0 });
      events.push({
        type: 'toast',
        text: `HEAT EVADED — ${getPoliceAgencyName(this.cityId)} LOST YOUR TRAIL`,
        tone: 'success',
      });
    }
  }

  step(
    wanted: WantedState,
    player: PlayerState,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    projectiles: ProjectileEntity[],
    city: CityMap,
    traffic: TrafficSystem,
    dt: number,
    events: WorldEvent[],
    spikeStrips: SpikeStripEntity[] = [],
    chopper: PursuitChopperState | null = null,
  ): {
    busted: boolean;
    chopper: PursuitChopperState | null;
    pullOutOfficerId?: string;
    arrestingOfficerId?: string;
  } {
    const policeCars = vehicles.filter((v) => v.driver === 'police' && !v.wrecked && !v.sinking);

    // At 0★, keep streets civilian-dominated and clean up roadblocks / chopper
    if (wanted.stars === 0) {
      spikeStrips.length = 0;
      if (chopper) chopper.active = false;
      for (let i = vehicles.length - 1; i >= 0; i--) {
        const v = vehicles[i];
        v.sirenOn = false;
        if (v.driver === 'police') {
          if (dist(player.x, player.y, v.x, v.y) > 900) {
            vehicles.splice(i, 1);
          } else {
            stepVehiclePhysics(
              v,
              { throttle: 0.35, steer: 0, handbrake: false, boost: false },
              city,
              dt,
              events,
            );
          }
        }
      }
      for (let i = npcs.length - 1; i >= 0; i--) {
        if (
          npcs[i].role === 'officer' &&
          !npcs[i].missionTag &&
          !npcs[i].isPoliceAlly &&
          npcs[i].tailgateRole !== 'security'
        ) {
          npcs.splice(i, 1);
        }
      }
      wanted.bustedProgress = 0;
      return { busted: false, chopper: null };
    }

    // Escalation: 1★=1 cruiser, 2★=2 cruisers, 3★=3 + Roadblocks/Spikes, 4★=SWAT Vans, 5★=Pursuit Chopper!
    const maxCruisers = clamp(wanted.stars, 1, 5);
    const activeOfficers = npcs.filter((n) => n.role === 'officer').length;
    const maxOfficers = Math.min(7, wanted.stars * 2);

    this.spawnCooldown = Math.max(0, this.spawnCooldown - dt);
    if (policeCars.length < maxCruisers && this.spawnCooldown <= 0) {
      const spawn = city.sampleRoadSpawn(player.x, player.y, 700, 1400);
      if (spawn) {
        const spawnSwat = wanted.stars >= 4 && Math.random() < 0.48;
        const cruiser = traffic.createVehicle(
          spawnSwat ? 'van_cargo' : 'cruiser_pd',
          spawn.x,
          spawn.y,
          spawn.angle,
          'police',
          spawnSwat ? '#0f172a' : undefined,
          spawnSwat ? '#38bdf8' : undefined,
        );
        if (spawnSwat) {
          cruiser.isSwat = true;
          cruiser.maxHealth = 300;
          cruiser.health = 300;
        }
        cruiser.sirenOn = true;
        vehicles.push(cruiser);
        policeCars.push(cruiser);
        this.spawnCooldown = Math.max(3.2, 6.8 - wanted.stars * 0.75);
      }
    }

    // 3★+ Police Roadblocks & Tire-Popping Spike Strips deployed ahead of Jon Jon!
    this.roadblockCooldown = Math.max(0, this.roadblockCooldown - dt);
    if (wanted.stars >= 3 && spikeStrips.length < 2 && this.roadblockCooldown <= 0) {
      const rbSpawn = city.sampleRoadSpawn(player.x, player.y, 520, 960);
      if (rbSpawn) {
        const perp = rbSpawn.angle + Math.PI / 2;
        spikeStrips.push({
          id: `spike_${this.nextStripId++}`,
          x: rbSpawn.x,
          y: rbSpawn.y,
          angle: perp,
          width: 94,
          life: 45,
        });
        const blocker = traffic.createVehicle(
          'cruiser_pd',
          rbSpawn.x + Math.cos(perp) * 44,
          rbSpawn.y + Math.sin(perp) * 44,
          perp,
          'none',
        );
        blocker.sirenOn = true;
        vehicles.push(blocker);
        this.roadblockCooldown = 20;
        events.push({
          type: 'toast',
          text: `⚠ 3★ ${getPoliceAgencyName(this.cityId)} ROADBLOCK & SPIKE STRIPS DEPLOYED AHEAD!`,
          tone: 'alert',
        });
      }
    }

    // Step spike strips & pop tires if Jon Jon drives over one!
    for (let si = spikeStrips.length - 1; si >= 0; si--) {
      const st = spikeStrips[si];
      st.life -= dt;
      if (st.life <= 0 || dist(player.x, player.y, st.x, st.y) > 1800) {
        spikeStrips.splice(si, 1);
        continue;
      }
      if (player.vehicleId) {
        const pCar = vehicles.find((v) => v.id === player.vehicleId);
        if (pCar && !pCar.wrecked && !(pCar.tiresPoppedTimer && pCar.tiresPoppedTimer > 0)) {
          if (dist(pCar.x, pCar.y, st.x, st.y) < 46) {
            pCar.tiresPoppedTimer = 9.0;
            events.push({ type: 'tire_pop', x: pCar.x, y: pCar.y });
            events.push({
              type: 'toast',
              text: '💥 TIRES SHREDDED BY SPIKE STRIP! VISIT VEX PAY N SPRAY!',
              tone: 'alert',
            });
            spikeStrips.splice(si, 1);
          }
        }
      }
    }

    // 5★ Pursuit Helicopter with sweeping searchlight & aerial fire!
    let activeChopper = chopper;
    if (wanted.stars >= 5 && (!activeChopper || !activeChopper.active)) {
      activeChopper = {
        active: true,
        x: player.x - 420,
        y: player.y - 420,
        z: 165,
        angle: 0,
        health: 180,
        maxHealth: 180,
        empDisabledTimer: 0,
        fireCooldown: 2.0,
        spotX: player.x,
        spotY: player.y,
      };
      events.push({
        type: 'toast',
        text: `🚁 5★ ${getPoliceAgencyName(this.cityId)} PURSUIT CHOPPER INBOUND — DUCK INTO COVER OR USE EMP!`,
        tone: 'alert',
      });
    }

    let spotted = false;
    let arrestingClose = false;
    let closestArrestOfficerId: string | undefined;
    let pullOutOfficerId: string | undefined;
    const playerSpeed = Math.hypot(player.vx, player.vy);

    // 1. Step pursuing Neon PD Interceptors with smart teammate avoidance & tactical surround ring
    for (let ci = 0; ci < policeCars.length; ci++) {
      const cruiser = policeCars[ci];
      cruiser.sirenOn = cruiser.empDisabledTimer <= 0;
      const d = dist(cruiser.x, cruiser.y, player.x, player.y);

      if (d > 2100) {
        const idx = vehicles.indexOf(cruiser);
        if (idx >= 0) vehicles.splice(idx, 1);
        continue;
      }

      // If seriously dazed from a major high-speed wreck, coast briefly before recovering
      if (cruiser.crashDazeTimer && cruiser.crashDazeTimer > 0) {
        cruiser.crashDazeTimer = Math.max(0, cruiser.crashDazeTimer - dt);
        stepVehiclePhysics(
          cruiser,
          { throttle: 0, steer: 0, handbrake: true, boost: false },
          city,
          dt,
          events,
        );
        continue;
      }

      const hasSight =
        cruiser.empDisabledTimer <= 0 &&
        d < 640 &&
        !city.rayHitsBuilding(cruiser.x, cruiser.y, player.x, player.y);

      if (hasSight) {
        spotted = true;
        wanted.lastSeenX = player.x;
        wanted.lastSeenY = player.y;
      }

      // Reliable officer dismount: pull up near Jon Jon (on foot OR slow car) and jump out to arrest!
      const deployRange = player.vehicleId ? 255 : 320;
      const shouldDeploy =
        !cruiser.officersDeployed &&
        cruiser.empDisabledTimer <= 0 &&
        activeOfficers < maxOfficers &&
        d < deployRange &&
        (!player.vehicleId || playerSpeed < 105);

      if (shouldDeploy) {
        cruiser.officersDeployed = true;
        cruiser.driver = 'none'; // Officer stepped out of the cruiser to chase & arrest!
        cruiser.sirenOn = true;
        cruiser.vx *= 0.25;
        cruiser.vy *= 0.25;
        cruiser.speed = Math.hypot(cruiser.vx, cruiser.vy);

        const count = wanted.stars >= 2 && activeOfficers + 2 <= maxOfficers ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const sideAngle = cruiser.angle + (k === 0 ? -Math.PI / 2 : Math.PI / 2);
          const ox = cruiser.x + Math.cos(sideAngle) * 34;
          const oy = cruiser.y + Math.sin(sideAngle) * 34;
          const safe = city.resolveCircleCollision(ox, oy, 11);
          const officer = traffic.spawnPulledDriver(safe.x, safe.y, cruiser.angle, true, npcs, {
            fallen: false,
            grappling: false,
            panicking: false,
          });
          officer.homeVehicleId = cruiser.id;
        }
        events.push({
          type: 'toast',
          text: `${getPoliceAgencyName(this.cityId)} OFFICER ON FOOT — RUN OR FLOOR IT!`,
          tone: 'alert',
        });
        continue;
      }

      // Target a spread-out tactical intercept ring around Jon Jon so cruisers don't pile into each other!
      const ringAngle = (ci * 2.1) + Math.atan2(cruiser.y - player.y, cruiser.x - player.x) * 0.25;
      const ringRadius = d > 360 ? 0 : 125;
      const targetX = (hasSight ? player.x : wanted.lastSeenX) + Math.cos(ringAngle) * ringRadius;
      const targetY = (hasSight ? player.y : wanted.lastSeenY) + Math.sin(ringAngle) * ringRadius;

      const desiredAngle = Math.atan2(targetY - cruiser.y, targetX - cruiser.x);
      const diff = angleDiff(cruiser.angle, desiredAngle);
      let steer = clamp(diff * 2.1, -1, 1);

      // Competent obstacle avoidance: steer smoothly around buildings, water, AND other vehicles!
      const fx = Math.cos(cruiser.angle);
      const fy = Math.sin(cruiser.angle);
      let vehicleAhead = false;
      for (const other of vehicles) {
        if (other.id === cruiser.id || other.driver === 'player') continue;
        const dx = other.x - cruiser.x;
        const dy = other.y - cruiser.y;
        const fwd = dx * fx + dy * fy;
        if (fwd > 12 && fwd < 115) {
          const sideSigned = -dx * fy + dy * fx;
          if (Math.abs(sideSigned) < 34) {
            vehicleAhead = true;
            // Steer cleanly away from the other vehicle's side
            steer = sideSigned >= 0 ? -0.95 : 0.95;
            break;
          }
        }
      }

      const probeX = cruiser.x + fx * 80;
      const probeY = cruiser.y + fy * 80;
      if (city.pointInsideBuilding(probeX, probeY, 20) || city.getWaterInfoAt(probeX, probeY).depth > 0.7) {
        const leftX = cruiser.x + Math.cos(cruiser.angle - 0.75) * 82;
        const leftY = cruiser.y + Math.sin(cruiser.angle - 0.75) * 82;
        steer = city.pointInsideBuilding(leftX, leftY, 16) ? 1 : -1;
      }

      const forwardVel = cruiser.vx * fx + cruiser.vy * fy;
      let throttle =
        d < 135
          ? forwardVel > 15
            ? -0.85
            : 0
          : vehicleAhead
            ? 0.25
            : Math.abs(diff) > 1.25 && cruiser.speed > 120
              ? -0.35
              : 0.85 + wanted.stars * 0.035;

      stepVehiclePhysics(
        cruiser,
        {
          throttle: clamp(throttle, -1, 1),
          steer,
          handbrake: d < 135 && forwardVel > 10,
          boost: false,
          speedBonusMult: 0.82 + wanted.stars * 0.05,
        },
        city,
        dt,
        events,
      );
    }

    // 2. Step on-foot Neon PD Officers — navigate around cars, sprint after Jon Jon & ARREST!
    for (let i = npcs.length - 1; i >= 0; i--) {
      const officer = npcs[i];
      if (officer.role !== 'officer' || officer.grappling) continue;
      if (officer.isPoliceAlly) {
        // Crossing a red line with active heat revokes allied backup protection.
        officer.isPoliceAlly = false;
      }

      if (officer.fallTimer && officer.fallTimer > 0) {
        officer.fallTimer = Math.max(0, officer.fallTimer - dt);
        continue;
      }

      // Skip normal AI movement for an officer actively grappling Jon Jon at a car door
      if (officer.grappling) {
        spotted = true;
        continue;
      }

      const d = dist(officer.x, officer.y, player.x, player.y);
      if (d > 1100) {
        if (!officer.missionTag) npcs.splice(i, 1);
        continue;
      }

      const hasSight = d < 480 && !city.rayHitsBuilding(officer.x, officer.y, player.x, player.y);
      if (hasSight) {
        spotted = true;
        wanted.lastSeenX = player.x;
        wanted.lastSeenY = player.y;
      }

      const targetX = hasSight ? player.x : wanted.lastSeenX;
      const targetY = hasSight ? player.y : wanted.lastSeenY;
      officer.angle = Math.atan2(targetY - officer.y, targetX - officer.x);

      // Officers sprint decisively into cuff range when close or mid-arrest, holding ranged fire only outside 105u
      const isEngagingWithGun =
        (wanted.stars >= 2 || officer.state === 'attack') &&
        hasSight &&
        d > 105 &&
        d < 360 &&
        wanted.bustedProgress <= 0.05;
      const sprintSpeed = isEngagingWithGun ? 78 : 152 + wanted.stars * 7;
      let moveX = Math.cos(officer.angle);
      let moveY = Math.sin(officer.angle);

      // Slide cleanly around stopped cars so officers never get caught behind their own cruiser
      for (const v of vehicles) {
        if (v.id === player.vehicleId || v.sinking || Math.abs(officer.z - v.z) > 16) continue;
        const r = getVehicleCollisionRadius(v) + 14;
        const dx = officer.x - v.x;
        const dy = officer.y - v.y;
        const dv = Math.hypot(dx, dy);
        if (dv < r && dv > 1e-4) {
          moveX += (dx / dv) * 1.4;
          moveY += (dy / dv) * 1.4;
        }
      }
      const mLen = Math.hypot(moveX, moveY) || 1;
      moveX /= mLen;
      moveY /= mLen;

      const nextX = officer.x + moveX * sprintSpeed * dt;
      const nextY = officer.y + moveY * sprintSpeed * dt;

      const waterNext = city.getWaterInfoAt(nextX, nextY);
      if (!waterNext.inWater || waterNext.depth < 0.85) {
        officer.vx = moveX * sprintSpeed;
        officer.vy = moveY * sprintSpeed;
        officer.x = nextX;
        officer.y = nextY;
      } else {
        officer.vx = 0;
        officer.vy = 0;
      }

      const res = city.resolveCircleCollision(officer.x, officer.y, 11);
      officer.x = res.x;
      officer.y = res.y;
      officer.z = city.getBridgeDeckElevation(officer.x, officer.y);
      officer.walkPhase += Math.hypot(officer.vx, officer.vy) * dt * 0.08;

      // Car Door Barrier: closed car doors shield Jon Jon from passive busts!
      // On foot: arrest within 48u. Inside a slow/stopped car (< 48 speed): officer must actively yank Jon Jon out!
      if (!player.vehicleId) {
        // Officers can't cuff someone standing on a roof above them, or swimming under the bridge
        // they're standing on.
        if (
          d <= 48 &&
          !player.arrestStruggle &&
          player.z <= city.getBridgeDeckElevation(player.x, player.y) + ROOF_STEP &&
          Math.abs(player.z - officer.z) <= 20
        ) {
          arrestingClose = true;
          closestArrestOfficerId = officer.id;
        }
      } else if (
        d <= 56 &&
        playerSpeed < 48 &&
        player.z < 24 && // can't be pulled out of a plane that is in the air
        !player.arrestStruggle &&
        (player.arrestEscapeCooldown ?? 0) <= 0
      ) {
        pullOutOfficerId = officer.id;
      }

      // Officers return fire at range (> 80u) unless actively closing in to cuff Jon Jon!
      officer.fireCooldown = Math.max(0, officer.fireCooldown - dt);
      if (
        (wanted.stars >= 2 || officer.state === 'attack') &&
        hasSight &&
        d > 80 &&
        d < 370 &&
        wanted.bustedProgress <= 0.12 &&
        officer.fireCooldown <= 0
      ) {
        officer.state = 'attack';
        officer.fireCooldown = 0.95 + Math.random() * 0.35;
        const speed = 440;
        projectiles.push({
          id: `cop_proj_${this.nextProjId++}`,
          owner: 'enemy',
          weaponId: 'pulse_pistol',
          x: officer.x + Math.cos(officer.angle) * 14,
          y: officer.y + Math.sin(officer.angle) * 14,
          vx: Math.cos(officer.angle) * speed,
          vy: Math.sin(officer.angle) * speed,
          life: 0.9,
          maxLife: 0.9,
          damage: 7,
          color: '#ffd27d',
          isEmp: false,
          empRadius: 0,
        });
        events.push({
          type: 'shot',
          x: officer.x,
          y: officer.y,
          angle: officer.angle,
          weaponId: 'pulse_pistol',
          color: '#ffd27d',
        });
      }
    }

    // 3. Step 5★ Pursuit Helicopter (sweeps searchlight & fires bursts from above unless EMP-disabled!)
    if (activeChopper && activeChopper.active) {
      if (activeChopper.empDisabledTimer > 0) {
        activeChopper.empDisabledTimer = Math.max(0, activeChopper.empDisabledTimer - dt);
        activeChopper.angle += 2.2 * dt;
      } else {
        const desiredAngle = Math.atan2(player.y - activeChopper.y, player.x - activeChopper.x);
        activeChopper.angle = desiredAngle;
        const dChopper = dist(activeChopper.x, activeChopper.y, player.x, player.y);
        const hoverOrbit = 165;
        const moveSpeed = dChopper > hoverOrbit ? 225 : 75;
        const moveAng = dChopper > hoverOrbit ? desiredAngle : desiredAngle + Math.PI / 2;
        activeChopper.x += Math.cos(moveAng) * moveSpeed * dt;
        activeChopper.y += Math.sin(moveAng) * moveSpeed * dt;
        activeChopper.spotX += (player.x - activeChopper.spotX) * Math.min(1, 3.2 * dt);
        activeChopper.spotY += (player.y - activeChopper.spotY) * Math.min(1, 3.2 * dt);

        if (dChopper < 520) {
          spotted = true;
          wanted.lastSeenX = player.x;
          wanted.lastSeenY = player.y;
          activeChopper.fireCooldown = Math.max(0, activeChopper.fireCooldown - dt);
          if (activeChopper.fireCooldown <= 0 && dChopper < 380) {
            activeChopper.fireCooldown = 1.65;
            const aim = Math.atan2(player.y - activeChopper.y, player.x - activeChopper.x);
            projectiles.push({
              id: `chop_proj_${this.nextProjId++}`,
              owner: 'enemy',
              weaponId: 'pulse_carbine',
              x: activeChopper.x,
              y: activeChopper.y,
              vx: Math.cos(aim) * 480,
              vy: Math.sin(aim) * 480,
              life: 1.0,
              maxLife: 1.0,
              damage: 10,
              color: '#ffd27d',
              isEmp: false,
              empRadius: 0,
            });
          }
        }
      }
    }

    wanted.inPoliceSight = spotted;
    if (spotted) {
      wanted.evadeTimer = 0;
    } else {
      wanted.evadeTimer += dt;
      const evadeTarget = 9 + wanted.stars * 2.5;
      if (wanted.evadeTimer >= evadeTarget) {
        this.clearWanted(wanted, vehicles, npcs, events, spikeStrips, activeChopper);
        return { busted: false, chopper: null };
      }
    }

    if (pullOutOfficerId) {
      wanted.bustedProgress = 0;
      return { busted: false, chopper: activeChopper, pullOutOfficerId };
    }

    if (arrestingClose) {
      wanted.bustedProgress = clamp(wanted.bustedProgress + dt * 0.96, 0, 1);
      if (wanted.bustedProgress >= 1) {
        wanted.bustedProgress = 0;
        return { busted: true, chopper: activeChopper, arrestingOfficerId: closestArrestOfficerId };
      }
    } else {
      wanted.bustedProgress = Math.max(0, wanted.bustedProgress - dt * 0.45);
    }

    return { busted: false, chopper: activeChopper };
  }
}
