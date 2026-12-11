/**
 * Deep module for PG-13 neon arcade combat, EMP blasts, hostile rogue drones, and pickups.
 *
 * Design notes:
 * - Keeps combat punchy and tactical without graphic violence: civilians get non-lethally
 *   stunned (with Wanted heat penalty), while rogue security drones short-circuit into
 *   neon sparks and drop cash/armor pickups.
 * - EMP Launcher creates an area pulse that disables Neon PD Interceptors for 6 seconds,
 *   giving Jon Jon a signature GTA-style escape gadget.
 */

import { dist, distSq } from '../shared/math';
import type {
  DynamicPropEntity,
  NpcEntity,
  PickupEntity,
  PlayerState,
  ProjectileEntity,
  PursuitChopperState,
  Vec2,
  VehicleEntity,
  WantedState,
  WorldEvent,
  WorldStats,
} from '../shared/types';
import { getPoliceAgencyName, WEAPON_SPECS } from './Catalog';
import type { CityMap } from './CityMap';
import { applyVehicleDamage, getVehicleCollisionRadius, PLAYER_RADIUS } from './Physics';
import type { TrafficSystem } from './TrafficSystem';
import type { WantedSystem } from './WantedSystem';

export function findExternalWitness(
  x: number,
  y: number,
  excludeNpcId: string | null,
  isLoud: boolean,
  npcs: NpcEntity[],
  vehicles: VehicleEntity[],
  city?: CityMap,
): { witnessed: boolean; isPolice: boolean; label: string } {
  const policeLabel = getPoliceAgencyName(city?.cityId ?? 'leonida_bay');
  const copR2 = 440 * 440;
  for (const npc of npcs) {
    if (npc.role === 'officer' && npc.health > 0 && distSq(npc.x, npc.y, x, y) <= copR2) {
      return { witnessed: true, isPolice: true, label: policeLabel };
    }
  }
  for (const v of vehicles) {
    if (v.driver === 'police' && !v.wrecked && !v.sinking && distSq(v.x, v.y, x, y) <= copR2) {
      return { witnessed: true, isPolice: true, label: policeLabel };
    }
  }

  const pedRange = isLoud ? 360 : 250;
  const pedR2 = pedRange * pedRange;
  for (const npc of npcs) {
    if (npc.isIndoor || npc.role !== 'civilian' || npc.id === excludeNpcId || npc.health <= 0) continue;
    if (distSq(npc.x, npc.y, x, y) <= pedR2) {
      if (isLoud || !city || !city.rayHitsBuilding(npc.x, npc.y, x, y)) {
        return { witnessed: true, isPolice: false, label: 'BYSTANDER' };
      }
    }
  }

  const carRange = isLoud ? 340 : 240;
  const carR2 = carRange * carRange;
  for (const v of vehicles) {
    if (v.driver !== 'traffic' || v.wrecked || v.sinking) continue;
    if (distSq(v.x, v.y, x, y) <= carR2) {
      if (isLoud || !city || !city.rayHitsBuilding(v.x, v.y, x, y)) {
        return { witnessed: true, isPolice: false, label: 'PASSING DRIVER' };
      }
    }
  }

  return { witnessed: false, isPolice: false, label: '' };
}

export class CombatSystem {
  private nextId = 1;

