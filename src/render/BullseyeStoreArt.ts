/**
 * Bullseye Market product art: canvas drawing for shelf products, cooler doors and
 * checkout signage. Everything is drawn once into a few shared atlases so the whole
 * store stocks thousands of items in a handful of draw calls (phone friendly).
 */

export type Ctx = CanvasRenderingContext2D;

export const ART_FONT = '"Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif';

export function circle(g: Ctx, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  g.fill();
}

export function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  g.fill();
}

/** Centered bold text that shrinks to fit `maxW`; `\n` makes stacked lines. */
export function label(
  g: Ctx,
  s: string,
  cx: number,
  cy: number,
  maxW: number,
  px: number,
  color: string,
  stroke?: string,
  weight = 900,
): void {
  const lines = s.split('\n');
  let size = px;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fits = (): boolean => {
    g.font = `${weight} ${size}px ${ART_FONT}`;
    return lines.every((ln) => g.measureText(ln).width <= maxW);
  };
  while (size > 5 && !fits()) size -= 1;
  const lh = size * 1.02;
  const top = cy - ((lines.length - 1) * lh) / 2;
  lines.forEach((ln, i) => {
    const ly = top + i * lh;
    if (stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2, size / 4.5);
      g.strokeStyle = stroke;
      g.strokeText(ln, cx, ly);
    }
    g.fillStyle = color;
    g.fillText(ln, cx, ly);
  });
  g.restore();
}

/** Small red-and-white Bullseye target logo. */
export function bullseyeLogo(g: Ctx, cx: number, cy: number, r: number, red = '#cc0000', white = '#ffffff'): void {
  circle(g, cx, cy, r, red);
  circle(g, cx, cy, r * 0.66, white);
  circle(g, cx, cy, r * 0.34, red);
}

// ---------------------------------------------------------------------------
// Silhouettes (non-rectangular packages are cut out with alpha)
// ---------------------------------------------------------------------------

export type Sil =
  | 'rect'
  | 'round'
  | 'bag'
  | 'card'
  | 'shirt'
  | 'hoodie'
  | 'tree'
  | 'stocking'
  | 'giftbag'
  | 'bear'
  | 'pillow';

