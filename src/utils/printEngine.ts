import { jsPDF } from 'jspdf';
import { PAPER_SIZES, PaperSizeId, PrintSheetItem } from '../types/studio';
import { loadImage, triggerDownload } from './imageEngine';

export interface PrintSheetConfig {
  paperId: PaperSizeId;
  customWidthMm: number;
  customHeightMm: number;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  gapMm: number;
  cutGuides: boolean;
  borderEnabled: boolean;
  borderColor: string;
  dpi: number;
}

export interface SheetPlacement {
  dataUrl: string;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  label?: string;
}

export function getEffectivePaperMm(cfg: PrintSheetConfig): { widthMm: number; heightMm: number } {
  const base =
    cfg.paperId === 'custom'
      ? { widthMm: Math.max(40, cfg.customWidthMm), heightMm: Math.max(40, cfg.customHeightMm) }
      : PAPER_SIZES[cfg.paperId];
  const minDim = Math.min(base.widthMm, base.heightMm);
  const maxDim = Math.max(base.widthMm, base.heightMm);
  return cfg.orientation === 'landscape'
    ? { widthMm: maxDim, heightMm: minDim }
    : { widthMm: minDim, heightMm: maxDim };
}

export function calculateSheetPlacements(
  items: PrintSheetItem[],
  cfg: PrintSheetConfig
): { placements: SheetPlacement[]; overflow: number; paperW: number; paperH: number } {
  const { widthMm: paperW, heightMm: paperH } = getEffectivePaperMm(cfg);
  const placements: SheetPlacement[] = [];

  let cursorX = cfg.marginMm;
  let cursorY = cfg.marginMm;
  let rowMaxH = 0;
  let overflow = 0;

  for (const item of items) {
    const copies = Math.max(0, Math.round(item.copies));
    for (let c = 0; c < copies; c++) {
      if (cursorX + item.widthMm > paperW - cfg.marginMm + 0.1) {
        cursorX = cfg.marginMm;
        cursorY += rowMaxH + cfg.gapMm;
        rowMaxH = 0;
      }
      if (cursorY + item.heightMm > paperH - cfg.marginMm + 0.1) {
        overflow++;
        continue;
      }
      placements.push({
        dataUrl: item.dataUrl,
        xMm: cursorX,
        yMm: cursorY,
        wMm: item.widthMm,
        hMm: item.heightMm,
        label: item.label,
      });
      cursorX += item.widthMm + cfg.gapMm;
      if (item.heightMm > rowMaxH) rowMaxH = item.heightMm;
    }
  }

  return { placements, overflow, paperW, paperH };
}

export async function renderPrintSheetCanvas(
  items: PrintSheetItem[],
  cfg: PrintSheetConfig,
  renderDpi = 150
): Promise<{ canvas: HTMLCanvasElement; overflow: number; placedCount: number }> {
  const { placements, overflow, paperW, paperH } = calculateSheetPlacements(items, cfg);
  const mmToPx = renderDpi / 25.4;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(100, Math.round(paperW * mmToPx));
  canvas.height = Math.max(100, Math.round(paperH * mmToPx));
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, overflow, placedCount: 0 };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const p of placements) {
    const x = p.xMm * mmToPx;
    const y = p.yMm * mmToPx;
    const w = p.wMm * mmToPx;
    const h = p.hMm * mmToPx;

    try {
      const img = await loadImage(p.dataUrl);
      ctx.drawImage(img, x, y, w, h);
    } catch {
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(x, y, w, h);
    }

    if (cfg.borderEnabled) {
      ctx.strokeStyle = cfg.borderColor;
      ctx.lineWidth = Math.max(1, mmToPx * 0.28);
      ctx.strokeRect(x, y, w, h);
    }

    if (cfg.cutGuides) {
      const tick = mmToPx * 2.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(1, mmToPx * 0.16);
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x - tick, y);
      ctx.lineTo(x - tick * 0.25, y);
      ctx.moveTo(x, y - tick);
      ctx.lineTo(x, y - tick * 0.25);
      // Top-right
      ctx.moveTo(x + w + tick * 0.25, y);
      ctx.lineTo(x + w + tick, y);
      ctx.moveTo(x + w, y - tick);
      ctx.lineTo(x + w, y - tick * 0.25);
      // Bottom-left
      ctx.moveTo(x - tick, y + h);
      ctx.lineTo(x - tick * 0.25, y + h);
      ctx.moveTo(x, y + h + tick * 0.25);
      ctx.lineTo(x, y + h + tick);
      // Bottom-right
      ctx.moveTo(x + w + tick * 0.25, y + h);
      ctx.lineTo(x + w + tick, y + h);
      ctx.moveTo(x + w, y + h + tick * 0.25);
      ctx.lineTo(x + w, y + h + tick);
      ctx.stroke();
    }
  }

  return { canvas, overflow, placedCount: placements.length };
}

export async function exportPrintSheetFile(
  items: PrintSheetItem[],
  cfg: PrintSheetConfig,
  format: 'jpg' | 'png' | 'pdf',
  filenameBase: string
): Promise<{ placedCount: number; overflow: number }> {
  // Use 300 DPI for real print-ready exports (cap huge A4 canvas modestly for low-RAM safety)
  const { widthMm, heightMm } = getEffectivePaperMm(cfg);
  const safeDpi = widthMm * heightMm > 40000 ? 220 : Math.min(300, Math.max(150, cfg.dpi));
  const { canvas, overflow, placedCount } = await renderPrintSheetCanvas(items, cfg, safeDpi);

  if (format === 'jpg') {
    triggerDownload(canvas.toDataURL('image/jpeg', 0.94), `${filenameBase}.jpg`);
  } else if (format === 'png') {
    triggerDownload(canvas.toDataURL('image/png'), `${filenameBase}.png`);
  } else {
    const orientation = widthMm >= heightMm ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: [widthMm, heightMm],
      compress: true,
    });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, widthMm, heightMm);
    pdf.save(`${filenameBase}.pdf`);
  }

  // Release canvas memory promptly (Win7 2 GB RAM hygiene)
  canvas.width = 0;
  canvas.height = 0;

  return { placedCount, overflow };
}

export function exportSingleCanvasToPdf(
  canvas: HTMLCanvasElement,
  widthMm: number,
  heightMm: number,
  filename: string
) {
  const orientation = widthMm >= heightMm ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, widthMm, heightMm);
  pdf.save(filename);
}
