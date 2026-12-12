/**
 * Game controller support (Xbox / PlayStation style pads) through the browser Gamepad API.
 *
 * Polled once per frame. In play it feeds the same input values as the keyboard, mouse and touch
 * controls. While a menu is open it moves a highlight between the menu's buttons instead, and in
 * the arcade / cornhole minigames it also presses the arrow keys and Space those games listen for.
 *
 * Button numbers follow the browser's "standard" controller layout:
 * 0 A/Cross, 1 B/Circle, 2 X/Square, 3 Y/Triangle, 4 LB, 5 RB, 6 LT, 7 RT,
 * 8 Back/Share, 9 Start/Options, 10 L3, 11 R3, 12-15 D-pad up/down/left/right.
 */

export interface GamepadCallbacks {
  onLook(dx: number, dy: number): void;
  onInteract(): void;
  onCycleWeapon(delta: number): void;
  onCycleCamera(): void;
  onPause(): void;
  onMap(): void;
  onPhone(): void;
  onRadio(delta: number): void;
  onLaneAssist(): void;
  onConnected(name: string): void;
  onDisconnected(): void;
}

export interface GamepadMenuContext {
  /** Element holding the open menu's buttons. */
  container: HTMLElement;
  /** Arcade / cornhole: also press arrow keys and Space for the minigame. */
  minigame: boolean;
  /** B / Circle: close or go back. */
  onBack(): void;
}

const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const;

const STICK_DEADZONE = 0.18;
const LOOK_YAW_SPEED = 900; // look units per second at full right-stick tilt (≈ keyboard orbit speed)
const LOOK_PITCH_SPEED = 430;
const MENU_REPEAT_DELAY = 0.38;
const MENU_REPEAT_RATE = 0.14;
const FOCUSABLE =
  'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"]), [data-gamepad-focus]';

type Dir = 'up' | 'down' | 'left' | 'right';

export class GamepadControls {
  /** True while the controller is the last thing the player used (mouse click clears it). */
  active = false;

  moveX = 0;
  moveY = 0;
  /** Right trigger 0..1 (gas in vehicles). */
  throttle = 0;
  /** Left trigger 0..1 (brake / reverse in vehicles). */
  brake = 0;
  fire = false;
  aim = false;
  boost = false;
  handbrake = false;

  private index: number | null = null;
  private prev: boolean[] = [];
  private menuDir: Dir | null = null;
  private menuHold = 0;
  private focused: HTMLElement | null = null;
  private heldKeys = new Set<string>();

