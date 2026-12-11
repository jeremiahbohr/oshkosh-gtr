/**
 * Deep module managing the 11-mission 3-Act Campaign Ladder & street jobs across Leonida Bay.
 */

import { dist } from '../shared/math';
import type {
  ActiveMissionState,
  MissionCheckpoint,
  MissionId,
  NpcEntity,
  PlayerState,
  VehicleEntity,
  WantedState,
  WeaponId,
  WorldEvent,
  WorldStats,
} from '../shared/types';
import { CAMPAIGN_MISSION_MAP, WEAPON_SPECS } from './Catalog';
import type { TrafficSystem } from './TrafficSystem';
import type { WantedSystem } from './WantedSystem';

const COURIER_ROUTE: MissionCheckpoint[] = [
  { x: 2860, y: 2040, radius: 80, label: 'DOWNTOWN DROP 1' },
  { x: 4230, y: 2620, radius: 80, label: 'NEON MART LOT DROP 2' },
  { x: 6260, y: 2920, radius: 85, label: 'OCEAN STRIP DROP 3' },
];

const RACE_ROUTE: MissionCheckpoint[] = [
  { x: 6260, y: 2660, radius: 88, label: 'OCEAN PIER GATE' },
  { x: 6260, y: 4980, radius: 88, label: 'SOUTH HARBOR TURN' },
  { x: 3780, y: 4980, radius: 88, label: 'MARINA STRAIGHT' },
  { x: 2860, y: 2920, radius: 88, label: 'DOWNTOWN GRAND' },
  { x: 6145, y: 1450, radius: 92, label: 'FINISH LINE' },
];

const HEAT_RUNNER_ROUTE: MissionCheckpoint[] = [
  { x: 3780, y: 2920, radius: 95, label: 'DOWNTOWN CHECKPOINT' },
  { x: 4740, y: 2920, radius: 95, label: 'MIDTOWN DECOY POINT' },
  { x: 2860, y: 1320, radius: 95, label: "VEX'S PAY 'N' SPRAY" },
];

const SKYLINE_SIGNAL_ROUTE: MissionCheckpoint[] = [
  { x: 2860, y: 2920, radius: 88, label: 'RELAY TOWER ALPHA' },
  { x: 2860, y: 2040, radius: 88, label: 'RELAY TOWER BETA' },
  { x: 3780, y: 1180, radius: 92, label: 'SKYLINE MASTER NODE' },
];

const VAULT_PREP_WHEELS_ROUTE: MissionCheckpoint[] = [
  { x: 4740, y: 4980, radius: 95, label: 'MARINA IMPORT LOT' },
  { x: 2860, y: 2920, radius: 95, label: 'VAULT ESCAPE TEST' },
  { x: 1050, y: 1295, radius: 95, label: 'PALM HEIGHTS VILLA' },
];

const VEX_GARAGE_POINT: MissionCheckpoint = {
  x: 2860,
  y: 1320,
  radius: 95,
  label: "VEX'S GARAGE",
};

const APEX_SPAWN_POINT: MissionCheckpoint = {
  x: 3780,
  y: 2040,
  radius: 95,
  label: 'SOLARIS APEX GT',
};

const VAULT_CORE_POINT: MissionCheckpoint = {
  x: 3320,
  y: 2620,
  radius: 78,
  label: 'GRAND VAULT CORE',
};

const EMP_PICKUP_POINT: MissionCheckpoint = {
  x: 5230,
  y: 4520,
  radius: 85,
  label: 'EMP HARDWARE RIG',
};

const SAFEHOUSE_RETURN: MissionCheckpoint = {
  x: 1050,
  y: 1295,
  radius: 88,
  label: 'PALM HEIGHTS VILLA',
};

const MARKET_RAIDER_SPAWNS = [
  { x: 4930, y: 2040 },
  { x: 5070, y: 2040 },
  { x: 5210, y: 2040 },
  { x: 5350, y: 2040 },
];

const BRIDGE_CONVOY_SPAWNS = [
  { x: 1540, y: 3960 },
  { x: 1620, y: 4000 },
  { x: 1710, y: 3960 },
  { x: 1790, y: 4000 },
];

