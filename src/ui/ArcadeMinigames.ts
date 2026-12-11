/**
 * Playable 60 FPS Retro CRT Arcade Mini-Games for Boardwalk Neon Arcade.
 *
 * Self-contained 2D Canvas CRT engine (zero Three.js or WorldSimulation imports):
 * - Game 1: BOARDWALK SKEE-BALL ($1 to Play -> Win $5 at 260+, $8 Jackpot at 400+ + 20 Rep)
 * - Game 2: CYBER BREAKOUT ($1 to Play -> Win $5 + 20 Rep)
 * - Game 3: STAR VIPER '84 ($1 to Play -> Win $5 + 20 Rep)
 */

export type ArcadeGameId = 'skeeball' | 'breakout' | 'starviper';

export interface ArcadeGameSpec {
  id: ArcadeGameId;
  title: string;
  cost: number;
  winPrize: number;
  repGain: number;
  energyGain: number;
  controlsHint: string;
  goalHint: string;
}

export const ARCADE_GAME_SPECS: Record<ArcadeGameId, ArcadeGameSpec> = {
  skeeball: {
    id: 'skeeball',
    title: 'BOARDWALK SKEE-BALL',
    cost: 1,
    winPrize: 5,
    repGain: 20,
    energyGain: 16,
    controlsHint: 'Aim Mouse or [←/→] • Hold [SPACE] / Click & Release for Power (or Flick Up!)',
    goalHint: '9 balls per $1 credit — Score 260+ to win $5 (400+ wins $8 Jackpot)!',
  },
  breakout: {
    id: 'breakout',
    title: 'CYBER BREAKOUT',
    cost: 1,
    winPrize: 5,
    repGain: 20,
    energyGain: 18,
    controlsHint: 'Move Mouse or [← / →] / [A / D] to Slide Paddle',
    goalHint: 'Smash 12+ neon blocks (1 extra life) to win $5!',
  },
  starviper: {
    id: 'starviper',
    title: "STAR VIPER '84",
    cost: 1,
    winPrize: 5,
    repGain: 20,
    energyGain: 16,
    controlsHint: 'Keys: [← / →] or [A / D] to Move • [SPACE / ↑ / W] to Fire',
    goalHint: 'Blast 2 swooping waves (16 aliens) + Gold UFO Triple-Laser to win $5!',
  },
};

export interface ArcadeRoundResult {
  gameTitle: string;
  won: boolean;
  prizeCash: number;
  repGain: number;
  energyGain: number;
}

export interface ArcadeCabinetCallbacks {
  isOwner: () => boolean;
  onInsertCoin: (cost: number) => { ok: boolean; message: string };
  onRoundEnd: (result: ArcadeRoundResult) => void;
  onStatusChange?: (statusText: string) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface BrickCell {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  alive: boolean;
}

interface ViperBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
  color: string;
}

interface ViperAlien {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  tier: 'drone' | 'bomber';
  alive: boolean;
  diving: boolean;
  diveT: number;
  divePhase: number;
  fireCd: number;
}

interface StarDot {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface SkeeCup {
  u: number;
  d: number;
  r: number;
  pts: number;
  color: string;
  label: string;
}

const SKEE_CUPS: SkeeCup[] = [
  { u: -0.56, d: 0.92, r: 0.088, pts: 100, color: '#ff3ea5', label: '100' },
  { u: 0.56, d: 0.92, r: 0.088, pts: 100, color: '#ff3ea5', label: '100' },
  { u: 0, d: 0.89, r: 0.088, pts: 50, color: '#facc15', label: '50' },
  { u: 0, d: 0.85, r: 0.155, pts: 40, color: '#38bdf8', label: '40' },
  { u: 0, d: 0.8, r: 0.235, pts: 30, color: '#a855f7', label: '30' },
  { u: 0, d: 0.75, r: 0.33, pts: 20, color: '#34d399', label: '20' },
  { u: 0, d: 0.69, r: 0.46, pts: 10, color: '#f97316', label: '10' },
];

export class ArcadeCabinetController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cb: ArcadeCabinetCallbacks;

  private activeGame: ArcadeGameId = 'skeeball';
  private phase: 'attract' | 'playing' | 'result' = 'attract';
  private rafId: number | null = null;
  private lastTs = 0;
  private attractTime = 0;

  private resultWon = false;
  private resultPrize = 0;
  private resultSummary = '';

