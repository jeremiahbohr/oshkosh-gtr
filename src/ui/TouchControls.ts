/**
 * On-screen touch controls for tablets (designed for iPad in landscape).
 *
 * - Left thumb: floating virtual joystick (same axes as the arrow keys).
 * - Right thumb: action buttons (attack, use, sprint/nitro, drift, aim, weapon, camera, map).
 * - Any other finger dragged across the 3D view turns the camera (same path as mouse-look).
 *
 * The controls only appear once the device is used with touch, and they hide again as soon as a
 * real mouse is clicked, so desktop keyboard + mouse play is untouched.
 */

export interface TouchControlsCallbacks {
  onLook(dx: number, dy: number): void;
  onInteract(): void;
  onCycleWeapon(): void;
  onCycleCamera(): void;
  onToggleMap(): void;
}

type HoldAction = 'fire' | 'boost' | 'handbrake';
type TapAction = 'interact' | 'weapon' | 'camera' | 'aim' | 'map';

const STICK_RADIUS = 62;
const STICK_DEADZONE = 0.14;
const LOOK_SENSITIVITY = 1.35;

// Car driving by touch: steering and gas get their own dead zones so a thumb resting on the stick
// (or pushing straight up for gas) never sends small, twitchy steering.
const DRIVE_STEER_DEADZONE = 0.2;
const DRIVE_THROTTLE_DEADZONE = 0.18;
/** Share of a full keyboard turn the stick reaches at the rim. */
const DRIVE_STEER_MAX = 0.85;
/** Steering builds up at this rate (per second) and recentres faster, like a real wheel. */
const DRIVE_STEER_RISE = 3.2;
const DRIVE_STEER_FALL = 7;

/** Expo curve: gentle near the centre for small corrections, full turn only near the rim. */
function steerCurve(s: number): number {
  return 0.35 * s + 0.65 * s * s * s;
}

export class TouchControls {
  /** True once the player is using touch (and until they click with a real mouse). */
  active = false;

  /** Joystick axes, -1..1. +x = right, +y = down (pull back). */
  stickX = 0;
  stickY = 0;
  /** Car driving axes built from the stick by {@link updateDrive}: steer -1..1, throttle -1..1. */
  driveSteer = 0;
  driveThrottle = 0;
  fire = false;
  boost = false;
  handbrake = false;
  /** Aim toggle (on foot only). */
  aimToggled = false;

  private visible = false;
  private inVehicle = false;
  private readonly root: HTMLDivElement;
  private readonly stickZone: HTMLDivElement;
  private readonly stickBase: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private stickTouchId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  /** Stick position, -1..1 per axis, with no dead zone applied. */
  private rawX = 0;
  private rawY = 0;
  private lookTouchId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private readonly holdTouches = new Map<HoldAction, number>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: TouchControlsCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `
      <div class="touch-stick-zone">
        <div class="touch-stick-base"><div class="touch-stick-knob"></div></div>
      </div>
      <div class="touch-buttons">
        <button type="button" class="touch-btn touch-btn-fire" data-hold="fire">ATTACK</button>
        <button type="button" class="touch-btn touch-btn-interact" data-tap="interact">USE</button>
        <button type="button" class="touch-btn touch-btn-boost" data-hold="boost">SPRINT</button>
        <button type="button" class="touch-btn touch-btn-aim" data-tap="aim">AIM</button>
        <button type="button" class="touch-btn touch-btn-drift" data-hold="handbrake">DRIFT</button>
        <button type="button" class="touch-btn touch-btn-small touch-btn-weapon" data-tap="weapon">WEAPON</button>
        <button type="button" class="touch-btn touch-btn-small touch-btn-camera" data-tap="camera">CAM</button>
        <button type="button" class="touch-btn touch-btn-small touch-btn-map" data-tap="map">MAP</button>
      </div>
    `;
    document.body.appendChild(this.root);

    this.stickZone = this.root.querySelector('.touch-stick-zone') as HTMLDivElement;
    this.stickBase = this.root.querySelector('.touch-stick-base') as HTMLDivElement;
    this.stickKnob = this.root.querySelector('.touch-stick-knob') as HTMLDivElement;
    this.root.querySelectorAll<HTMLButtonElement>('.touch-btn').forEach((btn) => {
      const key = btn.dataset.hold ?? btn.dataset.tap ?? '';
      this.buttons.set(key, btn);
    });