  /** Fires Jon Jon's active gadget/weapon if off cooldown and ammo permits. */
  tryPlayerFire(
    player: PlayerState,
    aimAngle: number,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    projectiles: ProjectileEntity[],
    wanted: WantedState,
    stats: WorldStats,
    traffic: TrafficSystem,
    wantedSystem: WantedSystem,
    events: WorldEvent[],
    city?: CityMap,
    witnessOrigin?: Vec2,
    aimZone: 'upper' | 'lower' = 'upper',
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): boolean {
    if (player.fireCooldown > 0 || player.isSwimming) return false;
    const spec = WEAPON_SPECS[player.activeWeapon];

    if (!spec.isMelee && spec.id !== 'pulse_pistol') {
      if ((player.ammo[spec.id] ?? 0) <= 0) {
        const armoryLabel =
          !city || city.cityId === 'leonida_bay'
            ? 'SAN BOHR GUN & TACTICAL'
            : 'OSHKOSH GUN & TACTICAL';
        events.push({
          type: 'toast',
          text: `${spec.name.toUpperCase()} EMPTY — VISIT ${armoryLabel}`,
          tone: 'alert',
        });
        player.fireCooldown = 0.4;
        return false;
      }
      player.ammo[spec.id] = Math.max(0, player.ammo[spec.id] - 1);
    }

    const wOrigin = witnessOrigin ?? { x: player.x, y: player.y };
    player.fireCooldown = spec.fireCooldown;
    const fightEnergyCost = spec.isMelee ? 4.5 : 1.5;
    player.energy = Math.max(0, player.energy - fightEnergyCost);
    player.stamina = player.energy;
    if (!spec.silent) {
      player.intimidateTimer = 8.0; // Gunfire intimidates nearby drivers so they won't fight back!
      events.push({
        type: 'shot',
        x: player.x + Math.cos(aimAngle) * 16,
        y: player.y + Math.sin(aimAngle) * 16,
        angle: aimAngle,
        weaponId: spec.id,
        color: spec.color,
      });
      traffic.alertCiviliansNear(npcs, wOrigin.x, wOrigin.y, spec.isThrowable ? 220 : 340, vehicles);
    } else {
      events.push({
        type: 'melee_swing',
        x: player.x + Math.cos(aimAngle) * 14,
        y: player.y + Math.sin(aimAngle) * 14,
        weaponId: spec.id,
      });
    }

    // Police officers NEVER run away when fired at — gunfire near any officer/cruiser immediately escalates to 2★ return fire!
    // Prominent Citizens defending themselves against rival crew members at 0★ do not provoke nearby Neon PD.
    const defendingAgainstRival =
      isProminent &&
      wanted.stars === 0 &&
      npcs.some(
        (n) =>
          !n.isIndoor &&
          n.role === 'rival' &&
          n.health > 0 &&
          distSq(n.x, n.y, wOrigin.x, wOrigin.y) <= 440 * 440,
      );
    if (!spec.silent && !defendingAgainstRival) {
      const copAlertR2 = 380 * 380;
      let provokedPolice = false;
      for (const npc of npcs) {
        if (npc.role === 'officer' && !npc.isPoliceAlly && distSq(npc.x, npc.y, wOrigin.x, wOrigin.y) <= copAlertR2) {
          npc.state = 'attack';
          npc.panicking = false;
          npc.fireCooldown = Math.min(npc.fireCooldown, 0.25);
          provokedPolice = true;
        }
      }
      for (const v of vehicles) {
        if (v.driver === 'police' && distSq(v.x, v.y, wOrigin.x, wOrigin.y) <= copAlertR2) {
          provokedPolice = true;
        }
      }
      if (provokedPolice) {
        wantedSystem.addHeat(wanted, 22, wOrigin.x, wOrigin.y, stats, events, 2);
      }
    }

    if (spec.isMelee) {
      this.performMeleeSweep(
        player,
        aimAngle,
        spec.range,
        spec.damage,
        npcs,
        vehicles,
        wanted,
        stats,
        wantedSystem,
        events,
        city,
        isProminent,
        onRivalEliminated,
      );
      return true;
    }

    // Arcing, bouncing 3D Concussion / Frag Grenade throwable!
    if (spec.isThrowable) {
      projectiles.push({
        id: `gren_${this.nextId++}`,
        owner: 'player',
        weaponId: spec.id,
        x: player.x + Math.cos(aimAngle) * 16,
        y: player.y + Math.sin(aimAngle) * 16,
        z: 18,
        vx: Math.cos(aimAngle) * spec.projectileSpeed,
        vy: Math.sin(aimAngle) * spec.projectileSpeed,
        vz: 155,
        life: 1.9,
        maxLife: 1.9,
        damage: spec.damage,
        color: spec.color,
        isEmp: false,
        empRadius: 0,
        isGrenade: true,
        blastRadius: spec.blastRadius ?? 145,
      });
      return true;
    }

    // Supports single shots (Pistol/SMG/Carbine/EMP) AND 5-pellet Scatter Shotgun spread!
    const pelletCount = spec.pellets ?? 1;
    const maxLife = spec.range / spec.projectileSpeed;
    for (let k = 0; k < pelletCount; k++) {
      const fanOffset =
        pelletCount > 1
          ? ((k / (pelletCount - 1)) - 0.5) * spec.spreadRad + (Math.random() - 0.5) * 0.05
          : (Math.random() - 0.5) * spec.spreadRad;
      const finalAngle = aimAngle + fanOffset;
      projectiles.push({
        id: `proj_${this.nextId++}`,
        owner: 'player',
        weaponId: spec.id,
        x: player.x + Math.cos(finalAngle) * 18,
        y: player.y + Math.sin(finalAngle) * 18,
        vx: Math.cos(finalAngle) * spec.projectileSpeed,
        vy: Math.sin(finalAngle) * spec.projectileSpeed,
        life: maxLife,
        maxLife,
        damage: spec.damage,
        color: spec.color,
        isEmp: Boolean(spec.isEmp),
        empRadius: spec.empRadius ?? 0,
        hitZone: aimZone,
      });
    }

    return true;
  }

