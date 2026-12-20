/**
 * Believable Playable Tailgate Cornhole / Bags Mini-Game for Lambeau North.
 *
 * Self-contained 60 FPS 2D perspective Canvas engine (zero Three.js or WorldSimulation imports):
 * - Keystroke controls: [← / →] or [A / D] to aim, Hold & Release [SPACE] (or [↑ / W] / Mouse) to toss
 * - Authentic cancellation scoring to 11 (3 pts Hole, 1 pt On Board, 4 bags per frame)
 * - Perspective birch-plywood Green & Gold board with rear legs, 6" recessed hole, bag shadow & slide
 */

import type { ArcadeRoundResult } from './ArcadeMinigames';

export interface CornholeCallbacks {
  onPayEntry: (cost: number) => { ok: boolean; message: string };
  onMatchComplete: (result: ArcadeRoundResult) => void;
  /** A match (paid or free practice) has started. */
  onMatchStart?: () => void;
  onStatusChange?: (statusText: string) => void;
}

interface RestingBag {
  owner: 'player' | 'ai';
  u: number;
  d: number;
  rot: number;
  inHole: boolean;
}

interface FlightBag {
  owner: 'player' | 'ai';
  u: number;
  d: number;
  h: number;
  vu: number;
  vd: number;
  vh: number;
  rot: number;
  onBoard: boolean;
  settled: boolean;
  sunk: boolean;
}

const BOARD_MIN_U = -0.31;
const BOARD_MAX_U = 0.31;
const BOARD_FRONT_D = 0.62;
const BOARD_BACK_D = 0.94;
const HOLE_U = 0;
const HOLE_D = 0.84;
const HOLE_RADIUS_U = 0.075;
const HOLE_RADIUS_D = 0.042;
const TARGET_SCORE = 11;