  // Shared controls & FX
  private leftDown = false;
  private rightDown = false;
  private fireHeld = false;
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];

  // Game 1: Boardwalk Skee-Ball state
  private skeeAimU = 0; // -0.78..+0.78 normalized lane offset
  private skeePower = 0.52;
  private skeePowerDir = 1;
  private skeeCharging = false;
  private skeeDragStart: { x: number; y: number; time: number } | null = null;
  private skeeBallsLeft = 9;
  private skeeScore = 0;
  private skeeRolling = false;
  private skeeBallU = 0;
  private skeeBallD = 0;
  private skeeBallH = 0;
  private skeeVelU = 0;
  private skeeVelD = 0;
  private skeeVelH = 0;
  private skeeSettleCd = 0;

  // Game 2: Cyber Breakout state
  private brPaddleX = 220;
  private brPrevPaddleX = 220;
  private brBallX = 220;
  private brBallY = 228;
  private brBallVx = 148;
  private brBallVy = -175;
  private brBalls = 2;
  private brSmashed = 0;
  private brCombo = 0;
  private brBricks: BrickCell[] = [];

  // Game 3: Star Viper '84 state
  private viperX = 220;
  private viperLives = 3;
  private viperScore = 0;
  private viperWave = 1;
  private viperCleared = 0;
  private viperFireCd = 0;
  private viperInvuln = 0;
  private viperTripleTimer = 0;
  private viperDiveTimer = 1.4;
  private viperFormX = 0;
  private viperFormDir = 1;
  private viperAliens: ViperAlien[] = [];
  private viperBullets: ViperBullet[] = [];
  private viperStars: StarDot[] = [];
  private viperUfo: { active: boolean; x: number; y: number; vx: number; cd: number } = {
    active: false,
    x: -30,
    y: 36,
    vx: 95,
    cd: 5.5,
  };

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialGame: ArcadeGameId,
    callbacks: ArcadeCabinetCallbacks,
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.cb = callbacks;
    this.activeGame = initialGame;

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);

    for (let i = 0; i < 42; i++) {
      this.viperStars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        speed: 22 + Math.random() * 56,
        size: Math.random() < 0.3 ? 2 : 1.2,
        alpha: 0.35 + Math.random() * 0.65,
      });
    }

    this.resetGame(initialGame);
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  getActiveGame(): ArcadeGameId {
    return this.activeGame;
  }

  isPlaying(): boolean {
    return this.phase === 'playing';
  }

  selectGame(game: ArcadeGameId): void {
    if (this.phase === 'playing') return;
    this.activeGame = game;
    this.phase = 'attract';
    this.resetGame(game);
    this.cb.onStatusChange?.(`${ARCADE_GAME_SPECS[game].title} — Ready! Insert $1 to win $5.`);
  }

  insertCoinAndStart(): void {
    if (this.phase === 'playing') return;
    const spec = ARCADE_GAME_SPECS[this.activeGame];
    const pay = this.cb.onInsertCoin(spec.cost);
    if (!pay.ok) {
      this.cb.onStatusChange?.(pay.message);
      return;
    }

    (document.activeElement as HTMLElement | null)?.blur?.();
    this.resetGame(this.activeGame);
    this.phase = 'playing';
    this.cb.onStatusChange?.(pay.message);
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

  private resetGame(game: ArcadeGameId): void {
    this.particles = [];
    this.popups = [];
    this.fireHeld = false;
    this.skeeCharging = false;
    this.skeeDragStart = null;

    if (game === 'skeeball') {
      this.skeeAimU = 0;
      this.skeePower = 0.56;
      this.skeePowerDir = 1;
      this.skeeBallsLeft = 9;
      this.skeeScore = 0;
      this.skeeRolling = false;
      this.skeeBallU = 0;
      this.skeeBallD = 0;
      this.skeeBallH = 0;
      this.skeeSettleCd = 0;
    } else if (game === 'breakout') {
      this.brPaddleX = this.canvas.width / 2;
      this.brPrevPaddleX = this.brPaddleX;
      this.brBallX = this.canvas.width / 2;
      this.brBallY = this.canvas.height - 42;
      this.brBallVx = (Math.random() < 0.5 ? -1 : 1) * 145;
      this.brBallVy = -182;
      this.brBalls = 2;
      this.brSmashed = 0;
      this.brCombo = 0;
      this.brBricks = [];
      const cols = ['#ff3ea5', '#facc15', '#00f0ff'];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          this.brBricks.push({
            x: 26 + c * 66,
            y: 38 + r * 22,
            w: 58,
            h: 14,
            color: cols[r],
            alive: true,
          });
        }
      }
    } else {
      this.viperX = this.canvas.width / 2;
      this.viperLives = 3;
      this.viperScore = 0;
      this.viperWave = 1;
      this.viperCleared = 0;
      this.viperFireCd = 0;
      this.viperInvuln = 0;
      this.viperTripleTimer = 0;
      this.viperDiveTimer = 1.4;
      this.viperBullets = [];
      this.viperUfo = { active: false, x: -30, y: 36, vx: 95, cd: 5.5 };
      this.spawnViperWave(1);
    }
  }

  private spawnViperWave(wave: number): void {
    this.viperAliens = [];
    this.viperFormX = 0;
    this.viperFormDir = 1;
    this.viperDiveTimer = wave === 1 ? 1.5 : 1.05;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const hx = 104 + c * 74;
        const hy = 54 + r * 30;
        this.viperAliens.push({
          homeX: hx,
          homeY: hy,
          x: hx,
          y: hy - 70,
          tier: r === 0 ? 'bomber' : 'drone',
          alive: true,
          diving: false,
          diveT: 0,
          divePhase: Math.random() * Math.PI * 2,
          fireCd: 1.0 + Math.random() * 1.4,
        });
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count = 12): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 135;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        size: 1.8 + Math.random() * 2.2,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string): void {
    this.popups.push({ x, y, text, color, life: 0.95 });
  }

  private finishRound(won: boolean, prizeCash: number, summary: string): void {
    this.phase = 'result';
    this.resultWon = won;
    this.resultPrize = won ? prizeCash : 0;
    this.resultSummary = summary;
    this.skeeCharging = false;
    this.fireHeld = false;
    const spec = ARCADE_GAME_SPECS[this.activeGame];
    this.cb.onRoundEnd({
      gameTitle: spec.title,
      won,
      prizeCash: this.resultPrize,
      repGain: spec.repGain,
      energyGain: spec.energyGain,
    });
  }

  private canvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.canvas.height,
    };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase !== 'playing') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      this.leftDown = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      this.rightDown = true;
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyJ') {
      if (this.activeGame === 'starviper') {
        e.preventDefault();
        this.fireHeld = true;
      } else if (
        e.code === 'Space' &&
        this.activeGame === 'skeeball' &&
        !this.skeeRolling &&
        this.skeeSettleCd <= 0 &&
        !this.skeeCharging
      ) {
        e.preventDefault();
        this.skeeCharging = true;
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.leftDown = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.rightDown = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyJ') {
      if (e.code === 'Space' && this.activeGame === 'skeeball' && this.skeeCharging && this.phase === 'playing') {
        this.launchSkeeBall(this.skeePower, 0);
      }
      if (this.activeGame === 'starviper') {
        this.fireHeld = false;
      }
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.phase !== 'playing') {
      this.insertCoinAndStart();
      return;
    }
    const pt = this.canvasCoords(e);
    if (this.activeGame === 'skeeball') {
      if (!this.skeeRolling && this.skeeSettleCd <= 0) {
        this.skeeDragStart = { x: pt.x, y: pt.y, time: performance.now() };
        this.skeeCharging = true;
      }
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.phase !== 'playing') return;
    const pt = this.canvasCoords(e);
    const W = this.canvas.width;
    if (this.activeGame === 'breakout') {
      this.brPaddleX = Math.max(46, Math.min(W - 46, pt.x));
    } else if (this.activeGame === 'skeeball' && !this.skeeDragStart) {
      const norm = ((pt.x - W * 0.5) / 132);
      this.skeeAimU = Math.max(-0.78, Math.min(0.78, norm));
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.phase !== 'playing') return;
    if (this.activeGame === 'skeeball' && this.skeeCharging) {
      const pt = this.canvasCoords(e);
      if (this.skeeDragStart) {
        const dy = this.skeeDragStart.y - pt.y;
        const dx = pt.x - this.skeeDragStart.x;
        this.skeeDragStart = null;
        if (dy > 26) {
          // Flick-up gesture directly maps vertical flick + speed to throw strength & slight bank angle!
          const power = Math.max(0.28, Math.min(0.98, dy / 145));
          const spinU = Math.max(-0.48, Math.min(0.48, dx / 135));
          this.launchSkeeBall(power, spinU);
          return;
        }
      }
      this.launchSkeeBall(this.skeePower, 0);
    }
  }

  private launchSkeeBall(power: number, spinU: number): void {
    if (this.skeeRolling || this.skeeBallsLeft <= 0) return;
    this.skeeCharging = false;
    this.skeeRolling = true;
    this.skeeBallU = this.skeeAimU;
    this.skeeBallD = 0.04;
    this.skeeBallH = 0;
    this.skeeVelU = spinU * 0.9 + this.skeeAimU * 0.22;
    this.skeeVelD = 0.42 + Math.max(0.2, Math.min(1, power)) * 0.72;
    this.skeeVelH = 0;
  }

  private skeeToScreen(u: number, d: number, h = 0): { x: number; y: number; s: number } {
    const W = this.canvas.width;
    const laneCenterX = W * 0.5 - 12;
    if (d <= 0.58) {
      const t = d / 0.58;
      const y = 244 - t * (244 - 148);
      const halfW = 128 + t * (72 - 128);
      return {
        x: laneCenterX + u * halfW,
        y: y - h,
        s: 1 - t * 0.34,
      };
    }
    const bt = Math.min(1.12, (d - 0.58) / 0.42);
    const y = 148 - bt * (148 - 36);
    const halfW = 72 + bt * (64 - 72);
    return {
      x: laneCenterX + u * halfW,
      y: y - h,
      s: 0.66 - bt * 0.14,
    };
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.attractTime += dt;

    for (const st of this.viperStars) {
      st.y += st.speed * dt;
      if (st.y > this.canvas.height) {
        st.y = -2;
        st.x = Math.random() * this.canvas.width;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.life -= dt;
      pp.y -= 28 * dt;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }

    if (this.phase === 'playing') {
      if (this.activeGame === 'skeeball') this.stepSkeeBall(dt);
      else if (this.activeGame === 'breakout') this.stepBreakout(dt);
      else this.stepStarViper(dt);
    }

    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSkeeBall(dt: number): void {
    if (this.skeeSettleCd > 0) {
      this.skeeSettleCd = Math.max(0, this.skeeSettleCd - dt);
      if (this.skeeSettleCd === 0 && this.skeeBallsLeft <= 0) {
        this.finishSkeeBall();
      }
      return;
    }

    if (!this.skeeRolling) {
      if (this.leftDown) this.skeeAimU = Math.max(-0.78, this.skeeAimU - 1.35 * dt);
      if (this.rightDown) this.skeeAimU = Math.min(0.78, this.skeeAimU + 1.35 * dt);

      if (this.skeeCharging) {
        this.skeePower += this.skeePowerDir * dt * 1.15;
        if (this.skeePower >= 1) {
          this.skeePower = 1;
          this.skeePowerDir = -1;
        } else if (this.skeePower <= 0.16) {
          this.skeePower = 0.16;
          this.skeePowerDir = 1;
        }
      }
      return;
    }

    const prevD = this.skeeBallD;
    this.skeeBallU += this.skeeVelU * dt;
    this.skeeBallD += this.skeeVelD * dt;

    // Maple lane rail banking
    if (this.skeeBallU > 0.92) {
      this.skeeBallU = 0.92;
      this.skeeVelU = -Math.abs(this.skeeVelU) * 0.84;
      const scr = this.skeeToScreen(this.skeeBallU, this.skeeBallD, this.skeeBallH);
      this.spawnBurst(scr.x, scr.y, '#00f0ff', 6);
    } else if (this.skeeBallU < -0.92) {
      this.skeeBallU = -0.92;
      this.skeeVelU = Math.abs(this.skeeVelU) * 0.84;
      const scr = this.skeeToScreen(this.skeeBallU, this.skeeBallD, this.skeeBallH);
      this.spawnBurst(scr.x, scr.y, '#00f0ff', 6);
    }

    // Launch off ramp at d = 0.58 with upward hop proportional to throw strength
    if (prevD <= 0.58 && this.skeeBallD > 0.58) {
      this.skeeVelH = 72 + Math.max(0, this.skeeVelD - 0.5) * 95;
    }
    if (this.skeeBallD > 0.58) {
      this.skeeBallH += this.skeeVelH * dt;
      this.skeeVelH -= 275 * dt;
      this.skeeVelD *= Math.exp(-0.75 * dt);
      if (this.skeeBallH <= 0) {
        // Ball drops onto the inclined cup backboard!
        this.skeeBallH = 0;
        this.scoreSkeeLanding();
        return;
      }
    } else {
      this.skeeVelD *= Math.exp(-0.22 * dt);
    }

    if (this.skeeBallD >= 1.03 || this.skeeVelD < 0.16) {
      this.scoreSkeeLanding();
    }
  }

  private scoreSkeeLanding(): void {
    this.skeeRolling = false;
    this.skeeBallsLeft -= 1;

    let awarded = 0;
    let cupColor = '#64748b';
    let badge = 'GUTTER';

    if (this.skeeBallD >= 0.56 && this.skeeBallD <= 1.04) {
      for (const cup of SKEE_CUPS) {
        const distCup = Math.hypot(this.skeeBallU - cup.u, (this.skeeBallD - cup.d) * 1.15);
        if (distCup <= cup.r) {
          awarded = cup.pts;
          cupColor = cup.color;
          badge = cup.pts === 100 ? '+100 JACKPOT!' : cup.pts === 50 ? '+50 BULLSEYE!' : `+${cup.pts}`;
          break;
        }
      }
    }

    this.skeeScore += awarded;
    const scr = this.skeeToScreen(
      Math.max(-0.9, Math.min(0.9, this.skeeBallU)),
      Math.min(0.98, Math.max(0.58, this.skeeBallD)),
      4,
    );
    this.spawnBurst(scr.x, scr.y, cupColor, awarded >= 50 ? 18 : 10);
    this.spawnPopup(scr.x, scr.y - 8, badge, cupColor);
    this.skeeSettleCd = 0.36;
  }

  private finishSkeeBall(): void {
    if (this.skeeScore >= 400) {
      this.finishRound(true, 8, `JACKPOT ${this.skeeScore} PTS! WON $8 BONUS PRIZE!`);
    } else if (this.skeeScore >= 260) {
      this.finishRound(true, 5, `GREAT ROLL: ${this.skeeScore} PTS! WON $5 PRIZE!`);
    } else {
      this.finishRound(false, 0, `SCORED ${this.skeeScore} PTS (NEED 260 TO WIN $5).`);
    }
  }

  private stepBreakout(dt: number): void {
    const W = this.canvas.width;
    const H = this.canvas.height;
    this.brPrevPaddleX = this.brPaddleX;
    if (this.leftDown) this.brPaddleX = Math.max(46, this.brPaddleX - 310 * dt);
    if (this.rightDown) this.brPaddleX = Math.min(W - 46, this.brPaddleX + 310 * dt);

    this.brBallX += this.brBallVx * dt;
    this.brBallY += this.brBallVy * dt;

    if (this.brBallX < 10) {
      this.brBallX = 10;
      this.brBallVx = Math.abs(this.brBallVx);
    } else if (this.brBallX > W - 10) {
      this.brBallX = W - 10;
      this.brBallVx = -Math.abs(this.brBallVx);
    }
    if (this.brBallY < 28) {
      this.brBallY = 28;
      this.brBallVy = Math.abs(this.brBallVy);
    }

    const paddleY = H - 22;
    if (
      this.brBallVy > 0 &&
      this.brBallY >= paddleY - 7 &&
      this.brBallY <= paddleY + 8 &&
      Math.abs(this.brBallX - this.brPaddleX) < 48
    ) {
      const hitOffset = (this.brBallX - this.brPaddleX) / 48;
      const paddleSpin = (this.brPaddleX - this.brPrevPaddleX) * 2.5;
      this.brBallVx = Math.max(-250, Math.min(250, hitOffset * 215 + paddleSpin));
      this.brBallVy = -Math.abs(this.brBallVy);
      this.brCombo = 0;
      this.spawnBurst(this.brBallX, paddleY, '#00f0ff', 7);
    }

    for (const br of this.brBricks) {
      if (!br.alive) continue;
      if (
        this.brBallX >= br.x - 5 &&
        this.brBallX <= br.x + br.w + 5 &&
        this.brBallY >= br.y - 5 &&
        this.brBallY <= br.y + br.h + 5
      ) {
        br.alive = false;
        this.brSmashed += 1;
        this.brCombo += 1;
        this.brBallVy = -this.brBallVy;
        this.spawnBurst(br.x + br.w / 2, br.y + br.h / 2, br.color, 14);
        if (this.brCombo >= 2) {
          this.spawnPopup(br.x + br.w / 2, br.y, `x${this.brCombo} COMBO!`, '#facc15');
        }
        if (this.brSmashed >= 12) {
          this.finishRound(true, 5, 'BRICK WALL SHATTERED! WON $5 PRIZE!');
          return;
        }
        break;
      }
    }

    if (this.brBallY > H + 12) {
      this.brBalls -= 1;
      this.brCombo = 0;
      if (this.brBalls <= 0) {
        this.finishRound(false, 0, `SMASHED ${this.brSmashed}/12 BLOCKS — TRY AGAIN!`);
        return;
      }
      this.brBallX = this.brPaddleX;
      this.brBallY = paddleY - 14;
      this.brBallVx = (Math.random() < 0.5 ? -1 : 1) * 145;
      this.brBallVy = -182;
    }
  }

  private stepStarViper(dt: number): void {
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (this.leftDown) this.viperX = Math.max(24, this.viperX - 245 * dt);
    if (this.rightDown) this.viperX = Math.min(W - 24, this.viperX + 245 * dt);

    if (this.viperInvuln > 0) this.viperInvuln = Math.max(0, this.viperInvuln - dt);
    if (this.viperTripleTimer > 0) this.viperTripleTimer = Math.max(0, this.viperTripleTimer - dt);
    this.viperFireCd = Math.max(0, this.viperFireCd - dt);

    if (this.fireHeld && this.viperFireCd <= 0) {
      this.viperFireCd = this.viperTripleTimer > 0 ? 0.18 : 0.21;
      const py = H - 30;
      if (this.viperTripleTimer > 0) {
        this.viperBullets.push(
          { x: this.viperX, y: py, vx: 0, vy: -340, fromPlayer: true, color: '#00f0ff' },
          { x: this.viperX - 6, y: py + 4, vx: -85, vy: -325, fromPlayer: true, color: '#facc15' },
          { x: this.viperX + 6, y: py + 4, vx: 85, vy: -325, fromPlayer: true, color: '#facc15' },
        );
      } else {
        this.viperBullets.push(
          { x: this.viperX - 7, y: py + 2, vx: 0, vy: -335, fromPlayer: true, color: '#00f0ff' },
          { x: this.viperX + 7, y: py + 2, vx: 0, vy: -335, fromPlayer: true, color: '#00f0ff' },
        );
      }
    }

    // Gold UFO bonus saucer
    if (!this.viperUfo.active) {
      this.viperUfo.cd -= dt;
      if (this.viperUfo.cd <= 0) {
        this.viperUfo.active = true;
        const fromLeft = Math.random() < 0.5;
        this.viperUfo.x = fromLeft ? -24 : W + 24;
        this.viperUfo.vx = fromLeft ? 102 : -102;
        this.viperUfo.cd = 8 + Math.random() * 4;
      }
    } else {
      this.viperUfo.x += this.viperUfo.vx * dt;
      if (this.viperUfo.x < -36 || this.viperUfo.x > W + 36) {
        this.viperUfo.active = false;
      }
    }

    // Sway alien formation & trigger Galaga swoop dives
    this.viperFormX += this.viperFormDir * dt * (this.viperWave === 2 ? 42 : 28);
    if (this.viperFormX > 46) {
      this.viperFormX = 46;
      this.viperFormDir = -1;
    } else if (this.viperFormX < -46) {
      this.viperFormX = -46;
      this.viperFormDir = 1;
    }

    this.viperDiveTimer -= dt;
    if (this.viperDiveTimer <= 0) {
      this.viperDiveTimer = this.viperWave === 2 ? 1.05 : 1.55;
      const ready = this.viperAliens.filter((a) => a.alive && !a.diving);
      if (ready.length > 0) {
        const diver = ready[Math.floor(Math.random() * ready.length)];
        diver.diving = true;
        diver.diveT = 0;
        diver.divePhase = Math.random() * Math.PI * 2;
      }
    }

    let aliveCount = 0;
    for (const al of this.viperAliens) {
      if (!al.alive) continue;
      aliveCount++;
      if (!al.diving) {
        const tx = al.homeX + this.viperFormX;
        const ty = al.homeY + Math.sin(this.attractTime * 3 + al.homeX * 0.05) * 4;
        al.x += (tx - al.x) * Math.min(1, dt * 6);
        al.y += (ty - al.y) * Math.min(1, dt * 6);
      } else {
        al.diveT += dt;
        const speedY = al.tier === 'bomber' ? 118 : 98;
        al.y += speedY * dt;
        al.x += Math.sin(al.diveT * 5.2 + al.divePhase) * 145 * dt;
        al.x = Math.max(18, Math.min(W - 18, al.x));
        al.fireCd -= dt;
        if (al.fireCd <= 0 && al.y < H - 80) {
          al.fireCd = 0.9;
          const aimX = Math.max(-75, Math.min(75, (this.viperX - al.x) * 0.65));
          this.viperBullets.push({
            x: al.x,
            y: al.y + 8,
            vx: aimX,
            vy: 165,
            fromPlayer: false,
            color: '#f97316',
          });
        }
        if (al.y > H + 16) {
          al.diving = false;
          al.y = -20;
        }
      }

      // Alien collision with Viper ship
      if (this.viperInvuln <= 0 && Math.hypot(al.x - this.viperX, al.y - (H - 22)) < 18) {
        al.alive = false;
        this.viperCleared += 1;
        this.spawnBurst(al.x, al.y, '#ff3ea5', 16);
        this.damageViperPlayer();
        if (this.phase !== 'playing') return;
      }
    }

    // Update bullets & hits
    for (let i = this.viperBullets.length - 1; i >= 0; i--) {
      const b = this.viperBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -16 || b.y > H + 16 || b.x < -16 || b.x > W + 16) {
        this.viperBullets.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        if (this.viperUfo.active && Math.hypot(b.x - this.viperUfo.x, b.y - this.viperUfo.y) < 18) {
          this.viperUfo.active = false;
          this.viperBullets.splice(i, 1);
          this.viperTripleTimer = 5.5;
          this.viperScore += 250;
          this.spawnBurst(this.viperUfo.x, this.viperUfo.y, '#facc15', 22);
          this.spawnPopup(this.viperUfo.x, this.viperUfo.y, 'TRIPLE LASER!', '#facc15');
          continue;
        }

        let hitAlien = false;
        for (const al of this.viperAliens) {
          if (!al.alive) continue;
          if (Math.hypot(b.x - al.x, b.y - al.y) < 14) {
            al.alive = false;
            hitAlien = true;
            this.viperCleared += 1;
            const pts = al.diving ? 150 : al.tier === 'bomber' ? 100 : 60;
            this.viperScore += pts;
            this.spawnBurst(al.x, al.y, al.tier === 'bomber' ? '#ff3ea5' : '#00f0ff', 14);
            this.spawnPopup(al.x, al.y, `+${pts}`, '#00f0ff');
            break;
          }
        }
        if (hitAlien) {
          this.viperBullets.splice(i, 1);
          continue;
        }
      } else if (this.viperInvuln <= 0 && Math.hypot(b.x - this.viperX, b.y - (H - 22)) < 13) {
        this.viperBullets.splice(i, 1);
        this.damageViperPlayer();
        if (this.phase !== 'playing') return;
      }
    }

    if (aliveCount === 0) {
      if (this.viperWave === 1) {
        this.viperWave = 2;
        this.spawnPopup(W / 2, H * 0.45, 'WAVE 2 INCOMING!', '#facc15');
        this.spawnViperWave(2);
      } else {
        this.finishRound(true, 5, `GALAXY CLEARED (${this.viperScore} PTS)! WON $5 PRIZE!`);
      }
    }
  }

  private damageViperPlayer(): void {
    this.viperLives -= 1;
    this.viperInvuln = 1.25;
    this.spawnBurst(this.viperX, this.canvas.height - 22, '#fb7185', 20);
    if (this.viperLives <= 0) {
      this.finishRound(false, 0, `SHIP DESTROYED ON WAVE ${this.viperWave} — CLEARED ${this.viperCleared}/16!`);
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    ctx.fillStyle = '#070414';
    ctx.fillRect(0, 0, W, H);

    if (this.activeGame === 'skeeball') this.drawSkeeBall(ctx, W, H);
    else if (this.activeGame === 'breakout') this.drawBreakout(ctx, W, H);
    else this.drawStarViper(ctx, W, H);

    // Particles & floating score popups
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.font = '900 12px monospace';
    for (const pp of this.popups) {
      ctx.globalAlpha = Math.min(1, pp.life * 1.4);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    // Subtle CRT scanlines across screen
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    if (this.phase !== 'playing') {
      ctx.fillStyle = 'rgba(6, 4, 18, 0.78)';
      ctx.fillRect(0, 0, W, H);

      const spec = ARCADE_GAME_SPECS[this.activeGame];
      ctx.textAlign = 'center';
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.fillStyle = this.phase === 'result' ? (this.resultWon ? '#4ade80' : '#fb7185') : '#00f0ff';
      ctx.fillText(
        this.phase === 'result'
          ? this.resultWon
            ? `YOU WON $${this.resultPrize}!`
            : 'GAME OVER!'
          : spec.title,
        W / 2,
        H * 0.34,
      );

      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(this.phase === 'result' ? this.resultSummary : spec.goalHint, W / 2, H * 0.48);

      const coinLabel = this.cb.isOwner()
        ? 'CLICK CRT OR BUTTON FOR FREE OWNER PLAY'
        : 'CLICK SCREEN OR BUTTON BELOW ($1 TO PLAY • WIN $5)';
      ctx.fillStyle = Math.sin(this.attractTime * 4) > 0 ? '#facc15' : '#ff3ea5';
      ctx.font = '900 13px monospace';
      ctx.fillText(coinLabel, W / 2, H * 0.65);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.fillText(spec.controlsHint, W / 2, H * 0.78);
    }
  }

  private drawSkeeBall(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Carnival boardwalk backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1e1038');
    bg.addColorStop(0.55, '#120826');
    bg.addColorStop(1, '#090414');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const blL = this.skeeToScreen(-1, 0);
    const blR = this.skeeToScreen(1, 0);
    const rpL = this.skeeToScreen(-1, 0.58);
    const rpR = this.skeeToScreen(1, 0.58);
    const topL = this.skeeToScreen(-1, 1);
    const topR = this.skeeToScreen(1, 1);

    // Backboard target deck
    ctx.fillStyle = '#251749';
    ctx.beginPath();
    ctx.moveTo(rpL.x, rpL.y);
    ctx.lineTo(rpR.x, rpR.y);
    ctx.lineTo(topR.x, topR.y);
    ctx.lineTo(topL.x, topL.y);
    ctx.closePath();
    ctx.fill();

    // Maple wood rolling lane with subtle plank lines
    const wood = ctx.createLinearGradient(0, rpL.y, 0, blL.y);
    wood.addColorStop(0, '#a16207');
    wood.addColorStop(0.5, '#d97706');
    wood.addColorStop(1, '#f59e0b');
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(blL.x, blL.y);
    ctx.lineTo(blR.x, blR.y);
    ctx.lineTo(rpR.x, rpR.y);
    ctx.lineTo(rpL.x, rpL.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
    ctx.lineWidth = 1;
    for (let u = -0.6; u <= 0.65; u += 0.3) {
      const a = this.skeeToScreen(u, 0);
      const b = this.skeeToScreen(u, 0.58);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Glowing jump ramp crest
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(rpL.x, rpL.y - 4, rpR.x - rpL.x, 5);

    // Red/white boardwalk side bumper rails
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(blL.x, blL.y);
    ctx.lineTo(rpL.x, rpL.y);
    ctx.lineTo(topL.x, topL.y);
    ctx.moveTo(blR.x, blR.y);
    ctx.lineTo(rpR.x, rpR.y);
    ctx.lineTo(topR.x, topR.y);
    ctx.stroke();

    // Draw concentric scoring cups + corner 100 bonus cups (outermost first)
    for (let i = SKEE_CUPS.length - 1; i >= 0; i--) {
      const cup = SKEE_CUPS[i];
      const pos = this.skeeToScreen(cup.u, cup.d);
      const rx = cup.r * 66;
      const ry = cup.r * 44;
      ctx.fillStyle = '#090616';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cup.color;
      ctx.lineWidth = cup.pts === 100 ? 2.6 : 2.0;
      ctx.stroke();

      ctx.fillStyle = cup.color;
      ctx.font = '900 9px monospace';
      ctx.textAlign = 'center';
      const labelY = cup.pts <= 40 && cup.pts >= 10 ? pos.y + ry * 0.72 : pos.y + 3;
      ctx.fillText(cup.label, pos.x, labelY);
    }

    // Aiming dotted guide when ready to roll
    if (!this.skeeRolling && this.skeeSettleCd <= 0 && this.skeeBallsLeft > 0) {
      const p0 = this.skeeToScreen(this.skeeAimU, 0.06);
      const p1 = this.skeeToScreen(Math.max(-0.9, Math.min(0.9, this.skeeAimU * 1.18)), 0.56);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.58)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Skee-Ball sphere + ground shadow
    if (this.skeeRolling || (this.skeeSettleCd <= 0 && this.skeeBallsLeft > 0)) {
      const u = this.skeeRolling ? this.skeeBallU : this.skeeAimU;
      const d = this.skeeRolling ? this.skeeBallD : 0.06;
      const h = this.skeeRolling ? this.skeeBallH : 0;
      const sh = this.skeeToScreen(u, d, 0);
      const sp = this.skeeToScreen(u, d, h);
      const r = 10.5 * sp.s;

      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y + 2, r * 0.95, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(sp.x - r * 0.3, sp.y - r * 0.35, 1, sp.x, sp.y, r);
      grad.addColorStop(0, '#fef9c3');
      grad.addColorStop(0.5, '#f8fafc');
      grad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Right-side Oscillating Throw Strength Meter
    const gx = W - 36;
    const gy = 38;
    const gw = 16;
    const gh = 194;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx - 3, gy - 3, gw + 6, gh + 6);

    const gGrad = ctx.createLinearGradient(0, gy + gh, 0, gy);
    gGrad.addColorStop(0, '#22c55e');
    gGrad.addColorStop(0.52, '#facc15');
    gGrad.addColorStop(0.86, '#ff3ea5');
    gGrad.addColorStop(1, '#ef4444');
    ctx.fillStyle = gGrad;
    const fillH = gh * this.skeePower;
    ctx.fillRect(gx, gy + gh - fillH, gw, fillH);

    // Sweet-spot tick marks (50 & 100 power bands)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 4, gy + gh * (1 - 0.68), gw + 8, 2);
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(gx - 4, gy + gh * (1 - 0.9), gw + 8, 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PWR', gx + gw / 2, gy + gh + 14);

    // Top Retro LED Scoreboard
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#facc15';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${this.skeeScore}  •  GOAL: 260 ($5) / 400 ($8)`, 10, 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#00f0ff';
    ctx.fillText(`BALLS: ${'●'.repeat(Math.max(0, this.skeeBallsLeft))}`, W - 10, 15);
  }

  private drawBreakout(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    for (const b of this.brBricks) {
      if (!b.alive) continue;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(b.x, b.y, b.w, 3);
    }

    // Neon Paddle + subtle glow
    ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
    ctx.fillRect(this.brPaddleX - 48, H - 25, 96, 15);
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(this.brPaddleX - 44, H - 22, 88, 9);
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(this.brPaddleX - 18, H - 22, 36, 9);

    // Ball
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(this.brBallX, this.brBallY, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#00f0ff';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`BLOCKS: ${this.brSmashed}/12`, 10, 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = this.brBalls > 1 ? '#facc15' : '#fb7185';
    ctx.fillText(
      `${this.brBalls > 1 ? 'EXTRA LIFE: ●' : 'LAST BALL!'}  •  PRIZE: $5`,
      W - 10,
      15,
    );
  }

  private drawStarViper(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Deep-space parallax stars
    for (const st of this.viperStars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${st.alpha})`;
      ctx.fillRect(st.x, st.y, st.size, st.size);
    }

    // Gold UFO bonus saucer
    if (this.viperUfo.active) {
      const ux = this.viperUfo.x;
      const uy = this.viperUfo.y;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(ux, uy, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff3ea5';
      ctx.beginPath();
      ctx.arc(ux, uy - 3, 6, Math.PI, 0);
      ctx.fill();
    }

    // Aliens
    for (const al of this.viperAliens) {
      if (!al.alive) continue;
      const mainCol = al.tier === 'bomber' ? '#ff3ea5' : '#00f0ff';
      const trimCol = al.tier === 'bomber' ? '#facc15' : '#a855f7';
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(al.x, al.y + 9);
      ctx.lineTo(al.x - 11, al.y - 4);
      ctx.lineTo(al.x - 5, al.y - 9);
      ctx.lineTo(al.x + 5, al.y - 9);
      ctx.lineTo(al.x + 11, al.y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = trimCol;
      ctx.fillRect(al.x - 5, al.y - 4, 3, 4);
      ctx.fillRect(al.x + 2, al.y - 4, 3, 4);
    }

    // Lasers & plasma bolts
    for (const b of this.viperBullets) {
      ctx.fillStyle = b.color;
      if (b.fromPlayer) {
        ctx.fillRect(b.x - 1.5, b.y - 6, 3, 12);
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player Star Viper starfighter
    if (this.viperInvuln <= 0 || Math.floor(this.attractTime * 16) % 2 === 0) {
      const px = this.viperX;
      const py = H - 22;
      ctx.fillStyle = this.viperTripleTimer > 0 ? '#facc15' : '#00f0ff';
      ctx.beginPath();
      ctx.moveTo(px, py - 12);
      ctx.lineTo(px + 14, py + 9);
      ctx.lineTo(px + 5, py + 6);
      ctx.lineTo(px - 5, py + 6);
      ctx.lineTo(px - 14, py + 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff3ea5';
      ctx.beginPath();
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px + 4, py + 5);
      ctx.lineTo(px - 4, py + 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#00f0ff';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'left';
    const powerTag = this.viperTripleTimer > 0 ? `  •  3x LASER ${this.viperTripleTimer.toFixed(1)}s` : '';
    ctx.fillText(`WAVE ${this.viperWave}/2  •  ALIENS: ${this.viperCleared}/16${powerTag}`, 10, 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`SHIPS: ${'▲'.repeat(Math.max(0, this.viperLives))}  •  SCORE: ${this.viperScore}`, W - 10, 15);
  }
}
