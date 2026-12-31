export interface SuitTemplateInfo {
  id: string;
  label: string;
  category: 'suit' | 'shirt' | 'women';
  coatColor: string;
  shirtColor: string;
  tieColor: string | null;
  lapelColor: string;
}

export const SUIT_TEMPLATES: SuitTemplateInfo[] = [
  {
    id: 'none',
    label: 'Original',
    category: 'suit',
    coatColor: 'transparent',
    shirtColor: 'transparent',
    tieColor: null,
    lapelColor: 'transparent',
  },
  {
    id: 'black_suit_red_tie',
    label: 'Black Coat + Tie',
    category: 'suit',
    coatColor: '#1a1d24',
    shirtColor: '#f5f6f8',
    tieColor: '#7f1d1d',
    lapelColor: '#111318',
  },
  {
    id: 'navy_suit_blue_tie',
    label: 'Navy Coat + Tie',
    category: 'suit',
    coatColor: '#1b2a4a',
    shirtColor: '#f3f6fb',
    tieColor: '#1e3a8a',
    lapelColor: '#13203a',
  },
  {
    id: 'grey_suit_charcoal_tie',
    label: 'Grey Coat + Tie',
    category: 'suit',
    coatColor: '#4b5563',
    shirtColor: '#f8fafc',
    tieColor: '#1f2937',
    lapelColor: '#374151',
  },
  {
    id: 'black_suit_no_tie',
    label: 'Black Coat Open',
    category: 'suit',
    coatColor: '#18181b',
    shirtColor: '#f4f4f5',
    tieColor: null,
    lapelColor: '#0f1013',
  },
  {
    id: 'white_shirt_tie',
    label: 'White Shirt + Tie',
    category: 'shirt',
    coatColor: '#f4f6f9',
    shirtColor: '#ffffff',
    tieColor: '#1e293b',
    lapelColor: '#e2e8f0',
  },
  {
    id: 'blue_shirt',
    label: 'Formal Blue Shirt',
    category: 'shirt',
    coatColor: '#93c5fd',
    shirtColor: '#bfdbfe',
    tieColor: null,
    lapelColor: '#60a5fa',
  },
  {
    id: 'women_navy_blazer',
    label: 'Ladies Navy Blazer',
    category: 'women',
    coatColor: '#1e293b',
    shirtColor: '#f8fafc',
    tieColor: null,
    lapelColor: '#0f172a',
  },
];

const templateCache = new Map<string, HTMLCanvasElement>();

function shade(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `rgb(${r},${g},${b})`;
}