    this.bindStick();
    this.bindButtons();
    this.bindLook();
    this.bindDeviceDetection();
    this.setInVehicle(false);
  }

  /** Called every frame: controls only show during live gameplay on a touch device. */
  setVisible(show: boolean): void {
    const next = show && this.active;
    if (next === this.visible) return;
    this.visible = next;
    this.root.classList.toggle('visible', next);
    if (!next) this.reset();
  }

  /** Swap labels / buttons between on-foot, driving and flying layouts. */
  setInVehicle(inVehicle: boolean, inPlane = false): void {
    const mode = inPlane ? 'plane' : inVehicle ? 'vehicle' : 'foot';
    if (this.root.dataset.mode === mode) return;
    const wasPlane = this.root.dataset.mode === 'plane';
    this.inVehicle = inVehicle;
    this.root.dataset.mode = mode;
    const boost = this.buttons.get('boost');
    if (boost) boost.textContent = inPlane ? 'DIVE' : inVehicle ? 'NITRO' : 'SPRINT';
    // In a plane the DRIFT button becomes the big CLIMB button.
    const drift = this.buttons.get('handbrake');
    if (drift) drift.textContent = inPlane ? 'CLIMB' : 'DRIFT';
    if (inVehicle && this.aimToggled) this.setAim(false);
    if (!inVehicle || inPlane !== wasPlane) {
      this.releaseHold('handbrake');
      this.releaseHold('boost');
      this.releaseHold('fire');
    }
  }

  /** Aiming (over-the-shoulder camera + crosshair), from the AIM toggle. */
  isAiming(): boolean {
    return this.visible && this.aimToggled && !this.inVehicle;
  }

  /** Release every held input (on hide, city loads, window blur). */
  reset(): void {
    this.stickTouchId = null;
    this.lookTouchId = null;
    this.clearStick();
    this.driveSteer = 0;
    this.driveThrottle = 0;
    this.resetStickVisual();
    this.holdTouches.clear();
    this.fire = false;
    this.boost = false;
    this.handbrake = false;
    this.buttons.forEach((btn) => btn.classList.remove('pressed'));
    this.setAim(false);
  }

  private setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    document.body.classList.toggle('touch-mode', active);
    if (!active) this.setVisible(false);
  }

  private bindDeviceDetection(): void {
    if (window.matchMedia?.('(pointer: coarse)').matches) this.setActive(true);
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setActive(true);
        else if (e.pointerType === 'mouse') this.setActive(false);
      },
      { passive: true, capture: true },
    );
    window.addEventListener('blur', () => this.reset());
    // Block Safari pinch-zoom gestures while playing.
    document.addEventListener('gesturestart', (e) => {
      if (this.visible) e.preventDefault();
    });
  }

  // ---------------------------------------------------------------- joystick

  private bindStick(): void {
    const zone = this.stickZone;
    zone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (this.stickTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.stickTouchId = t.identifier;
        const rect = zone.getBoundingClientRect();
        // Floating stick: the base jumps to wherever the thumb lands (kept fully on screen).
        const margin = STICK_RADIUS + 10;
        this.stickCenterX = Math.max(rect.left + margin, Math.min(rect.right - margin, t.clientX));
        this.stickCenterY = Math.max(rect.top + margin, Math.min(rect.bottom - margin, t.clientY));
        this.stickBase.style.left = `${this.stickCenterX - rect.left}px`;
        this.stickBase.style.top = `${this.stickCenterY - rect.top}px`;
        this.stickBase.style.bottom = 'auto';
        this.stickBase.classList.add('engaged');
        this.updateStick(t.clientX, t.clientY);
      },
      { passive: false },
    );
    zone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        const t = this.findTouch(e.changedTouches, this.stickTouchId);
        if (t) this.updateStick(t.clientX, t.clientY);
      },
      { passive: false },
    );
    const end = (e: TouchEvent): void => {
      if (this.findTouch(e.changedTouches, this.stickTouchId)) {
        this.stickTouchId = null;
        this.clearStick();
        this.resetStickVisual();
      }
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
  }

  private updateStick(x: number, y: number): void {
    let dx = x - this.stickCenterX;
    let dy = y - this.stickCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    this.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    this.rawX = dx / STICK_RADIUS;
    this.rawY = dy / STICK_RADIUS;
    const mag = Math.min(1, dist / STICK_RADIUS);
    if (mag < STICK_DEADZONE) {
      this.stickX = 0;
      this.stickY = 0;
      return;
    }
    // Rescale so output ramps smoothly from 0 just outside the dead zone up to 1 at the rim.
    const scaled = (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
    const len = Math.hypot(dx, dy) || 1;
    this.stickX = (dx / len) * scaled;
    this.stickY = (dy / len) * scaled;
  }

  private clearStick(): void {
    this.stickX = 0;
    this.stickY = 0;
    this.rawX = 0;
    this.rawY = 0;
  }

  /**
   * Builds the car driving axes for this physics step. Steering has its own dead zone, an expo
   * curve and a short ramp, so the car turns smoothly instead of snapping; gas and brake read the
   * stick's up/down alone, so steering doesn't cut the throttle. When `driving` is false (on foot,
   * boats, planes) the axes simply follow the stick.
   */
  updateDrive(dt: number, driving: boolean): void {
    if (!driving) {
      this.driveSteer = this.stickX;
      this.driveThrottle = -this.stickY;
      return;
    }
    const axis = (v: number, dz: number): number => {
      const a = Math.abs(v);
      return a <= dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / (1 - dz));
    };
    const target = Math.sign(this.rawX) * steerCurve(Math.abs(axis(this.rawX, DRIVE_STEER_DEADZONE))) * DRIVE_STEER_MAX;
    const cur = this.driveSteer;
    const growing = Math.abs(target) > Math.abs(cur) && Math.sign(target) !== -Math.sign(cur);
    const rate = (growing ? DRIVE_STEER_RISE : DRIVE_STEER_FALL) * dt;
    this.driveSteer = cur + Math.max(-rate, Math.min(rate, target - cur));
    const t = axis(-this.rawY, DRIVE_THROTTLE_DEADZONE);
    // Light push = gentle acceleration; full gas only near the rim.
    this.driveThrottle = Math.sign(t) * Math.pow(Math.abs(t), 1.4);
  }

  private resetStickVisual(): void {
    this.stickBase.classList.remove('engaged');
    this.stickBase.style.left = '';
    this.stickBase.style.top = '';
    this.stickBase.style.bottom = '';
    this.stickKnob.style.transform = '';
  }

  // ----------------------------------------------------------------- buttons

  private bindButtons(): void {
    this.buttons.forEach((btn) => {
      const hold = btn.dataset.hold as HoldAction | undefined;
      const tap = btn.dataset.tap as TapAction | undefined;
      btn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          if (!t) return;
          if (hold) {
            this.holdTouches.set(hold, t.identifier);
            this[hold] = true;
            btn.classList.add('pressed');
          } else if (tap) {
            this.handleTap(tap);
            if (tap !== 'aim') {
              btn.classList.add('pressed');
              window.setTimeout(() => btn.classList.remove('pressed'), 130);
            }
          }
        },
        { passive: false },
      );
      if (hold) {
        const end = (e: TouchEvent): void => {
          if (this.findTouch(e.changedTouches, this.holdTouches.get(hold) ?? null)) {
            this.releaseHold(hold);
          }
        };
        btn.addEventListener('touchend', end);
        btn.addEventListener('touchcancel', end);
      }
      // Never let a touch on a control fall through as a mouse click.
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  private releaseHold(action: HoldAction): void {
    this.holdTouches.delete(action);
    this[action] = false;
    this.buttons.get(action)?.classList.remove('pressed');
  }

  private handleTap(action: TapAction): void {
    if (action === 'interact') this.callbacks.onInteract();
    else if (action === 'weapon') this.callbacks.onCycleWeapon();
    else if (action === 'camera') this.callbacks.onCycleCamera();
    else if (action === 'aim') this.setAim(!this.aimToggled);
    else if (action === 'map') this.callbacks.onToggleMap();
  }

  private setAim(on: boolean): void {
    this.aimToggled = on;
    this.buttons.get('aim')?.classList.toggle('pressed', on);
  }

  // -------------------------------------------------------------- drag-look

  private bindLook(): void {
    const c = this.canvas;
    c.addEventListener(
      'touchstart',
      (e) => {
        if (!this.visible) return;
        // Stops the browser from turning the touch into a mouse click (which would fire a punch).
        e.preventDefault();
        if (this.lookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.lookTouchId = t.identifier;
        this.lookLastX = t.clientX;
        this.lookLastY = t.clientY;
      },
      { passive: false },
    );
    c.addEventListener(
      'touchmove',
      (e) => {
        if (!this.visible) return;
        e.preventDefault();
        const t = this.findTouch(e.changedTouches, this.lookTouchId);
        if (!t) return;
        const dx = t.clientX - this.lookLastX;
        const dy = t.clientY - this.lookLastY;
        this.lookLastX = t.clientX;
        this.lookLastY = t.clientY;
        if (dx !== 0 || dy !== 0) {
          this.callbacks.onLook(dx * LOOK_SENSITIVITY, dy * LOOK_SENSITIVITY);
        }
      },
      { passive: false },
    );
    const end = (e: TouchEvent): void => {
      if (this.findTouch(e.changedTouches, this.lookTouchId)) this.lookTouchId = null;
    };
    c.addEventListener('touchend', end);
    c.addEventListener('touchcancel', end);
  }

  private findTouch(list: TouchList, id: number | null): Touch | null {
    if (id === null) return null;
    for (let i = 0; i < list.length; i++) {
      const t = list.item(i);
      if (t && t.identifier === id) return t;
    }
    return null;
  }
}