function silPath(g: Ctx, sil: Sil, x: number, y: number, w: number, h: number): void {
  g.beginPath();
  switch (sil) {
    case 'rect':
      g.rect(x, y, w, h);
      break;
    case 'round':
      g.roundRect(x, y, w, h, Math.min(w, h) * 0.16);
      break;
    case 'card':
      g.roundRect(x, y, w, h, Math.min(w, h) * 0.08);
      break;
    case 'bag': {
      const c = h * 0.07;
      const teeth = 7;
      g.moveTo(x + w * 0.04, y + c);
      for (let i = 0; i <= teeth * 2; i++) {
        g.lineTo(x + w * 0.04 + (w * 0.92 * i) / (teeth * 2), y + (i % 2 === 0 ? c : 0));
      }
      g.quadraticCurveTo(x + w * 1.0, y + h * 0.5, x + w * 0.96, y + h - c);
      for (let i = teeth * 2; i >= 0; i--) {
        g.lineTo(x + w * 0.04 + (w * 0.92 * i) / (teeth * 2), y + h - (i % 2 === 0 ? c : 0));
      }
      g.quadraticCurveTo(x, y + h * 0.5, x + w * 0.04, y + c);
      break;
    }
    case 'shirt':
    case 'hoodie': {
      const long = sil === 'hoodie';
      const sh = h * 0.14; // hanger hook room
      const top = y + sh;
      g.moveTo(x + w * 0.36, top);
      if (long) {
        g.quadraticCurveTo(x + w * 0.5, y + h * 0.02, x + w * 0.64, top);
      } else {
        g.quadraticCurveTo(x + w * 0.5, top + h * 0.09, x + w * 0.64, top);
      }
      g.lineTo(x + w * 0.98, top + h * 0.1);
      g.lineTo(x + w, top + (long ? h * 0.78 : h * 0.3));
      g.lineTo(x + w * 0.82, top + (long ? h * 0.8 : h * 0.33));
      g.lineTo(x + w * 0.8, y + h);
      g.lineTo(x + w * 0.2, y + h);
      g.lineTo(x + w * 0.18, top + (long ? h * 0.8 : h * 0.33));
      g.lineTo(x, top + (long ? h * 0.78 : h * 0.3));
      g.lineTo(x + w * 0.02, top + h * 0.1);
      g.closePath();
      break;
    }
    case 'tree':
      for (let t = 0; t < 3; t++) {
        const ty = y + h * (0.02 + t * 0.24);
        const tw = w * (0.5 + t * 0.25);
        g.moveTo(x + w / 2, ty);
        g.lineTo(x + w / 2 + tw / 2, ty + h * 0.36);
        g.lineTo(x + w / 2 - tw / 2, ty + h * 0.36);
        g.closePath();
      }
      g.rect(x + w * 0.42, y + h * 0.8, w * 0.16, h * 0.12);
      g.rect(x + w * 0.24, y + h * 0.88, w * 0.52, h * 0.12);
      break;
    case 'stocking':
      g.moveTo(x + w * 0.12, y);
      g.lineTo(x + w * 0.62, y);
      g.lineTo(x + w * 0.62, y + h * 0.62);
      g.quadraticCurveTo(x + w, y + h * 0.66, x + w * 0.96, y + h * 0.86);
      g.quadraticCurveTo(x + w * 0.9, y + h, x + w * 0.5, y + h * 0.98);
      g.quadraticCurveTo(x + w * 0.1, y + h * 0.96, x + w * 0.12, y + h * 0.7);
      g.closePath();
      break;
    case 'giftbag':
      g.rect(x, y + h * 0.24, w, h * 0.76);
      g.moveTo(x + w * 0.3, y + h * 0.24);
      g.ellipse(x + w * 0.5, y + h * 0.24, w * 0.2, h * 0.2, 0, Math.PI, 0);
      g.lineTo(x + w * 0.62, y + h * 0.24);
      g.ellipse(x + w * 0.5, y + h * 0.24, w * 0.12, h * 0.13, 0, 0, Math.PI, true);
      g.closePath();
      break;
    case 'bear':
      g.arc(x + w * 0.24, y + h * 0.12, w * 0.12, 0, Math.PI * 2);
      g.moveTo(x + w * 0.88, y + h * 0.12);
      g.arc(x + w * 0.76, y + h * 0.12, w * 0.12, 0, Math.PI * 2);
      g.moveTo(x + w * 0.82, y + h * 0.3);
      g.arc(x + w * 0.5, y + h * 0.3, w * 0.32, 0, Math.PI * 2);
      g.moveTo(x + w * 0.92, y + h * 0.72);
      g.ellipse(x + w * 0.5, y + h * 0.72, w * 0.42, h * 0.28, 0, 0, Math.PI * 2);
      break;
    case 'pillow': {
      const p = Math.min(w, h) * 0.1;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y + p, x + w, y);
      g.quadraticCurveTo(x + w - p, y + h / 2, x + w, y + h);
      g.quadraticCurveTo(x + w / 2, y + h - p, x, y + h);
      g.quadraticCurveTo(x + p, y + h / 2, x, y);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Motifs: little pictures printed on packages
// ---------------------------------------------------------------------------

export type Motif =
  | 'bowl'
  | 'macaroni'
  | 'pasta'
  | 'tomato'
  | 'peanut'
  | 'chips'
  | 'nachos'
  | 'puffs'
  | 'pretzel'
  | 'cookie'
  | 'cracker'
  | 'popcorn'
  | 'baby'
  | 'drop'
  | 'fruit'
  | 'babybottle'
  | 'robot'
  | 'doll'
  | 'blocks'
  | 'car'
  | 'board'
  | 'bearface'
  | 'towel'
  | 'flame'
  | 'rolls'
  | 'bubbles'
  | 'binlabel'
  | 'stripes'
  | 'pan'
  | 'blender'
  | 'coffee'
  | 'toaster'
  | 'heart'
  | 'tv'
  | 'headphones'
  | 'controller'
  | 'star'
  | 'speaker'
  | 'bolt'
  | 'fold'
  | 'denim'
  | 'shoe'
  | 'tee'
  | 'leaf'
  | 'compact'
  | 'tooth'
  | 'ornaments'
  | 'candycane'
  | 'snowflake'
  | 'lights'
  | 'cuff'
  | 'paw'
  | 'fish'
  | 'bone'
  | 'wave'
  | 'bottlesRow'
  | 'bean'
  | 'chocobar'
  | 'pbcup'
  | 'gummy'
  | 'jerky'
  | 'mint'
  | 'gum';

function drawMotif(g: Ctx, m: Motif, x: number, y: number, w: number, h: number, c1: string, c2: string): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h);
  switch (m) {
    case 'bowl': {
      for (let i = 0; i < 16; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const rr = (i % 4) * s * 0.07;
        circle(g, cx + Math.cos(a) * rr * 1.8, cy - s * 0.06 + Math.sin(a) * rr * 0.5, s * 0.075, c1);
        circle(g, cx + Math.cos(a) * rr * 1.8, cy - s * 0.06 + Math.sin(a) * rr * 0.5, s * 0.03, c2);
      }
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(cx, cy, w * 0.44, h * 0.38, 0, 0, Math.PI);
      g.fill();
      g.fillStyle = '#e2e8f0';
      g.fillRect(cx - w * 0.44, cy - 1, w * 0.88, Math.max(2, h * 0.04));
      g.strokeStyle = '#94a3b8';
      g.lineWidth = Math.max(2, s * 0.05);
      g.beginPath();
      g.moveTo(cx + w * 0.2, cy - s * 0.1);
      g.lineTo(cx + w * 0.46, cy - s * 0.42);
      g.stroke();
      break;
    }
    case 'macaroni':
      g.strokeStyle = c1;
      g.lineWidth = Math.max(2, s * 0.09);
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.arc(x + w * (0.15 + (i % 3) * 0.33), y + h * (0.2 + Math.floor(i / 3) * 0.3), s * 0.1, 0.2, Math.PI - 0.2);
        g.stroke();
      }
      break;
    case 'pasta':
      rrect(g, x, y, w, h, s * 0.1, '#e0f2fe');
      g.strokeStyle = c1;
      g.lineWidth = Math.max(1, s * 0.035);
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.moveTo(x + w * (0.12 + i * 0.095), y + h * 0.05);
        g.lineTo(x + w * (0.1 + i * 0.1), y + h * 0.95);
        g.stroke();
      }
      break;
    case 'tomato':
      circle(g, cx, cy, s * 0.4, '#dc2626');
      circle(g, cx - s * 0.12, cy - s * 0.12, s * 0.1, '#fca5a5');
      g.fillStyle = '#15803d';
      g.fillRect(cx - s * 0.16, cy - s * 0.44, s * 0.32, s * 0.08);
      break;
    case 'peanut':
      g.fillStyle = c1;
      g.beginPath();
      g.ellipse(cx - s * 0.16, cy, s * 0.22, s * 0.28, 0.4, 0, Math.PI * 2);
      g.ellipse(cx + s * 0.16, cy, s * 0.22, s * 0.28, -0.4, 0, Math.PI * 2);
      g.fill();
      break;
    case 'chips':
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 ? c1 : c2;
        g.beginPath();
        g.ellipse(x + w * (0.2 + (i % 3) * 0.3), y + h * (0.3 + Math.floor(i / 3) * 0.4), s * 0.2, s * 0.14, i * 0.7, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'nachos':
      for (let i = 0; i < 5; i++) {
        const px = x + w * (0.18 + (i % 3) * 0.32);
        const py = y + h * (0.28 + Math.floor(i / 3) * 0.42);
        g.fillStyle = i % 2 ? c1 : c2;
        g.beginPath();
        g.moveTo(px, py - s * 0.2);
        g.lineTo(px + s * 0.2, py + s * 0.14);
        g.lineTo(px - s * 0.2, py + s * 0.14);
        g.closePath();
        g.fill();
      }
      break;
    case 'puffs':
      for (let i = 0; i < 7; i++) {
        g.fillStyle = c1;
        g.beginPath();
        g.ellipse(x + w * (0.15 + (i % 4) * 0.23), y + h * (0.3 + Math.floor(i / 4) * 0.4), s * 0.14, s * 0.07, i, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'pretzel':
      g.strokeStyle = c1;
      g.lineWidth = Math.max(2, s * 0.09);
      for (const ox of [-0.22, 0.22]) {
        const px = cx + ox * w;
        g.beginPath();
        g.arc(px - s * 0.1, cy, s * 0.14, 0, Math.PI * 2);
        g.arc(px + s * 0.1, cy, s * 0.14, Math.PI, Math.PI * 3);
        g.stroke();
      }
      break;
    case 'cookie':
      for (const [ox, oy] of [
        [-0.2, 0],
        [0.2, 0.05],
      ]) {
        circle(g, cx + ox * w, cy + oy * h, s * 0.3, '#d4a056');
        for (let i = 0; i < 5; i++) {
          circle(g, cx + ox * w + Math.cos(i * 1.3) * s * 0.16, cy + oy * h + Math.sin(i * 1.3) * s * 0.14, s * 0.05, '#3f1d0b');
        }
      }
      break;
    case 'cracker':
      for (let i = 0; i < 6; i++) {
        const px = x + w * (0.08 + (i % 3) * 0.31);
        const py = y + h * (0.08 + Math.floor(i / 3) * 0.48);
        rrect(g, px, py, w * 0.26, h * 0.4, s * 0.04, c1);
        circle(g, px + w * 0.13, py + h * 0.2, s * 0.03, '#7c2d12');
      }
      break;
    case 'popcorn':
      for (let i = 0; i < 12; i++) {
        circle(g, x + w * (0.12 + ((i * 37) % 76) / 100), y + h * (0.15 + ((i * 53) % 70) / 100), s * 0.11, i % 3 ? '#fffbeb' : '#fde68a');
      }
      break;
    case 'baby':
      circle(g, cx, cy, s * 0.42, '#fcd9b6');
      circle(g, cx - s * 0.14, cy - s * 0.05, s * 0.05, '#1f2937');
      circle(g, cx + s * 0.14, cy - s * 0.05, s * 0.05, '#1f2937');
      g.strokeStyle = '#be123c';
      g.lineWidth = Math.max(1.5, s * 0.04);
      g.beginPath();
      g.arc(cx, cy + s * 0.08, s * 0.14, 0.2, Math.PI - 0.2);
      g.stroke();
      circle(g, cx - s * 0.2, cy + s * 0.1, s * 0.06, '#fda4af');
      circle(g, cx + s * 0.2, cy + s * 0.1, s * 0.06, '#fda4af');
      break;
    case 'drop':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(cx, cy - s * 0.42);
      g.quadraticCurveTo(cx + s * 0.36, cy + s * 0.05, cx, cy + s * 0.4);
      g.quadraticCurveTo(cx - s * 0.36, cy + s * 0.05, cx, cy - s * 0.42);
      g.fill();
      break;
    case 'fruit':
      circle(g, cx - s * 0.16, cy + s * 0.04, s * 0.24, c1);
      circle(g, cx + s * 0.18, cy + s * 0.08, s * 0.22, c2);
      g.fillStyle = '#16a34a';
      g.beginPath();
      g.ellipse(cx - s * 0.08, cy - s * 0.24, s * 0.12, s * 0.05, -0.6, 0, Math.PI * 2);
      g.fill();
      break;
    case 'babybottle':
      for (const ox of [-0.22, 0.22]) {
        const bx = cx + ox * w;
        rrect(g, bx - s * 0.14, cy - s * 0.15, s * 0.28, s * 0.52, s * 0.08, '#f8fafc');
        g.fillStyle = c1;
        g.fillRect(bx - s * 0.15, cy - s * 0.2, s * 0.3, s * 0.1);
        rrect(g, bx - s * 0.06, cy - s * 0.42, s * 0.12, s * 0.22, s * 0.06, '#fcd34d');
      }
      break;
    case 'robot':
      rrect(g, cx - s * 0.22, cy - s * 0.42, s * 0.44, s * 0.3, s * 0.05, '#94a3b8');
      circle(g, cx - s * 0.09, cy - s * 0.28, s * 0.05, '#22d3ee');
      circle(g, cx + s * 0.09, cy - s * 0.28, s * 0.05, '#22d3ee');
      rrect(g, cx - s * 0.28, cy - s * 0.08, s * 0.56, s * 0.38, s * 0.05, '#cbd5e1');
      circle(g, cx, cy + s * 0.1, s * 0.07, c1);
      g.fillStyle = '#64748b';
      g.fillRect(cx - s * 0.42, cy - s * 0.04, s * 0.12, s * 0.3);
      g.fillRect(cx + s * 0.3, cy - s * 0.04, s * 0.12, s * 0.3);
      g.fillRect(cx - s * 0.2, cy + s * 0.3, s * 0.12, s * 0.14);
      g.fillRect(cx + s * 0.08, cy + s * 0.3, s * 0.12, s * 0.14);
      break;
    case 'doll':
      circle(g, cx, cy - s * 0.3, s * 0.12, '#fcd9b6');
      g.fillStyle = '#facc15';
      g.beginPath();
      g.ellipse(cx, cy - s * 0.36, s * 0.15, s * 0.09, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(cx, cy - s * 0.18);
      g.lineTo(cx + s * 0.24, cy + s * 0.38);
      g.lineTo(cx - s * 0.24, cy + s * 0.38);
      g.closePath();
      g.fill();
      break;
    case 'blocks': {
      const cols = ['#dc2626', '#2563eb', '#16a34a', '#facc15'];
      for (let i = 0; i < 4; i++) {
        const bx = x + w * (0.06 + (i % 2) * 0.46);
        const by = y + h * (0.12 + Math.floor(i / 2) * 0.44);
        rrect(g, bx, by + s * 0.08, w * 0.42, h * 0.34, 2, cols[i]);
        circle(g, bx + w * 0.12, by + s * 0.06, s * 0.06, cols[i]);
        circle(g, bx + w * 0.3, by + s * 0.06, s * 0.06, cols[i]);
      }
      break;
    }
    case 'car':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(x + w * 0.06, cy + s * 0.18);
      g.lineTo(x + w * 0.12, cy - s * 0.02);
      g.lineTo(x + w * 0.32, cy - s * 0.06);
      g.lineTo(x + w * 0.44, cy - s * 0.3);
      g.lineTo(x + w * 0.72, cy - s * 0.3);
      g.lineTo(x + w * 0.84, cy - s * 0.04);
      g.lineTo(x + w * 0.96, cy + s * 0.02);
      g.lineTo(x + w * 0.94, cy + s * 0.18);
      g.closePath();
      g.fill();
      circle(g, x + w * 0.27, cy + s * 0.2, s * 0.13, '#0f172a');
      circle(g, x + w * 0.74, cy + s * 0.2, s * 0.13, '#0f172a');
      circle(g, x + w * 0.27, cy + s * 0.2, s * 0.05, '#cbd5e1');
      circle(g, x + w * 0.74, cy + s * 0.2, s * 0.05, '#cbd5e1');
      break;
    case 'board':
      for (let i = 0; i < 6; i++) {
        rrect(g, x + w * (0.05 + i * 0.155), cy - s * 0.1, w * 0.13, s * 0.2, 2, ['#dc2626', '#facc15', '#2563eb', '#f8fafc'][i % 4]);
      }
      break;
    case 'bearface':
      circle(g, cx, cy - s * 0.2, s * 0.08, '#fde68a');
      circle(g, cx, cy - s * 0.16, s * 0.04, '#1f2937');
      circle(g, cx - s * 0.12, cy - s * 0.32, s * 0.035, '#1f2937');
      circle(g, cx + s * 0.12, cy - s * 0.32, s * 0.035, '#1f2937');
      circle(g, cx, cy + s * 0.22, s * 0.2, c1);
      g.fillStyle = c2;
      g.fillRect(x, cy - s * 0.04, w, s * 0.06);
      break;
    case 'towel':
      g.fillStyle = c1;
      for (let i = 0; i < 3; i++) g.fillRect(x, y + h * (0.22 + i * 0.3), w, Math.max(2, h * 0.06));
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(x + w * 0.9, y, w * 0.1, h);
      break;
    case 'flame':
      g.fillStyle = '#f59e0b';
      g.beginPath();
      g.moveTo(cx, cy - s * 0.4);
      g.quadraticCurveTo(cx + s * 0.28, cy + s * 0.05, cx, cy + s * 0.32);
      g.quadraticCurveTo(cx - s * 0.28, cy + s * 0.05, cx, cy - s * 0.4);
      g.fill();
      circle(g, cx, cy + s * 0.1, s * 0.1, '#fef3c7');
      break;
    case 'rolls':
      for (const ox of [-0.24, 0.24]) {
        circle(g, cx + ox * w, cy, s * 0.3, '#f8fafc');
        circle(g, cx + ox * w, cy, s * 0.26, '#e2e8f0');
        circle(g, cx + ox * w, cy, s * 0.09, '#a8a29e');
        g.strokeStyle = c1;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(cx + ox * w, cy, s * 0.18, 0, Math.PI * 1.6);
        g.stroke();
      }
      break;
    case 'bubbles':
      for (let i = 0; i < 7; i++) {
        g.strokeStyle = c1;
        g.lineWidth = Math.max(1.5, s * 0.035);
        g.beginPath();
        g.arc(x + w * (0.15 + ((i * 41) % 70) / 100), y + h * (0.2 + ((i * 29) % 60) / 100), s * (0.06 + (i % 3) * 0.04), 0, Math.PI * 2);
        g.stroke();
      }
      break;
    case 'binlabel':
      rrect(g, cx - w * 0.22, cy - h * 0.1, w * 0.44, h * 0.2, 3, '#f8fafc');
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.lineWidth = 2;
      g.strokeRect(x + 3, y + 3, w - 6, h - 6);
      break;
    case 'stripes':
      g.fillStyle = c1;
      for (let i = 0; i < 6; i++) g.fillRect(x, y + h * (i / 6), w, h / 14);
      break;
    case 'pan':
      circle(g, cx - s * 0.08, cy, s * 0.32, '#1f2937');
      circle(g, cx - s * 0.08, cy, s * 0.25, '#374151');
      g.fillStyle = '#111827';
      g.fillRect(cx + s * 0.2, cy - s * 0.04, s * 0.4, s * 0.08);
      break;
    case 'blender':
      g.fillStyle = 'rgba(186,230,253,0.85)';
      g.beginPath();
      g.moveTo(cx - s * 0.2, cy - s * 0.42);
      g.lineTo(cx + s * 0.2, cy - s * 0.42);
      g.lineTo(cx + s * 0.13, cy + s * 0.16);
      g.lineTo(cx - s * 0.13, cy + s * 0.16);
      g.closePath();
      g.fill();
      g.fillStyle = c1;
      g.fillRect(cx - s * 0.18, cy + s * 0.16, s * 0.36, s * 0.26);
      circle(g, cx, cy + s * 0.29, s * 0.05, '#e5e7eb');
      break;
    case 'coffee':
      rrect(g, cx - s * 0.22, cy - s * 0.1, s * 0.4, s * 0.42, s * 0.06, '#f8fafc');
      g.strokeStyle = '#f8fafc';
      g.lineWidth = Math.max(2, s * 0.06);
      g.beginPath();
      g.arc(cx + s * 0.2, cy + s * 0.1, s * 0.1, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = Math.max(1.5, s * 0.035);
      for (const ox of [-0.08, 0.06]) {
        g.beginPath();
        g.moveTo(cx + ox * s, cy - s * 0.16);
        g.quadraticCurveTo(cx + ox * s + s * 0.08, cy - s * 0.28, cx + ox * s, cy - s * 0.42);
        g.stroke();
      }
      break;
    case 'toaster':
      rrect(g, cx - s * 0.36, cy - s * 0.1, s * 0.72, s * 0.42, s * 0.12, '#cbd5e1');
      rrect(g, cx - s * 0.22, cy - s * 0.34, s * 0.18, s * 0.3, 3, '#d97706');
      rrect(g, cx + s * 0.04, cy - s * 0.3, s * 0.18, s * 0.26, 3, '#d97706');
      break;
    case 'heart':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(cx, cy + s * 0.3);
      g.bezierCurveTo(cx - s * 0.5, cy - s * 0.05, cx - s * 0.2, cy - s * 0.45, cx, cy - s * 0.15);
      g.bezierCurveTo(cx + s * 0.2, cy - s * 0.45, cx + s * 0.5, cy - s * 0.05, cx, cy + s * 0.3);
      g.fill();
      break;
    case 'tv': {
      rrect(g, x, y, w, h, 3, '#020617');
      const grd = g.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, c1);
      grd.addColorStop(1, c2);
      g.fillStyle = grd;
      g.fillRect(x + 3, y + 3, w - 6, h - 6);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.moveTo(x + 3, y + h - 3);
      g.lineTo(x + w * 0.35, y + h * 0.45);
      g.lineTo(x + w * 0.55, y + h * 0.7);
      g.lineTo(x + w * 0.72, y + h * 0.5);
      g.lineTo(x + w - 3, y + h - 3);
      g.fill();
      break;
    }
    case 'headphones':
      g.strokeStyle = c1;
      g.lineWidth = Math.max(3, s * 0.1);
      g.beginPath();
      g.arc(cx, cy + s * 0.05, s * 0.3, Math.PI, 0);
      g.stroke();
      rrect(g, cx - s * 0.42, cy, s * 0.2, s * 0.3, s * 0.06, c1);
      rrect(g, cx + s * 0.22, cy, s * 0.2, s * 0.3, s * 0.06, c1);
      break;
    case 'controller':
      rrect(g, cx - s * 0.42, cy - s * 0.16, s * 0.84, s * 0.34, s * 0.16, '#e2e8f0');
      g.fillStyle = '#334155';
      g.fillRect(cx - s * 0.3, cy - s * 0.02, s * 0.16, s * 0.05);
      g.fillRect(cx - s * 0.245, cy - s * 0.08, s * 0.05, s * 0.17);
      circle(g, cx + s * 0.22, cy - s * 0.04, s * 0.04, '#ef4444');
      circle(g, cx + s * 0.3, cy + s * 0.03, s * 0.04, '#22c55e');
      break;
    case 'star':
      g.fillStyle = c1;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * 0.18 : s * 0.4;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      break;
    case 'speaker':
      rrect(g, cx - s * 0.24, cy - s * 0.4, s * 0.48, s * 0.8, s * 0.2, '#1e293b');
      circle(g, cx, cy - s * 0.15, s * 0.12, c1);
      circle(g, cx, cy + s * 0.18, s * 0.16, c1);
      circle(g, cx, cy + s * 0.18, s * 0.06, '#0f172a');
      break;
    case 'bolt':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(cx + s * 0.06, cy - s * 0.42);
      g.lineTo(cx - s * 0.2, cy + s * 0.06);
      g.lineTo(cx, cy + s * 0.06);
      g.lineTo(cx - s * 0.06, cy + s * 0.42);
      g.lineTo(cx + s * 0.2, cy - s * 0.06);
      g.lineTo(cx, cy - s * 0.06);
      g.closePath();
      g.fill();
      break;
    case 'fold':
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x, y + h * 0.48, w, Math.max(1, h * 0.05));
      g.fillRect(x + w * 0.3, y, Math.max(1, w * 0.02), h);
      g.fillRect(x + w * 0.7, y, Math.max(1, w * 0.02), h);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(x, y, w, h * 0.16);
      break;
    case 'denim':
      g.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < w; i += 3) g.fillRect(x + i, y, 1, h);
      g.fillStyle = '#f59e0b';
      g.fillRect(x, y + h * 0.48, w, Math.max(1, h * 0.04));
      break;
    case 'shoe':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(x + w * 0.1, cy + s * 0.2);
      g.lineTo(x + w * 0.12, cy - s * 0.22);
      g.lineTo(x + w * 0.4, cy - s * 0.18);
      g.quadraticCurveTo(x + w * 0.62, cy, x + w * 0.9, cy + s * 0.06);
      g.lineTo(x + w * 0.9, cy + s * 0.2);
      g.closePath();
      g.fill();
      g.fillStyle = '#f8fafc';
      g.fillRect(x + w * 0.1, cy + s * 0.2, w * 0.8, s * 0.08);
      break;
    case 'tee':
      if (c1 === 'bullseye') {
        bullseyeLogo(g, cx, cy, s * 0.2);
      } else {
        label(g, c1, cx, cy, w * 0.7, s * 0.2, c2);
      }
      break;
    case 'leaf':
      g.fillStyle = c1;
      g.beginPath();
      g.ellipse(cx, cy, s * 0.14, s * 0.32, 0.5, 0, Math.PI * 2);
      g.fill();
      break;
    case 'compact':
      circle(g, cx, cy, s * 0.36, '#d4d4d8');
      circle(g, cx, cy, s * 0.3, c1);
      break;
    case 'tooth':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(x + w * 0.05, cy + s * 0.1);
      g.quadraticCurveTo(cx, cy - s * 0.5, x + w * 0.95, cy + s * 0.1);
      g.lineTo(x + w * 0.95, cy + s * 0.25);
      g.quadraticCurveTo(cx, cy - s * 0.25, x + w * 0.05, cy + s * 0.25);
      g.fill();
      break;
    case 'ornaments':
      rrect(g, x, y, w, h, 4, 'rgba(224,242,254,0.9)');
      for (let i = 0; i < 6; i++) {
        const ox = x + w * (0.18 + (i % 3) * 0.32);
        const oy = y + h * (0.3 + Math.floor(i / 3) * 0.42);
        circle(g, ox, oy, s * 0.15, ['#dc2626', '#16a34a', '#facc15', '#2563eb', '#c026d3', '#f97316'][i]);
        circle(g, ox - s * 0.05, oy - s * 0.05, s * 0.04, 'rgba(255,255,255,0.7)');
      }
      break;
    case 'candycane':
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.strokeStyle = c1;
      g.lineWidth = Math.max(2, w * 0.09);
      for (let i = -h; i < w + h; i += w * 0.3) {
        g.beginPath();
        g.moveTo(x + i, y);
        g.lineTo(x + i + h, y + h);
        g.stroke();
      }
      g.restore();
      break;
    case 'snowflake':
      g.strokeStyle = c1;
      g.lineWidth = Math.max(1.5, s * 0.05);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.beginPath();
        g.moveTo(cx - Math.cos(a) * s * 0.34, cy - Math.sin(a) * s * 0.34);
        g.lineTo(cx + Math.cos(a) * s * 0.34, cy + Math.sin(a) * s * 0.34);
        g.stroke();
      }
      break;
    case 'lights': {
      const cols = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#e879f9'];
      g.strokeStyle = '#14532d';
      g.lineWidth = 1.5;
      for (let r = 0; r < 3; r++) {
        g.beginPath();
        g.moveTo(x, y + h * (0.25 + r * 0.25));
        g.quadraticCurveTo(cx, y + h * (0.38 + r * 0.25), x + w, y + h * (0.25 + r * 0.25));
        g.stroke();
        for (let i = 0; i < 5; i++) {
          const t = (i + 0.5) / 5;
          circle(g, x + w * t, y + h * (0.27 + r * 0.25) + Math.sin(t * Math.PI) * h * 0.06, s * 0.05, cols[(i + r) % 5]);
        }
      }
      break;
    }
    case 'cuff':
      g.fillStyle = '#f8fafc';
      g.fillRect(x, y, w, h * 0.22);
      circle(g, x + w * 0.55, y + h * 0.5, s * 0.08, '#f8fafc');
      break;
    case 'paw':
      circle(g, cx, cy + s * 0.12, s * 0.2, c1);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (1.15 + i * 0.23);
        circle(g, cx + Math.cos(a) * s * 0.3, cy + s * 0.08 + Math.sin(a) * s * 0.3, s * 0.09, c1);
      }
      break;
    case 'fish':
      g.fillStyle = c1;
      g.beginPath();
      g.ellipse(cx - s * 0.06, cy, s * 0.3, s * 0.18, 0, 0, Math.PI * 2);
      g.moveTo(cx + s * 0.18, cy);
      g.lineTo(cx + s * 0.42, cy - s * 0.18);
      g.lineTo(cx + s * 0.42, cy + s * 0.18);
      g.closePath();
      g.fill();
      circle(g, cx - s * 0.22, cy - s * 0.04, s * 0.04, '#0f172a');
      break;
    case 'bone':
      g.fillStyle = c1;
      g.fillRect(cx - s * 0.3, cy - s * 0.07, s * 0.6, s * 0.14);
      for (const ox of [-0.32, 0.32]) {
        circle(g, cx + ox * s, cy - s * 0.08, s * 0.1, c1);
        circle(g, cx + ox * s, cy + s * 0.08, s * 0.1, c1);
      }
      break;
    case 'wave':
      g.fillStyle = c1;
      g.beginPath();
      g.moveTo(x, cy);
      g.bezierCurveTo(x + w * 0.3, cy - h * 0.3, x + w * 0.6, cy + h * 0.3, x + w, cy - h * 0.1);
      g.lineTo(x + w, cy + h * 0.06);
      g.bezierCurveTo(x + w * 0.6, cy + h * 0.44, x + w * 0.3, cy - h * 0.14, x, cy + h * 0.16);
      g.fill();
      break;
    case 'bottlesRow':
      for (let i = 0; i < 6; i++) {
        const bx = x + w * (0.04 + i * 0.16);
        rrect(g, bx, y + h * 0.3, w * 0.13, h * 0.66, 3, c1);
        g.fillStyle = c2;
        g.fillRect(bx + w * 0.035, y + h * 0.16, w * 0.06, h * 0.16);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillRect(bx, y + h * 0.55, w * 0.13, h * 0.12);
      }
      break;
    case 'bean':
      for (let i = 0; i < 3; i++) {
        g.fillStyle = c1;
        g.beginPath();
        g.ellipse(cx + (i - 1) * s * 0.26, cy + (i % 2) * s * 0.1, s * 0.12, s * 0.17, 0.4, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'chocobar':
      rrect(g, x + w * 0.05, cy - h * 0.18, w * 0.9, h * 0.36, 3, '#3f1d0b');
      for (let i = 0; i < 4; i++) rrect(g, x + w * (0.09 + i * 0.215), cy - h * 0.13, w * 0.18, h * 0.26, 2, '#5b2c0f');
      break;
    case 'pbcup':
      for (const ox of [-0.22, 0.22]) {
        g.fillStyle = '#5b2c0f';
        g.beginPath();
        g.moveTo(cx + ox * w - s * 0.24, cy - s * 0.12);
        g.lineTo(cx + ox * w + s * 0.24, cy - s * 0.12);
        g.lineTo(cx + ox * w + s * 0.17, cy + s * 0.22);
        g.lineTo(cx + ox * w - s * 0.17, cy + s * 0.22);
        g.closePath();
        g.fill();
      }
      break;
    case 'gummy':
      for (let i = 0; i < 6; i++) {
        const gx = x + w * (0.16 + (i % 3) * 0.34);
        const gy = y + h * (0.3 + Math.floor(i / 3) * 0.4);
        const col = ['#ef4444', '#22c55e', '#facc15', '#f97316', '#a855f7', '#38bdf8'][i];
        circle(g, gx, gy - s * 0.08, s * 0.07, col);
        circle(g, gx, gy + s * 0.04, s * 0.1, col);
      }
      break;
    case 'jerky':
      for (let i = 0; i < 3; i++) {
        g.fillStyle = '#7c2d12';
        g.beginPath();
        g.ellipse(cx + (i - 1) * s * 0.22, cy, s * 0.09, s * 0.32, 0.3 * (i - 1), 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'mint':
      circle(g, cx, cy, s * 0.36, c1);
      circle(g, cx, cy, s * 0.24, '#f8fafc');
      break;
    case 'gum':
      for (let i = 0; i < 3; i++) rrect(g, x + w * 0.1, y + h * (0.12 + i * 0.28), w * 0.8, h * 0.18, 2, c1);
      break;
  }
}

// ---------------------------------------------------------------------------
// Product designs
// ---------------------------------------------------------------------------

export type ProductShape = 'box' | 'can' | 'bottle' | 'jug';

export interface ProductLook {
  sil?: Sil;
  bg: string;
  bg2?: string;
  band?: [string, number, number];
  motif?: Motif;
  mc1?: string;
  mc2?: string;
  /** Motif box in fractions of the face: x0, y0, x1, y1. */
  mbox?: [number, number, number, number];
  title?: string;
  tc?: string;
  tstroke?: string;
  ty?: number;
  tsize?: number;
  sub?: string;
  sc?: string;
  sy?: number;
  logo?: boolean;
}

export interface ProductDesign {
  shape: ProductShape;
  /** Width (or diameter), height and depth in world units. */
  w: number;
  h: number;
  d: number;
  side: string;
  cap?: string;
  big?: boolean;
  stack?: number;
  look: ProductLook;
}

/** Paints a product's front face (the drawable area of its atlas slot). */
export function drawProductFace(g: Ctx, look: ProductLook, x: number, y: number, w: number, h: number): void {
  const sil = look.sil ?? 'rect';
  g.save();
  silPath(g, sil, x, y, w, h);
  if (look.bg2) {
    const grd = g.createLinearGradient(x, y, x, y + h);
    grd.addColorStop(0, look.bg);
    grd.addColorStop(1, look.bg2);
    g.fillStyle = grd;
  } else {
    g.fillStyle = look.bg;
  }
  g.fill();
  g.clip();
  if (look.band) {
    g.fillStyle = look.band[0];
    g.fillRect(x, y + h * look.band[1], w, h * (look.band[2] - look.band[1]));
  }
  if (look.motif) {
    const [x0, y0, x1, y1] = look.mbox ?? [0.12, 0.42, 0.88, 0.9];
    drawMotif(
      g,
      look.motif,
      x + w * x0,
      y + h * y0,
      w * (x1 - x0),
      h * (y1 - y0),
      look.mc1 ?? '#ffffff',
      look.mc2 ?? '#0f172a',
    );
  }
  if (look.logo) bullseyeLogo(g, x + Math.min(w, h) * 0.14, y + Math.min(w, h) * 0.14, Math.min(w, h) * 0.08);
  if (look.title) {
    const fs = Math.max(7, h * (look.tsize ?? 0.16));
    label(g, look.title, x + w / 2, y + h * (look.ty ?? 0.2), w * 0.9, fs, look.tc ?? '#ffffff', look.tstroke);
  }
  if (look.sub) {
    label(g, look.sub, x + w / 2, y + h * (look.sy ?? 0.92), w * 0.85, Math.max(6, h * 0.09), look.sc ?? '#ffffff', undefined, 800);
  }
  // Soft printed-package shading so faces don't look flat
  const shade = g.createLinearGradient(x, y, x + w, y);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = shade;
  g.fillRect(x, y, w, h);
  if (sil === 'shirt' || sil === 'hoodie') {
    g.restore();
    g.save();
    // Hanger hook above the shoulders
    g.strokeStyle = '#94a3b8';
    g.lineWidth = Math.max(1.5, w * 0.025);
    g.beginPath();
    g.arc(x + w / 2, y + h * 0.05, h * 0.035, Math.PI, Math.PI * 2.4);
    g.moveTo(x + w / 2, y + h * 0.09);
    g.lineTo(x + w / 2, y + h * 0.13);
    g.stroke();
  }
  g.restore();
}

const P = (
  shape: ProductShape,
  w: number,
  h: number,
  d: number,
  side: string,
  look: ProductLook,
  extra: Partial<Pick<ProductDesign, 'cap' | 'big' | 'stack'>> = {},
): ProductDesign => ({ shape, w, h, d, side, look, ...extra });

const box = (w: number, h: number, d: number, side: string, look: ProductLook, extra = {}): ProductDesign =>
  P('box', w, h, d, side, look, extra);

/** Shelf categories, keyed by the words on each hanging aisle sign. */
export const AISLE_CATEGORIES = [
  'Grocery',
  'Snacks',
  'Baby',
  'Toys',
  'Home',
  'Kitchen',
  'Tech',
  'Apparel',
  'Beauty',
  'Seasonal',
  'Pets',
  'Beverages',
] as const;
export type AisleCategory = (typeof AISLE_CATEGORIES)[number] | 'Checkout' | 'Hanging';

const bagLook = (bg: string, title: string, tc: string, motif: Motif, mc1: string, mc2: string, stroke?: string): ProductLook => ({
  sil: 'bag',
  bg,
  title,
  tc,
  tstroke: stroke,
  ty: 0.26,
  tsize: 0.15,
  motif,
  mc1,
  mc2,
  mbox: [0.14, 0.48, 0.86, 0.86],
  logo: false,
});

const teeColors = ['#dc2626', '#f1f5f9', '#1d4ed8', '#15803d', '#111827', '#9ca3af'];

export const PRODUCT_DESIGNS: Record<AisleCategory, ProductDesign[]> = {
  Grocery: [
    box(4.2, 5.2, 1.6, '#d97706', { bg: '#fbbf24', bg2: '#f59e0b', title: "HONEY\nO'S", tc: '#7c2d12', tstroke: '#fff7ed', ty: 0.24, tsize: 0.15, motif: 'bowl', mc1: '#d97706', mc2: '#fde68a' }),
    box(4.4, 5.3, 1.6, '#1d4ed8', { bg: '#2563eb', title: 'CORN\nFLAKES', tc: '#facc15', ty: 0.24, tsize: 0.15, motif: 'bowl', mc1: '#f59e0b', mc2: '#fde68a' }),
    box(4.0, 5.0, 1.6, '#451a03', { bg: '#7c2d12', title: 'CHOCO\nCRUNCH', tc: '#fef3c7', ty: 0.24, tsize: 0.15, motif: 'bowl', mc1: '#451a03', mc2: '#78350f' }),
    box(3.2, 2.1, 1.0, '#1e40af', { bg: '#2563eb', title: 'MAC &\nCHEESE', tc: '#fde047', ty: 0.34, tsize: 0.24, motif: 'macaroni', mc1: '#fbbf24', mbox: [0.62, 0.55, 0.95, 0.95] }, { stack: 2 }),
    P('can', 2.1, 2.6, 2.1, '#d1d5db', { bg: '#dc2626', band: ['#f8fafc', 0.52, 1], title: 'TOMATO', tc: '#ffffff', ty: 0.27, tsize: 0.24, sub: 'SOUP', sc: '#dc2626', sy: 0.72 }, { stack: 2 }),
    box(2.6, 4.8, 1.2, '#1e3a8a', { bg: '#1e3a8a', title: 'SPAGHETTI', tc: '#ffffff', ty: 0.14, tsize: 0.1, motif: 'pasta', mc1: '#fbbf24', mbox: [0.18, 0.3, 0.82, 0.82], sub: 'NO. 5', sy: 0.92 }),
    P('can', 2.4, 3.0, 2.4, '#dc2626', { bg: '#fef3c7', band: ['#d97706', 0.0, 0.22], title: 'PEANUT\nBUTTER', tc: '#b91c1c', ty: 0.5, tsize: 0.18, motif: 'peanut', mc1: '#b45309', mbox: [0.3, 0.72, 0.7, 0.98] }),
  ],
  Snacks: [
    box(4.4, 5.4, 1.4, '#facc15', bagLook('#facc15', 'POTATO\nCHIPS', '#b91c1c', 'chips', '#fde68a', '#f59e0b', '#ffffff')),
    box(4.4, 5.4, 1.4, '#dc2626', bagLook('#dc2626', 'NACHO\nCHIPS', '#fde047', 'nachos', '#f59e0b', '#fbbf24', '#7f1d1d')),
    box(4.2, 5.2, 1.4, '#f97316', bagLook('#f97316', 'CHEESE\nPUFFS', '#ffffff', 'puffs', '#fb923c', '#fdba74', '#9a3412')),
    box(4.0, 5.0, 1.4, '#1d4ed8', bagLook('#1d4ed8', 'PRETZELS', '#ffffff', 'pretzel', '#b45309', '#b45309')),
    box(4.6, 2.4, 1.6, '#1e40af', { bg: '#1e40af', title: 'CHOC CHIP\nCOOKIES', tc: '#ffffff', ty: 0.32, tsize: 0.22, motif: 'cookie', mbox: [0.55, 0.45, 0.98, 0.98] }, { stack: 2 }),
    box(3.6, 4.4, 1.4, '#dc2626', { bg: '#dc2626', title: 'CHEESY\nCRACKERS', tc: '#fde047', tstroke: '#7f1d1d', ty: 0.24, tsize: 0.14, motif: 'cracker', mc1: '#f97316', mbox: [0.12, 0.46, 0.88, 0.9] }),
    box(3.2, 4.4, 1.4, '#f8fafc', { bg: '#f8fafc', band: ['#dc2626', 0.0, 0.3], title: 'POPCORN', tc: '#ffffff', ty: 0.15, tsize: 0.13, motif: 'popcorn', mbox: [0.1, 0.38, 0.9, 0.94] }),
  ],
  Baby: [
    box(5.2, 5.4, 3.4, '#60a5fa', { bg: '#dbeafe', bg2: '#60a5fa', title: 'DIAPERS', tc: '#1e3a8a', ty: 0.15, tsize: 0.14, motif: 'baby', mbox: [0.25, 0.3, 0.75, 0.8], sub: 'SIZE 3 • 96 CT', sc: '#1e3a8a' }, { big: true }),
    box(5.2, 5.4, 3.4, '#f472b6', { bg: '#fce7f3', bg2: '#f472b6', title: 'DIAPERS', tc: '#831843', ty: 0.15, tsize: 0.14, motif: 'baby', mbox: [0.25, 0.3, 0.75, 0.8], sub: 'SIZE 4 • 84 CT', sc: '#831843' }, { big: true }),
    box(3.4, 2.2, 1.8, '#5eead4', { sil: 'round', bg: '#f0fdfa', band: ['#14b8a6', 0.0, 0.3], title: 'BABY WIPES', tc: '#ffffff', ty: 0.15, tsize: 0.17, motif: 'drop', mc1: '#5eead4', mbox: [0.35, 0.4, 0.65, 0.95] }, { stack: 2 }),
    P('can', 2.6, 3.4, 2.6, '#7c3aed', { bg: '#f5f3ff', band: ['#7c3aed', 0.0, 0.26], title: 'INFANT\nFORMULA', tc: '#5b21b6', ty: 0.46, tsize: 0.14, motif: 'babybottle', mc1: '#a78bfa', mbox: [0.25, 0.65, 0.75, 0.98] }),
    P('can', 1.5, 1.9, 1.5, '#f59e0b', { bg: '#fff7ed', title: 'PEARS', tc: '#166534', ty: 0.2, tsize: 0.2, motif: 'fruit', mc1: '#a3e635', mc2: '#fde047', mbox: [0.2, 0.36, 0.8, 0.98] }, { stack: 2 }),
    P('can', 1.5, 1.9, 1.5, '#16a34a', { bg: '#fff7ed', title: 'APPLE', tc: '#b91c1c', ty: 0.2, tsize: 0.2, motif: 'fruit', mc1: '#ef4444', mc2: '#f97316', mbox: [0.2, 0.36, 0.8, 0.98] }, { stack: 2 }),
    box(3.8, 4.2, 1.4, '#38bdf8', { bg: '#0ea5e9', title: 'BOTTLES 3PK', tc: '#ffffff', ty: 0.13, tsize: 0.11, motif: 'babybottle', mc1: '#f472b6', mbox: [0.1, 0.28, 0.9, 0.95] }),
    P('bottle', 1.5, 4.0, 1.5, '#fde047', { bg: '#fde047', title: 'BABY\nSHAMPOO', tc: '#b45309', ty: 0.36, tsize: 0.12, motif: 'drop', mc1: '#f59e0b', mbox: [0.35, 0.6, 0.65, 0.9] }, { cap: '#f59e0b' }),
  ],
  Toys: [
    box(4.6, 5.4, 2.4, '#1e3a8a', { bg: '#1e3a8a', title: 'ROBO-BOT', tc: '#facc15', ty: 0.11, tsize: 0.11, motif: 'robot', mc1: '#ef4444', mbox: [0.14, 0.22, 0.86, 0.94] }, { big: true }),
    box(3.4, 5.4, 1.8, '#db2777', { bg: '#ec4899', bg2: '#be185d', title: 'DREAM DOLL', tc: '#ffffff', ty: 0.1, tsize: 0.1, motif: 'doll', mc1: '#a855f7', mbox: [0.16, 0.22, 0.84, 0.94] }),
    box(5.2, 4.2, 2.2, '#facc15', { bg: '#facc15', band: ['#dc2626', 0.0, 0.26], title: 'BRICKS 500', tc: '#ffffff', ty: 0.13, tsize: 0.15, motif: 'blocks', mbox: [0.1, 0.32, 0.9, 0.96] }, { big: true }),
    box(5.4, 1.6, 5.0, '#16a34a', { bg: '#16a34a', title: 'FAMILY GAME NIGHT', tc: '#ffffff', ty: 0.5, tsize: 0.5 }, { stack: 3 }),
    box(5.2, 1.4, 5.0, '#7c3aed', { bg: '#7c3aed', title: 'MYSTERY MANSION', tc: '#fde047', ty: 0.5, tsize: 0.5 }, { stack: 3 }),
    box(5.0, 3.4, 2.4, '#111827', { bg: '#111827', title: 'TURBO RC', tc: '#22c55e', ty: 0.16, tsize: 0.17, motif: 'car', mc1: '#22c55e', mbox: [0.08, 0.34, 0.92, 0.94] }),
    box(3.6, 4.6, 1.2, 'rgba(0,0,0,0)', { sil: 'bear', bg: '#b45309', motif: 'bearface', mc1: '#d97706', mc2: '#dc2626', mbox: [0.0, 0.0, 1.0, 1.0] }),
  ],
  Home: [
    box(4.6, 2.4, 3.6, '#0ea5e9', { bg: '#0ea5e9', motif: 'towel', mc1: '#7dd3fc', mbox: [0, 0, 1, 1] }, { stack: 2 }),
    box(4.6, 2.4, 3.6, '#f1f5f9', { bg: '#f1f5f9', motif: 'towel', mc1: '#cbd5e1', mbox: [0, 0, 1, 1] }, { stack: 2 }),
    box(4.6, 2.4, 3.6, '#64748b', { bg: '#64748b', motif: 'towel', mc1: '#94a3b8', mbox: [0, 0, 1, 1] }, { stack: 2 }),
    P('can', 2.2, 2.6, 2.2, '#fef3c7', { bg: '#fef3c7', band: ['#be123c', 0.58, 0.86], title: 'CRANBERRY', tc: '#ffffff', ty: 0.72, tsize: 0.14, motif: 'flame', mbox: [0.3, 0.02, 0.7, 0.52] }, { stack: 2 }),
    box(5.2, 5.4, 3.2, '#f8fafc', { bg: '#f8fafc', band: ['#1d4ed8', 0.0, 0.2], title: 'PAPER TOWELS', tc: '#ffffff', ty: 0.1, tsize: 0.1, motif: 'rolls', mc1: '#60a5fa', mbox: [0.05, 0.28, 0.95, 0.9], sub: '6 DOUBLE ROLLS', sc: '#1d4ed8' }, { big: true }),
    P('jug', 3.6, 5.2, 2.4, '#ea580c', { bg: '#f97316', band: ['#1d4ed8', 0.6, 0.78], title: 'DETERGENT', tc: '#ffffff', ty: 0.69, tsize: 0.11, motif: 'bubbles', mc1: '#ffffff', mbox: [0.15, 0.12, 0.85, 0.56] }, { big: true, cap: '#1d4ed8' }),
    box(5.4, 4.2, 4.6, '#78716c', { bg: '#a8a29e', motif: 'binlabel', mbox: [0, 0, 1, 1] }, { big: true }),
    box(4.8, 4.8, 1.4, '#fde68a', { sil: 'pillow', bg: '#fde68a', motif: 'stripes', mc1: '#0f766e', mbox: [0, 0, 1, 1] }),
  ],
  Kitchen: [
    box(5.6, 4.2, 3.6, '#111827', { bg: '#111827', title: '10 PC COOKWARE', tc: '#ffffff', ty: 0.14, tsize: 0.11, motif: 'pan', mbox: [0.1, 0.28, 0.9, 0.95], logo: false }, { big: true }),
    box(3.8, 5.4, 3.6, '#e5e7eb', { bg: '#f1f5f9', title: 'BLENDER', tc: '#111827', ty: 0.1, tsize: 0.1, motif: 'blender', mc1: '#dc2626', mbox: [0.14, 0.22, 0.86, 0.95] }, { big: true }),
    box(4.2, 5.2, 3.6, '#7f1d1d', { bg: '#7f1d1d', title: 'COFFEE MAKER', tc: '#fef3c7', ty: 0.1, tsize: 0.09, motif: 'coffee', mbox: [0.14, 0.24, 0.86, 0.94] }, { big: true }),
    box(4.6, 3.6, 3.0, '#f8fafc', { bg: '#f8fafc', title: 'TOASTER', tc: '#dc2626', ty: 0.14, tsize: 0.14, motif: 'toaster', mbox: [0.14, 0.32, 0.86, 0.96] }),
    P('can', 1.9, 2.1, 1.9, '#f8fafc', { bg: '#f8fafc', motif: 'heart', mc1: '#dc2626', mbox: [0.3, 0.15, 0.7, 0.85] }, { stack: 2 }),
    P('can', 1.9, 2.1, 1.9, '#14b8a6', { bg: '#14b8a6', band: ['#f8fafc', 0.85, 1], motif: 'star', mc1: '#f8fafc', mbox: [0.3, 0.1, 0.7, 0.8] }, { stack: 2 }),
    P('bottle', 1.3, 4.4, 1.0, '#16a34a', { bg: '#22c55e', title: 'DISH\nSOAP', tc: '#ffffff', ty: 0.3, tsize: 0.11, motif: 'bubbles', mc1: '#dcfce7', mbox: [0.2, 0.55, 0.8, 0.95] }, { cap: '#f8fafc' }),
  ],
  Tech: [
    box(6.2, 4.2, 1.4, '#0f172a', { bg: '#0f172a', title: '55" 4K TV', tc: '#ffffff', ty: 0.12, tsize: 0.11, motif: 'tv', mc1: '#0ea5e9', mc2: '#7c3aed', mbox: [0.08, 0.24, 0.92, 0.9] }, { big: true }),
    box(6.0, 4.0, 1.4, '#020617', { bg: '#020617', title: '50" SMART TV', tc: '#ffffff', ty: 0.12, tsize: 0.11, motif: 'tv', mc1: '#f97316', mc2: '#db2777', mbox: [0.08, 0.24, 0.92, 0.9] }, { big: true }),
    box(3.2, 4.0, 1.6, '#111827', { bg: '#111827', title: 'WIRELESS', tc: '#ffffff', ty: 0.12, tsize: 0.11, motif: 'headphones', mc1: '#ef4444', mbox: [0.12, 0.28, 0.88, 0.9] }),
    box(5.0, 3.4, 2.8, '#1e293b', { bg: '#1e293b', title: 'GAME SYSTEM', tc: '#38bdf8', ty: 0.16, tsize: 0.14, motif: 'controller', mbox: [0.12, 0.34, 0.88, 0.95] }),
    box(1.9, 2.5, 0.4, '#dc2626', { bg: '#dc2626', band: ['#f8fafc', 0.0, 0.14], motif: 'star', mc1: '#facc15', mbox: [0.15, 0.25, 0.85, 0.85] }, { stack: 2 }),
    box(1.9, 2.5, 0.4, '#16a34a', { bg: '#16a34a', band: ['#f8fafc', 0.0, 0.14], motif: 'car', mc1: '#f8fafc', mbox: [0.05, 0.3, 0.95, 0.85] }, { stack: 2 }),
    box(3.0, 4.4, 2.6, '#0f172a', { bg: '#0f172a', title: 'BLUETOOTH', tc: '#22d3ee', ty: 0.1, tsize: 0.09, motif: 'speaker', mc1: '#22d3ee', mbox: [0.14, 0.2, 0.86, 0.96] }),
    box(2.0, 3.4, 0.4, '#f8fafc', { sil: 'card', bg: '#f8fafc', title: 'USB-C', tc: '#1d4ed8', ty: 0.18, tsize: 0.14, motif: 'bolt', mc1: '#2563eb', mbox: [0.2, 0.35, 0.8, 0.92] }),
  ],
  Apparel: [
    ...teeColors.map((c) =>
      box(4.4, 1.3, 3.6, c, { bg: c, motif: 'fold', mbox: [0, 0, 1, 1] }, { stack: 3 }),
    ),
    box(4.4, 1.3, 3.6, '#1e3a8a', { bg: '#1e40af', motif: 'denim', mbox: [0, 0, 1, 1] }, { stack: 3 }),
    box(4.4, 1.3, 3.6, '#334155', { bg: '#334155', motif: 'denim', mbox: [0, 0, 1, 1] }, { stack: 3 }),
    box(4.8, 2.4, 3.0, '#ea580c', { bg: '#f97316', title: 'SNEAKERS', tc: '#ffffff', ty: 0.22, tsize: 0.2, motif: 'shoe', mc1: '#111827', mbox: [0.12, 0.38, 0.88, 0.98] }, { stack: 2 }),
    box(4.8, 2.4, 3.0, '#111827', { bg: '#111827', title: 'RUNNERS', tc: '#f8fafc', ty: 0.22, tsize: 0.2, motif: 'shoe', mc1: '#dc2626', mbox: [0.12, 0.38, 0.88, 0.98] }, { stack: 2 }),
  ],
  Hanging: [
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'shirt', bg: '#dc2626', motif: 'tee', mc1: 'bullseye', mbox: [0.3, 0.32, 0.7, 0.62] }),
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'shirt', bg: '#9ca3af', motif: 'tee', mc1: 'OSHKOSH', mc2: '#1e3a8a', mbox: [0.25, 0.35, 0.75, 0.55] }),
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'shirt', bg: '#1e3a8a', motif: 'tee', mc1: 'WISCONSIN', mc2: '#f8fafc', mbox: [0.25, 0.35, 0.75, 0.55] }),
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'shirt', bg: '#15803d', motif: 'tee', mc1: 'GO PACK', mc2: '#facc15', mbox: [0.25, 0.35, 0.75, 0.55] }),
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'hoodie', bg: '#111827', motif: 'tee', mc1: 'FOX VALLEY', mc2: '#f8fafc', mbox: [0.25, 0.38, 0.75, 0.56] }),
    box(7.4, 10.4, 0.25, 'rgba(0,0,0,0)', { sil: 'hoodie', bg: '#be123c', motif: 'tee', mc1: 'bullseye', mbox: [0.32, 0.34, 0.68, 0.6] }),
  ],
  Beauty: [
    P('bottle', 1.6, 4.8, 1.2, '#7c3aed', { bg: '#a78bfa', title: 'SHAMPOO', tc: '#ffffff', ty: 0.25, tsize: 0.09, motif: 'leaf', mc1: '#4c1d95', mbox: [0.3, 0.45, 0.7, 0.85] }, { cap: '#111827' }),
    P('bottle', 1.6, 4.8, 1.2, '#db2777', { bg: '#f472b6', title: 'CONDITIONER', tc: '#ffffff', ty: 0.25, tsize: 0.08, motif: 'leaf', mc1: '#831843', mbox: [0.3, 0.45, 0.7, 0.85] }, { cap: '#111827' }),
    P('bottle', 1.9, 5.0, 1.6, '#fde68a', { bg: '#fef3c7', band: ['#0d9488', 0.7, 0.8], title: 'LOTION', tc: '#0f766e', ty: 0.35, tsize: 0.1, motif: 'drop', mc1: '#5eead4', mbox: [0.35, 0.45, 0.65, 0.66] }, { cap: '#f8fafc' }),
    box(2.2, 3.2, 0.6, '#111827', { sil: 'card', bg: '#111827', title: 'BLUSH', tc: '#f9a8d4', ty: 0.16, tsize: 0.13, motif: 'compact', mc1: '#f9a8d4', mbox: [0.15, 0.32, 0.85, 0.9] }),
    box(2.2, 3.2, 0.6, '#f8fafc', { sil: 'card', bg: '#fdf2f8', title: 'LIP GLOSS', tc: '#be185d', ty: 0.16, tsize: 0.11, motif: 'compact', mc1: '#e11d48', mbox: [0.15, 0.32, 0.85, 0.9] }),
    P('bottle', 0.9, 2.0, 0.9, '#dc2626', { bg: '#dc2626' }, { cap: '#111827', stack: 2 }),
    P('bottle', 0.9, 2.0, 0.9, '#c026d3', { bg: '#c026d3' }, { cap: '#111827', stack: 2 }),
    box(4.6, 1.4, 1.4, '#dc2626', { bg: '#dc2626', band: ['#f8fafc', 0.55, 1], title: 'TOOTHPASTE', tc: '#ffffff', ty: 0.28, tsize: 0.34, motif: 'tooth', mc1: '#38bdf8', mbox: [0.2, 0.6, 0.8, 0.95] }, { stack: 3 }),
    box(1.6, 3.4, 1.2, '#0ea5e9', { bg: '#0ea5e9', band: ['#f8fafc', 0.0, 0.16], title: 'FRESH', tc: '#ffffff', ty: 0.5, tsize: 0.13 }),
  ],
  Seasonal: [
    box(4.6, 3.6, 2.4, '#b91c1c', { bg: '#b91c1c', title: 'ORNAMENTS', tc: '#fde68a', ty: 0.13, tsize: 0.14, motif: 'ornaments', mbox: [0.08, 0.28, 0.92, 0.94] }, { stack: 1 }),
    P('can', 0.9, 5.4, 0.9, '#f8fafc', { bg: '#f8fafc', motif: 'candycane', mc1: '#dc2626', mbox: [0, 0, 1, 1] }),
    P('can', 0.9, 5.4, 0.9, '#f8fafc', { bg: '#15803d', motif: 'snowflake', mc1: '#f8fafc', mbox: [0.2, 0.2, 0.8, 0.5] }),
    box(4.0, 5.2, 1.4, 'rgba(0,0,0,0)', { sil: 'giftbag', bg: '#16a34a', motif: 'snowflake', mc1: '#f8fafc', mbox: [0.2, 0.36, 0.8, 0.9] }),
    box(4.0, 5.2, 1.4, 'rgba(0,0,0,0)', { sil: 'giftbag', bg: '#dc2626', motif: 'star', mc1: '#facc15', mbox: [0.25, 0.4, 0.75, 0.86] }),
    P('can', 3.2, 1.8, 3.2, '#1d4ed8', { bg: '#1d4ed8', title: 'BUTTER COOKIES', tc: '#ffffff', ty: 0.5, tsize: 0.3 }, { stack: 2 }),
    box(3.8, 5.4, 3.0, 'rgba(0,0,0,0)', { sil: 'tree', bg: '#166534', motif: 'lights', mbox: [0.05, 0.1, 0.95, 0.82] }, { big: true }),
    box(3.0, 5.0, 0.8, 'rgba(0,0,0,0)', { sil: 'stocking', bg: '#dc2626', motif: 'cuff', mbox: [0, 0, 1, 1] }),
    box(4.0, 3.0, 1.8, '#0f172a', { bg: '#0f172a', title: '100 LIGHTS', tc: '#fde68a', ty: 0.16, tsize: 0.17, motif: 'lights', mbox: [0.05, 0.3, 0.95, 0.98] }, { stack: 1 }),
  ],
  Pets: [
    box(5.2, 5.4, 3.2, '#b91c1c', { ...bagLook('#b91c1c', 'DOG FOOD', '#fde047', 'paw', '#fca5a5', '#fca5a5', '#450a0a'), sil: 'bag' }, { big: true }),
    box(5.2, 5.4, 3.2, '#7c3aed', { ...bagLook('#7c3aed', 'CAT FOOD', '#ffffff', 'fish', '#fbbf24', '#fbbf24', '#2e1065'), sil: 'bag' }, { big: true }),
    P('can', 1.6, 1.1, 1.6, '#cbd5e1', { bg: '#7c3aed', title: 'TUNA', tc: '#ffffff', ty: 0.5, tsize: 0.4 }, { stack: 4 }),
    P('can', 1.6, 1.1, 1.6, '#cbd5e1', { bg: '#0ea5e9', title: 'SALMON', tc: '#ffffff', ty: 0.5, tsize: 0.4 }, { stack: 4 }),
    P('jug', 4.4, 5.0, 3.2, '#0284c7', { bg: '#0ea5e9', band: ['#f8fafc', 0.42, 0.66], title: 'CAT LITTER', tc: '#0369a1', ty: 0.54, tsize: 0.1, motif: 'paw', mc1: '#f8fafc', mbox: [0.35, 0.12, 0.65, 0.38] }, { big: true, cap: '#f8fafc' }),
    box(3.4, 4.4, 1.0, '#f59e0b', bagLook('#f59e0b', 'DOG\nTREATS', '#7c2d12', 'bone', '#fef3c7', '#fef3c7')),
    box(3.0, 4.2, 1.0, '#22c55e', { sil: 'card', bg: '#22c55e', title: 'CHEW TOY', tc: '#ffffff', ty: 0.18, tsize: 0.12, motif: 'bone', mc1: '#f8fafc', mbox: [0.12, 0.35, 0.88, 0.9] }),
  ],
  Beverages: [
    box(5.6, 2.8, 3.4, '#dc2626', { bg: '#dc2626', title: 'COLA', tc: '#ffffff', ty: 0.3, tsize: 0.3, motif: 'wave', mc1: '#ffffff', mbox: [0, 0.5, 1, 0.9], sub: '12 PK CANS', sy: 0.9 }, { stack: 2 }),
    box(5.6, 2.8, 3.4, '#16a34a', { bg: '#16a34a', title: 'LEMON LIME', tc: '#fde047', ty: 0.3, tsize: 0.27, motif: 'wave', mc1: '#facc15', mbox: [0, 0.5, 1, 0.9], sub: '12 PK CANS', sy: 0.9 }, { stack: 2 }),
    box(5.6, 2.8, 3.4, '#f97316', { bg: '#f97316', title: 'ORANGE', tc: '#ffffff', ty: 0.3, tsize: 0.3, motif: 'wave', mc1: '#fde68a', mbox: [0, 0.5, 1, 0.9], sub: '12 PK CANS', sy: 0.9 }, { stack: 2 }),
    box(5.6, 3.6, 4.0, '#bae6fd', { bg: '#e0f2fe', title: 'SPRING WATER', tc: '#0369a1', ty: 0.14, tsize: 0.13, motif: 'bottlesRow', mc1: '#7dd3fc', mc2: '#1d4ed8', mbox: [0.05, 0.28, 0.95, 0.98] }, { big: true }),
    P('bottle', 1.9, 5.4, 1.9, '#7f1d1d', { bg: '#7f1d1d', band: ['#dc2626', 0.2, 0.62], title: 'COLA', tc: '#ffffff', ty: 0.41, tsize: 0.12 }, { cap: '#dc2626' }),
    P('bottle', 1.9, 5.4, 1.9, '#14532d', { bg: '#a7f3d0', band: ['#16a34a', 0.2, 0.62], title: 'LIME', tc: '#ffffff', ty: 0.41, tsize: 0.12 }, { cap: '#16a34a' }),
    P('bottle', 1.4, 3.6, 1.4, '#2563eb', { bg: '#3b82f6', band: ['#f8fafc', 0.3, 0.6], title: 'SPORT', tc: '#1d4ed8', ty: 0.45, tsize: 0.12, motif: 'bolt', mc1: '#f97316', mbox: [0.4, 0.62, 0.6, 0.95] }, { cap: '#f97316' }),
    P('bottle', 1.4, 3.6, 1.4, '#ef4444', { bg: '#ef4444', band: ['#f8fafc', 0.3, 0.6], title: 'SPORT', tc: '#b91c1c', ty: 0.45, tsize: 0.12, motif: 'bolt', mc1: '#facc15', mbox: [0.4, 0.62, 0.6, 0.95] }, { cap: '#facc15' }),
    P('bottle', 1.4, 3.6, 1.4, '#65a30d', { bg: '#84cc16', band: ['#f8fafc', 0.3, 0.6], title: 'SPORT', tc: '#3f6212', ty: 0.45, tsize: 0.12, motif: 'bolt', mc1: '#16a34a', mbox: [0.4, 0.62, 0.6, 0.95] }, { cap: '#16a34a' }),
    box(2.8, 4.4, 1.6, '#3f2a1d', { ...bagLook('#3f2a1d', 'DARK\nROAST', '#fde68a', 'bean', '#a16207', '#a16207'), sil: 'bag' }),
  ],
  Checkout: [
    box(4.2, 2.4, 2.2, '#b91c1c', { bg: '#dc2626', title: 'CHOCO BAR', tc: '#ffffff', ty: 0.22, tsize: 0.2, motif: 'chocobar', mbox: [0.05, 0.4, 0.95, 0.98] }, { stack: 2 }),
    box(4.2, 2.4, 2.2, '#ea580c', { bg: '#f97316', title: 'PB CUPS', tc: '#ffffff', tstroke: '#7c2d12', ty: 0.22, tsize: 0.22, motif: 'pbcup', mbox: [0.1, 0.45, 0.9, 0.98] }, { stack: 2 }),
    box(4.2, 2.4, 2.2, '#7f1d1d', { bg: '#991b1b', title: 'WAFER BAR', tc: '#ffffff', ty: 0.22, tsize: 0.2, motif: 'chocobar', mbox: [0.05, 0.4, 0.95, 0.98] }, { stack: 2 }),
    box(3.0, 3.8, 0.9, '#a855f7', bagLook('#a855f7', 'GUMMY\nBEARS', '#ffffff', 'gummy', '#fff', '#fff', '#581c87')),
    box(3.0, 3.8, 0.9, '#7c2d12', bagLook('#7c2d12', 'BEEF\nJERKY', '#fde68a', 'jerky', '#fff', '#fff')),
    box(3.0, 3.8, 0.9, '#ca8a04', bagLook('#facc15', 'TRAIL\nMIX', '#7c2d12', 'peanut', '#b45309', '#b45309')),
    P('can', 1.8, 0.7, 1.8, '#94a3b8', { bg: '#e2e8f0', motif: 'mint', mc1: '#16a34a', mbox: [0.3, 0, 0.7, 1] }, { stack: 4 }),
    box(1.6, 2.6, 0.5, '#0ea5e9', { bg: '#0ea5e9', title: 'GUM', tc: '#ffffff', ty: 0.18, tsize: 0.2, motif: 'gum', mc1: '#e0f2fe', mbox: [0.1, 0.36, 0.9, 0.95] }, { stack: 2 }),
    box(1.6, 2.6, 0.5, '#16a34a', { bg: '#16a34a', title: 'MINT', tc: '#ffffff', ty: 0.18, tsize: 0.2, motif: 'gum', mc1: '#dcfce7', mbox: [0.1, 0.36, 0.9, 0.95] }, { stack: 2 }),
    box(2.6, 3.6, 0.8, '#facc15', bagLook('#facc15', 'MINI\nCHIPS', '#b91c1c', 'chips', '#fde68a', '#f59e0b')),
  ],
};

