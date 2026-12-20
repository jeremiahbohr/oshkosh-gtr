/**
 * Reliable tap handling for HUD and menu buttons on phones.
 *
 * Mobile Safari can drop the synthetic `click` after a touch (for example when the finger moves a
 * few pixels inside a scrollable menu panel, or when the button sits over other layers). This
 * helper fires the handler straight from `touchend` when the finger lifts on the button, and
 * cancels the follow-up click so the action never runs twice. Mouse, keyboard and controller
 * activation still go through the normal `click` event.
 */

const TAP_SLOP_PX = 14;

export function bindTap(el: Element | null | undefined, handler: () => void): void {
  if (!el) return;
  let touchId: number | null = null;
  let startX = 0;
  let startY = 0;
  let ignoreClickUntil = 0;

  el.addEventListener('click', () => {
    if (performance.now() < ignoreClickUntil) return;
    handler();
  });

  el.addEventListener(
    'touchstart',
    (e) => {
      const t = (e as TouchEvent).changedTouches[0];
      if (!t || touchId !== null) return;
      touchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
    },
    { passive: true },
  );

  el.addEventListener(
    'touchend',
    (e) => {
      const te = e as TouchEvent;
      let t: Touch | null = null;
      for (let i = 0; i < te.changedTouches.length; i++) {
        const c = te.changedTouches.item(i);
        if (c && c.identifier === touchId) t = c;
      }
      if (!t) return;
      touchId = null;
      const moved = Math.hypot(t.clientX - startX, t.clientY - startY);
      const rect = (el as HTMLElement).getBoundingClientRect();
      const inside =
        t.clientX >= rect.left - TAP_SLOP_PX &&
        t.clientX <= rect.right + TAP_SLOP_PX &&
        t.clientY >= rect.top - TAP_SLOP_PX &&
        t.clientY <= rect.bottom + TAP_SLOP_PX;
      if (moved > TAP_SLOP_PX || !inside) return;
      // Cancels the browser's own click for this touch, so the handler runs exactly once.
      if (te.cancelable) te.preventDefault();
      ignoreClickUntil = performance.now() + 700;
      handler();
    },
    { passive: false },
  );

  el.addEventListener('touchcancel', () => {
    touchId = null;
  });
}
