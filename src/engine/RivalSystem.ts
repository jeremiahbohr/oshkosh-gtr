/**
 * Headless Per-City Rival Gang & Prominent Citizen Police-Backing System.
 *
 * Designed around `CityRivalSpec` so Leonida Bay's Crimson Syndicate and future regions
 * (such as Oshkosh) share one clean state machine:
 * - High Street Rep escalates rival aggression across turf & contested districts
 * - Prominent Citizen standing (owned properties / daily income) brings friendly Neon PD
 *   officers to defend the player at 0★ Wanted against rival ambushes
 */

import { dist, distSq } from '../shared/math';
import type {
  CityRivalSpec,
  NpcEntity,
  PlayerState,
  ProjectileEntity,
  WantedState,
  WeaponId,
  WorldEvent,
} from '../shared/types';
import { CITY_RIVALS, getPoliceAgencyName, getRivalThreatStatus, WEAPON_SPECS } from './Catalog';
import type { CityMap } from './CityMap';

export class RivalSystem {
  private spec: CityRivalSpec = CITY_RIVALS.leonida_bay;
  private nextId = 1;
  private nextProjId = 1;
  private syncTimer = 0;
  private spotToastCd = 0;
  private allyToastCd = 0;

  reset(spec: CityRivalSpec = CITY_RIVALS.leonida_bay): void {
    this.spec = spec;
    this.syncTimer = 0;
    this.spotToastCd = 0;
    this.allyToastCd = 0;
  }

  getSpec(): CityRivalSpec {
    return this.spec;
  }

  /** Spawns a rival gangster configured for a given city faction. */
  spawnRival(
    x: number,
    y: number,
    weapon: WeaponId = 'pulse_pistol',
    maxHealth = 65,
    state: NpcEntity['state'] = 'wander',
  ): NpcEntity {
    return {
      id: `rival_${this.nextId++}`,
      role: 'rival',
      rivalFactionId: this.spec.id,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      health: maxHealth,
      maxHealth,
      color: this.spec.jacketColor,
      accentColor: this.spec.accentColor,
      state,
      stateTimer: 2 + Math.random() * 4,
      fireCooldown: 0.4 + Math.random() * 0.5,
      walkPhase: Math.random() * 10,
      carriedWeapon: weapon,
    };
  }

