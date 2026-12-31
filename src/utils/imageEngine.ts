import { PassportEditorState, PHOTO_SIZES } from '../types/studio';
import { renderSuitTemplateCanvas } from './suitTemplates';
import { saveDesktopFile } from './desktopBridge';

export const imageCache = new Map<string, HTMLImageElement>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  if (!src) return Promise.reject(new Error('Empty image source'));
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Sample background RGB from top/left/right outer edges of the source image
 * to make studio backdrop flood-fill resilient to subtle vignette lighting.
 */
function sampleCornerColors(data: Uint8ClampedArray, w: number, h: number): Array<[number, number, number]> {
  const coords: Array<[number, number]> = [
    [2, 2],
    [w - 3, 2],
    [Math.floor(w * 0.15), 2],
    [Math.floor(w * 0.85), 2],
    [2, Math.floor(h * 0.2)],
    [w - 3, Math.floor(h * 0.2)],
    [2, Math.floor(h * 0.4)],
    [w - 3, Math.floor(h * 0.4)],
  ];
  const samples: Array<[number, number, number]> = [];
  for (const [x, y] of coords) {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    const i = (cy * w + cx) * 4;
    samples.push([data[i], data[i + 1], data[i + 2]]);
  }
  return samples;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

/**
 * Border-seeded flood fill background removal with soft hair-edge alpha feathering.
 * Preserves subject identity and interior highlights (like white shirts or eyes).
 */
export function computeAutoBackgroundAlpha(
  imgData: ImageData,
  tolerance: number,
  edgeFeather: number,
  hairPreserve: number
): Uint8ClampedArray {
  const { width: w, height: h, data } = imgData;
  const alpha = new Uint8ClampedArray(w * h);
  alpha.fill(255);

  const visited = new Uint8Array(w * h);
  const samples = sampleCornerColors(data, w, h);

  // Average background seed color
  let avgR = 0;
  let avgG = 0;
  let avgB = 0;
  for (const [r, g, b] of samples) {
    avgR += r;
    avgG += g;
    avgB += b;
  }
  avgR /= samples.length;
  avgG /= samples.length;
  avgB /= samples.length;

  const distThresh = Math.max(8, tolerance * 1.45);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];

    const dAvg = colorDist(r, g, b, avgR, avgG, avgB);
    let minSample = dAvg;
    for (let s = 0; s < samples.length; s++) {
      const sd = colorDist(r, g, b, samples[s][0], samples[s][1], samples[s][2]);
      if (sd < minSample) minSample = sd;
    }

    if (minSample <= distThresh) {
      visited[idx] = 1;
      alpha[idx] = 0;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
  }
  for (let y = 0; y < Math.floor(h * 0.85); y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  // Hair-edge preservation & soft edge feathering
  if (edgeFeather > 0) {
    const copy = new Uint8ClampedArray(alpha);
    const radius = Math.max(1, Math.min(3, Math.round(edgeFeather / 18)));
    const hairFactor = hairPreserve / 100;

    for (let y = radius; y < h - radius; y++) {
      for (let x = radius; x < w - radius; x++) {
        const idx = y * w + x;
        if (copy[idx] === 255) {
          let bgNeighbors = 0;
          let totalNeighbors = 0;
          for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
              if (dx === 0 && dy === 0) continue;
              totalNeighbors++;
              if (copy[(y + dy) * w + (x + dx)] === 0) bgNeighbors++;
            }
          }
          if (bgNeighbors > 0) {
            const p = idx * 4;
            const d = colorDist(data[p], data[p + 1], data[p + 2], avgR, avgG, avgB);
            const ratio = Math.min(1, d / (distThresh * (1.2 + hairFactor * 0.9)));
            const blend = 1 - bgNeighbors / totalNeighbors;
            alpha[idx] = Math.round(255 * Math.max(blend * 0.65, ratio));
          }
        }
      }
    }
  }

  return alpha;
}