// ---------------------------------------------------------------------------
// Cooler door art (one 128x256 slot per door type)
// ---------------------------------------------------------------------------

export type DoorKind =
  | 'milk'
  | 'eggs'
  | 'yogurt'
  | 'cheese'
  | 'pizza'
  | 'meals'
  | 'veggies'
  | 'icecream'
  | 'beer'
  | 'soda'
  | 'water'
  | 'sports'
  | 'juice';

export const DOOR_KINDS: DoorKind[] = [
  'milk',
  'eggs',
  'yogurt',
  'cheese',
  'pizza',
  'meals',
  'veggies',
  'icecream',
  'beer',
  'soda',
  'water',
  'sports',
  'juice',
];

const FROZEN_DOORS: ReadonlySet<DoorKind> = new Set(['pizza', 'meals', 'veggies', 'icecream']);

function drawDoorShelfItems(g: Ctx, kind: DoorKind, x0: number, by: number, row: number): void {
  // `by` = shelf surface y; items stand on it, up to ~36 px tall
  const pick = <T,>(arr: T[], i: number): T => arr[(i + row * 3) % arr.length];
  switch (kind) {
    case 'milk': {
      if (row % 2 === 0) {
        for (let i = 0; i < 4; i++) {
          const x = x0 + 4 + i * 27;
          rrect(g, x, by - 32, 23, 32, 5, '#f8fafc');
          g.fillStyle = pick(['#dc2626', '#2563eb', '#7c3aed', '#ec4899'], i);
          g.fillRect(x + 3, by - 38, 8, 7);
          g.fillRect(x, by - 18, 23, 7);
          g.fillStyle = 'rgba(0,0,0,0.12)';
          g.fillRect(x + 15, by - 30, 5, 10);
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const x = x0 + 4 + i * 18;
          const col = pick(['#2563eb', '#dc2626', '#16a34a', '#f59e0b'], i);
          g.fillStyle = '#f8fafc';
          g.fillRect(x, by - 26, 15, 26);
          g.fillStyle = col;
          g.beginPath();
          g.moveTo(x, by - 26);
          g.lineTo(x + 7.5, by - 34);
          g.lineTo(x + 15, by - 26);
          g.fill();
          g.fillRect(x, by - 14, 15, 6);
        }
      }
      break;
    }
    case 'eggs':
      for (let i = 0; i < (row % 2 ? 3 : 4); i++) {
        if (row % 2) {
          const x = x0 + 4 + i * 36;
          rrect(g, x, by - 14, 33, 14, 3, '#facc15');
          g.fillStyle = '#1d4ed8';
          g.fillRect(x + 2, by - 10, 29, 4);
          rrect(g, x, by - 28, 33, 14, 3, '#fde047');
        } else {
          for (let s = 0; s < 3; s++) {
            const x = x0 + 4 + i * 27;
            const y = by - 10 - s * 10;
            rrect(g, x, y, 24, 9, 3, pick(['#a8a29e', '#60a5fa', '#f59e0b'], i));
            for (let k = 0; k < 3; k++) circle(g, x + 5 + k * 7, y + 2, 2.4, '#fef3c7');
            g.fillStyle = '#1e3a8a';
            g.fillRect(x + 3, y + 5, 18, 2);
          }
        }
      }
      break;
    case 'yogurt':
      for (let i = 0; i < 7; i++) {
        const x = x0 + 3 + i * 15.5;
        const lid = pick(['#ec4899', '#a855f7', '#22c55e', '#f59e0b', '#38bdf8', '#ef4444'], i);
        for (let s = 0; s < 2; s++) {
          const y = by - 16 - s * 16;
          g.fillStyle = '#f8fafc';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 13, y);
          g.lineTo(x + 11, y + 15);
          g.lineTo(x + 2, y + 15);
          g.fill();
          g.fillStyle = lid;
          g.fillRect(x - 1, y - 2, 15, 3);
          g.fillRect(x + 3, y + 6, 7, 5);
        }
      }
      break;
    case 'cheese':
      for (let i = 0; i < 5; i++) {
        const x = x0 + 4 + i * 22;
        if ((i + row) % 2) {
          rrect(g, x, by - 26, 19, 26, 4, pick(['#f97316', '#facc15'], i));
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.fillRect(x + 2, by - 18, 15, 6);
        } else {
          for (let s = 0; s < 3; s++) {
            rrect(g, x, by - 8 - s * 8, 19, 7, 1, pick(['#fbbf24', '#fde68a', '#f59e0b'], i + s));
          }
        }
      }
      break;
    case 'pizza':
      for (let s = 0; s < 4; s++) {
        const y = by - 8 - s * 8;
        for (let i = 0; i < 2; i++) {
          const x = x0 + 4 + i * 55;
          rrect(g, x, y, 52, 7, 1, pick(['#dc2626', '#111827', '#1d4ed8', '#b91c1c'], i + s));
          circle(g, x + 12, y + 3.5, 3, '#f59e0b');
          g.fillStyle = '#f8fafc';
          g.fillRect(x + 20, y + 2, 26, 3);
        }
      }
      break;
    case 'meals':
      for (let i = 0; i < 4; i++) {
        const x = x0 + 4 + i * 27;
        for (let s = 0; s < 2; s++) {
          const y = by - 16 - s * 16;
          rrect(g, x, y, 24, 15, 2, pick(['#16a34a', '#dc2626', '#f97316', '#1d4ed8', '#7c3aed'], i + s));
          circle(g, x + 12, y + 9, 5, '#f8fafc');
          circle(g, x + 12, y + 9, 3, '#d97706');
        }
      }
      break;
    case 'veggies':
      for (let i = 0; i < 4; i++) {
        const x = x0 + 4 + i * 27;
        const col = pick(['#16a34a', '#dc2626', '#facc15', '#15803d'], i);
        rrect(g, x, by - 30, 24, 30, 6, col);
        for (let k = 0; k < 4; k++) circle(g, x + 6 + (k % 2) * 11, by - 10 - Math.floor(k / 2) * 8, 3, col === '#dc2626' ? '#facc15' : '#86efac');
        g.fillStyle = '#f8fafc';
        g.fillRect(x + 3, by - 26, 18, 4);
      }
      break;
    case 'icecream':
      for (let i = 0; i < 4; i++) {
        const x = x0 + 4 + i * 27;
        const col = pick(['#f9a8d4', '#7c2d12', '#fef3c7', '#86efac', '#c4b5fd', '#fca5a5'], i);
        if ((i + row) % 3 === 0) {
          rrect(g, x, by - 22, 24, 22, 3, col);
          g.fillStyle = '#f8fafc';
          g.fillRect(x, by - 24, 24, 4);
        } else {
          for (let s = 0; s < 2; s++) {
            const y = by - 15 - s * 15;
            rrect(g, x + 2, y, 20, 14, 3, col);
            g.fillStyle = '#1e3a8a';
            g.fillRect(x + 2, y, 20, 3);
          }
        }
      }
      break;
    case 'beer':
      if (row % 2) {
        for (let i = 0; i < 2; i++) {
          const x = x0 + 4 + i * 55;
          for (let s = 0; s < 2; s++) {
            const y = by - 16 - s * 16;
            rrect(g, x, y, 52, 15, 2, pick(['#1d4ed8', '#f8fafc', '#b91c1c', '#facc15', '#166534'], i + s));
            g.fillStyle = 'rgba(0,0,0,0.25)';
            g.fillRect(x + 4, y + 5, 44, 4);
          }
        }
      } else {
        for (let i = 0; i < 9; i++) {
          const x = x0 + 4 + i * 12;
          rrect(g, x, by - 24, 9, 24, 3, '#78350f');
          g.fillStyle = '#78350f';
          g.fillRect(x + 3, by - 34, 3, 11);
          g.fillStyle = pick(['#facc15', '#f8fafc', '#dc2626'], i);
          g.fillRect(x, by - 16, 9, 7);
        }
      }
      break;
    case 'soda':
      for (let i = 0; i < 6; i++) {
        const x = x0 + 4 + i * 18;
        const col = pick(['#dc2626', '#16a34a', '#f97316', '#7c3aed', '#1e3a8a'], i);
        if (row % 2) {
          rrect(g, x + 2, by - 18, 12, 18, 3, col);
          g.fillStyle = '#cbd5e1';
          g.fillRect(x + 3, by - 20, 10, 2);
        } else {
          rrect(g, x + 1, by - 34, 14, 34, 5, row % 4 === 0 ? '#3f1d0b' : 'rgba(187,247,208,0.9)');
          g.fillStyle = col;
          g.fillRect(x + 1, by - 22, 14, 9);
          g.fillRect(x + 5, by - 38, 6, 5);
        }
      }
      break;
    case 'water':
      for (let i = 0; i < 7; i++) {
        const x = x0 + 4 + i * 15.5;
        rrect(g, x, by - 30, 12, 30, 4, 'rgba(186,230,253,0.95)');
        g.fillStyle = '#1d4ed8';
        g.fillRect(x + 3, by - 34, 6, 5);
        g.fillStyle = '#f8fafc';
        g.fillRect(x, by - 18, 12, 6);
      }
      break;
    case 'sports':
      for (let i = 0; i < 7; i++) {
        const x = x0 + 4 + i * 15.5;
        const col = pick(['#3b82f6', '#ef4444', '#84cc16', '#f97316', '#a855f7', '#06b6d4', '#facc15'], i);
        rrect(g, x, by - 28, 12, 28, 3, col);
        g.fillStyle = (row + i) % 2 ? '#f97316' : '#f8fafc';
        g.fillRect(x + 2, by - 33, 8, 5);
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillRect(x, by - 18, 12, 6);
      }
      break;
    case 'juice':
      for (let i = 0; i < 5; i++) {
        const x = x0 + 4 + i * 22;
        const col = pick(['#f97316', '#7c3aed', '#facc15', '#dc2626', '#84cc16'], i);
        rrect(g, x, by - 32, 18, 32, 4, col);
        g.fillStyle = '#f8fafc';
        g.fillRect(x + 5, by - 36, 8, 5);
        g.fillRect(x, by - 20, 18, 9);
        circle(g, x + 9, by - 15.5, 3, col);
      }
      break;
  }
}