const MARINA_OFFICER_SPAWNS = [
  { x: 5150, y: 4320 },
  { x: 5320, y: 4480 },
  { x: 5060, y: 4620 },
  { x: 5380, y: 4720 },
];

const VAULT_GUARD_SPAWNS = [
  { x: 3240, y: 2600 },
  { x: 3400, y: 2600 },
  { x: 3250, y: 2675 },
  { x: 3390, y: 2675 },
];

export class MissionSystem {
  private nextOfficerId = 1;

  startMission(
    id: MissionId,
    player: PlayerState,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    wanted: WantedState,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    traffic: TrafficSystem,
    events: WorldEvent[],
  ): ActiveMissionState {
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].missionTag) npcs.splice(i, 1);
    }

    const spec = CAMPAIGN_MISSION_MAP[id];
    const baseReward = spec.rewardCash;
    const baseRep = spec.rewardRep;

    // Campaign weapon handoff: arm protagonist with signature gear + ammo before launching!
    if (spec.handoffWeapon) {
      this.grantHandoffWeapon(player, spec.handoffWeapon);
      events.push({
        type: 'weapon_handoff',
        contactId: spec.contactId,
        weaponId: spec.handoffWeapon,
        note:
          spec.handoffNote ??
          `Contact armed you with ${WEAPON_SPECS[spec.handoffWeapon].name}!`,
      });
    }

    switch (id) {
      case 'neon_courier':
        events.push({
          type: 'toast',
          text: `CONTRACT LIVE: ${spec.title.toUpperCase()} — HIT ALL 3 DROPS!`,
          tone: 'neon',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Deliver the encrypted drive to Downtown Drop 1.',
          stage: 0,
          totalStages: COURIER_ROUTE.length,
          timeRemaining: 105,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: COURIER_ROUTE[0],
          remainingTargets: 0,
        };

      case 'boost_the_apex': {
        const hasNearbyApex = vehicles.some(
          (v) => !v.wrecked && !v.sinking && dist(v.x, v.y, APEX_SPAWN_POINT.x, APEX_SPAWN_POINT.y) < 150,
        );
        if (!hasNearbyApex) {
          vehicles.push(
            traffic.createVehicle(
              'exotic_hyper',
              APEX_SPAWN_POINT.x,
              APEX_SPAWN_POINT.y,
              0,
              'none',
              '#eab308',
              '#00f0ff',
            ),
          );
        }
        events.push({
          type: 'toast',
          text: `CONTRACT LIVE: BOOST THE GOLD SOLARIS APEX AT DOWNTOWN BLVD!`,
          tone: 'gold',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Boost the parked Solaris Apex GT on Downtown Blvd (East).',
          stage: 0,
          totalStages: 2,
          timeRemaining: 130,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: APEX_SPAWN_POINT,
          remainingTargets: 0,
        };
      }

      case 'street_blitz':
        events.push({
          type: 'toast',
          text: `STREET BLITZ LIVE — BURN RUBBER DOWN OCEAN DRIVE!`,
          tone: 'gold',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Hit the Ocean Pier Gate along Ocean Strip!',
          stage: 0,
          totalStages: RACE_ROUTE.length,
          timeRemaining: 125,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: RACE_ROUTE[0],
          remainingTargets: 0,
        };

      case 'market_defense':
        this.spawnMissionSquad(id, npcs, MARKET_RAIDER_SPAWNS, '#9a3412', '#fb923c', 70, 'pulse_pistol');
        events.push({
          type: 'toast',
          text: `MARKET DEFENSE — CLEAR 4 SYNDICATE RAIDERS AT STREET MARKET!`,
          tone: 'alert',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Clear the 4 Syndicate Raiders harassing Midtown Street Market.',
          stage: 0,
          totalStages: 1,
          timeRemaining: 140,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: { x: 5140, y: 2040, radius: 140, label: 'STREET MARKET' },
          remainingTargets: MARKET_RAIDER_SPAWNS.length,
        };

      case 'bridge_convoy':
        this.spawnMissionSquad(id, npcs, BRIDGE_CONVOY_SPAWNS, '#334155', '#facc15', 85, 'plasma_smg');
        wantedSystem.addHeat(wanted, 34, 1660, 3980, stats, events, 2);
        events.push({
          type: 'toast',
          text: `BRIDGE AMBUSH — ELIMINATE 4 ESCROW GUARDS ON CYPRESS BRIDGE!`,
          tone: 'alert',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Neutralize all 4 Convoy Guards on Cypress River Bridge.',
          stage: 0,
          totalStages: 1,
          timeRemaining: 140,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: { x: 1660, y: 3980, radius: 150, label: 'CYPRESS BRIDGE' },
          remainingTargets: BRIDGE_CONVOY_SPAWNS.length,
        };

      case 'marina_takedown':
        this.spawnMissionSquad(id, npcs, MARINA_OFFICER_SPAWNS, '#1e3a8a', '#38bdf8', 75, 'pulse_pistol');
        wantedSystem.addHeat(wanted, 34, 5230, 4520, stats, events, 2);
        events.push({
          type: 'toast',
          text: 'MARINA DOCK HEIST — CLEAR NEON PD PORT SQUAD AT MARINA!',
          tone: 'alert',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Clear the 4 Neon PD port officers holding Marina Container Port.',
          stage: 0,
          totalStages: 1,
          timeRemaining: 130,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: { x: 5230, y: 4520, radius: 160, label: 'MARINA PORT' },
          remainingTargets: MARINA_OFFICER_SPAWNS.length,
        };

      case 'heat_runner':
        wantedSystem.addHeat(wanted, 55, player.x, player.y, stats, events, 3);
        events.push({
          type: 'toast',
          text: `3★ PAY ’N’ SPRAY RUN — HIT BOTH CHECKPOINTS THEN DIVE INTO VEX'S GARAGE!`,
          tone: 'alert',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Hit Downtown Heat Checkpoint with 3★ Wanted on your tail!',
          stage: 0,
          totalStages: HEAT_RUNNER_ROUTE.length,
          timeRemaining: 130,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: HEAT_RUNNER_ROUTE[0],
          remainingTargets: 0,
        };

      case 'skyline_signal':
        events.push({
          type: 'toast',
          text: `SKYLINE BLACKOUT — SPLICE ALL 3 DOWNTOWN RELAY TOWERS!`,
          tone: 'neon',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Splice Relay Tower Alpha at South Vault Ave.',
          stage: 0,
          totalStages: SKYLINE_SIGNAL_ROUTE.length,
          timeRemaining: 115,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: SKYLINE_SIGNAL_ROUTE[0],
          remainingTargets: 0,
        };

      case 'vault_prep_wheels':
        events.push({
          type: 'toast',
          text: `VAULT PREP: WHEELS — CLOCK THE FULL ESCAPE ROUTE BACK TO PALM HEIGHTS!`,
          tone: 'gold',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Pick up getaway timing specs at Marina Import Lot.',
          stage: 0,
          totalStages: VAULT_PREP_WHEELS_ROUTE.length,
          timeRemaining: 140,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: VAULT_PREP_WHEELS_ROUTE[0],
          remainingTargets: 0,
        };

      case 'vault_prep_emp':
        this.spawnMissionSquad(id, npcs, MARINA_OFFICER_SPAWNS, '#1e293b', '#c084fc', 90, 'pulse_carbine');
        wantedSystem.addHeat(wanted, 34, 5230, 4520, stats, events, 2);
        events.push({
          type: 'toast',
          text: `VAULT PREP: BLACKOUT RIG — CLEAR MARINA GUARDS & GRAB THE EMP RIG!`,
          tone: 'alert',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Clear 4 Federal Customs guards at Marina Container Yard.',
          stage: 0,
          totalStages: 2,
          timeRemaining: 150,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: EMP_PICKUP_POINT,
          remainingTargets: MARINA_OFFICER_SPAWNS.length,
        };

      case 'vault_circuit':
        this.spawnMissionSquad(id, npcs, VAULT_GUARD_SPAWNS, '#0f172a', '#fbbf24', 85, 'plasma_smg');
        events.push({
          type: 'toast',
          text: 'THE GRAND VAULT HEIST — BREACH FOUNTAIN PLAZA & GRAB THE CORE!',
          tone: 'gold',
        });
        return {
          id,
          title: spec.title.toUpperCase(),
          objectiveText: 'Fight past Vault Plaza guards and grab the Grand Vault Core!',
          stage: 0,
          totalStages: 2,
          timeRemaining: null,
          rewardCash: baseReward,
          rewardRep: baseRep,
          contactId: spec.contactId,
          act: spec.act,
          checkpoint: VAULT_CORE_POINT,
          remainingTargets: 0,
        };
    }
  }

  step(
    mission: ActiveMissionState | null,
    player: PlayerState,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    wanted: WantedState,
    completedMissions: Record<MissionId, number>,
    stats: WorldStats,
    wantedSystem: WantedSystem,
    dt: number,
    events: WorldEvent[],
    onAwardRep?: (rep: number, events: WorldEvent[]) => void,
  ): ActiveMissionState | null {
    if (!mission) return null;

    if (mission.timeRemaining !== null) {
      mission.timeRemaining -= dt;
      if (mission.timeRemaining <= 0) {
        this.cleanupMissionEntities(mission.id, npcs);
        events.push({ type: 'mission_failed', missionId: mission.id, reason: 'Time expired!' });
        events.push({
          type: 'toast',
          text: `MISSION FAILED: ${mission.title} (TIME UP)`,
          tone: 'alert',
        });
        return null;
      }
    }

    if (
      mission.id === 'neon_courier' ||
      mission.id === 'street_blitz' ||
      mission.id === 'vault_prep_wheels'
    ) {
      const route =
        mission.id === 'neon_courier'
          ? COURIER_ROUTE
          : mission.id === 'street_blitz'
            ? RACE_ROUTE
            : VAULT_PREP_WHEELS_ROUTE;
      return this.stepRouteMission(
        mission,
        route,
        player,
        completedMissions,
        stats,
        npcs,
        events,
        onAwardRep,
      );
    }

    if (mission.id === 'skyline_signal') {
      const cp = SKYLINE_SIGNAL_ROUTE[mission.stage];
      mission.checkpoint = cp;
      if (dist(player.x, player.y, cp.x, cp.y) <= cp.radius) {
        mission.stage += 1;
        if (mission.stage >= SKYLINE_SIGNAL_ROUTE.length) {
          return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
        }
        if (mission.stage === 2) {
          wantedSystem.addHeat(wanted, 34, player.x, player.y, stats, events, 2);
        }
        const nextCp = SKYLINE_SIGNAL_ROUTE[mission.stage];
        mission.checkpoint = nextCp;
        mission.objectiveText = `Race to ${nextCp.label} (${mission.stage + 1}/${SKYLINE_SIGNAL_ROUTE.length}).`;
        events.push({ type: 'toast', text: `SIGNAL SPLICED → ${nextCp.label}`, tone: 'neon' });
      }
      return mission;
    }

    if (mission.id === 'heat_runner') {
      const cp = HEAT_RUNNER_ROUTE[mission.stage];
      mission.checkpoint = cp;
      if (dist(player.x, player.y, cp.x, cp.y) <= cp.radius) {
        mission.stage += 1;
        if (mission.stage >= HEAT_RUNNER_ROUTE.length) {
          wantedSystem.clearWanted(wanted, vehicles, npcs, events);
          return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
        }
        if (wanted.stars < 2) {
          wantedSystem.addHeat(wanted, 36, player.x, player.y, stats, events, 2);
        }
        const nextCp = HEAT_RUNNER_ROUTE[mission.stage];
        mission.checkpoint = nextCp;
        mission.objectiveText =
          mission.stage === HEAT_RUNNER_ROUTE.length - 1
            ? "Lose the tail at Vex's Pay 'N' Spray Garage!"
            : `Sprint through ${nextCp.label}!`;
        events.push({ type: 'toast', text: `HEAT CHECKPOINT CLEARED → ${nextCp.label}`, tone: 'gold' });
      }
      return mission;
    }

    if (mission.id === 'boost_the_apex') {
      if (mission.stage === 0) {
        mission.checkpoint = APEX_SPAWN_POINT;
        if (dist(player.x, player.y, APEX_SPAWN_POINT.x, APEX_SPAWN_POINT.y) <= APEX_SPAWN_POINT.radius) {
          mission.stage = 1;
          mission.checkpoint = VEX_GARAGE_POINT;
          mission.objectiveText = "Deliver your boosted ride inside Vex's Pay 'N' Spray Garage!";
          wantedSystem.addHeat(wanted, 22, player.x, player.y, stats, events, 1);
          events.push({
            type: 'toast',
            text: "SOLARIS APEX BOOSTED! DELIVER TO VEX'S GARAGE!",
            tone: 'gold',
          });
        }
      } else {
        mission.checkpoint = VEX_GARAGE_POINT;
        if (dist(player.x, player.y, VEX_GARAGE_POINT.x, VEX_GARAGE_POINT.y) <= VEX_GARAGE_POINT.radius) {
          if (player.vehicleId) {
            return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
          }
          mission.objectiveText = "Drive a vehicle into Vex's Garage bay to complete the drop!";
        }
      }
      return mission;
    }

    if (mission.id === 'market_defense' || mission.id === 'bridge_convoy' || mission.id === 'marina_takedown') {
      const alive = npcs.filter((n) => n.missionTag === mission.id);
      mission.remainingTargets = alive.length;
      if (alive.length === 0) {
        return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
      }
      const targetNoun =
        mission.id === 'market_defense'
          ? 'Syndicate Raiders'
          : mission.id === 'bridge_convoy'
            ? 'Bridge Guards'
            : 'Neon PD port officers';
      mission.objectiveText = `Clear remaining ${targetNoun} (${alive.length} left).`;
      mission.checkpoint = { x: alive[0].x, y: alive[0].y, radius: 60, label: 'HOSTILE TARGET' };
      return mission;
    }

    if (mission.id === 'vault_prep_emp') {
      const alive = npcs.filter((n) => n.missionTag === 'vault_prep_emp');
      if (mission.stage === 0) {
        mission.remainingTargets = alive.length;
        if (alive.length === 0) {
          mission.stage = 1;
          mission.checkpoint = EMP_PICKUP_POINT;
          mission.objectiveText = 'Port secured — grab the EMP Hardware Rig at Marina Pier!';
          events.push({
            type: 'toast',
            text: 'PORT CLEARED! GRAB THE EMP HARDWARE RIG!',
            tone: 'neon',
          });
        } else {
          mission.checkpoint = { x: alive[0].x, y: alive[0].y, radius: 65, label: 'CUSTOMS GUARD' };
          mission.objectiveText = `Neutralize Federal Customs guards at Marina (${alive.length} left).`;
        }
      } else {
        mission.remainingTargets = 0;
        mission.checkpoint = EMP_PICKUP_POINT;
        if (dist(player.x, player.y, EMP_PICKUP_POINT.x, EMP_PICKUP_POINT.y) <= EMP_PICKUP_POINT.radius) {
          return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
        }
      }
      return mission;
    }

    if (mission.id === 'vault_circuit') {
      if (mission.stage === 0) {
        mission.checkpoint = VAULT_CORE_POINT;
        if (dist(player.x, player.y, VAULT_CORE_POINT.x, VAULT_CORE_POINT.y) <= VAULT_CORE_POINT.radius) {
          mission.stage = 1;
          mission.checkpoint = SAFEHOUSE_RETURN;
          mission.objectiveText = 'Escape 4★ SWAT heat and stash the Grand Vault Haul at your Villa!';
          wantedSystem.addHeat(wanted, 75, player.x, player.y, stats, events, 4);
          events.push({
            type: 'toast',
            text: 'GRAND VAULT BREACHED! SURVIVE 4★ HEAT & RETURN TO YOUR VILLA!',
            tone: 'gold',
          });
        }
      } else {
        mission.checkpoint = SAFEHOUSE_RETURN;
        if (dist(player.x, player.y, SAFEHOUSE_RETURN.x, SAFEHOUSE_RETURN.y) <= SAFEHOUSE_RETURN.radius) {
          return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
        }
      }
      return mission;
    }

    return mission;
  }

  abortMission(mission: ActiveMissionState | null, npcs: NpcEntity[]): void {
    if (!mission) return;
    this.cleanupMissionEntities(mission.id, npcs);
  }

  private stepRouteMission(
    mission: ActiveMissionState,
    route: MissionCheckpoint[],
    player: PlayerState,
    completedMissions: Record<MissionId, number>,
    stats: WorldStats,
    npcs: NpcEntity[],
    events: WorldEvent[],
    onAwardRep?: (rep: number, events: WorldEvent[]) => void,
  ): ActiveMissionState | null {
    const cp = route[mission.stage];
    mission.checkpoint = cp;
    if (dist(player.x, player.y, cp.x, cp.y) <= cp.radius) {
      mission.stage += 1;
      if (mission.stage >= route.length) {
        return this.completeMission(mission, player, completedMissions, stats, npcs, events, onAwardRep);
      }
      const nextCp = route[mission.stage];
      mission.checkpoint = nextCp;
      mission.objectiveText = `Race to ${nextCp.label} (${mission.stage + 1}/${route.length}).`;
      events.push({ type: 'toast', text: `CHECKPOINT CLEARED → ${nextCp.label}`, tone: 'neon' });
    }
    return mission;
  }

  private grantHandoffWeapon(player: PlayerState, weaponId: WeaponId): void {
    const spec = WEAPON_SPECS[weaponId];
    if (!player.unlockedWeapons.includes(weaponId)) {
      player.unlockedWeapons.push(weaponId);
    }
    if (spec.ammoPack > 0) {
      player.ammo[weaponId] = Math.max(player.ammo[weaponId] ?? 0, spec.ammoPack);
    } else {
      player.ammo[weaponId] = 999;
    }
    player.activeWeapon = weaponId;
  }

  private spawnMissionSquad(
    id: MissionId,
    npcs: NpcEntity[],
    spawns: Array<{ x: number; y: number }>,
    color: string,
    accentColor: string,
    health: number,
    carriedWeapon: WeaponId,
  ): void {
    for (const pt of spawns) {
      npcs.push({
        id: `mission_unit_${this.nextOfficerId++}`,
        role: 'officer',
        x: pt.x,
        y: pt.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: Math.PI,
        health,
        maxHealth: health,
        color,
        accentColor,
        state: 'attack',
        stateTimer: 99,
        fireCooldown: 0.45,
        walkPhase: 0,
        carriedWeapon,
        missionTag: id,
      });
    }
  }

  private completeMission(
    mission: ActiveMissionState,
    player: PlayerState,
    completedMissions: Record<MissionId, number>,
    stats: WorldStats,
    npcs: NpcEntity[],
    events: WorldEvent[],
    onAwardRep?: (rep: number, events: WorldEvent[]) => void,
  ): null {
    this.cleanupMissionEntities(mission.id, npcs);
    player.cash += mission.rewardCash;
    stats.totalCashEarned += mission.rewardCash;
    stats.missionsCompleted += 1;
    completedMissions[mission.id] = (completedMissions[mission.id] ?? 0) + 1;

    if (onAwardRep && mission.rewardRep > 0) {
      onAwardRep(mission.rewardRep, events);
    }

    events.push({
      type: 'mission_complete',
      missionId: mission.id,
      title: mission.title,
      reward: mission.rewardCash,
    });
    events.push({
      type: 'toast',
      text: `MISSION COMPLETE: ${mission.title} (+$${mission.rewardCash.toLocaleString()} • +${mission.rewardRep} REP)`,
      tone: 'success',
    });
    return null;
  }

  private cleanupMissionEntities(id: MissionId, npcs: NpcEntity[]): void {
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].missionTag === id) npcs.splice(i, 1);
    }
  }
}