export class CornholeGameController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cb: CornholeCallbacks;

  private phase: 'attract' | 'player_aim' | 'bag_flight' | 'ai_think' | 'frame_end' | 'match_end' =
    'attract';
  private rafId: number | null = null;
  private lastTs = 0;
  private animTime = 0;
  private statusTimer = 0;

  private wagerActive = false;
  private playerScore = 0;
  private aiScore = 0;
  private frameNum = 1;
  private playerBagsLeft = 4;
  private aiBagsLeft = 4;
  private windMph = 0;
  private frameBanner = '';

  private aimU = 0;
  private power = 0.45;
  private powerDir = 1;
  private charging = false;
  private leftDown = false;
  private rightDown = false;
  private pointerDown = false;

  private restingBags: RestingBag[] = [];
  private activeBag: FlightBag | null = null;
  private popups: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;

  constructor(canvas: HTMLCanvasElement, callbacks: CornholeCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.cb = callbacks;

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = () => this.handlePointerUp();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
  }

  isPlaying(): boolean {
    return (
      this.phase === 'player_aim' ||
      this.phase === 'bag_flight' ||
      this.phase === 'ai_think' ||
      this.phase === 'frame_end'
    );
  }

  startMatch(wagerCash: number): void {
    if (this.isPlaying()) return;
    if (wagerCash > 0) {
      const paid = this.cb.onPayEntry(wagerCash);
      if (!paid.ok) {
        this.cb.onStatusChange?.(paid.message);
        return;
      }
      this.wagerActive = true;
    } else {
      this.wagerActive = false;
    }
    this.playerScore = 0;
    this.aiScore = 0;
    this.frameNum = 1;
    this.setupFrame('player');
    this.cb.onMatchStart?.();
    this.cb.onStatusChange?.(
      this.wagerActive
        ? 'TAILGATE MATCH ($20 STAKE → WIN $65): Use [←/→] to Aim, Hold & Release [SPACE] to Toss!'
        : 'FREE PRACTICE: Use [←/→] to Aim, Hold & Release [SPACE] to Toss!',
    );
  }

  private setupFrame(starter: 'player' | 'ai'): void {
    this.restingBags = [];
    this.activeBag = null;
    this.playerBagsLeft = 4;
    this.aiBagsLeft = 4;
    this.windMph = Number(((Math.random() - 0.5) * 4.4).toFixed(1));
    this.aimU = 0;
    this.power = 0.55;
    this.charging = false;
    this.phase = starter === 'player' ? 'player_aim' : 'ai_think';
    this.statusTimer = starter === 'ai' ? 0.9 : 0;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (this.isPlaying()) e.preventDefault();
      this.leftDown = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (this.isPlaying()) e.preventDefault();
      this.rightDown = true;
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (this.isPlaying()) e.preventDefault();
      if (this.phase === 'player_aim' && !this.charging && !e.repeat) {
        this.charging = true;
        this.power = 0.14;
        this.powerDir = 1;
      } else if (!this.isPlaying() && e.code === 'Space') {
        e.preventDefault();
        this.startMatch(20);
      }
    } else if (e.code === 'Enter' && !this.isPlaying()) {
      e.preventDefault();
      this.startMatch(20);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.leftDown = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.rightDown = false;
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (this.phase === 'player_aim' && this.charging) {
        this.releasePlayerThrow();
      }
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.phase !== 'player_aim') return;
    this.pointerDown = true;
    this.updateAimFromPointer(e);
    if (!this.charging) {
      this.charging = true;
      this.power = 0.14;
      this.powerDir = 1;
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.phase !== 'player_aim') return;
    if (e.buttons > 0 || this.pointerDown) {
      this.updateAimFromPointer(e);
    }
  }

  private handlePointerUp(): void {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.phase === 'player_aim' && this.charging) {
      this.releasePlayerThrow();
    }
  }

  private updateAimFromPointer(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const xNorm = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.aimU = Math.max(-0.55, Math.min(0.55, xNorm * 0.72));
  }

  private releasePlayerThrow(): void {
    if (this.playerBagsLeft <= 0) return;
    this.charging = false;
    this.playerBagsLeft -= 1;
    this.launchBag('player', this.aimU, this.power);
  }

  private launchBag(owner: 'player' | 'ai', u0: number, pwr: number): void {
    // Sweet-spot around power = 0.76 lands cleanly near front/center/hole of deck
    const forwardVel = 0.44 + pwr * 0.52;
    const loftVel = 0.72 + pwr * 0.48;
    const uJitter = (Math.random() - 0.5) * 0.03;
    this.activeBag = {
      owner,
      u: u0,
      d: 0.04,
      h: 0.08,
      vu: uJitter + this.windMph * 0.011,
      vd: forwardVel,
      vh: loftVel,
      rot: Math.random() * Math.PI,
      onBoard: false,
      settled: false,
      sunk: false,
    };
    this.phase = 'bag_flight';
  }

  private launchAiThrow(): void {
    if (this.aiBagsLeft <= 0) return;
    this.aiBagsLeft -= 1;
    const windComp = -this.windMph * 0.012;
    const aimNoise = (Math.random() - 0.5) * 0.16;
    const pwr = 0.71 + (Math.random() - 0.5) * 0.18;
    this.launchBag('ai', aimNoise + windComp, Math.max(0.45, Math.min(0.92, pwr)));
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.animTime += dt;
    this.step(dt);
    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].y -= 28 * dt;
      this.popups[i].life -= dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }

    if (this.phase === 'player_aim') {
      const steer = (this.rightDown ? 1 : 0) - (this.leftDown ? 1 : 0);
      this.aimU = Math.max(-0.55, Math.min(0.55, this.aimU + steer * 0.65 * dt));
      if (this.charging) {
        this.power += this.powerDir * 0.92 * dt;
        if (this.power >= 1) {
          this.power = 1;
          this.powerDir = -1;
        } else if (this.power <= 0.12) {
          this.power = 0.12;
          this.powerDir = 1;
        }
      }
      return;
    }

    if (this.phase === 'ai_think') {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        this.launchAiThrow();
      }
      return;
    }

    if (this.phase === 'frame_end') {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        const starter = this.playerScore >= this.aiScore ? 'player' : 'ai';
        this.frameNum += 1;
        this.setupFrame(starter);
      }
      return;
    }

    if (this.phase === 'bag_flight' && this.activeBag) {
      const b = this.activeBag;
      if (!b.settled) {
        b.u += b.vu * dt;
        b.d += b.vd * dt;
        if (b.h > 0 || b.vh > 0) {
          b.vh -= 1.65 * dt;
          b.h += b.vh * dt;
          b.rot += 5.2 * dt;
        }

        const inDeckFootprint =
          b.u >= BOARD_MIN_U && b.u <= BOARD_MAX_U && b.d >= BOARD_FRONT_D && b.d <= BOARD_BACK_D;
        const deckH = inDeckFootprint
          ? 0.015 + ((b.d - BOARD_FRONT_D) / (BOARD_BACK_D - BOARD_FRONT_D)) * 0.055
          : 0;

        if (b.h <= deckH) {
          b.h = deckH;
          if (!b.onBoard && inDeckFootprint) b.onBoard = true;
          if (Math.abs(b.vh) > 0.24) {
            b.vh = -b.vh * 0.18;
            b.vd *= 0.64;
            b.vu *= 0.7;
          } else {
            b.vh = 0;
            const slideDrag = inDeckFootprint ? 4.4 : 8.5;
            b.vd *= Math.exp(-slideDrag * dt);
            b.vu *= Math.exp(-slideDrag * dt);
          }

          // Check clean sink inside the 6" circular target hole!
          if (
            inDeckFootprint &&
            Math.hypot((b.u - HOLE_U) / HOLE_RADIUS_U, (b.d - HOLE_D) / HOLE_RADIUS_D) <= 1.0 &&
            Math.hypot(b.vu, b.vd) < 0.58
          ) {
            b.sunk = true;
            b.settled = true;
            b.u = HOLE_U;
            b.d = HOLE_D;
            this.finishBagTurn(b);
            return;
          }

          // Gentle knock-on bump if sliding into a resting bag on deck
          for (const rb of this.restingBags) {
            if (rb.inHole) continue;
            const du = b.u - rb.u;
            const dd = b.d - rb.d;
            const d2 = du * du + dd * dd;
            if (d2 < 0.0022 && d2 > 1e-6) {
              rb.u += b.vu * dt * 0.85;
              rb.d += b.vd * dt * 0.85;
              if (
                Math.hypot((rb.u - HOLE_U) / HOLE_RADIUS_U, (rb.d - HOLE_D) / HOLE_RADIUS_D) <= 1.0
              ) {
                rb.inHole = true;
                this.spawnBagPopup(rb.u, rb.d, 'PUSHED IN! +3', '#facc15');
              }
            }
          }

          if (Math.hypot(b.vu, b.vd) < 0.035 && b.d > 0.25) {
            b.settled = true;
            this.finishBagTurn(b);
          }
        }
      }
    }
  }

  private finishBagTurn(b: FlightBag): void {
    const onDeck =
      !b.sunk &&
      b.u >= BOARD_MIN_U &&
      b.u <= BOARD_MAX_U &&
      b.d >= BOARD_FRONT_D &&
      b.d <= BOARD_BACK_D;

    if (b.sunk) {
      this.spawnBagPopup(HOLE_U, HOLE_D, 'CORNHOLE! +3', '#facc15');
    } else if (onDeck) {
      this.spawnBagPopup(b.u, b.d, 'ON BOARD +1', '#4ade80');
    } else {
      this.spawnBagPopup(b.u, b.d, 'OFF +0', '#94a3b8');
    }

    if (onDeck || b.sunk) {
      this.restingBags.push({
        owner: b.owner,
        u: b.u,
        d: b.d,
        rot: b.rot,
        inHole: b.sunk,
      });
    }
    this.activeBag = null;

    if (this.playerBagsLeft === 0 && this.aiBagsLeft === 0) {
      this.scoreCompletedFrame();
      return;
    }

    if (b.owner === 'player') {
      if (this.aiBagsLeft > 0) {
        this.phase = 'ai_think';
        this.statusTimer = 0.65;
      } else {
        this.phase = 'player_aim';
      }
    } else {
      if (this.playerBagsLeft > 0) {
        this.phase = 'player_aim';
      } else {
        this.phase = 'ai_think';
        this.statusTimer = 0.65;
      }
    }
  }

  private scoreCompletedFrame(): void {
    let pPts = 0;
    let aiPts = 0;
    for (const rb of this.restingBags) {
      if (rb.inHole) {
        if (rb.owner === 'player') pPts += 3;
        else aiPts += 3;
      } else if (
        rb.u >= BOARD_MIN_U &&
        rb.u <= BOARD_MAX_U &&
        rb.d >= BOARD_FRONT_D &&
        rb.d <= BOARD_BACK_D
      ) {
        if (rb.owner === 'player') pPts += 1;
        else aiPts += 1;
      }
    }
    const net = pPts - aiPts;
    if (net > 0) {
      this.playerScore += net;
      this.frameBanner = `FRAME ${this.frameNum}: YOU +${net} (${pPts}–${aiPts})`;
    } else if (net < 0) {
      this.aiScore += Math.abs(net);
      this.frameBanner = `FRAME ${this.frameNum}: CHUCK +${Math.abs(net)} (${pPts}–${aiPts})`;
    } else {
      this.frameBanner = `FRAME ${this.frameNum}: PUSH! (${pPts}–${aiPts})`;
    }

    if (this.playerScore >= TARGET_SCORE || this.aiScore >= TARGET_SCORE) {
      const won = this.playerScore >= TARGET_SCORE;
      this.phase = 'match_end';
      const prizeCash = won ? (this.wagerActive ? 65 : 15) : 0;
      const repGain = won ? 45 : 10;
      const energyGain = 15;
      this.frameBanner = won
        ? `CHAMPION! ${this.playerScore}–${this.aiScore} (+$${prizeCash} & +${repGain} REP!)`
        : `CHUCK WINS ${this.aiScore}–${this.playerScore} — REMATCH?`;
      this.cb.onMatchComplete({
        gameTitle: 'Tailgate Cornhole',
        won,
        prizeCash,
        repGain,
        energyGain,
      });
    } else {
      this.phase = 'frame_end';
      this.statusTimer = 1.9;
    }
  }

  private project(u: number, d: number, h = 0): { x: number; y: number; scale: number } {
    const w = this.canvas.width;
    const height = this.canvas.height;
    const persp = 1 - d * 0.56;
    const yGround = height * 0.9 - d * height * 0.56;
    const x = w * 0.5 + u * (w * 0.48) * persp;
    const y = yGround - h * 260 * persp;
    return { x, y, scale: persp };
  }

  private spawnBagPopup(u: number, d: number, text: string, color: string): void {
    const pt = this.project(u, d, 0.08);
    this.popups.push({ x: pt.x, y: pt.y, text, color, life: 1.25 });
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. Crisp Autumn Sky + Lambeau North Stadium Silhouette in Background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    skyGrad.addColorStop(0, '#0f294a');
    skyGrad.addColorStop(1, '#1e4e68');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h * 0.42);

    // Distant Stadium Bowl & Giant Cheesehead overlooking the lane
    ctx.fillStyle = '#14532d';
    ctx.fillRect(w * 0.16, h * 0.18, w * 0.68, h * 0.14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w * 0.16, h * 0.17, w * 0.68, 4);
    ctx.beginPath();
    ctx.moveTo(w * 0.45, h * 0.17);
    ctx.lineTo(w * 0.55, h * 0.17);
    ctx.lineTo(w * 0.505, h * 0.09);
    ctx.closePath();
    ctx.fill();

    // Grass horizon + Green/Gold tailgate tents framing the blacktop alley
    ctx.fillStyle = '#1d4d2c';
    ctx.fillRect(0, h * 0.3, w, h * 0.12);
    for (const [tx, col] of [
      [34, '#15803d'],
      [w - 110, '#eab308'],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(tx, h * 0.31);
      ctx.lineTo(tx + 76, h * 0.31);
      ctx.lineTo(tx + 38, h * 0.22);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Dark Textured Asphalt Tailgate Lane + Chalked Foul Line
    ctx.fillStyle = '#1e2430';
    ctx.fillRect(0, h * 0.34, w, h * 0.66);
    const bl = this.project(-0.85, 0.98);
    const br = this.project(0.85, 0.98);
    const fl = this.project(-0.85, 0.0);
    const fr = this.project(0.85, 0.0);
    ctx.fillStyle = '#283040';
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();

    const foulL = this.project(-0.62, 0.14);
    const foulR = this.project(0.62, 0.14);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(foulL.x, foulL.y);
    ctx.lineTo(foulR.x, foulR.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Perspective Birch-Plywood Green & Gold Cornhole Board + Rear Support Legs!
    const bfl = this.project(BOARD_MIN_U, BOARD_FRONT_D, 0.015);
    const bfr = this.project(BOARD_MAX_U, BOARD_FRONT_D, 0.015);
    const bbl = this.project(BOARD_MIN_U, BOARD_BACK_D, 0.07);
    const bbr = this.project(BOARD_MAX_U, BOARD_BACK_D, 0.07);
    const sbl = this.project(BOARD_MIN_U, BOARD_BACK_D, 0);
    const sbr = this.project(BOARD_MAX_U, BOARD_BACK_D, 0);

    // Board drop shadow + Rear birch legs + side apron
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.moveTo(bfl.x, bfl.y + 4);
    ctx.lineTo(bfr.x, bfr.y + 4);
    ctx.lineTo(sbr.x + 6, sbr.y + 4);
    ctx.lineTo(sbl.x + 6, sbl.y + 4);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#b08968';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bbl.x + 3, bbl.y);
    ctx.lineTo(sbl.x + 3, sbl.y);
    ctx.moveTo(bbr.x - 3, bbr.y);
    ctx.lineTo(sbr.x - 3, sbr.y);
    ctx.stroke();

    // Painted Green Deck + Gold Championship Trim
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bfl.x, bfl.y);
    ctx.lineTo(bfr.x, bfr.y);
    ctx.lineTo(bbr.x, bbr.y);
    ctx.lineTo(bbl.x, bbl.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White birch outer frame accent
    ctx.strokeStyle = '#e7c697';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Recessed 6-inch Cornhole Target Hole
    const holePt = this.project(HOLE_U, HOLE_D, 0.055);
    const hRx = w * 0.48 * HOLE_RADIUS_U * holePt.scale;
    const hRy = h * 0.25 * HOLE_RADIUS_D * holePt.scale;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(holePt.x, holePt.y, hRx, hRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4. Dotted Aim Trajectory Guide
    if (this.phase === 'player_aim') {
      const aimTip = this.project(this.aimU + this.windMph * 0.015, 0.78, 0.045);
      const aimStart = this.project(this.aimU, 0.08, 0.05);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(aimStart.x, aimStart.y);
      ctx.quadraticCurveTo(
        (aimStart.x + aimTip.x) * 0.5,
        Math.min(aimStart.y, aimTip.y) - 42,
        aimTip.x,
        aimTip.y,
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 5. Draw Resting & In-Flight Stitched Beanbags
    for (const rb of this.restingBags) {
      if (rb.inHole) continue;
      this.drawBagSprite(rb.owner, rb.u, rb.d, 0.04, rb.rot);
    }
    if (this.activeBag && !this.activeBag.sunk) {
      this.drawBagSprite(
        this.activeBag.owner,
        this.activeBag.u,
        this.activeBag.d,
        this.activeBag.h,
        this.activeBag.rot,
      );
    }

    // 6. Vertical Power Meter + Sweet-Spot Zone on Right Edge
    const barX = w - 26;
    const barY = 58;
    const barH = 190;
    ctx.fillStyle = 'rgba(9, 13, 24, 0.86)';
    ctx.fillRect(barX - 4, barY - 4, 20, barH + 8);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
    const sweetTop = barY + barH * (1 - 0.84);
    const sweetBot = barY + barH * (1 - 0.68);
    ctx.fillRect(barX, sweetTop, 12, sweetBot - sweetTop);
    const fillH = Math.max(2, this.power * barH);
    ctx.fillStyle =
      this.power >= 0.68 && this.power <= 0.84 ? '#facc15' : '#4ade80';
    ctx.fillRect(barX, barY + barH - fillH, 12, fillH);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, 12, barH);
    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'right';
    ctx.fillText('PWR', barX + 12, barY - 10);

    // 7. Scorebug HUD & Wind Readout
    ctx.fillStyle = 'rgba(8, 13, 24, 0.88)';
    ctx.fillRect(10, 10, 224, 42);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, 224, 42);
    ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.fillText(`YOU: ${this.playerScore}`, 20, 28);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`CHUCK: ${this.aiScore}`, 98, 28);
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    const windStr =
      Math.abs(this.windMph) < 0.2
        ? 'CALM'
        : `${Math.abs(this.windMph).toFixed(1)} MPH ${this.windMph > 0 ? '→' : '←'}`;
    ctx.fillText(`FRAME ${this.frameNum} • BAGS: ${this.playerBagsLeft} • WIND: ${windStr}`, 20, 44);

    // 8. Floating Score Popups & Banners
    for (const pop of this.popups) {
      ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    if (this.phase === 'attract' || this.phase === 'frame_end' || this.phase === 'match_end') {
      ctx.fillStyle = 'rgba(7, 16, 12, 0.82)';
      ctx.fillRect(w * 0.14, h * 0.42, w * 0.72, 62);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(w * 0.14, h * 0.42, w * 0.72, 62);
      ctx.font = '900 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      const msg =
        this.phase === 'attract'
          ? 'LAMBEAU NORTH TAILGATE BAGS • PRESS [SPACE] OR CLICK PLAY'
          : this.frameBanner;
      ctx.fillText(msg, w * 0.5, h * 0.42 + 25);
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('[← / →] Aim  •  Hold & Release [SPACE] to Toss to 11', w * 0.5, h * 0.42 + 46);
    }
  }

  private drawBagSprite(
    owner: 'player' | 'ai',
    u: number,
    d: number,
    heightVal: number,
    rot: number,
  ): void {
    const ctx = this.ctx;
    const groundPt = this.project(u, d, Math.min(0.06, heightVal));
    const bagPt = this.project(u, d, heightVal);
    const sz = 16 * bagPt.scale;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(groundPt.x, groundPt.y + 3, sz * 0.72, sz * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(bagPt.x, bagPt.y);
    ctx.rotate(rot * 0.25);
    ctx.fillStyle = owner === 'player' ? '#facc15' : '#16a34a';
    ctx.strokeStyle = owner === 'player' ? '#854d0e' : '#052e16';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-sz * 0.62, -sz * 0.44, sz * 1.24, sz * 0.88);
    ctx.strokeRect(-sz * 0.62, -sz * 0.44, sz * 1.24, sz * 0.88);
    ctx.restore();
  }
}
