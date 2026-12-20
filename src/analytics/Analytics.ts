/**
 * Anonymous gameplay analytics (GoatCounter).
 *
 * - Off unless GOATCOUNTER_CODE is set, and never on localhost or in `npm run dev`.
 * - GoatCounter's small script is fetched asynchronously only after the page has finished loading,
 *   so it can never block or slow the game. If it is blocked or fails to load, every call here is a silent no-op.
 * - No cookies, no player names, no save data. Event names are built only from the game's own
 *   fixed ids (city, building, minigame, mission), never from anything the player typed.
 *
 * Event names (as they appear in the GoatCounter dashboard):
 *   input/{touch|mouse-keyboard|controller}     how people play
 *   start/new-game/{city} • start/saved-game     how a session begins
 *   playtime/{1m|5m|15m|30m|1h|2h}               active play time reached (the drop-off curve)
 *   area/{city} • area/{city}/{building}         places entered
 *   area/{city}/time-{1m..2h}                    active time reached in that city
 *   visit/{place kind}                           place menus opened (diner, garage, cornhole court…)
 *   minigame/{game}/{start|win|lose}             arcade cabinets and cornhole
 *   minigame/{game}/time-{1m..2h}                active time reached in that minigame
 *   mission/{id}/{start|done|fail|abort}         campaign contracts
 *   setback/{busted|knocked-out|exhausted}       where players get stopped
 *   rank/{tier}                                  street-rep rank reached
 *   left-game/{where}                            where the player was when they left the tab
 *                                                (title-screen = never started a game)
 */

import type { WorldEvent } from '../shared/types';
import { GOATCOUNTER_CODE } from './config';

interface GoatCounterApi {
  endpoint?: string;
  count?: (vars: { path: string; title?: string; event?: boolean }) => void;
}

declare global {
  interface Window {
    goatcounter?: GoatCounterApi;
  }
}

export type InputKind = 'touch' | 'mouse-keyboard' | 'controller';

export interface PlaySnapshot {
  /** True once a game is running (title screen closed). */
  playing: boolean;
  cityId: string;
  interior: string;
  /** True while the arcade or cornhole screen is open. */
  minigameOpen: boolean;
}

/** Active-time milestones, in minutes. */
const MILESTONES = [1, 5, 15, 30, 60, 120];
/** Stop counting play time after this long with no input (an idle, open tab). */
const IDLE_AFTER_S = 120;
/** Give up on the GoatCounter script if it hasn't loaded by then. */
const LOAD_TIMEOUT_MS = 20_000;
const MAX_QUEUE = 40;
const SCRIPT_SRC = 'https://gc.zgo.at/count.js';

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function milestoneLabel(min: number): string {
  return min >= 60 ? `${min / 60}h` : `${min}m`;
}

function nowSeconds(): number {
  return performance.now() / 1000;
}

