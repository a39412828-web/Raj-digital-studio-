import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, Printer, FileDown } from 'lucide-react';
import { PAPER_SIZES, PaperSizeId, PrintSheetItem } from '../types/studio';
import {
  calculateSheetPlacements,
  exportPrintSheetFile,
  getEffectivePaperMm,
  PrintSheetConfig,
  renderPrintSheetCanvas,
} from '../utils/printEngine';

interface PrintSheetModalProps {
  open: boolean;
  title: string;
  initialPaper?: PaperSizeId;
  items: PrintSheetItem[];
  onClose: () => void;
  onChangeItems?: (next: PrintSheetItem[]) => void;
}

export const PrintSheetModal: React.FC<PrintSheetModalProps> = ({
  open,
  title,
  initialPaper = '4x6',
  items,
  onClose,
  onChangeItems,
}) => {
  const [cfg, setCfg] = useState<PrintSheetConfig>({
    paperId: initialPaper,
    customWidthMm: 101.6,
    customHeightMm: 152.4,
    orientation: 'portrait',
    marginMm: 4,
    gapMm: 3,
    cutGuides: true,
    borderEnabled: true,
    borderColor: '#1f2937',
    dpi: 300,
  });
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setCfg((prev) => ({ ...prev, paperId: initialPaper }));
  }, [initialPaper, open]);

  const layoutInfo = useMemo(() => calculateSheetPlacements(items, cfg), [items, cfg]);

  useEffect(() => {
    if (!open || !previewRef.current) return;
    let cancelled = false;
    renderPrintSheetCanvas(items, cfg, 96).then(({ canvas }) => {
      if (cancelled || !previewRef.current) return;
      const target = previewRef.current;
      target.width = canvas.width;
      target.height = canvas.height;
      const ctx = target.getContext('2d');
      ctx?.drawImage(canvas, 0, 0);
      canvas.width = 0;
      canvas.height = 0;
    });
    return () => {
      cancelled = true;
    };
  }, [open, items, cfg]);

  if (!open) return null;

  const { widthMm: effW, heightMm: effH } = getEffectivePaperMm(cfg);

  const handleExport = async (format: 'jpg' | 'png' | 'pdf') => {
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await exportPrintSheetFile(
        items,
        cfg,
        format,
        `raj_studio_${cfg.paperId}_${cfg.dpi}dpi`
      );
      setStatusMsg(
        `Saved ${res.placedCount} photos on ${cfg.paperId.toUpperCase()} (${format.toUpperCase()})${
          res.overflow > 0 ? ` · ${res.overflow} overflowed sheet` : ''
        }`
      );
    } catch {
      setStatusMsg('Could not export print sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowserPrint = () => {
    if (!previewRef.current) return;
    const dataUrl = previewRef.current.toDataURL('image/png');
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) {
      setStatusMsg('Allow pop-ups or export PDF to print.');
      return;
    }
    win.document.write(
      `<html><head><title>${title}</title><style>@page{size:${effW}mm ${effH}mm;margin:0}body{margin:0;display:flex;justify-content:center;align-items:center}img{width:${effW}mm;height:${effH}mm;object-fit:contain}</style></head><body><img src="${dataUrl}" onload="window.print()" /></body></html>`
    );
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-5xl max-h-[92vh] rounded border border-[#42424d] bg-[#1e1e22] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#26262c] border-b border-[#3a3a42]">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-100">{title}</h2>
            <p className="text-[11px] font-mono tabular-nums text-zinc-400">
              {effW.toFixed(1)} × {effH.toFixed(1)} mm · {layoutInfo.placements.length} placed
              {layoutInfo.overflow > 0 ? ` · ${layoutInfo.overflow} overflow` : ''} · {cfg.dpi} DPI
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#3a3a42]"
            aria-label="Close print designer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Controls */}
          <div className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-[#33333b] p-4 overflow-y-auto studio-scroll space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-amber-400">Paper Size</label>
              <div className="grid grid-cols-3 gap-1">
                {(['4x6', '5x7', '6x8', '8x10', 'a4', 'custom'] as PaperSizeId[]).map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setCfg((p) => ({ ...p, paperId: pid }))}
                    className={`py-1.5 rounded border text-[11px] font-mono ${
                      cfg.paperId === pid
                        ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                        : 'bg-[#2c2c32] border-[#3f3f48] text-zinc-200 hover:bg-[#383842]'
                    }`}
                  >
                    {PAPER_SIZES[pid].id.toUpperCase()}
                  </button>
                ))}
              </div>
              {cfg.paperId === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <NumField
                    label="Width (mm)"
                    value={cfg.customWidthMm}
                    onChange={(v) => setCfg((p) => ({ ...p, customWidthMm: v }))}
                  />
                  <NumField
                    label="Height (mm)"
                    value={cfg.customHeightMm}
                    onChange={(v) => setCfg((p) => ({ ...p, customHeightMm: v }))}
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-amber-400">Orientation</label>
              <div className="grid grid-cols-2 gap-1">
                {(['portrait', 'landscape'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setCfg((p) => ({ ...p, orientation: o }))}
                    className={`py-1.5 rounded border text-[11px] capitalize ${
                      cfg.orientation === o
                        ? 'bg-amber-500/20 border-amber-500 text-amber-200 font-semibold'
                        : 'bg-[#2c2c32] border-[#3f3f48] text-zinc-300'
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumField
                label="Margin (mm)"
                value={cfg.marginMm}
                onChange={(v) => setCfg((p) => ({ ...p, marginMm: Math.max(0, v) }))}
              />
              <NumField
                label="Spacing (mm)"
                value={cfg.gapMm}
                onChange={(v) => setCfg((p) => ({ ...p, gapMm: Math.max(0, v) }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumField
                label="Output DPI"
                value={cfg.dpi}
                onChange={(v) => setCfg((p) => ({ ...p, dpi: Math.max(150, Math.min(300, v)) }))}
              />
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400">Border Color</label>
                <input
                  type="color"
                  value={cfg.borderColor}
                  onChange={(e) => setCfg((p) => ({ ...p, borderColor: e.target.value }))}
                  className="w-full h-8 rounded bg-[#2c2c32] border border-[#3f3f48] p-0.5"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 text-[12px]">
              <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.cutGuides}
                  onChange={(e) => setCfg((p) => ({ ...p, cutGuides: e.target.checked }))}
                  className="accent-amber-500"
                />
                Show cutting guides
              </label>
              <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.borderEnabled}
                  onChange={(e) => setCfg((p) => ({ ...p, borderEnabled: e.target.checked }))}
                  className="accent-amber-500"
                />
                Draw thin border around photos
              </label>
            </div>

            {onChangeItems && items.length > 0 && (
              <div className="space-y-2 border-t border-[#33333b] pt-3">
                <label className="text-[11px] font-semibold text-amber-400">Photo Size (mm) & Copies</label>
                {items.map((it, idx) => (
                  <div key={idx} className="rounded bg-[#26262c] border border-[#35353f] p-2 space-y-1.5 text-[11px]">
                    <div className="text-zinc-200 font-medium truncate">
                      {it.label || `Photo ${idx + 1}`}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <label className="space-y-0.5 text-[10px] text-zinc-400">
                        W (mm)
                        <input
                          type="number"
                          min={10}
                          max={200}
                          step={0.5}
                          value={it.widthMm}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, widthMm: Math.max(10, Number(e.target.value) || 35) };
                            onChangeItems(next);
                          }}
                          className="w-full rounded bg-[#1b1b1f] border border-[#3f3f48] px-1.5 py-1 text-right font-mono tabular-nums text-zinc-100"
                        />
                      </label>
                      <label className="space-y-0.5 text-[10px] text-zinc-400">
                        H (mm)
                        <input
                          type="number"
                          min={10}
                          max={250}
                          step={0.5}
                          value={it.heightMm}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, heightMm: Math.max(10, Number(e.target.value) || 45) };
                            onChangeItems(next);
                          }}
                          className="w-full rounded bg-[#1b1b1f] border border-[#3f3f48] px-1.5 py-1 text-right font-mono tabular-nums text-zinc-100"
                        />
                      </label>
                      <label className="space-y-0.5 text-[10px] text-zinc-400">
                        Copies
                        <input
                          type="number"
                          min={0}
                          max={80}
                          value={it.copies}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, copies: Math.max(0, Number(e.target.value) || 0) };
                            onChangeItems(next);
                          }}
                          className="w-full rounded bg-[#1b1b1f] border border-[#3f3f48] px-1.5 py-1 text-right font-mono tabular-nums text-zinc-100"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Preview area */}
          <div className="flex-1 bg-[#141416] p-6 flex items-center justify-center overflow-auto">
            <canvas
              ref={previewRef}
              className="max-h-[65vh] max-w-full shadow-2xl border border-zinc-700 bg-white"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 bg-[#26262c] border-t border-[#3a3a42] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[12px] text-amber-300 min-h-[18px]">{statusMsg}</div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('jpg')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#36363f] hover:bg-[#454550] text-zinc-100 text-[12px] font-medium whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Save JPG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('png')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#36363f] hover:bg-[#454550] text-zinc-100 text-[12px] font-medium whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Save PNG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('pdf')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" /> Export PDF
            </button>
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#36363f] hover:bg-[#454550] text-zinc-100 text-[12px] font-medium whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const NumField: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <div className="space-y-1">
    <label className="text-[11px] text-zinc-400">{label}</label>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className="w-full rounded bg-[#2c2c32] border border-[#3f3f48] px-2 py-1 text-[12px] font-mono tabular-nums text-zinc-100 focus:border-amber-500 focus:outline-none"
    />
  </div>
);