  step(
    city: CityMap,
    player: PlayerState,
    npcs: NpcEntity[],
    projectiles: ProjectileEntity[],
    wanted: WantedState,
    streetRep: number,
    isProminent: boolean,
    dt: number,
    events: WorldEvent[],
    onMeleeHitPlayer?: (damage: number) => void,
  ): void {
    this.spotToastCd = Math.max(0, this.spotToastCd - dt);
    this.allyToastCd = Math.max(0, this.allyToastCd - dt);

    // If the player broke a red-line law and has active stars, nearby backup cops revert to standard pursuit
    if (wanted.stars > 0) {
      for (const n of npcs) {
        if (n.role === 'officer' && n.isPoliceAlly) {
          n.isPoliceAlly = false;
        }
      }
    }

    const threat = getRivalThreatStatus(streetRep, this.spec);
    const allowedDistricts =
      threat.level === 'hunted'
        ? [...this.spec.turfDistricts, ...this.spec.contestedDistricts]
        : [...this.spec.turfDistricts];

    // 1. Maintain turf population dynamically near rival neighborhoods
    this.syncTimer -= dt;
    if (this.syncTimer <= 0) {
      this.syncTimer = 1.1;
      for (let i = npcs.length - 1; i >= 0; i--) {
        const n = npcs[i];
        if (n.isIndoor || n.role !== 'rival' || n.missionTag) continue;
        if (dist(player.x, player.y, n.x, n.y) > 1650) {
          npcs.splice(i, 1);
        }
      }

      const targetCount = threat.level === 'hunted' ? 6 : threat.level === 'marked' ? 4 : 2;
      const activeRivals = npcs.filter((n) => !n.isIndoor && n.role === 'rival' && !n.missionTag).length;
      let needed = Math.max(0, targetCount - activeRivals);

      for (let attempt = 0; attempt < 22 && needed > 0; attempt++) {
        const pt = city.sampleSidewalkSpawn(player.x, player.y, 260, 1250);
        if (!pt) continue;
        const dName = city.getDistrictAt(pt.x, pt.y);
        if (!allowedDistricts.includes(dName)) continue;
        if (city.getWaterInfoAt(pt.x, pt.y).inWater) continue;
        if (city.resolveCircleCollision(pt.x, pt.y, 12).collided) continue;

        const isHunted = threat.level === 'hunted';
        npcs.push(
          this.spawnRival(
            pt.x,
            pt.y,
            isHunted && attempt % 2 === 0 ? 'plasma_smg' : 'pulse_pistol',
            isHunted ? 85 : 65,
            'wander',
          ),
        );
        needed -= 1;
      }
    }

    // 2. Step Rival Gang behavior & Street Cred threat escalation
    const playerDistrict = city.getDistrictAt(player.x, player.y);
    const detectRange = threat.level === 'hunted' ? 370 : threat.level === 'marked' ? 270 : 0;

    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      if (npc.isIndoor || npc.role !== 'rival' || npc.missionTag) continue;

      if (npc.fallTimer && npc.fallTimer > 0) {
        npc.fallTimer = Math.max(0, npc.fallTimer - dt);
        continue;
      }

      npc.stateTimer -= dt;
      npc.fireCooldown = Math.max(0, npc.fireCooldown - dt);

      const dToPlayer = dist(npc.x, npc.y, player.x, player.y);
      const hasSight =
        dToPlayer <= Math.max(380, detectRange) &&
        !city.rayHitsBuilding(npc.x, npc.y, player.x, player.y);

      if (detectRange > 0 && npc.state === 'wander' && dToPlayer <= detectRange && hasSight) {
        const npcDistrict = city.getDistrictAt(npc.x, npc.y);
        const onRivalTurf =
          allowedDistricts.includes(playerDistrict) || allowedDistricts.includes(npcDistrict);
        if (onRivalTurf) {
          npc.state = 'attack';
          npc.stateTimer = 14;
          if (this.spotToastCd <= 0) {
            this.spotToastCd = 16;
            events.push({
              type: 'toast',
              text:
                threat.level === 'hunted'
                  ? `⚠ ${this.spec.shortName} HIT SQUAD LOCKED ONTO YOU!`
                  : `⚠ ${this.spec.shortName} SPOTTED YOU ON THEIR TURF!`,
              tone: 'alert',
            });
          }
          if (threat.level === 'hunted') {
            const rallyR2 = 320 * 320;
            for (const ally of npcs) {
              if (!ally.isIndoor && ally.role === 'rival' && distSq(npc.x, npc.y, ally.x, ally.y) <= rallyR2) {
                ally.state = 'attack';
                ally.stateTimer = Math.max(ally.stateTimer, 12);
              }
            }
          }
        }
      }

      if (npc.state === 'attack' || npc.state === 'pursue') {
        if (dToPlayer > 680 || (npc.stateTimer <= 0 && dToPlayer > 360)) {
          npc.state = 'wander';
          npc.stateTimer = 3.0;
          continue;
        }
        npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x);
        const speed = dToPlayer > 145 ? 84 : dToPlayer > 72 ? 42 : 0;
        if (speed > 0) {
          npc.vx = Math.cos(npc.angle) * speed;
          npc.vy = Math.sin(npc.angle) * speed;
          const nextX = npc.x + npc.vx * dt;
          const nextY = npc.y + npc.vy * dt;
          const water = city.getWaterInfoAt(nextX, nextY);
          if (!water.inWater || water.depth < 0.8) {
            npc.x = nextX;
            npc.y = nextY;
          }
          const col = city.resolveCircleCollision(npc.x, npc.y, 10);
          npc.x = col.x;
          npc.y = col.y;
          npc.walkPhase += speed * dt * 0.08;
        } else {
          npc.vx = 0;
          npc.vy = 0;
        }

        const wId: WeaponId = npc.carriedWeapon ?? 'pulse_pistol';
        if (dToPlayer <= 34 && !player.vehicleId && !player.jacking && npc.fireCooldown <= 0) {
          npc.fireCooldown = 0.95;
          onMeleeHitPlayer?.(9);
          events.push({ type: 'impact', x: player.x, y: player.y, color: '#fbbf24', intensity: 0.6 });
        } else if (dToPlayer > 34 && dToPlayer <= 350 && hasSight && npc.fireCooldown <= 0) {
          const isSmg = wId === 'plasma_smg';
          npc.fireCooldown = isSmg ? 0.68 : 1.1;
          const aimA = npc.angle + (Math.random() - 0.5) * 0.22;
          const wSpec = WEAPON_SPECS[wId];
          projectiles.push({
            id: `rv_proj_${this.nextProjId++}`,
            owner: 'enemy',
            weaponId: wId,
            x: npc.x + Math.cos(aimA) * 14,
            y: npc.y + Math.sin(aimA) * 14,
            vx: Math.cos(aimA) * 475,
            vy: Math.sin(aimA) * 475,
            life: 0.85,
            maxLife: 0.85,
            damage: 6,
            color: wSpec.color,
            isEmp: false,
            empRadius: 0,
          });
          events.push({ type: 'shot', x: npc.x, y: npc.y, angle: aimA, weaponId: wId, color: wSpec.color });
        }
        continue;
      }