/** Draws one backlit glass cooler/freezer door with stocked shelves into a 128x256 slot. */
export function drawCoolerDoor(g: Ctx, kind: DoorKind, ox: number): void {
  const W = 128;
  const H = 256;
  const frozen = FROZEN_DOORS.has(kind);
  const bg = g.createLinearGradient(ox, 0, ox, H);
  bg.addColorStop(0, frozen ? '#e0f2fe' : '#f8fafc');
  bg.addColorStop(1, frozen ? '#bfdbfe' : '#e2e8f0');
  g.fillStyle = bg;
  g.fillRect(ox, 0, W, H);
  // back wall of cooler
  g.fillStyle = frozen ? 'rgba(30,64,175,0.10)' : 'rgba(15,23,42,0.06)';
  g.fillRect(ox + 10, 14, W - 20, H - 30);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const sy = 52 + r * 44;
    drawDoorShelfItems(g, kind, ox + 8, sy, r);
    // wire shelf + price strip
    g.fillStyle = '#94a3b8';
    g.fillRect(ox + 8, sy, W - 16, 3);
    g.fillStyle = '#f8fafc';
    g.fillRect(ox + 8, sy + 3, W - 16, 4);
    g.fillStyle = '#facc15';
    for (let t = 0; t < 4; t++) g.fillRect(ox + 14 + t * 28, sy + 3, 10, 4);
  }
  // Frost / glass sheen
  if (frozen) {
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(ox, 0, W, H);
  }
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  g.moveTo(ox + 24, 8);
  g.lineTo(ox + 52, 8);
  g.lineTo(ox + 14, 248);
  g.lineTo(ox + 8, 248);
  g.lineTo(ox + 8, 110);
  g.closePath();
  g.fill();
  // LED strip at top inside the case
  g.fillStyle = '#ffffff';
  g.fillRect(ox + 8, 8, W - 16, 4);
  // Black door frame + chrome handle
  g.strokeStyle = '#18181b';
  g.lineWidth = 9;
  g.strokeRect(ox + 4.5, 4.5, W - 9, H - 9);
  g.fillStyle = '#d4d4d8';
  rrect(g, ox + W - 20, 70, 7, 110, 3, '#e4e4e7');
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(ox + W - 15, 72, 2, 106);
}

/** Red section header that hangs above a run of cooler doors. */
export function drawSectionSign(g: Ctx, text: string, W: number, H: number): void {
  rrect(g, 0, 0, W, H, 10, '#cc0000');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(6, 6, W - 12, H - 12, 8);
  g.stroke();
  bullseyeLogo(g, H * 0.62, H / 2, H * 0.3, '#ffffff', '#cc0000');
  label(g, text, W / 2 + H * 0.3, H / 2 + 2, W - H * 1.6, H * 0.52, '#ffffff');
}