/**
 * Lightweight edge-preserving skin smoothing pass using local neighborhood blend
 * applied preferentially to skin-tone pixels so hair, eyes, and clothes stay crisp.
 */
function applySkinSmoothing(data: Uint8ClampedArray, w: number, h: number, strength: number) {
  if (strength <= 0) return;
  const amount = (strength / 100) * 0.72;
  const copy = new Uint8ClampedArray(data);
  const step = 2;

  for (let y = step; y < h - step; y++) {
    for (let x = step; x < w - step; x++) {
      const i = (y * w + x) * 4;
      const r = copy[i];
      const g = copy[i + 1];
      const b = copy[i + 2];

      // Simple skin-tone mask (inclusive across warm and deep skin tones)
      const isSkin =
        r > 55 &&
        g > 32 &&
        b > 18 &&
        r > g &&
        r - Math.min(g, b) > 14 &&
        Math.abs(r - g) > 8;

      if (!isSkin) continue;

      let sr = r;
      let sg = g;
      let sb = b;
      let weightSum = 1;

      const offsets = [
        [-step, 0],
        [step, 0],
        [0, -step],
        [0, step],
        [-1, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
      ];

      for (const [ox, oy] of offsets) {
        const j = ((y + oy) * w + (x + ox)) * 4;
        const nr = copy[j];
        const ng = copy[j + 1];
        const nb = copy[j + 2];
        const diff = Math.abs(nr - r) + Math.abs(ng - g) + Math.abs(nb - b);
        if (diff < 52) {
          const wt = 1 - diff / 60;
          sr += nr * wt;
          sg += ng * wt;
          sb += nb * wt;
          weightSum += wt;
        }
      }

      data[i] = clampByte(r + (sr / weightSum - r) * amount);
      data[i + 1] = clampByte(g + (sg / weightSum - g) * amount);
      data[i + 2] = clampByte(b + (sb / weightSum - b) * amount);
    }
  }
}

function applySharpness(data: Uint8ClampedArray, w: number, h: number, strength: number) {
  if (strength <= 0) return;
  const amount = (strength / 100) * 1.1;
  const copy = new Uint8ClampedArray(data);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[i + c] * 5;
        const neighbors =
          copy[i - 4 + c] +
          copy[i + 4 + c] +
          copy[i - w * 4 + c] +
          copy[i + w * 4 + c];
        const sharp = center - neighbors;
        data[i + c] = clampByte(copy[i + c] + (sharp - copy[i + c]) * amount * 0.45);
      }
    }
  }
}

export interface RenderOptions {
  targetCanvas: HTMLCanvasElement;
  state: PassportEditorState;
  sizeOverride?: 'passport' | 'stamp' | 'b2' | 'visa_us' | 'custom';
  outputWidthPx: number;
  manualMaskCanvas?: HTMLCanvasElement | null;
  redEyePoints?: Array<{ nx: number; ny: number; r: number }>;
  showGuides?: boolean;
}