  constructor(private readonly callbacks: GamepadCallbacks) {
    window.addEventListener('gamepadconnected', (e) => {
      if (this.index === null) {
        this.index = e.gamepad.index;
        this.callbacks.onConnected(e.gamepad.id);
      }
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index === this.index) {
        this.index = null;
        this.resetInputs();
        this.active = false;
        this.callbacks.onDisconnected();
      }
    });
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'mouse') this.active = false;
      },
      { passive: true, capture: true },
    );
  }

  /**
   * Read the controller. `menu` is set while a menu or title screen is open; otherwise the
   * controller drives the game. Returns quietly when no controller is plugged in.
   */
  poll(dt: number, inVehicle: boolean, menu: GamepadMenuContext | null): void {
    const pad = this.getPad();
    if (!pad) {
      if (this.prev.length) this.resetInputs();
      return;
    }
    const down = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    const pressed = (i: number): boolean => Boolean(down[i]) && !this.prev[i];
    const value = (i: number): number => pad.buttons[i]?.value ?? 0;
    const [lx, ly] = this.stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    const [rx, ry] = this.stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);

    if (down.some(Boolean) || Math.hypot(lx, ly) > 0.3 || Math.hypot(rx, ry) > 0.3) {
      this.active = true;
    }

    if (menu) {
      this.resetPlayInputs();
      this.pollMenu(dt, menu, down, pressed, lx, ly);
    } else {
      this.releaseMenu();
      this.moveX = lx;
      this.moveY = ly;
      if (rx !== 0 || ry !== 0) {
        // Squared response keeps small corrections precise and full tilt fast.
        this.callbacks.onLook(
          Math.sign(rx) * rx * rx * LOOK_YAW_SPEED * dt,
          Math.sign(ry) * ry * ry * LOOK_PITCH_SPEED * dt,
        );
      }
      const rt = value(BTN.RT);
      const lt = value(BTN.LT);
      this.throttle = inVehicle ? rt : 0;
      this.brake = inVehicle ? lt : 0;
      this.fire = Boolean(down[BTN.X]) || (!inVehicle && rt > 0.4);
      this.aim = !inVehicle && lt > 0.4;
      this.boost = Boolean(down[BTN.A]) || Boolean(down[BTN.L3]);
      this.handbrake = Boolean(down[BTN.B]);

      if (pressed(BTN.Y)) this.callbacks.onInteract();
      if (pressed(BTN.RB)) this.callbacks.onCycleWeapon(1);
      if (pressed(BTN.LB)) this.callbacks.onCycleWeapon(-1);
      if (pressed(BTN.R3)) this.callbacks.onCycleCamera();
      if (pressed(BTN.START)) this.callbacks.onPause();
      if (pressed(BTN.BACK)) this.callbacks.onMap();
      if (pressed(BTN.UP)) this.callbacks.onPhone();
      if (pressed(BTN.DOWN)) this.callbacks.onLaneAssist();
      if (pressed(BTN.LEFT)) this.callbacks.onRadio(-1);
      if (pressed(BTN.RIGHT)) this.callbacks.onRadio(1);
    }

    this.prev = down;
  }

  // ------------------------------------------------------------------ menus

  private pollMenu(
    dt: number,
    menu: GamepadMenuContext,
    down: boolean[],
    pressed: (i: number) => boolean,
    lx: number,
    ly: number,
  ): void {
    let dir: Dir | null = null;
    if (down[BTN.UP] || ly < -0.6) dir = 'up';
    else if (down[BTN.DOWN] || ly > 0.6) dir = 'down';
    else if (down[BTN.LEFT] || lx < -0.6) dir = 'left';
    else if (down[BTN.RIGHT] || lx > 0.6) dir = 'right';

    if (menu.minigame) {
      // Minigames read held arrow keys / Space, so mirror the controller onto them.
      this.setKey('ArrowLeft', dir === 'left');
      this.setKey('ArrowRight', dir === 'right');
      this.setKey('Space', Boolean(down[BTN.A]));
    }

    // In minigames left/right belong to the game; up/down still move between buttons.
    const navDir = menu.minigame && (dir === 'left' || dir === 'right') ? null : dir;
    if (navDir !== this.menuDir) {
      this.menuDir = navDir;
      this.menuHold = 0;
      if (navDir) this.moveFocus(menu.container, navDir);
    } else if (navDir) {
      this.menuHold += dt;
      if (this.menuHold >= MENU_REPEAT_DELAY) {
        this.menuHold -= MENU_REPEAT_RATE;
        this.moveFocus(menu.container, navDir);
      }
    }

    if (pressed(BTN.A)) {
      const el = this.currentFocus(menu.container);
      if (el) {
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus();
        else el.click();
      } else if (!menu.minigame) {
        this.moveFocus(menu.container, 'down');
      }
    }
    if (pressed(BTN.B) || pressed(BTN.START)) {
      this.clearFocus();
      menu.onBack();
    }
  }

  private currentFocus(container: HTMLElement): HTMLElement | null {
    const el = this.focused;
    if (el && el.isConnected && container.contains(el) && this.isVisible(el)) return el;
    this.clearFocus();
    return null;
  }

  private moveFocus(container: HTMLElement, dir: Dir): void {
    const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => this.isVisible(el) && !(el as HTMLButtonElement).disabled,
    );
    if (!items.length) return;
    const current = this.currentFocus(container);
    let next: HTMLElement | null = null;
    if (!current) {
      next = items.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.top - rb.top || ra.left - rb.left;
      })[0];
    } else {
      const from = current.getBoundingClientRect();
      const fx = from.left + from.width / 2;
      const fy = from.top + from.height / 2;
      let best = Infinity;
      for (const el of items) {
        if (el === current) continue;
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - fx;
        const dy = r.top + r.height / 2 - fy;
        const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
        const cross = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
        if (main <= 4) continue;
        const score = main + cross * 2.2;
        if (score < best) {
          best = score;
          next = el;
        }
      }
    }
    if (!next) return;
    this.clearFocus();
    this.focused = next;
    next.classList.add('gamepad-focus');
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private clearFocus(): void {
    this.focused?.classList.remove('gamepad-focus');
    this.focused = null;
  }

  private isVisible(el: HTMLElement): boolean {
    if (el.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.pointerEvents !== 'none';
  }

  private setKey(code: string, on: boolean): void {
    if (on === this.heldKeys.has(code)) return;
    if (on) this.heldKeys.add(code);
    else this.heldKeys.delete(code);
    const key = code === 'Space' ? ' ' : code;
    window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key, bubbles: true }));
  }

  private releaseMenu(): void {
    this.heldKeys.forEach((code) => this.setKey(code, false));
    this.clearFocus();
    this.menuDir = null;
  }

  // ---------------------------------------------------------------- helpers

  private getPad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    if (this.index !== null) {
      const pad = pads[this.index];
      if (pad && pad.connected) return pad;
    }
    // Some browsers only list pads once a button is pressed and never fire gamepadconnected.
    for (const pad of pads) {
      if (pad && pad.connected) {
        if (this.index !== pad.index) {
          this.index = pad.index;
          this.callbacks.onConnected(pad.id);
        }
        return pad;
      }
    }
    return null;
  }

  private stick(x: number, y: number): [number, number] {
    const mag = Math.hypot(x, y);
    if (mag < STICK_DEADZONE) return [0, 0];
    const scaled = Math.min(1, (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE));
    return [(x / mag) * scaled, (y / mag) * scaled];
  }

  private resetPlayInputs(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.throttle = 0;
    this.brake = 0;
    this.fire = false;
    this.aim = false;
    this.boost = false;
    this.handbrake = false;
  }

  private resetInputs(): void {
    this.resetPlayInputs();
    this.releaseMenu();
    this.prev = [];
  }
}