  /** Steps indoor shop projectiles against interior walls & indoor cashiers. */
  stepIndoorProjectiles(
    player: PlayerState,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    projectiles: ProjectileEntity[],
    pickups: PickupEntity[],
    wanted: WantedState,
    stats: WorldStats,
    city: CityMap,
    wantedSystem: WantedSystem,
    dt: number,
    events: WorldEvent[],
    bounds: { minX: number; maxX: number; minY: number; maxY: number },
    witnessOrigin: Vec2,
  ): void {
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (p.x >= -500) continue;
      p.life -= dt;

      if (p.isGrenade) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vz = (p.vz ?? 0) - 340 * dt;
        p.z = (p.z ?? 12) + p.vz * dt;
        if (p.z <= 3) {
          const hitHard = Math.abs(p.vz) > 40;
          p.z = 3;
          p.vz = Math.abs(p.vz) > 35 ? -p.vz * 0.45 : 0;
          p.vx *= 0.76;
          p.vy *= 0.76;
          if (hitHard) events.push({ type: 'grenade_bounce', x: p.x, y: p.y });
        }
        if (p.x < bounds.minX + 6 || p.x > bounds.maxX - 6) {
          p.x = Math.max(bounds.minX + 6, Math.min(bounds.maxX - 6, p.x));
          p.vx *= -0.5;
        }
        if (p.y < bounds.minY + 6 || p.y > bounds.maxY - 6) {
          p.y = Math.max(bounds.minY + 6, Math.min(bounds.maxY - 6, p.y));
          p.vy *= -0.5;
        }
        if (p.life <= 0) {
          events.push({ type: 'explosion', x: p.x, y: p.y, radius: p.blastRadius ?? 120, color: '#ff6b00' });
          const r2 = (p.blastRadius ?? 120) ** 2;
          for (let ni = npcs.length - 1; ni >= 0; ni--) {
            const npc = npcs[ni];
            if (!npc.isIndoor) continue;
            if (distSq(p.x, p.y, npc.x, npc.y) <= r2) {
              this.damageNpc(npc, ni, p.damage, npcs, pickups, vehicles, wanted, stats, wantedSystem, events, city, true);
            }
          }
          const w = findExternalWitness(witnessOrigin.x, witnessOrigin.y, null, true, npcs, vehicles, city);
          if (w.witnessed) {
            wantedSystem.addHeat(wanted, w.isPolice ? 28 : 16, witnessOrigin.x, witnessOrigin.y, stats, events, w.isPolice ? 2 : 1);
          }
          projectiles.splice(i, 1);
        }
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      let remove = p.life <= 0;

      if (
        !remove &&
        (p.x <= bounds.minX + 4 || p.x >= bounds.maxX - 4 || p.y <= bounds.minY + 4 || p.y >= bounds.maxY - 4)
      ) {
        events.push({ type: 'impact', x: p.x, y: p.y, color: p.color, intensity: 0.45 });
        remove = true;
      }

      if (!remove && p.owner === 'player') {
        for (let ni = npcs.length - 1; ni >= 0; ni--) {
          const npc = npcs[ni];
          if (!npc.isIndoor || npc.stationId === 'gun_shop_clerk' || npc.health <= 0) continue;
          if (distSq(p.x, p.y, npc.x, npc.y) <= 18 * 18) {
            const effDmg = this.computeFirearmHitDamage(p, npc);
            const wasAlive = npc.health > 0;
            this.damageNpc(npc, ni, effDmg, npcs, pickups, vehicles, wanted, stats, wantedSystem, events, city, true);
            if (wasAlive && npc.health > 0) {
              events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: p.vx * 0.14, vy: p.vy * 0.14 });
            }
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        projectiles.splice(i, 1);
      }
    }
  }

  /** Steps projectiles, bouncing grenades, hostile drone AI, and collectible/world pickups. */
  step(
    player: PlayerState,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    projectiles: ProjectileEntity[],
    pickups: PickupEntity[],
    wanted: WantedState,
    stats: WorldStats,
    city: CityMap,
    traffic: TrafficSystem,
    wantedSystem: WantedSystem,
    dt: number,
    events: WorldEvent[],
    chopper?: PursuitChopperState | null,
    destroyedMarketStallIds?: string[],
    dynamicProps?: DynamicPropEntity[],
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): { playerKnockedOut: boolean } {
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    let playerKnockedOut = false;

    // 1. Step hostile drones & civilians fighting back bare-handed
    for (const npc of npcs) {
      if (npc.role === 'rogue_drone') {
        this.stepRogueDrone(npc, player, projectiles, city, dt, events);
      } else if (npc.role === 'civilian' && npc.state === 'attack') {
        npc.fireCooldown = Math.max(0, npc.fireCooldown - dt);
        const dToPlayer = dist(npc.x, npc.y, player.x, player.y);
        const hasGun =
          npc.carriedWeapon === 'pulse_pistol' ||
          npc.carriedWeapon === 'plasma_smg' ||
          npc.carriedWeapon === 'scatter_shotgun';
        if (
          hasGun &&
          !player.vehicleId &&
          !player.jacking &&
          dToPlayer > 36 &&
          dToPlayer <= 260 &&
          npc.fireCooldown <= 0 &&
          !city.rayHitsBuilding(npc.x, npc.y, player.x, player.y)
        ) {
          // Armed civilian who fights back fires defensive shots!
          npc.fireCooldown = 1.25;
          const aimA = Math.atan2(player.y - npc.y, player.x - npc.x) + (Math.random() - 0.5) * 0.28;
          const spec = WEAPON_SPECS[npc.carriedWeapon!];
          projectiles.push({
            id: `pr_${this.nextId++}`,
            owner: 'enemy',
            weaponId: npc.carriedWeapon!,
            x: npc.x + Math.cos(aimA) * 14,
            y: npc.y + Math.sin(aimA) * 14,
            vx: Math.cos(aimA) * 560,
            vy: Math.sin(aimA) * 560,
            life: 0.7,
            maxLife: 0.7,
            damage: 7,
            color: spec.color,
            isEmp: false,
            empRadius: 0,
          });
          events.push({ type: 'shot', x: npc.x, y: npc.y, angle: aimA, weaponId: npc.carriedWeapon!, color: spec.color });
        } else if (!player.vehicleId && !player.jacking && dToPlayer <= 34 && npc.fireCooldown <= 0) {
          npc.fireCooldown = 0.95;
          const meleeDmg = npc.carriedWeapon === 'stun_baton' ? 12 : 8;
          if (this.damagePlayer(player, meleeDmg)) {
            playerKnockedOut = true;
          }
          player.energy = Math.max(0, player.energy - 6);
          player.stamina = player.energy;
          events.push({ type: 'impact', x: player.x, y: player.y, color: '#facc15', intensity: 0.55 });
        }
      }
    }

    // 2. Step projectiles & bouncing 3D grenades
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      const prevX = p.x;
      const prevY = p.y;

      if (p.isGrenade) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vz = (p.vz ?? 0) - 340 * dt;
        p.z = (p.z ?? 12) + p.vz * dt;
        if (p.z <= 3) {
          const hitHard = Math.abs(p.vz) > 40;
          p.z = 3;
          p.vz = Math.abs(p.vz) > 35 ? -p.vz * 0.45 : 0;
          p.vx *= 0.76;
          p.vy *= 0.76;
          if (hitHard) {
            events.push({ type: 'grenade_bounce', x: p.x, y: p.y });
          }
        }
        if (city.rayHitsBuilding(prevX, prevY, p.x, p.y)) {
          p.x = prevX;
          p.y = prevY;
          p.vx *= -0.5;
          p.vy *= -0.5;
        }
        if (p.life <= 0) {
          this.triggerExplosion(
            p.x,
            p.y,
            p.blastRadius ?? 165,
            p.damage,
            player,
            npcs,
            vehicles,
            wanted,
            stats,
            wantedSystem,
            events,
            city,
            destroyedMarketStallIds,
            dynamicProps,
            isProminent,
            onRivalEliminated,
          );
          projectiles.splice(i, 1);
        }
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      let remove = p.life <= 0;

      // Building hit
      if (!remove && city.rayHitsBuilding(prevX, prevY, p.x, p.y)) {
        if (p.isEmp) {
          this.triggerEmpBlast(
            p.x,
            p.y,
            p.empRadius,
            p.damage,
            npcs,
            vehicles,
            wanted,
            stats,
            wantedSystem,
            events,
            chopper,
            city,
            isProminent,
            onRivalEliminated,
          );
        } else {
          events.push({ type: 'impact', x: p.x, y: p.y, color: p.color, intensity: 0.55 });
        }
        remove = true;
      }

      // 5★ Pursuit Chopper disruption (Carbine or EMP shots near chopper!)
      if (!remove && p.owner === 'player' && chopper && chopper.active && (p.isEmp || p.weaponId === 'pulse_carbine')) {
        if (distSq(p.x, p.y, chopper.x, chopper.y) <= 78 * 78) {
          if (p.isEmp) {
            chopper.empDisabledTimer = 7.0;
            events.push({ type: 'emp_blast', x: chopper.x, y: chopper.y, radius: 130 });
            events.push({ type: 'toast', text: 'PURSUIT CHOPPER EMP-DISRUPTED!', tone: 'neon' });
          } else {
            chopper.health -= p.damage;
            events.push({ type: 'impact', x: chopper.x, y: chopper.y, color: '#fbbf24', intensity: 0.9 });
            if (chopper.health <= 0) {
              chopper.active = false;
              events.push({ type: 'explosion', x: chopper.x, y: chopper.y, radius: 130, color: '#ff6b00' });
              events.push({ type: 'toast', text: 'PURSUIT CHOPPER FORCED TO RETREAT!', tone: 'gold' });
            }
          }
          remove = true;
        }
      }

      // Player projectiles hitting NPCs or Vehicles
      if (!remove && p.owner === 'player') {
        for (let ni = npcs.length - 1; ni >= 0; ni--) {
          const npc = npcs[ni];
          if (distSq(p.x, p.y, npc.x, npc.y) <= 18 * 18) {
            if (p.isEmp) {
              this.triggerEmpBlast(
                p.x,
                p.y,
                p.empRadius,
                p.damage,
                npcs,
                vehicles,
                wanted,
                stats,
                wantedSystem,
                events,
                chopper,
                city,
                isProminent,
                onRivalEliminated,
              );
            } else {
              const wasAlive = npc.health > 0;
              const isHuman = npc.role !== 'rogue_drone';
              const effDmg = isHuman ? this.computeFirearmHitDamage(p, npc) : p.damage;
              this.damageNpc(
                npc,
                ni,
                effDmg,
                npcs,
                pickups,
                vehicles,
                wanted,
                stats,
                wantedSystem,
                events,
                city,
                true,
                isProminent,
                onRivalEliminated,
              );
              if (isHuman && wasAlive && npc.health > 0) {
                // Non-lethal gunshot hit still triggers a directional crimson splatter puff!
                events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: p.vx * 0.14, vy: p.vy * 0.14 });
              } else if (!isHuman) {
                events.push({ type: 'impact', x: p.x, y: p.y, color: p.color, intensity: 0.7 });
              }
            }
            remove = true;
            break;
          }
        }
      }

      if (!remove && p.owner === 'player') {
        for (const v of vehicles) {
          if (v.id === player.vehicleId) continue;
          const r = getVehicleCollisionRadius(v);
          if (distSq(p.x, p.y, v.x, v.y) <= r * r) {
            if (p.isEmp) {
              this.triggerEmpBlast(
                p.x,
                p.y,
                p.empRadius,
                p.damage,
                npcs,
                vehicles,
                wanted,
                stats,
                wantedSystem,
                events,
                chopper,
                city,
                isProminent,
                onRivalEliminated,
              );
            } else {
              applyVehicleDamage(v, p.damage * 0.75, events);
              events.push({ type: 'impact', x: p.x, y: p.y, color: p.color, intensity: 0.7 });
              if (v.driver === 'traffic') {
                if (v.kind === 'street_bike') {
                  // Shooting an exposed motorcyclist kills them cleanly on impact with blood splatter!
                  v.driver = 'none';
                  v.vx *= 0.65;
                  v.vy *= 0.65;
                  events.push({
                    type: 'ped_hit',
                    x: v.x,
                    y: v.y,
                    vx: v.vx * 0.4,
                    vy: v.vy * 0.4,
                  });
                  events.push({
                    type: 'npc_yelp',
                    x: v.x,
                    y: v.y,
                    pitch: 1.0,
                    kind: 'hit',
                  });
                  pickups.push({
                    id: `pk_${this.nextId++}`,
                    kind: 'cash',
                    x: v.x,
                    y: v.y,
                    amount: 35,
                    life: 20,
                  });
                  wantedSystem.addHeat(wanted, 16, player.x, player.y, stats, events, 1);
                } else {
                  // Shooting a closed civilian car makes the terrified driver tumble out & run away!
                  traffic.bailDriverFromCar(v, npcs);
                  wantedSystem.addHeat(wanted, 10, player.x, player.y, stats, events);
                }
              } else if (v.driver === 'police') {
                wantedSystem.addHeat(wanted, 24, player.x, player.y, stats, events, 2);
              }
            }
            remove = true;
            break;
          }
        }
      }

      // Allied Neon PD backup projectiles strictly target rival gang members with zero Wanted escalation
      if (!remove && p.owner === 'police_ally') {
        for (let ni = npcs.length - 1; ni >= 0; ni--) {
          const npc = npcs[ni];
          if (npc.isIndoor || npc.role !== 'rival') continue;
          if (distSq(p.x, p.y, npc.x, npc.y) <= 18 * 18) {
            const wasAlive = npc.health > 0;
            npc.health -= p.damage;
            if (npc.health <= 0) {
              npcs.splice(ni, 1);
              events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: 0, vy: 0 });
              if (Math.random() < 0.75) {
                events.push({ type: 'npc_yelp', x: npc.x, y: npc.y, pitch: npcVoicePitch(npc.id), kind: 'hit' });
              }
              pickups.push({
                id: `pk_${this.nextId++}`,
                kind: 'cash',
                x: npc.x,
                y: npc.y,
                amount: 35 + Math.floor(Math.random() * 61),
                life: 26,
              });
              onRivalEliminated?.(npc);
            } else if (wasAlive) {
              npc.state = 'attack';
              npc.panicking = false;
              npc.stateTimer = 14;
              events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: p.vx * 0.14, vy: p.vy * 0.14 });
            }
            remove = true;
            break;
          }
        }
      }

      // Enemy projectiles hitting Jon Jon
      if (!remove && p.owner === 'enemy') {
        const hitRadius = player.vehicleId ? 28 : PLAYER_RADIUS + 4;
        if (distSq(p.x, p.y, player.x, player.y) <= hitRadius * hitRadius) {
          if (this.damagePlayer(player, p.damage)) {
            playerKnockedOut = true;
          }
          events.push({ type: 'impact', x: p.x, y: p.y, color: '#fb7185', intensity: 0.8 });
          remove = true;
        }
      }

      if (remove) {
        projectiles.splice(i, 1);
      }
    }

    // 3. Collect pickups (persistent world pickups don't expire)
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      if (!pk.worldSpotId) {
        pk.life -= dt;
        if (pk.life <= 0) {
          pickups.splice(i, 1);
          continue;
        }
      }
      const collectRadius = player.vehicleId ? 44 : 30;
      if (distSq(player.x, player.y, pk.x, pk.y) <= collectRadius * collectRadius) {
        this.applyPickup(player, pk, stats, events);
        pickups.splice(i, 1);
      }
    }

    return { playerKnockedOut: playerKnockedOut || player.health <= 0 };
  }

  /** Spawns a rogue security drone for missions or encounters. */
  spawnRogueDrone(x: number, y: number, missionTag?: NpcEntity['missionTag']): NpcEntity {
    return {
      id: `drone_${this.nextId++}`,
      role: 'rogue_drone',
      x,
      y,
      z: 18,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      health: 75,
      maxHealth: 75,
      color: '#fb7185',
      accentColor: '#facc15',
      state: 'pursue',
      stateTimer: 0,
      fireCooldown: 0.8 + Math.random() * 0.8,
      walkPhase: Math.random() * 10,
      missionTag,
    };
  }

  private performMeleeSweep(
    player: PlayerState,
    aimAngle: number,
    range: number,
    damage: number,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    wanted: WantedState,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    events: WorldEvent[],
    city?: CityMap,
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): void {
    const fx = Math.cos(aimAngle);
    const fy = Math.sin(aimAngle);

    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      const dx = npc.x - player.x;
      const dy = npc.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > range + 14) continue;
      const dot = d > 1e-4 ? (dx * fx + dy * fy) / d : 1;
      if (dot > 0.25) {
        this.damageNpc(npc, i, damage, npcs, [], vehicles, wanted, stats, wantedSystem, events, city, false, isProminent, onRivalEliminated);
        events.push({ type: 'impact', x: npc.x, y: npc.y, color: '#00f0ff', intensity: 0.8 });
      }
    }

    for (const v of vehicles) {
      if (v.id === player.vehicleId || v.wrecked || v.sinking) continue;
      if (dist(player.x, player.y, v.x, v.y) <= range + getVehicleCollisionRadius(v)) {
        // Melee hits (fists/baton) can dent a car down to 55% hull, NEVER ignite or blow it up!
        const minMeleeHull = v.maxHealth * 0.55;
        const allowedDmg = Math.max(0, Math.min(damage * 0.35, v.health - minMeleeHull));
        if (allowedDmg > 0) {
          applyVehicleDamage(v, allowedDmg, events);
        }
        events.push({ type: 'impact', x: v.x, y: v.y, color: '#94a3b8', intensity: 0.45 });
      }
    }
  }

  /** Triggers a fiery concussion/vehicle explosion shockwave affecting nearby NPCs, cars, scenery & player. */
  triggerExplosion(
    x: number,
    y: number,
    radius: number,
    damage: number,
    player: PlayerState,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    wanted: WantedState,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    events: WorldEvent[],
    city?: CityMap,
    destroyedMarketStallIds?: string[],
    dynamicProps?: DynamicPropEntity[],
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): void {
    events.push({ type: 'explosion', x, y, radius, color: '#ff6b00' });
    const r2 = radius * radius;

    // Destroy Farmers Market stalls caught in the blast (gone until Jon Jon respawns!)
    if (city && destroyedMarketStallIds) {
      const stallBlastR2 = (radius + 60) * (radius + 60);
      let destroyedNow = 0;
      for (const stall of city.marketStalls) {
        if (destroyedMarketStallIds.includes(stall.id)) continue;
        if (distSq(x, y, stall.x, stall.y) <= stallBlastR2) {
          destroyedMarketStallIds.push(stall.id);
          destroyedNow++;
          events.push({
            type: 'prop_smash',
            x: stall.x,
            y: stall.y,
            kind: 'umbrella',
            color: stall.canopyColor,
            intensity: 2.2,
          });
          events.push({
            type: 'explosion',
            x: stall.x,
            y: stall.y,
            radius: 75,
            color: '#f97316',
          });
        }
      }
      if (destroyedNow > 0) {
        wantedSystem.addHeat(wanted, 14 * destroyedNow, x, y, stats, events, 1);
        events.push({
          type: 'toast',
          text:
            destroyedNow === 1
              ? 'MARKET STALL BLOWN TO SMITHEREENS!'
              : `${destroyedNow} MARKET STALLS BLOWN TO SMITHEREENS!`,
          tone: 'alert',
        });
      }
    }

    // Blast nearby beach umbrellas, chairs, benches & lifeguard stands flying through the air!
    if (dynamicProps) {
      const propBlastR = radius + 85;
      const propBlastR2 = propBlastR * propBlastR;
      for (const pr of dynamicProps) {
        const d2 = distSq(x, y, pr.x, pr.y);
        if (d2 <= propBlastR2) {
          const d = Math.max(8, Math.sqrt(d2));
          const falloff = 1 - d / propBlastR;
          const nx = (pr.x - x) / d;
          const ny = (pr.y - y) / d;
          const impulse = 260 + 340 * falloff;
          pr.vx += nx * impulse;
          pr.vy += ny * impulse;
          pr.vz = Math.max(pr.vz, 175 + 210 * falloff);
          pr.knocked = true;
          pr.settled = false;
          pr.resetTimer = 18;
          pr.rotVx = (Math.random() - 0.5) * 8;
          pr.rotVz = (Math.random() - 0.5) * 8;
          events.push({
            type: 'prop_smash',
            x: pr.x,
            y: pr.y,
            kind: pr.kind,
            color: pr.color,
            intensity: 1.5,
          });
        }
      }
    }

    for (const v of vehicles) {
      if (v.wrecked || v.sinking) continue;
      const d2 = distSq(x, y, v.x, v.y);
      if (d2 <= r2) {
        const falloff = 1 - Math.sqrt(d2) / Math.max(1, radius);
        applyVehicleDamage(v, damage * (0.45 + 0.75 * falloff), events);
        if (v.driver === 'police' || v.driver === 'traffic') {
          wantedSystem.addHeat(wanted, 18, x, y, stats, events, v.driver === 'police' ? 2 : 1);
        }
      }
    }

    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      const d2 = distSq(x, y, npc.x, npc.y);
      if (d2 <= r2) {
        const falloff = 1 - Math.sqrt(d2) / Math.max(1, radius);
        this.damageNpc(
          npc,
          i,
          damage * (0.5 + 0.7 * falloff),
          npcs,
          [],
          vehicles,
          wanted,
          stats,
          wantedSystem,
          events,
          city,
          true,
          isProminent,
          onRivalEliminated,
        );
      }
    }

    // Hurt Jon Jon if standing too close to his own grenade or burning car blast!
    const pd2 = distSq(x, y, player.x, player.y);
    if (!player.vehicleId && pd2 <= (radius * 0.75) ** 2) {
      const falloff = 1 - Math.sqrt(pd2) / Math.max(1, radius * 0.75);
      this.damagePlayer(player, Math.round(38 * falloff));
    }
  }

  private triggerEmpBlast(
    x: number,
    y: number,
    radius: number,
    damage: number,
    npcs: NpcEntity[],
    vehicles: VehicleEntity[],
    wanted: WantedState,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    events: WorldEvent[],
    chopper?: PursuitChopperState | null,
    city?: CityMap,
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): void {
    events.push({ type: 'emp_blast', x, y, radius });
    const r2 = radius * radius;

    if (chopper && chopper.active && distSq(x, y, chopper.x, chopper.y) <= (radius + 60) ** 2) {
      chopper.empDisabledTimer = 7.0;
    }

    for (const v of vehicles) {
      if (v.driver === 'player') continue;
      if (distSq(x, y, v.x, v.y) <= r2) {
        v.empDisabledTimer = 6.0;
        v.sirenOn = false;
        if (v.driver === 'police') {
          wantedSystem.addHeat(wanted, 15, x, y, stats, events);
        }
      }
    }

    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      if (distSq(x, y, npc.x, npc.y) <= r2) {
        this.damageNpc(npc, i, damage * 1.4, npcs, [], vehicles, wanted, stats, wantedSystem, events, city, true, isProminent, onRivalEliminated);
      }
    }
  }

  /**
   * Hit-zone firearm lethality:
   * - Upper-body hits (`hitZone !== 'lower'`): crisp 1-shot kill on civilians/cashiers,
   *   and 1-shot (shotgun/carbine) or 2-shot (pistol/SMG) on armored officers and rivals.
   * - Lower-body hits (`hitZone === 'lower'`): 2-shot kill on civilians/cashiers.
   */
  private computeFirearmHitDamage(p: ProjectileEntity, npc: NpcEntity): number {
    const isLower = p.hitZone === 'lower';
    if (npc.role === 'officer' || npc.role === 'rival') {
      if (isLower) return Math.max(p.damage, Math.ceil(npc.maxHealth * 0.38));
      const heavyGun = p.weaponId === 'scatter_shotgun' || p.weaponId === 'pulse_carbine';
      return heavyGun ? Math.max(p.damage, npc.maxHealth) : Math.max(p.damage, Math.ceil(npc.maxHealth * 0.65));
    }
    // Civilians & cashiers: upper-body = 1-shot kill, lower-body = 2-shot kill!
    return isLower
      ? Math.max(p.damage, Math.ceil(npc.maxHealth * 0.54))
      : Math.max(p.damage, npc.maxHealth);
  }

  private damageNpc(
    npc: NpcEntity,
    index: number,
    damage: number,
    npcs: NpcEntity[],
    pickups: PickupEntity[],
    vehicles: VehicleEntity[],
    wanted: WantedState,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    events: WorldEvent[],
    city?: CityMap,
    isLoud = true,
    isProminent = false,
    onRivalEliminated?: (npc: NpcEntity) => void,
  ): void {
    npc.health -= damage;
    if (npc.role === 'rival') {
      const wasHostile = npc.state === 'attack' || npc.state === 'pursue';
      const rallyR2 = 320 * 320;
      for (const other of npcs) {
        if (!other.isIndoor && other.role === 'rival' && other.id !== npc.id && distSq(npc.x, npc.y, other.x, other.y) <= rallyR2) {
          other.state = 'attack';
          other.panicking = false;
          other.stateTimer = Math.max(other.stateTimer, 12);
        }
      }

      // Prominent Citizens eliminate rival crew with ZERO Neon PD heat; non-lethal self-defense melee is also excused.
      if (!isProminent && !(!isLoud && wasHostile)) {
        const w = findExternalWitness(npc.x, npc.y, npc.id, isLoud, npcs, vehicles, city);
        if (w.witnessed) {
          wantedSystem.addHeat(
            wanted,
            w.isPolice ? 18 : 10,
            npc.x,
            npc.y,
            stats,
            events,
            w.isPolice ? 2 : 1,
          );
        }
      }

      if (npc.health <= 0) {
        npcs.splice(index, 1);
        events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: 0, vy: 0 });
        if (Math.random() < 0.75) {
          events.push({ type: 'npc_yelp', x: npc.x, y: npc.y, pitch: npcVoicePitch(npc.id), kind: 'hit' });
        }
        pickups.push({
          id: `pk_${this.nextId++}`,
          kind: 'cash',
          x: npc.x,
          y: npc.y,
          amount: 35 + Math.floor(Math.random() * 61),
          life: 26,
        });
        if (npc.carriedWeapon && Math.random() < 0.45) {
          const wSpec = WEAPON_SPECS[npc.carriedWeapon];
          pickups.push({
            id: `pk_${this.nextId++}`,
            kind: 'weapon',
            weaponId: npc.carriedWeapon,
            x: npc.x + 12,
            y: npc.y - 8,
            amount: wSpec.ammoPack > 0 ? wSpec.ammoPack : 1,
            life: 32,
          });
        }
        onRivalEliminated?.(npc);
      } else {
        npc.state = 'attack';
        npc.panicking = false;
        npc.stateTimer = 14;
        npc.fireCooldown = Math.min(npc.fireCooldown, 0.25);
        if (Math.random() < 0.5) {
          events.push({
            type: 'npc_yelp',
            x: npc.x,
            y: npc.y,
            pitch: npcVoicePitch(npc.id),
            kind: 'fight',
          });
        }
      }
      return;
    }

    if (npc.role === 'civilian' || npc.role === 'officer' || npc.role === 'cashier') {
      if (npc.role === 'officer' && npc.isPoliceAlly) {
        npc.isPoliceAlly = false;
      }
      if (npc.role === 'cashier') {
        const wx = npc.witnessX ?? npc.x;
        const wy = npc.witnessY ?? npc.y;
        const w = findExternalWitness(wx, wy, npc.id, isLoud, npcs, vehicles, city);
        if (w.witnessed) {
          wantedSystem.addHeat(
            wanted,
            w.isPolice ? 28 : 16,
            wx,
            wy,
            stats,
            events,
            w.isPolice ? 2 : 1,
          );
        }
      } else if (!isLoud && npc.role === 'civilian') {
        if (isProminent && npc.health <= 0) {
          // Red line: beating an innocent citizen to death triggers full Wanted response even for Prominent Citizens.
          wantedSystem.addHeat(wanted, 16, npc.x, npc.y, stats, events, 1);
        } else if (!isProminent) {
          // Discreet Melee (Fists & Stun Baton): only triggers police heat if a cop directly witnesses it!
          const copRange2 = 280 * 280;
          let copWitnessed = false;
          for (const other of npcs) {
            if (other.role !== 'officer' || other.isIndoor || other.isPoliceAlly) continue;
            if (distSq(other.x, other.y, npc.x, npc.y) <= copRange2) {
              if (!city || !city.rayHitsBuilding(other.x, other.y, npc.x, npc.y)) {
                copWitnessed = true;
                break;
              }
            }
          }
          if (!copWitnessed) {
            for (const v of vehicles) {
              if (v.driver !== 'police' || v.wrecked || v.sinking) continue;
              if (distSq(v.x, v.y, npc.x, npc.y) <= copRange2) {
                if (!city || !city.rayHitsBuilding(v.x, v.y, npc.x, npc.y)) {
                  copWitnessed = true;
                  break;
                }
              }
            }
          }
          if (copWitnessed) {
            wantedSystem.addHeat(wanted, 18, npc.x, npc.y, stats, events, 1);
          }
        }
      } else {
        wantedSystem.addHeat(
          wanted,
          npc.role === 'officer' ? 28 : 16,
          npc.x,
          npc.y,
          stats,
          events,
          npc.role === 'officer' ? 2 : 1,
        );
      }

      if (npc.health <= 0) {
        npcs.splice(index, 1);
        if (npc.role === 'officer' && npc.missionTag) {
          stats.dronesNeutralized += 1;
        }
        events.push({ type: 'ped_hit', x: npc.x, y: npc.y, vx: 0, vy: 0 });
        if (Math.random() < 0.75) {
          events.push({ type: 'npc_yelp', x: npc.x, y: npc.y, pitch: npcVoicePitch(npc.id), kind: 'hit' });
        }
        if (npc.role === 'officer' && Math.random() < 0.65) {
          pickups.push({
            id: `pk_${this.nextId++}`,
            kind: 'cash',
            x: npc.x,
            y: npc.y,
            amount: 50,
            life: 20,
          });
        } else if (npc.role === 'civilian') {
          // Drop realistic pocket cash ($0–$67) if not already mugged
          if (!npc.robbed) {
            const cashDrop = Math.random() < 0.15 ? 0 : 1 + Math.floor(Math.random() * 67);
            if (cashDrop > 0) {
              pickups.push({
                id: `pk_${this.nextId++}`,
                kind: 'cash',
                x: npc.x,
                y: npc.y,
                amount: cashDrop,
                life: 24,
              });
            }
          }
          // Armed civilians (especially those who fight back!) drop their weapon pickup on defeat!
          if (npc.carriedWeapon) {
            const wSpec = WEAPON_SPECS[npc.carriedWeapon];
            pickups.push({
              id: `pk_${this.nextId++}`,
              kind: 'weapon',
              weaponId: npc.carriedWeapon,
              x: npc.x + 12,
              y: npc.y - 8,
              amount: wSpec.ammoPack > 0 ? wSpec.ammoPack : 1,
              life: 32,
            });
            events.push({
              type: 'toast',
              text: `DROPPED ${wSpec.name.toUpperCase()} ON THE SIDEWALK!`,
              tone: 'gold',
            });
          }
        }
      } else if (npc.role === 'officer') {
        npc.state = 'attack';
        npc.panicking = false;
        npc.fireCooldown = Math.min(npc.fireCooldown, 0.18);
        if (Math.random() < 0.45) {
          events.push({
            type: 'npc_yelp',
            x: npc.x,
            y: npc.y,
            pitch: npcVoicePitch(npc.id),
            kind: 'fight',
          });
        }
      } else if (npc.role === 'cashier') {
        npc.state = 'flee';
        npc.panicking = true;
        npc.stateTimer = 8.0;
        events.push({
          type: 'npc_yelp',
          x: npc.x,
          y: npc.y,
          pitch: npcVoicePitch(npc.id),
          kind: 'panic',
        });
      } else if (npc.role === 'civilian') {
        // Only this struck individual reacts — some brave civilians fight back (and occasionally carry a weapon!), others flee!
        const fighters = Math.random() < 0.35;
        npc.state = fighters ? 'attack' : 'flee';
        npc.panicking = !fighters;
        npc.stateTimer = fighters ? 8.0 : 4.5;
        if (fighters && !npc.carriedWeapon && Math.random() < 0.4) {
          const r = Math.random();
          npc.carriedWeapon =
            r < 0.42
              ? 'stun_baton'
              : r < 0.78
                ? 'pulse_pistol'
                : r < 0.92
                  ? 'plasma_smg'
                  : 'scatter_shotgun';
        }
        if (Math.random() < 0.7) {
          events.push({
            type: 'npc_yelp',
            x: npc.x,
            y: npc.y,
            pitch: npcVoicePitch(npc.id),
            kind: fighters ? 'fight' : 'panic',
          });
        }
      }
      return;
    }

    if (npc.health <= 0) {
      npcs.splice(index, 1);
      stats.dronesNeutralized += 1;
      events.push({ type: 'impact', x: npc.x, y: npc.y, color: '#facc15', intensity: 1.2 });

      // Drop neon cash or armor shard
      const kind = Math.random() < 0.72 ? 'cash' : 'armor';
      pickups.push({
        id: `pk_${this.nextId++}`,
        kind,
        x: npc.x,
        y: npc.y,
        amount: kind === 'cash' ? 85 : 25,
        life: 25,
      });
    }
  }

  private stepRogueDrone(
    drone: NpcEntity,
    player: PlayerState,
    projectiles: ProjectileEntity[],
    city: CityMap,
    dt: number,
    events: WorldEvent[],
  ): void {
    const d = dist(drone.x, drone.y, player.x, player.y);
    drone.angle = Math.atan2(player.y - drone.y, player.x - drone.x);
    drone.walkPhase += dt * 7;

    // Hover toward ideal engagement ring (140..240 units)
    if (d > 210 && d < 760) {
      drone.vx = Math.cos(drone.angle) * 115;
      drone.vy = Math.sin(drone.angle) * 115;
    } else if (d < 120) {
      drone.vx = -Math.cos(drone.angle) * 70;
      drone.vy = -Math.sin(drone.angle) * 70;
    } else {
      // Strafe laterally
      drone.vx = -Math.sin(drone.angle) * 65;
      drone.vy = Math.cos(drone.angle) * 65;
    }

    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    const res = city.resolveCircleCollision(drone.x, drone.y, 12);
    drone.x = res.x;
    drone.y = res.y;

    drone.fireCooldown -= dt;
    if (
      drone.fireCooldown <= 0 &&
      d < 360 &&
      !city.rayHitsBuilding(drone.x, drone.y, player.x, player.y)
    ) {
      drone.fireCooldown = 1.25 + Math.random() * 0.45;
      const speed = 420;
      projectiles.push({
        id: `proj_${this.nextId++}`,
        owner: 'enemy',
        weaponId: 'pulse_pistol',
        x: drone.x + Math.cos(drone.angle) * 14,
        y: drone.y + Math.sin(drone.angle) * 14,
        vx: Math.cos(drone.angle) * speed,
        vy: Math.sin(drone.angle) * speed,
        life: 1.0,
        maxLife: 1.0,
        damage: 9,
        color: '#fb7185',
        isEmp: false,
        empRadius: 0,
      });
      events.push({
        type: 'shot',
        x: drone.x,
        y: drone.y,
        angle: drone.angle,
        weaponId: 'pulse_pistol',
        color: '#fb7185',
      });
    }
  }

  damagePlayer(player: PlayerState, rawDamage: number): boolean {
    if (player.invulnTimer > 0) return false;
    // Armor absorbs 65% of incoming plasma hits first
    let remaining = rawDamage;
    if (player.armor > 0) {
      const absorbed = Math.min(player.armor, remaining * 0.65);
      player.armor = Math.max(0, player.armor - absorbed);
      remaining -= absorbed;
    }
    player.health = Math.max(0, player.health - remaining);
    player.energy = Math.max(0, player.energy - 2.5);
    player.stamina = player.energy;
    if (player.health <= 0) {
      return true;
    }
    return false;
  }

  private applyPickup(
    player: PlayerState,
    pk: PickupEntity,
    stats: WorldStats,
    events: WorldEvent[],
  ): void {
    if (pk.kind === 'cash') {
      player.cash += pk.amount;
      stats.totalCashEarned += pk.amount;
    } else if (pk.kind === 'health') {
      player.health = Math.min(player.maxHealth, player.health + pk.amount);
    } else if (pk.kind === 'armor') {
      player.armor = Math.min(player.maxArmor, player.armor + pk.amount);
      if (pk.label) {
        events.push({ type: 'toast', text: `FOUND ${pk.label} (+${pk.amount} ARMOR)!`, tone: 'neon' });
      }
    } else if (pk.kind === 'weapon' && pk.weaponId) {
      const spec = WEAPON_SPECS[pk.weaponId];
      const alreadyOwned = player.unlockedWeapons.includes(pk.weaponId);
      if (!alreadyOwned) {
        player.unlockedWeapons.push(pk.weaponId);
      }
      if (!spec.isMelee) {
        player.ammo[pk.weaponId] = (player.ammo[pk.weaponId] ?? 0) + pk.amount;
      }
      if (player.activeWeapon === 'fists' || !alreadyOwned) {
        player.activeWeapon = pk.weaponId;
      }
      events.push({
        type: 'toast',
        text: `FOUND ${spec.name.toUpperCase()}${spec.isMelee ? '' : ` (+${pk.amount})`}!`,
        tone: 'gold',
      });
    }
    events.push({ type: 'pickup', kind: pk.kind, amount: pk.amount, x: pk.x, y: pk.y });
  }
}

function npcVoicePitch(npcId: string): number {
  let h = 0;
  for (let i = 0; i < npcId.length; i++) h = (h * 31 + npcId.charCodeAt(i)) | 0;
  return 0.78 + ((Math.abs(h) % 60) / 100);
}