export async function renderPassportCanvas(opts: RenderOptions): Promise<void> {
  const { targetCanvas, state, outputWidthPx, manualMaskCanvas, redEyePoints, showGuides } = opts;
  const presetKey = opts.sizeOverride ?? state.preset;
  const spec =
    presetKey === 'custom'
      ? {
          widthMm: state.customWidthMm,
          heightMm: state.customHeightMm,
          aspect: state.customWidthMm / Math.max(1, state.customHeightMm),
        }
      : PHOTO_SIZES[presetKey];

  const outW = Math.round(outputWidthPx);
  const outH = Math.round(outW / spec.aspect);
  if (targetCanvas.width !== outW || targetCanvas.height !== outH) {
    targetCanvas.width = outW;
    targetCanvas.height = outH;
  }

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);

  // Fill background base color
  if (state.background.enabled && state.background.mode === 'solid') {
    ctx.fillStyle = state.background.color;
    ctx.fillRect(0, 0, outW, outH);
  } else {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, outW, outH);
  }

  if (!state.sourceDataUrl) return;
  const img = await loadImage(state.sourceDataUrl);

  // Offscreen work canvas sized efficiently for fast Win7-friendly memory use
  const workCanvas = document.createElement('canvas');
  workCanvas.width = outW;
  workCanvas.height = outH;
  const wCtx = workCanvas.getContext('2d');
  if (!wCtx) return;

  // Compute cover-fit scale
  const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const outAspect = outW / outH;
  let drawW = outW;
  let drawH = outH;
  if (imgAspect > outAspect) {
    drawH = outH;
    drawW = outH * imgAspect;
  } else {
    drawW = outW;
    drawH = outW / imgAspect;
  }

  drawW *= state.transform.zoom;
  drawH *= state.transform.zoom;

  const stripH = state.nameDate.enabled ? Math.round(outH * (state.nameDate.heightPercent / 100)) : 0;
  const centerX = outW / 2 + state.transform.offsetX * outW;
  const centerY = (outH - stripH) / 2 + state.transform.offsetY * outH;

  wCtx.save();
  wCtx.translate(centerX, centerY);
  wCtx.rotate((state.adjustments.rotation * Math.PI) / 180);
  wCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  wCtx.restore();

  // Pixel processing pass
  const imgData = wCtx.getImageData(0, 0, outW, outH);
  const data = imgData.data;

  // 1. Background alpha removal if enabled
  if (state.background.enabled && state.background.mode === 'solid') {
    const autoAlpha = computeAutoBackgroundAlpha(
      imgData,
      state.background.tolerance,
      state.background.edgeFeather,
      state.background.hairPreserve
    );
    for (let i = 0; i < outW * outH; i++) {
      data[i * 4 + 3] = autoAlpha[i];
    }
  }

  // 2. Apply manual erase/restore brush mask if present
  // Red channel = restore (>128), Blue channel = erase (>128)
  if (manualMaskCanvas && manualMaskCanvas.width > 0) {
    const mTmp = document.createElement('canvas');
    mTmp.width = outW;
    mTmp.height = outH;
    const mCtx = mTmp.getContext('2d');
    if (mCtx) {
      mCtx.drawImage(manualMaskCanvas, 0, 0, outW, outH);
      const mData = mCtx.getImageData(0, 0, outW, outH).data;
      for (let i = 0; i < outW * outH; i++) {
        const p = i * 4;
        const restoreVal = mData[p];
        const eraseVal = mData[p + 2];
        const mAlpha = mData[p + 3];
        if (mAlpha > 40) {
          if (eraseVal > 120) {
            data[p + 3] = 0;
          } else if (restoreVal > 120) {
            data[p + 3] = 255;
          }
        }
      }
    }
  }

  // 3. Tone, exposure, contrast, white balance, saturation, grayscale
  const adj = state.adjustments;
  const brightOffset = (adj.brightness + adj.exposure * 0.7) * 2.1;
  const contrastFactor = Math.pow((adj.contrast + 100) / 100, 1.55);
  const satFactor = 1 + adj.saturation / 100;
  const warmR = adj.warmth * 0.45 + adj.redBalance * 1.1;
  const warmG = adj.greenBalance * 1.1;
  const warmB = -adj.warmth * 0.45 + adj.blueBalance * 1.1;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    r = (r - 128) * contrastFactor + 128 + brightOffset + warmR;
    g = (g - 128) * contrastFactor + 128 + brightOffset + warmG;
    b = (b - 128) * contrastFactor + 128 + brightOffset + warmB;

    if (adj.grayscale) {
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      r = lum;
      g = lum;
      b = lum;
    } else if (adj.saturation !== 0) {
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }

  // 4. Skin smoothing (edge-preserving, protects identity & hair)
  if (adj.smoothSkin > 0) {
    applySkinSmoothing(data, outW, outH, adj.smoothSkin);
  }

  // 5. Sharpness
  if (adj.sharpness > 0) {
    applySharpness(data, outW, outH, adj.sharpness);
  }

  // 6. Red-eye correction spots
  if (redEyePoints && redEyePoints.length > 0) {
    for (const pt of redEyePoints) {
      const px = pt.nx * outW;
      const py = pt.ny * outH;
      const pr = pt.r * outW;
      const minX = Math.max(0, Math.floor(px - pr));
      const maxX = Math.min(outW - 1, Math.ceil(px + pr));
      const minY = Math.max(0, Math.floor(py - pr));
      const maxY = Math.min(outH - 1, Math.ceil(py + pr));
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dist = Math.hypot(x - px, y - py);
          if (dist <= pr) {
            const idx = (y * outW + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            if (r > g * 1.28 && r > b * 1.28) {
              const lum = (g + b) * 0.42;
              data[idx] = clampByte(lum);
              data[idx + 1] = clampByte(lum);
              data[idx + 2] = clampByte(lum);
            }
          }
        }
      }
    }
  }

  wCtx.putImageData(imgData, 0, 0);

  // Composite processed portrait over background
  ctx.drawImage(workCanvas, 0, 0);

  // 7. Suit & Shirt Overlay
  if (state.suit.templateId !== 'none') {
    let suitSource: HTMLCanvasElement | HTMLImageElement | null = null;
    if (state.suit.templateId === 'custom' && state.suit.customDataUrl) {
      try {
        suitSource = await loadImage(state.suit.customDataUrl);
      } catch {
        suitSource = null;
      }
    } else {
      suitSource = renderSuitTemplateCanvas(state.suit.templateId);
    }

    if (suitSource) {
      const sW = outW * 0.96 * state.suit.scale * state.suit.shoulderWidth;
      const sAspect =
        suitSource instanceof HTMLImageElement
          ? suitSource.naturalWidth / Math.max(1, suitSource.naturalHeight)
          : suitSource.width / Math.max(1, suitSource.height);
      const sH = (outW * 0.96 * state.suit.scale) / sAspect;
      const sx = outW / 2 + state.suit.x * outW;
      const sy = outH / 2 + (state.suit.y + state.suit.neckOffset) * outH;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((state.suit.rotation * Math.PI) / 180);
      ctx.drawImage(suitSource, -sW / 2, -sH / 2, sW, sH);
      ctx.restore();
    }
  }

  // 8. Name & Date Strip
  if (state.nameDate.enabled && stripH > 0) {
    ctx.fillStyle = state.nameDate.bgColor;
    ctx.fillRect(0, outH - stripH, outW, stripH);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = Math.max(1, Math.round(outW / 320));
    ctx.beginPath();
    ctx.moveTo(0, outH - stripH);
    ctx.lineTo(outW, outH - stripH);
    ctx.stroke();

    const scaledFont = Math.max(10, Math.round((state.nameDate.fontSize / 413) * outW));
    ctx.fillStyle = state.nameDate.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const hasDate = state.nameDate.date.trim().length > 0;
    const baseY = outH - stripH / 2;
    ctx.font = `700 ${scaledFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(state.nameDate.name.toUpperCase(), outW / 2, hasDate ? baseY - scaledFont * 0.52 : baseY);
    if (hasDate) {
      ctx.font = `600 ${Math.max(9, Math.round(scaledFont * 0.8))}px "JetBrains Mono", monospace`;
      ctx.fillText(state.nameDate.date, outW / 2, baseY + scaledFont * 0.62);
    }
  }

  // 9. Photo Border
  if (state.borderEnabled && state.borderPx > 0) {
    const bw = Math.max(1, Math.round((state.borderPx / 413) * outW));
    ctx.strokeStyle = state.borderColor;
    ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, outW - bw, outH - bw);
  }

  // 10. Optional alignment guides (preview only, never exported)
  if (showGuides) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
    ctx.lineWidth = 1;
    // Center line
    ctx.beginPath();
    ctx.moveTo(outW / 2, 0);
    ctx.lineTo(outW / 2, outH - stripH);
    ctx.stroke();
    // Eye level ~38%
    ctx.beginPath();
    ctx.moveTo(0, (outH - stripH) * 0.38);
    ctx.lineTo(outW, (outH - stripH) * 0.38);
    ctx.stroke();
    // Chin level ~68%
    ctx.beginPath();
    ctx.moveTo(0, (outH - stripH) * 0.68);
    ctx.lineTo(outW, (outH - stripH) * 0.68);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Compute gentle automatic studio correction values from image luminance stats.
 */
export async function analyzeAutoCorrection(src: string): Promise<{
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  sharpness: number;
}> {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return { brightness: 6, contrast: 12, saturation: 6, warmth: 2, sharpness: 16 };
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;

  let lumSum = 0;
  let rSum = 0;
  let bSum = 0;
  let minL = 255;
  let maxL = 0;
  const n = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = r * 0.299 + g * 0.587 + b * 0.114;
    lumSum += l;
    rSum += r;
    bSum += b;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
  }

  const avgL = lumSum / n;
  const brightness = Math.max(-20, Math.min(28, Math.round((142 - avgL) * 0.32)));
  const range = maxL - minL;
  const contrast = range < 185 ? Math.min(24, Math.round((195 - range) * 0.22)) : 6;
  const rbDiff = (rSum - bSum) / n;
  const warmth = Math.max(-14, Math.min(14, Math.round(-rbDiff * 0.12)));

  return {
    brightness,
    contrast,
    saturation: 6,
    warmth,
    sharpness: 18,
  };
}

/**
 * Export canvas as JPEG compressed close to the target KB using binary search.
 */
export function exportCanvasToTargetKb(
  canvas: HTMLCanvasElement,
  targetKb: number
): { dataUrl: string; sizeKb: number; quality: number } {
  let lo = 0.08;
  let hi = 0.96;
  let bestUrl = canvas.toDataURL('image/jpeg', 0.88);
  let bestKb = Math.round(((bestUrl.length - 23) * 3) / 4 / 1024);
  let bestQ = 0.88;

  if (targetKb <= 0) {
    return { dataUrl: bestUrl, sizeKb: bestKb, quality: bestQ };
  }

  for (let step = 0; step < 8; step++) {
    const mid = (lo + hi) / 2;
    const url = canvas.toDataURL('image/jpeg', mid);
    const kb = ((url.length - 23) * 3) / 4 / 1024;
    if (Math.abs(kb - targetKb) < Math.abs(bestKb - targetKb)) {
      bestUrl = url;
      bestKb = Math.round(kb * 10) / 10;
      bestQ = Math.round(mid * 100);
    }
    if (kb > targetKb) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return { dataUrl: bestUrl, sizeKb: bestKb, quality: bestQ };
}

/**
 * Encode an HTML5 canvas into an uncompressed 24-bit Windows BMP data URL.
 * Ideal for guaranteed compatibility with Adobe Photoshop 7.0 on Windows 7.
 */
export function canvasToBmpDataUrl(canvas: HTMLCanvasElement): string {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const pixelBytes = rowStride * h;
  const fileSize = 54 + pixelBytes;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER (14 bytes)
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // 24 bpp
  view.setUint32(30, 0, true); // BI_RGB uncompressed
  view.setUint32(34, pixelBytes, true);
  view.setInt32(38, 11811, true); // ~300 DPI in pixels/meter
  view.setInt32(42, 11811, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  let offset = 54;
  for (let y = h - 1; y >= 0; y--) {
    let rowOff = offset;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      view.setUint8(rowOff++, rgba[i + 2]); // B
      view.setUint8(rowOff++, rgba[i + 1]); // G
      view.setUint8(rowOff++, rgba[i]);     // R
    }
    offset += rowStride;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return 'data:image/bmp;base64,' + btoa(binary);
}

export function triggerDownload(dataUrl: string, filename: string) {
  if (typeof window !== 'undefined' && window.rajDesktop?.isElectron) {
    void saveDesktopFile(filename, dataUrl, 'base64');
    return;
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