export function renderSuitTemplateCanvas(templateId: string): HTMLCanvasElement | null {
  if (templateId === 'none') return null;
  const cached = templateCache.get(templateId);
  if (cached) return cached;

  const info = SUIT_TEMPLATES.find((t) => t.id === templateId);
  if (!info) return null;

  const w = 600;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const isShirtOnly = info.category === 'shirt';
  const isWomen = info.category === 'women';

  if (isShirtOnly) {
    // Shirt torso
    const grad = ctx.createLinearGradient(0, 80, 0, h);
    grad.addColorStop(0, info.shirtColor);
    grad.addColorStop(1, shade(info.coatColor, -12));

    ctx.beginPath();
    ctx.moveTo(cx - 86, 62);
    ctx.quadraticCurveTo(cx - 175, 88, cx - 255, 138);
    ctx.quadraticCurveTo(cx - 285, 170, cx - 295, h);
    ctx.lineTo(cx + 295, h);
    ctx.quadraticCurveTo(cx + 285, 170, cx + 255, 138);
    ctx.quadraticCurveTo(cx + 175, 88, cx + 86, 62);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner neck shadow V
    ctx.beginPath();
    ctx.moveTo(cx - 72, 60);
    ctx.quadraticCurveTo(cx, 138, cx + 72, 60);
    ctx.lineTo(cx + 46, 52);
    ctx.quadraticCurveTo(cx, 92, cx - 46, 52);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fill();

    // Placket
    ctx.fillStyle = shade(info.shirtColor, -5);
    ctx.fillRect(cx - 12, 118, 24, h - 118);
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 12, 118, 24, h - 118);

    // Buttons
    for (let y = 175; y < h; y += 64) {
      ctx.beginPath();
      ctx.arc(cx, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = shade(info.shirtColor, -22);
      ctx.fill();
    }

    // Left collar leaf
    ctx.beginPath();
    ctx.moveTo(cx - 78, 54);
    ctx.lineTo(cx - 102, 118);
    ctx.lineTo(cx - 14, 152);
    ctx.lineTo(cx - 4, 110);
    ctx.closePath();
    ctx.fillStyle = info.shirtColor;
    ctx.fill();
    ctx.strokeStyle = shade(info.lapelColor, -15);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Right collar leaf
    ctx.beginPath();
    ctx.moveTo(cx + 78, 54);
    ctx.lineTo(cx + 102, 118);
    ctx.lineTo(cx + 14, 152);
    ctx.lineTo(cx + 4, 110);
    ctx.closePath();
    ctx.fillStyle = info.shirtColor;
    ctx.fill();
    ctx.stroke();

    // Optional tie
    if (info.tieColor) {
      drawTie(ctx, cx, 112, info.tieColor, h);
    }

    // Shoulder seam subtle highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 88, 66);
    ctx.quadraticCurveTo(cx - 175, 92, cx - 250, 140);
    ctx.moveTo(cx + 88, 66);
    ctx.quadraticCurveTo(cx + 175, 92, cx + 250, 140);
    ctx.stroke();
  } else {
    // Coat outer body
    const coatGrad = ctx.createLinearGradient(0, 60, 0, h);
    coatGrad.addColorStop(0, shade(info.coatColor, 8));
    coatGrad.addColorStop(0.5, info.coatColor);
    coatGrad.addColorStop(1, shade(info.coatColor, -16));

    const shoulderHalf = isWomen ? 245 : 288;
    const armCurve = isWomen ? 268 : 300;

    ctx.beginPath();
    ctx.moveTo(cx - 86, 56);
    ctx.quadraticCurveTo(cx - (shoulderHalf * 0.65), 82, cx - shoulderHalf, 134);
    ctx.quadraticCurveTo(cx - armCurve, 190, cx - armCurve, h);
    ctx.lineTo(cx + armCurve, h);
    ctx.quadraticCurveTo(cx + armCurve, 190, cx + shoulderHalf, 134);
    ctx.quadraticCurveTo(cx + (shoulderHalf * 0.65), 82, cx + 86, 56);
    ctx.closePath();
    ctx.fillStyle = coatGrad;
    ctx.fill();

    // Subtle arm fold shadows
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - shoulderHalf * 0.72, 200);
    ctx.quadraticCurveTo(cx - shoulderHalf * 0.69, 310, cx - shoulderHalf * 0.68, h);
    ctx.moveTo(cx + shoulderHalf * 0.72, 200);
    ctx.quadraticCurveTo(cx + shoulderHalf * 0.69, 310, cx + shoulderHalf * 0.68, h);
    ctx.stroke();

    // White shirt V opening
    const vBottom = isWomen ? 310 : 340;
    ctx.beginPath();
    ctx.moveTo(cx - 84, 54);
    ctx.lineTo(cx, vBottom);
    ctx.lineTo(cx + 84, 54);
    ctx.closePath();
    const shirtGrad = ctx.createLinearGradient(0, 54, 0, vBottom);
    shirtGrad.addColorStop(0, info.shirtColor);
    shirtGrad.addColorStop(1, shade(info.shirtColor, -12));
    ctx.fillStyle = shirtGrad;
    ctx.fill();

    // Shirt collar inside coat
    if (!isWomen) {
      ctx.beginPath();
      ctx.moveTo(cx - 72, 50);
      ctx.lineTo(cx - 88, 108);
      ctx.lineTo(cx - 12, 138);
      ctx.lineTo(cx, 104);
      ctx.closePath();
      ctx.fillStyle = info.shirtColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + 72, 50);
      ctx.lineTo(cx + 88, 108);
      ctx.lineTo(cx + 12, 138);
      ctx.lineTo(cx, 104);
      ctx.closePath();
      ctx.fillStyle = info.shirtColor;
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 64, 54);
      ctx.quadraticCurveTo(cx, 175, cx + 64, 54);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fill();
    }

    // Tie if present
    if (info.tieColor) {
      drawTie(ctx, cx, 106, info.tieColor, vBottom + 10);
    } else if (!isWomen) {
      // Open shirt subtle buttons
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(cx, 195, 4, 0, Math.PI * 2);
      ctx.arc(cx, 255, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left lapel
    ctx.beginPath();
    ctx.moveTo(cx - 86, 56);
    ctx.lineTo(cx - 134, 152);
    ctx.lineTo(cx - 102, 172);
    ctx.lineTo(cx - 120, 206);
    ctx.lineTo(cx - 10, vBottom + 24);
    ctx.lineTo(cx, vBottom);
    ctx.closePath();
    ctx.fillStyle = info.lapelColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Right lapel
    ctx.beginPath();
    ctx.moveTo(cx + 86, 56);
    ctx.lineTo(cx + 134, 152);
    ctx.lineTo(cx + 102, 172);
    ctx.lineTo(cx + 120, 206);
    ctx.lineTo(cx + 10, vBottom + 24);
    ctx.lineTo(cx, vBottom);
    ctx.closePath();
    ctx.fillStyle = info.lapelColor;
    ctx.fill();
    ctx.stroke();

    // Subtle coat button
    if (vBottom + 38 < h) {
      ctx.beginPath();
      ctx.arc(cx, vBottom + 44, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#09090b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Pocket square hint on men's coats
    if (!isWomen) {
      ctx.beginPath();
      ctx.moveTo(cx + 110, 286);
      ctx.lineTo(cx + 188, 286);
      ctx.lineTo(cx + 188, 294);
      ctx.lineTo(cx + 110, 294);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx + 122, 286);
      ctx.lineTo(cx + 138, 268);
      ctx.lineTo(cx + 158, 286);
      ctx.closePath();
      ctx.fillStyle = info.shirtColor;
      ctx.fill();
    }

    // Top shoulder rim highlight for realism
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 88, 59);
    ctx.quadraticCurveTo(cx - (shoulderHalf * 0.65), 85, cx - shoulderHalf, 136);
    ctx.moveTo(cx + 88, 59);
    ctx.quadraticCurveTo(cx + (shoulderHalf * 0.65), 85, cx + shoulderHalf, 136);
    ctx.stroke();
  }

  templateCache.set(templateId, canvas);
  return canvas;
}

