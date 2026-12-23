/**
 * TitletownMinigames — Three playable canvas mini-games for the Titletown District in Lambeau:
 *   1. `ariens_tubing`    — Ariens Hill 46-ft Snow Tubing / Sledding downhill run
 *   2. `titletown_skating` — Hy-Vee Plaza Ice Skating loop & spin combo challenge
 *   3. `titletown_slide`   — Play 60 Playground Speed Slide carving & launch challenge
 *
 * Supports keyboard (`←/→` / `A/D` + `SPACE`) AND pointer/touch (press left/right halves + action button).
 */

export type TitletownGameKind = 'ariens_tubing' | 'titletown_skating' | 'titletown_slide';

export interface TitletownGameCallbacks {
  onStatus?: (msg: string) => void;
  onStartRun?: (kind: TitletownGameKind, wager: number) => boolean;
  onFinishRun?: (
    kind: TitletownGameKind,
    result: { won: boolean; score: number; rewardCash: number; rewardRep: number; summary: string },
  ) => void;
}

interface TubingObstacle {
  lane: number; // -1..1 continuous
  z: number; // 0 = horizon, 1 = player
  kind: 'gate' | 'cone' | 'snowball';
  hit?: boolean;
}

interface SkateStar {
  angle: number;
  radiusFrac: number; // 0.35..0.9
  kind: 'star' | 'spin' | 'slush';
  collected?: boolean;
}

interface SlideRing {
  z: number;
  x: number; // -0.75..0.75
  kind: 'boost' | 'apex';
  hit?: boolean;
}