      // Calm turf patrol
      if (npc.stateTimer <= 0) {
        npc.state = 'wander';
        npc.stateTimer = 2.6 + Math.random() * 3.8;
        npc.angle += (Math.random() - 0.5) * Math.PI * 1.1;
      }
      const speed = 32;
      npc.vx = Math.cos(npc.angle) * speed;
      npc.vy = Math.sin(npc.angle) * speed;
      const nx = npc.x + npc.vx * dt;
      const ny = npc.y + npc.vy * dt;
      const waterNext = city.getWaterInfoAt(nx, ny);
      const nextDist = city.getDistrictAt(nx, ny);
      if (city.isOnRoad(nx, ny) || waterNext.inWater || !allowedDistricts.includes(nextDist)) {
        npc.angle += Math.PI * 0.78;
        npc.stateTimer = 1.4;
      } else {
        npc.x = nx;
        npc.y = ny;
      }
      const res = city.resolveCircleCollision(npc.x, npc.y, 10);
      if (res.collided) {
        npc.x = res.x;
        npc.y = res.y;
        npc.angle += Math.PI * 0.65;
      }
      npc.walkPhase += speed * dt * 0.08;
    }

    // 3. Prominent Citizen Police Backing (0★ Wanted): nearby officers actively defend against rival ambushes
    const hostileRivalsNearby = npcs.filter(
      (n) => !n.isIndoor && n.role === 'rival' && n.state === 'attack' && dist(n.x, n.y, player.x, player.y) <= 440,
    );
    const allRivalsNearby = npcs.filter(
      (n) => !n.isIndoor && n.role === 'rival' && dist(n.x, n.y, player.x, player.y) <= 520,
    );

    if (isProminent && wanted.stars === 0 && hostileRivalsNearby.length > 0) {
      const currentAllies = npcs.filter((n) => n.role === 'officer' && n.isPoliceAlly && n.health > 0);
      let alliesNeeded = Math.max(0, 2 - currentAllies.length);
      if (alliesNeeded > 0 && this.allyToastCd <= 0) {
        this.allyToastCd = 18;
        events.push({
          type: 'toast',
          text: `★ PROMINENT CITIZEN — ${getPoliceAgencyName(this.spec.cityId)} ENGAGING ${this.spec.shortName}!`,
          tone: 'neon',
        });
      }
      for (let attempt = 0; attempt < 10 && alliesNeeded > 0; attempt++) {
        const ang = (attempt / 10) * Math.PI * 2 + Math.random() * 0.5;
        const rad = 140 + (attempt % 3) * 48;
        const candX = player.x + Math.cos(ang) * rad;
        const candY = player.y + Math.sin(ang) * rad;
        if (city.getWaterInfoAt(candX, candY).inWater) continue;
        const safe = city.resolveCircleCollision(candX, candY, 12);
        npcs.push({
          id: `cop_ally_${this.nextId++}`,
          role: 'officer',
          isPoliceAlly: true,
          x: safe.x,
          y: safe.y,
          z: 0,
          vx: 0,
          vy: 0,
          angle: Math.atan2(hostileRivalsNearby[0].y - safe.y, hostileRivalsNearby[0].x - safe.x),
          health: 120,
          maxHealth: 120,
          color: '#172554',
          accentColor: '#38bdf8',
          state: 'attack',
          stateTimer: 12,
          fireCooldown: 0.25,
          walkPhase: 0,
          carriedWeapon: 'pulse_pistol',
        });
        alliesNeeded -= 1;
      }
    }

    for (let i = npcs.length - 1; i >= 0; i--) {
      const cop = npcs[i];
      if (cop.role !== 'officer' || !cop.isPoliceAlly) continue;
      if (!isProminent || wanted.stars > 0 || allRivalsNearby.length === 0) {
        npcs.splice(i, 1);
        continue;
      }

      // Target nearest hostile rival first, fallback to nearest rival within 520u
      const pool = hostileRivalsNearby.length > 0 ? hostileRivalsNearby : allRivalsNearby;
      let target = pool[0];
      let bestD = dist(cop.x, cop.y, target.x, target.y);
      for (let k = 1; k < pool.length; k++) {
        const candD = dist(cop.x, cop.y, pool[k].x, pool[k].y);
        if (candD < bestD) {
          bestD = candD;
          target = pool[k];
        }
      }

      cop.angle = Math.atan2(target.y - cop.y, target.x - cop.x);
      cop.fireCooldown = Math.max(0, cop.fireCooldown - dt);
      const speed = bestD > 110 ? 132 : 0;
      if (speed > 0) {
        cop.vx = Math.cos(cop.angle) * speed;
        cop.vy = Math.sin(cop.angle) * speed;
        const nextX = cop.x + cop.vx * dt;
        const nextY = cop.y + cop.vy * dt;
        if (!city.getWaterInfoAt(nextX, nextY).inWater) {
          cop.x = nextX;
          cop.y = nextY;
        }
        const safe = city.resolveCircleCollision(cop.x, cop.y, 11);
        cop.x = safe.x;
        cop.y = safe.y;
        cop.walkPhase += speed * dt * 0.08;
      } else {
        cop.vx = 0;
        cop.vy = 0;
      }

      if (bestD <= 380 && cop.fireCooldown <= 0 && !city.rayHitsBuilding(cop.x, cop.y, target.x, target.y)) {
        cop.fireCooldown = 0.65;
        projectiles.push({
          id: `ally_proj_${this.nextProjId++}`,
          owner: 'police_ally',
          weaponId: 'pulse_pistol',
          x: cop.x + Math.cos(cop.angle) * 14,
          y: cop.y + Math.sin(cop.angle) * 14,
          vx: Math.cos(cop.angle) * 520,
          vy: Math.sin(cop.angle) * 520,
          life: 0.85,
          maxLife: 0.85,
          damage: 24,
          color: '#38bdf8',
          isEmp: false,
          empRadius: 0,
        });
        events.push({
          type: 'shot',
          x: cop.x,
          y: cop.y,
          angle: cop.angle,
          weaponId: 'pulse_pistol',
          color: '#38bdf8',
        });
      }
    }
  }
}