function drawTie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  color: string,
  bottomY: number
) {
  const grad = ctx.createLinearGradient(cx - 32, topY, cx + 32, topY + 60);
  grad.addColorStop(0, shade(color, 18));
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, shade(color, -24));

  // Blade
  ctx.beginPath();
  ctx.moveTo(cx - 14, topY + 34);
  ctx.lineTo(cx - 30, Math.min(bottomY - 26, topY + 210));
  ctx.lineTo(cx, bottomY);
  ctx.lineTo(cx + 30, Math.min(bottomY - 26, topY + 210));
  ctx.lineTo(cx + 14, topY + 34);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Knot
  ctx.beginPath();
  ctx.moveTo(cx - 24, topY);
  ctx.lineTo(cx + 24, topY);
  ctx.lineTo(cx + 15, topY + 38);
  ctx.lineTo(cx - 15, topY + 38);
  ctx.closePath();
  ctx.fillStyle = shade(color, -10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Subtle diagonal sheen stripes
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 14, topY + 34);
  ctx.lineTo(cx - 30, Math.min(bottomY - 26, topY + 210));
  ctx.lineTo(cx, bottomY);
  ctx.lineTo(cx + 30, Math.min(bottomY - 26, topY + 210));
  ctx.lineTo(cx + 14, topY + 34);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 6;
  for (let i = -120; i < 260; i += 24) {
    ctx.beginPath();
    ctx.moveTo(cx - 50, topY + i);
    ctx.lineTo(cx + 50, topY + i + 60);
    ctx.stroke();
  }
  ctx.restore();
}

export function getSuitThumbnailDataUrl(templateId: string): string {
  const c = renderSuitTemplateCanvas(templateId);
  if (!c) return '';
  return c.toDataURL('image/png');
}