export class TitletownMinigameController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly kind: TitletownGameKind;
  private readonly cb: TitletownGameCallbacks;

  private rafId = 0;
  private lastTs = 0;
  private destroyed = false;

  private phase: 'attract' | 'playing' | 'finished' = 'attract';
  private wager = 0;
  private animT = 0;
  private runTime = 0;
  private score = 0;
  private combo = 1;
  private feedbackText = '';
  private feedbackTimer = 0;

  // Input state
  private leftDown = false;
  private rightDown = false;
  private pointerSide: -1 | 0 | 1 = 0;

  // Tubing state
  private tubeX = 0; // -1..1
  private tubeSpeed = 1.0;
  private tubeProgress = 0; // 0..1 downhill
  private tubeBoostTimer = 0;
  private tubeAirTimer = 0;
  private tubeItems: TubingObstacle[] = [];

  // Skating state
  private skateAngle = 0;
  private skateRadiusFrac = 0.65; // 0.35..0.92
  private skateSpinTimer = 0;
  private skateSlowTimer = 0;
  private skateItems: SkateStar[] = [];

  // Playground slide state
  private slideX = 0; // -1..1
  private slideSpeedMph = 14;
  private slideProgress = 0; // 0..1
  private slideLaunchFt = 0;
  private slideRings: SlideRing[] = [];

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: () => void;

  constructor(canvas: HTMLCanvasElement, kind: TitletownGameKind, cb: TitletownGameCallbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.kind = kind;
    this.cb = cb;

    this.onKeyDownBound = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.leftDown = true;
        e.preventDefault();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.rightDown = true;
        e.preventDefault();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (this.phase !== 'playing') {
          this.startRun(0);
        } else {
          this.triggerAction();
        }
      }
    };
    this.onKeyUpBound = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.leftDown = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.rightDown = false;
    };
    this.onPointerDownBound = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (this.phase !== 'playing') {
        this.startRun(0);
        return;
      }
      this.pointerSide = rx < 0.5 ? -1 : 1;
    };
    this.onPointerUpBound = () => {
      this.pointerSide = 0;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    this.resetEntities();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
  }

  startRun(wager = 0): void {
    if (this.cb.onStartRun && !this.cb.onStartRun(this.kind, wager)) {
      return;
    }
    this.wager = wager;
    this.phase = 'playing';
    this.runTime = 0;
    this.score = 0;
    this.combo = 1;
    this.feedbackText = '';
    this.feedbackTimer = 0;
    this.resetEntities();

    if (this.kind === 'ariens_tubing') {
      this.cb.onStatus?.('Blast through Gold Gates & dodge Cones! Press [SPACE] / BOOST on the ramp!');
    } else if (this.kind === 'titletown_skating') {
      this.cb.onStatus?.('Steer [← / →] to collect Stars & hit [SPACE] / SPIN inside blue Spin Rings!');
    } else {
      this.cb.onStatus?.('Carve [← / →] through Gold Speed Rings & hit [SPACE] / TUCK for max MPH!');
    }
  }

  triggerAction(): void {
    if (this.phase !== 'playing') {
      this.startRun(0);
      return;
    }
    if (this.kind === 'ariens_tubing') {
      if (this.tubeAirTimer <= 0) {
        this.tubeAirTimer = 0.65;
        if (this.tubeProgress > 0.78) {
          this.score += 180;
          this.showFeedback('BIG AIR RAMP! +180');
        } else {
          this.score += 35;
          this.showFeedback('SNOW HOP! +35');
        }
      }
    } else if (this.kind === 'titletown_skating') {
      if (this.skateSpinTimer <= 0) {
        this.skateSpinTimer = 0.7;
        // Check if near a spin ring for huge bonus!
        let nailedZone = false;
        for (const item of this.skateItems) {
          if (item.kind !== 'spin' || item.collected) continue;
          const dAng = Math.abs(Math.atan2(Math.sin(item.angle - this.skateAngle), Math.cos(item.angle - this.skateAngle)));
          if (dAng < 0.34 && Math.abs(item.radiusFrac - this.skateRadiusFrac) < 0.24) {
            item.collected = true;
            nailedZone = true;
            const pts = 180 * this.combo;
            this.score += pts;
            this.combo = Math.min(4, this.combo + 1);
            this.showFeedback(`TRIPLE AXEL! +${pts}`);
            break;
          }
        }
        if (!nailedZone) {
          this.score += 25;
          this.showFeedback('ICE SPIN! +25');
        }
      }
    } else if (this.kind === 'titletown_slide') {
      this.slideSpeedMph = Math.min(40, this.slideSpeedMph + 3.8);
      this.score += 45;
      this.showFeedback('TUCK BOOST! +3.8 MPH');
    }
  }

  private showFeedback(msg: string): void {
    this.feedbackText = msg;
    this.feedbackTimer = 1.25;
  }

  private resetEntities(): void {
    this.tubeX = 0;
    this.tubeSpeed = 1.0;
    this.tubeProgress = 0;
    this.tubeBoostTimer = 0;
    this.tubeAirTimer = 0;
    this.tubeItems = [];
    for (let i = 0; i < 18; i++) {
      const z = -0.15 - i * 0.24;
      const lane = ((i * 7 + 3) % 5) * 0.42 - 0.84;
      const kind: TubingObstacle['kind'] = i % 3 === 1 ? 'cone' : i % 5 === 4 ? 'snowball' : 'gate';
      this.tubeItems.push({ lane, z, kind });
    }

    this.skateAngle = 0;
    this.skateRadiusFrac = 0.65;
    this.skateSpinTimer = 0;
    this.skateSlowTimer = 0;
    this.skateItems = [];
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + 0.25;
      const radiusFrac = 0.42 + ((i * 5) % 4) * 0.14;
      const kind: SkateStar['kind'] = i % 4 === 0 ? 'spin' : i % 5 === 2 ? 'slush' : 'star';
      this.skateItems.push({ angle, radiusFrac, kind });
    }

    this.slideX = 0;
    this.slideSpeedMph = 15;
    this.slideProgress = 0;
    this.slideLaunchFt = 0;
    this.slideRings = [];
    for (let i = 0; i < 14; i++) {
      const z = -0.12 - i * 0.23;
      const x = Math.sin(i * 1.15) * 0.62;
      this.slideRings.push({ z, x, kind: i % 3 === 2 ? 'apex' : 'boost' });
    }
  }

  private loop = (ts: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.animT += dt;
    if (this.feedbackTimer > 0) this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);

    if (this.phase === 'playing') {
      this.stepGameplay(dt);
    }
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private getSteer(): number {
    let dir = 0;
    if (this.leftDown || this.pointerSide === -1) dir -= 1;
    if (this.rightDown || this.pointerSide === 1) dir += 1;
    return dir;
  }

  private stepGameplay(dt: number): void {
    const steer = this.getSteer();
    this.runTime += dt;

    if (this.kind === 'ariens_tubing') {
      this.tubeBoostTimer = Math.max(0, this.tubeBoostTimer - dt);
      this.tubeAirTimer = Math.max(0, this.tubeAirTimer - dt);
      const speedMult = this.tubeBoostTimer > 0 ? 1.55 : 1.0;
      this.tubeX = Math.max(-0.92, Math.min(0.92, this.tubeX + steer * 1.65 * dt));
      this.tubeSpeed = 1.0 + this.tubeProgress * 0.7;
      this.tubeProgress += dt * 0.052 * speedMult;
      this.score += Math.round(dt * 18 * speedMult);

      for (const item of this.tubeItems) {
        item.z += dt * 0.48 * this.tubeSpeed * speedMult;
        if (!item.hit && item.z >= 0.84 && item.z <= 1.04) {
          if (Math.abs(item.lane - this.tubeX) < 0.25) {
            item.hit = true;
            if (item.kind === 'gate') {
              const pts = 110 * this.combo;
              this.score += pts;
              this.combo = Math.min(4, this.combo + 1);
              this.tubeBoostTimer = 1.3;
              this.showFeedback(`GOLD GATE x${this.combo}! +${pts}`);
            } else if (this.tubeAirTimer <= 0) {
              this.combo = 1;
              this.score = Math.max(0, this.score - 55);
              this.showFeedback('CLIPPED SNOW CONE! -55');
            }
          }
        }
      }

      if (this.tubeProgress >= 1) {
        this.finishCurrentRun();
      }
    } else if (this.kind === 'titletown_skating') {
      this.skateSpinTimer = Math.max(0, this.skateSpinTimer - dt);
      this.skateSlowTimer = Math.max(0, this.skateSlowTimer - dt);
      const angSpeed = this.skateSlowTimer > 0 ? 0.65 : 1.25;
      this.skateAngle = (this.skateAngle + dt * angSpeed) % (Math.PI * 2);
      this.skateRadiusFrac = Math.max(0.36, Math.min(0.92, this.skateRadiusFrac + steer * 0.92 * dt));

      for (const item of this.skateItems) {
        if (item.collected) continue;
        const dAng = Math.abs(Math.atan2(Math.sin(item.angle - this.skateAngle), Math.cos(item.angle - this.skateAngle)));
        if (dAng < 0.16 && Math.abs(item.radiusFrac - this.skateRadiusFrac) < 0.14) {
          if (item.kind === 'star') {
            item.collected = true;
            const pts = 85 * this.combo;
            this.score += pts;
            this.showFeedback(`STAR! +${pts}`);
          } else if (item.kind === 'slush' && this.skateSpinTimer <= 0) {
            item.collected = true;
            this.combo = 1;
            this.skateSlowTimer = 1.1;
            this.showFeedback('SLUSH PATCH! SLOWED');
          }
        }
      }

      // Respawn fresh stars each lap
      if (this.skateItems.every((s) => s.collected || s.kind === 'slush')) {
        for (const s of this.skateItems) s.collected = false;
        this.score += 120;
        this.showFeedback('CLEAN LAP BONUS! +120');
      }

      if (this.runTime >= 26) {
        this.finishCurrentRun();
      }
    } else if (this.kind === 'titletown_slide') {
      const curveCenter = Math.sin(this.slideProgress * Math.PI * 4) * 0.45;
      this.slideX = Math.max(-0.92, Math.min(0.92, this.slideX + steer * 1.85 * dt));
      const offLine = Math.abs(this.slideX - curveCenter);
      this.slideSpeedMph = Math.max(12, Math.min(42, this.slideSpeedMph + (offLine < 0.25 ? 2.4 : -1.2) * dt));
      this.slideProgress += dt * (0.045 + this.slideSpeedMph * 0.0014);

      for (const r of this.slideRings) {
        r.z += dt * (0.36 + this.slideSpeedMph * 0.012);
        if (!r.hit && r.z >= 0.84 && r.z <= 1.04) {
          if (Math.abs(r.x - this.slideX) < 0.28) {
            r.hit = true;
            this.slideSpeedMph = Math.min(42, this.slideSpeedMph + (r.kind === 'apex' ? 4.2 : 2.5));
            this.score += r.kind === 'apex' ? 140 : 90;
            this.showFeedback(r.kind === 'apex' ? 'APEX CARVE! +140' : 'SPEED RING! +90');
          }
        }
      }

      if (this.slideProgress >= 1) {
        this.slideLaunchFt = Math.round(this.slideSpeedMph * 1.65 + this.score * 0.015);
        this.finishCurrentRun();
      }
    }
  }

  private finishCurrentRun(): void {
    this.phase = 'finished';
    if (this.kind === 'ariens_tubing') {
      const won = this.score >= 650;
      const rewardCash = won ? (this.wager > 0 ? 50 : 25) : 0;
      const rewardRep = won ? 40 : 10;
      const summary = won
        ? `ARIENS HILL CHAMP! Score ${this.score} • Won $${rewardCash} + ${rewardRep} Rep!`
        : `Finished Ariens Hill (${this.score} pts — reach 650 to win prize!)`;
      this.cb.onStatus?.(summary);
      this.cb.onFinishRun?.(this.kind, { won, score: this.score, rewardCash, rewardRep, summary });
    } else if (this.kind === 'titletown_skating') {
      const won = this.score >= 600;
      const rewardCash = won ? (this.wager > 0 ? 50 : 25) : 0;
      const rewardRep = won ? 40 : 10;
      const summary = won
        ? `HY-VEE PLAZA ICE STAR! Score ${this.score} • Won $${rewardCash} + ${rewardRep} Rep!`
        : `Nice Skate (${this.score} pts — hit 600 pts to win prize!)`;
      this.cb.onStatus?.(summary);
      this.cb.onFinishRun?.(this.kind, { won, score: this.score, rewardCash, rewardRep, summary });
    } else {
      const won = this.slideSpeedMph >= 28 || this.slideLaunchFt >= 45;
      const rewardCash = won ? 35 : 0;
      const rewardRep = won ? 30 : 8;
      const summary = won
        ? `PLAY 60 SLIDE RECORD! ${this.slideSpeedMph.toFixed(1)} MPH / ${this.slideLaunchFt} ft • Won $${rewardCash} + ${rewardRep} Rep!`
        : `Slide Complete (${this.slideSpeedMph.toFixed(1)} MPH / ${this.slideLaunchFt} ft — beat 28 MPH to win!)`;
      this.cb.onStatus?.(summary);
      this.cb.onFinishRun?.(this.kind, { won, score: this.score, rewardCash, rewardRep, summary });
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.kind === 'ariens_tubing') {
      this.renderTubing(ctx, w, h);
    } else if (this.kind === 'titletown_skating') {
      this.renderSkating(ctx, w, h);
    } else {
      this.renderSlide(ctx, w, h);
    }

    // Floating score feedback
    if (this.feedbackTimer > 0 && this.feedbackText) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.feedbackTimer * 1.4);
      ctx.font = '900 18px "Segoe UI", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#08101c';
      ctx.fillText(this.feedbackText, w * 0.5 + 2, 76 + (1.25 - this.feedbackTimer) * -18);
      ctx.fillStyle = '#fde047';
      ctx.fillText(this.feedbackText, w * 0.5, 74 + (1.25 - this.feedbackTimer) * -18);
      ctx.restore();
    }

    // Attract / Finished overlay card
    if (this.phase !== 'playing') {
      ctx.fillStyle = 'rgba(7, 15, 28, 0.72)';
      ctx.fillRect(34, h * 0.36, w - 68, 92);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(34, h * 0.36, w - 68, 92);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 17px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      const headline =
        this.phase === 'attract'
          ? this.kind === 'ariens_tubing'
            ? 'ARIENS HILL 46-FT SNOW TUBING'
            : this.kind === 'titletown_skating'
              ? 'HY-VEE PLAZA ICE SKATING RINK'
              : 'TITLETOWN PLAYGROUND SPEED SLIDE'
          : this.feedbackText || 'RUN COMPLETE!';
      ctx.fillText(headline, w * 0.5, h * 0.36 + 34);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.fillText('PRESS [SPACE] OR CLICK PLAY BELOW TO LAUNCH', w * 0.5, h * 0.36 + 64);
    }
  }

  private renderTubing(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Crisp winter twilight sky + Lambeau Field silhouette on horizon!
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    sky.addColorStop(0, '#0f2544');
    sky.addColorStop(1, '#3b6ea5');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.42);

    // Lambeau Field glowing silhouette on the horizon
    ctx.fillStyle = '#14532d';
    ctx.fillRect(w * 0.28, h * 0.25, w * 0.44, h * 0.17);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w * 0.28, h * 0.25, w * 0.44, 4);
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAMBEAU FIELD', w * 0.5, h * 0.34);

    // Sweeping snowy Ariens Hill trapezoid
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(w * 0.32, h * 0.42);
    ctx.lineTo(w * 0.68, h * 0.42);
    ctx.lineTo(w * 1.02, h);
    ctx.lineTo(-w * 0.02, h);
    ctx.closePath();
    ctx.fill();

    // 3 Groomed snow lanes
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    for (const frac of [-0.33, 0.33]) {
      ctx.beginPath();
      ctx.moveTo(w * (0.5 + frac * 0.18), h * 0.42);
      ctx.lineTo(w * (0.5 + frac * 0.52), h);
      ctx.stroke();
    }

    // Draw obstacles & Gold Boost Gates sorted back-to-front
    for (const item of this.tubeItems) {
      if (item.z < 0 || item.z > 1.08 || item.hit) continue;
      const p = Math.pow(item.z, 1.45);
      const y = h * 0.42 + p * (h * 0.55);
      const halfSpan = w * (0.17 + p * 0.33);
      const x = w * 0.5 + item.lane * halfSpan;
      const sc = 0.25 + p * 1.1;

      if (item.kind === 'gate') {
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 4 * sc;
        ctx.beginPath();
        ctx.moveTo(x - 24 * sc, y);
        ctx.lineTo(x - 24 * sc, y - 34 * sc);
        ctx.lineTo(x + 24 * sc, y - 34 * sc);
        ctx.lineTo(x + 24 * sc, y);
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        ctx.fillRect(x - 22 * sc, y - 32 * sc, 44 * sc, 10 * sc);
      } else if (item.kind === 'cone') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(x, y - 22 * sc);
        ctx.lineTo(x + 12 * sc, y);
        ctx.lineTo(x - 12 * sc, y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(x, y - 8 * sc, 13 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player's Bright Yellow Snow Tube!
    const px = w * 0.5 + this.tubeX * (w * 0.42);
    const hop = this.tubeAirTimer > 0 ? Math.sin((this.tubeAirTimer / 0.65) * Math.PI) * 32 : 0;
    const py = h - 46 - hop;
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.beginPath();
    ctx.ellipse(px, h - 34, 30, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(px, py, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(px, py - 10, 11, 0, Math.PI * 2);
    ctx.fill();

    // HUD top bar
    this.drawHudBar(ctx, w, `SCORE ${this.score}  •  x${this.combo}`, `SLOPE ${Math.round(this.tubeProgress * 100)}%`);
  }

  private renderSkating(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Evening plaza background
    ctx.fillStyle = '#0f1c2e';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.54;
    const rx = w * 0.42;
    const ry = h * 0.37;

    // Gleaming Hy-Vee Plaza Ice Rink oval
    const iceGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, rx);
    iceGrad.addColorStop(0, '#f0f9ff');
    iceGrad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = iceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Giant Sparkling Golden Holiday Tree in center island!
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.25, ry * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    for (let li = 0; li < 12; li++) {
      const a = (li / 12) * Math.PI * 2 + this.animT * 0.8;
      ctx.fillStyle = li % 2 === 0 ? '#fde047' : '#fffbeb';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Stars, Spin Zones & Slush Patches
    for (const item of this.skateItems) {
      if (item.collected) continue;
      const ix = cx + Math.cos(item.angle) * rx * item.radiusFrac;
      const iy = cy + Math.sin(item.angle) * ry * item.radiusFrac;
      if (item.kind === 'spin') {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ix, iy, 17 + Math.sin(this.animT * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0369a1';
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SPIN', ix, iy + 3);
      } else if (item.kind === 'star') {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(ix, iy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(100,116,139,0.55)';
        ctx.beginPath();
        ctx.ellipse(ix, iy, 14, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player Skater
    const sx = cx + Math.cos(this.skateAngle) * rx * this.skateRadiusFrac;
    const sy = cy + Math.sin(this.skateAngle) * ry * this.skateRadiusFrac;
    ctx.save();
    ctx.translate(sx, sy);
    if (this.skateSpinTimer > 0) ctx.rotate(this.animT * 18);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    const rem = Math.max(0, Math.ceil(26 - this.runTime));
    this.drawHudBar(ctx, w, `SCORE ${this.score}  •  x${this.combo}`, `TIME ${rem}s`);
  }

  private renderSlide(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Sunny Titletown playground sky + football field background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0e4a2b');
    bg.addColorStop(1, '#1e6e3e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Winding golden speed slide chute perspective
    const curveShift = Math.sin(this.slideProgress * Math.PI * 4) * 58;
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(w * 0.36 + curveShift, 48);
    ctx.lineTo(w * 0.64 + curveShift, 48);
    ctx.lineTo(w * 0.88, h);
    ctx.lineTo(w * 0.12, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Speed rings
    for (const r of this.slideRings) {
      if (r.z < 0 || r.z > 1.06 || r.hit) continue;
      const p = Math.pow(r.z, 1.4);
      const y = 48 + p * (h - 68);
      const x = w * 0.5 + curveShift * (1 - p) + r.x * (w * (0.14 + p * 0.24));
      const rad = 10 + p * 20;
      ctx.strokeStyle = r.kind === 'apex' ? '#38bdf8' : '#14532d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player zooming down the slide
    const px = w * 0.5 + this.slideX * (w * 0.32);
    const py = h - 44;
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    this.drawHudBar(
      ctx,
      w,
      `SPEED ${this.slideSpeedMph.toFixed(1)} MPH`,
      `CHUTE ${Math.round(this.slideProgress * 100)}%`,
    );
  }

  private drawHudBar(ctx: CanvasRenderingContext2D, w: number, left: string, right: string): void {
    ctx.fillStyle = 'rgba(8, 16, 28, 0.82)';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(left, 14, 17);
    ctx.fillStyle = '#4ade80';
    ctx.textAlign = 'right';
    ctx.fillText(right, w - 14, 17);
  }
}