function isLiveSite(): boolean {
  if (import.meta.env.DEV) return false;
  if (location.protocol !== 'https:') return false;
  const host = location.hostname;
  return !(host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local'));
}

export class GameAnalytics {
  private readonly enabled: boolean;
  private status: 'off' | 'loading' | 'ready' = 'off';
  private queue: string[] = [];
  private sentOnce = new Set<string>();
  private timers = new Map<string, number>();
  private lastInputAt = -Infinity;
  private started = false;
  private city: string | null = null;
  private interior = 'none';
  private minigame: string | null = null;
  private leaveReported = false;

  constructor(code: string = GOATCOUNTER_CODE) {
    const cleanCode = code.trim().toLowerCase();
    this.enabled = /^[a-z0-9-]+$/.test(cleanCode) && isLiveSite();
    if (!this.enabled) return;

    this.status = 'loading';
    const load = () => window.setTimeout(() => this.loadScript(cleanCode), 1500);
    if (document.readyState === 'complete') load();
    else window.addEventListener('load', load, { once: true });

    const opts = { passive: true, capture: true } as const;
    window.addEventListener(
      'pointerdown',
      (e) => this.noteInput(e.pointerType === 'touch' ? 'touch' : e.pointerType === 'mouse' ? 'mouse-keyboard' : undefined),
      opts,
    );
    window.addEventListener('keydown', () => this.noteInput('mouse-keyboard'), opts);
    window.addEventListener('wheel', () => this.noteInput(), opts);
    window.addEventListener('touchmove', () => this.noteInput(), opts);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.reportLeave();
      else this.leaveReported = false;
    });
    window.addEventListener('pagehide', () => this.reportLeave());
  }

  /** Any player input; keeps play time counting. `kind` is reported once per session. */
  noteInput(kind?: InputKind): void {
    if (!this.enabled) return;
    this.lastInputAt = nowSeconds();
    if (kind) this.once(`input/${kind}`);
  }

  startGame(kind: 'new-game' | 'saved-game', cityId?: string): void {
    this.started = true;
    this.send(kind === 'new-game' && cityId ? `start/new-game/${slug(cityId)}` : `start/${kind}`);
  }

  /** A place menu opened (diner counter, garage, cornhole court, mission giver…). */
  visit(poiKind: string): void {
    this.send(`visit/${slug(poiKind)}`);
  }

  mission(missionId: string, phase: 'start' | 'done' | 'fail' | 'abort'): void {
    this.send(`mission/${slug(missionId)}/${phase}`);
  }

  minigameStart(game: string): void {
    this.minigame = slug(game);
    this.send(`minigame/${this.minigame}/start`);
  }

  minigameEnd(game: string, won: boolean): void {
    this.send(`minigame/${slug(game)}/${won ? 'win' : 'lose'}`);
    this.minigame = null;
  }

  /** Picks the few world events worth counting. */
  ingest(events: readonly WorldEvent[]): void {
    if (!this.enabled || events.length === 0) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'mission_complete':
          this.mission(ev.missionId, 'done');
          break;
        case 'mission_failed':
          this.mission(ev.missionId, 'fail');
          break;
        case 'busted':
          this.send('setback/busted');
          break;
        case 'knocked_out':
          this.send('setback/knocked-out');
          break;
        case 'exhausted':
          this.send('setback/exhausted');
          break;
        case 'rep_rank_up':
          this.send(`rank/${ev.tier}`);
          break;
        default:
          break;
      }
    }
  }

  /** Called once per rendered frame with the wall-clock frame time. */
  tick(dt: number, snap: PlaySnapshot): void {
    if (!this.enabled) return;
    if (!snap.playing) {
      // Back on the title screen: places will be re-detected when play resumes.
      this.city = null;
      this.interior = 'none';
      this.minigame = null;
      return;
    }
    this.started = true;

    const city = slug(snap.cityId);
    if (city !== this.city) {
      this.city = city;
      this.once(`area/${city}`);
    }
    const interior = slug(snap.interior);
    if (interior !== this.interior) {
      this.interior = interior;
      if (interior !== 'none') this.once(`area/${city}/${interior}`);
    }
    if (this.minigame && !snap.minigameOpen) this.minigame = null;

    const active =
      document.visibilityState === 'visible' && nowSeconds() - this.lastInputAt < IDLE_AFTER_S;
    if (!active) return;

    this.addTime('playtime', dt, (m) => `playtime/${m}`);
    this.addTime(`area/${city}`, dt, (m) => `area/${city}/time-${m}`);
    const game = this.minigame;
    if (game) this.addTime(`minigame/${game}`, dt, (m) => `minigame/${game}/time-${m}`);
  }

  private addTime(key: string, dt: number, pathFor: (label: string) => string): void {
    const prev = this.timers.get(key) ?? 0;
    const next = prev + dt;
    this.timers.set(key, next);
    for (const min of MILESTONES) {
      const at = min * 60;
      if (prev < at && next >= at) this.send(pathFor(milestoneLabel(min)));
    }
  }

  private reportLeave(): void {
    if (!this.enabled || this.leaveReported) return;
    this.leaveReported = true;
    let where: string;
    if (!this.started) where = 'title-screen';
    else if (this.minigame) where = `minigame/${this.minigame}`;
    else if (!this.city) where = 'title-screen-after-playing';
    else if (this.interior !== 'none') where = `${this.city}/${this.interior}`;
    else where = this.city;
    this.send(`left-game/${where}`);
  }

  private once(path: string): void {
    if (this.sentOnce.has(path)) return;
    this.sentOnce.add(path);
    this.send(path);
  }

  private send(path: string): void {
    if (!this.enabled) return;
    if (this.status === 'loading') {
      if (this.queue.length < MAX_QUEUE) this.queue.push(path);
      return;
    }
    if (this.status !== 'ready') return;
    try {
      window.goatcounter?.count?.({ path, title: path, event: true });
    } catch {
      // Analytics must never affect the game.
    }
  }

  private loadScript(code: string): void {
    try {
      window.goatcounter = { ...(window.goatcounter ?? {}), endpoint: `https://${code}.goatcounter.com/count` };
      const script = document.createElement('script');
      script.async = true;
      script.src = SCRIPT_SRC;
      script.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
      const timeout = window.setTimeout(() => this.giveUp(), LOAD_TIMEOUT_MS);
      script.addEventListener('load', () => {
        window.clearTimeout(timeout);
        if (this.status !== 'loading') return;
        if (typeof window.goatcounter?.count !== 'function') {
          this.giveUp();
          return;
        }
        this.status = 'ready';
        const pending = this.queue;
        this.queue = [];
        for (const path of pending) this.send(path);
      });
      script.addEventListener('error', () => {
        window.clearTimeout(timeout);
        this.giveUp();
      });
      document.head.appendChild(script);
    } catch {
      this.giveUp();
    }
  }

  private giveUp(): void {
    this.status = 'off';
    this.queue = [];
  }
}
