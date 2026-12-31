import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Download, Printer, FileDown, ShieldCheck } from 'lucide-react';
import { PaperSizeId, PrintSheetItem, PvcPrintState } from '../types/studio';
import { readFileAsDataUrl } from '../utils/imageEngine';
import {
  calculateSheetPlacements,
  exportPrintSheetFile,
  PrintSheetConfig,
  renderPrintSheetCanvas,
} from '../utils/printEngine';

interface PvcPreset {
  id: string;
  label: string;
  wMm: number;
  hMm: number;
  note: string;
}

const PVC_PRESETS: PvcPreset[] = [
  { id: 'cr80', label: 'Standard PVC (CR80)', wMm: 85.6, hMm: 54, note: 'Standard smart card / studio card print size' },
  { id: 'aadhaar_prep', label: 'Aadhaar Photo Prep', wMm: 85.6, hMm: 54, note: 'Photo-sheet sizing layout for customer-supplied scans only' },
  { id: 'voter_prep', label: 'Voter ID Photo Prep', wMm: 85.6, hMm: 54, note: 'Sizing/alignment template for existing customer scans' },
  { id: 'pan_prep', label: 'PAN Photo Prep', wMm: 85.6, hMm: 54, note: 'Standard card-format print layout for customer scans' },
  { id: 'dl_prep', label: 'Driving Licence Prep', wMm: 85.6, hMm: 54, note: 'CR80 print margin alignment for authorized copies' },
  { id: 'ayushman_prep', label: 'Ayushman Card Prep', wMm: 85.6, hMm: 54, note: 'Card-sheet layout template for customer-provided prints' },
  { id: 'custom', label: 'Custom Dimensions', wMm: 85.6, hMm: 54, note: 'Set custom card width and height in mm' },
];

interface PvcPrintModuleProps {
  state: PvcPrintState;
  onChange: (next: PvcPrintState) => void;
}

export const PvcPrintModule: React.FC<PvcPrintModuleProps> = ({ state, onChange }) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const frontRef = useRef<HTMLInputElement | null>(null);
  const backRef = useRef<HTMLInputElement | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const sheetItems = useMemo<PrintSheetItem[]>(() => {
    const out: PrintSheetItem[] = [];
    for (let i = 0; i < state.totalCopies; i++) {
      if (state.frontDataUrl) {
        out.push({
          dataUrl: state.frontDataUrl,
          widthMm: state.cardWidthMm,
          heightMm: state.cardHeightMm,
          copies: 1,
          label: `Front ${i + 1}`,
        });
      }
      if (state.includeBack && state.backDataUrl) {
        out.push({
          dataUrl: state.backDataUrl,
          widthMm: state.cardWidthMm,
          heightMm: state.cardHeightMm,
          copies: 1,
          label: `Back ${i + 1}`,
        });
      }
    }
    return out;
  }, [state]);

  const sheetCfg = useMemo<PrintSheetConfig>(
    () => ({
      paperId: state.paperId,
      customWidthMm: state.customPaperW,
      customHeightMm: state.customPaperH,
      orientation: state.orientation,
      marginMm: state.marginMm,
      gapMm: state.gapMm,
      cutGuides: state.cutGuides,
      borderEnabled: true,
      borderColor: '#374151',
      dpi: 300,
    }),
    [state]
  );

  const placementInfo = useMemo(
    () => calculateSheetPlacements(sheetItems, sheetCfg),
    [sheetItems, sheetCfg]
  );

  useEffect(() => {
    if (!previewRef.current) return;
    let cancelled = false;
    renderPrintSheetCanvas(sheetItems, sheetCfg, 96).then(({ canvas }) => {
      if (cancelled || !previewRef.current) return;
      const t = previewRef.current;
      t.width = canvas.width;
      t.height = canvas.height;
      t.getContext('2d')?.drawImage(canvas, 0, 0);
      canvas.width = 0;
      canvas.height = 0;
    });
    return () => {
      cancelled = true;
    };
  }, [sheetItems, sheetCfg]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await readFileAsDataUrl(f);
    onChange(side === 'front' ? { ...state, frontDataUrl: url } : { ...state, backDataUrl: url });
    setMsg(`Loaded ${side} image: ${f.name}`);
    e.target.value = '';
  };

  const handleExport = async (fmt: 'jpg' | 'png' | 'pdf') => {
    if (!sheetItems.length) {
      setMsg('Upload at least a front image first.');
      return;
    }
    setBusy(true);
    try {
      const res = await exportPrintSheetFile(sheetItems, sheetCfg, fmt, `pvc_sheet_${state.presetId}`);
      setMsg(`Exported ${res.placedCount} card side(s) to ${fmt.toUpperCase()}.`);
    } finally {
      setBusy(false);
    }
  };

  const activePreset = PVC_PRESETS.find((p) => p.id === state.presetId) || PVC_PRESETS[0];

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-hidden bg-[#141416]">
      <input ref={frontRef} type="file" accept="image/*" onChange={(e) => handleUpload(e, 'front')} className="hidden" />
      <input ref={backRef} type="file" accept="image/*" onChange={(e) => handleUpload(e, 'back')} className="hidden" />

      {/* Left Controls */}
      <div className="w-full lg:w-[320px] shrink-0 bg-[#1e1e22] border-b lg:border-b-0 lg:border-r border-[#303038] overflow-y-auto studio-scroll p-4 space-y-4 text-[12px]">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-amber-400">PVC & Card Layout Presets</div>
          <select
            value={state.presetId}
            onChange={(e) => {
              const p = PVC_PRESETS.find((x) => x.id === e.target.value) || PVC_PRESETS[0];
              onChange({ ...state, presetId: p.id, cardWidthMm: p.wMm, cardHeightMm: p.hMm });
            }}
            className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2.5 py-1.5 text-zinc-100"
          >
            {PVC_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-zinc-400 leading-snug flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>{activePreset.note}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => frontRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1 py-3 rounded border border-dashed border-amber-500/60 bg-[#26262c] hover:bg-[#2f2f38] text-zinc-100"
          >
            <Upload className="w-4 h-4 text-amber-400" />
            <span className="text-[11px] font-medium">Upload Front Scan</span>
          </button>
          <button
            type="button"
            onClick={() => backRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1 py-3 rounded border border-dashed border-[#464652] bg-[#26262c] hover:bg-[#2f2f38] text-zinc-100"
          >
            <Upload className="w-4 h-4 text-zinc-300" />
            <span className="text-[11px] font-medium">Upload Back Scan</span>
          </button>
        </div>

        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={state.includeBack}
            onChange={(e) => onChange({ ...state, includeBack: e.target.checked })}
            className="accent-amber-500"
          />
          Include front & back pairs on print sheet
        </label>

        <div className="grid grid-cols-2 gap-2 border-t border-[#32323a] pt-3">
          <NumInput
            label="Card W (mm)"
            value={state.cardWidthMm}
            onChange={(v) => onChange({ ...state, cardWidthMm: Math.max(20, v) })}
          />
          <NumInput
            label="Card H (mm)"
            value={state.cardHeightMm}
            onChange={(v) => onChange({ ...state, cardHeightMm: Math.max(20, v) })}
          />
          <NumInput
            label="Card Copies"
            value={state.totalCopies}
            onChange={(v) => onChange({ ...state, totalCopies: Math.max(1, Math.min(20, v)) })}
          />
          <NumInput
            label="Margin (mm)"
            value={state.marginMm}
            onChange={(v) => onChange({ ...state, marginMm: Math.max(0, v) })}
          />
          <NumInput
            label="Gap (mm)"
            value={state.gapMm}
            onChange={(v) => onChange({ ...state, gapMm: Math.max(0, v) })}
          />
          <label className="space-y-1">
            <span className="text-[11px] text-zinc-400">Paper Size</span>
            <select
              value={state.paperId}
              onChange={(e) => onChange({ ...state, paperId: e.target.value as PaperSizeId })}
              className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1 text-zinc-100"
            >
              <option value="4x6">4×6 in</option>
              <option value="5x7">5×7 in</option>
              <option value="6x8">6×8 in</option>
              <option value="8x10">8×10 in</option>
              <option value="a4">A4</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...state, orientation: 'portrait' })}
            className={`flex-1 py-1.5 rounded border text-[11px] ${
              state.orientation === 'portrait'
                ? 'bg-amber-500/20 border-amber-500 text-amber-200 font-semibold'
                : 'bg-[#2a2a31] border-[#3f3f49] text-zinc-300'
            }`}
          >
            Portrait
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, orientation: 'landscape' })}
            className={`flex-1 py-1.5 rounded border text-[11px] ${
              state.orientation === 'landscape'
                ? 'bg-amber-500/20 border-amber-500 text-amber-200 font-semibold'
                : 'bg-[#2a2a31] border-[#3f3f49] text-zinc-300'
            }`}
          >
            Landscape
          </button>
        </div>

        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={state.cutGuides}
            onChange={(e) => onChange({ ...state, cutGuides: e.target.checked })}
            className="accent-amber-500"
          />
          Show crop / cut guides
        </label>

        <div className="border-t border-[#32323a] pt-3 space-y-2">
          <div className="text-[11px] font-mono text-zinc-400">
            Placed: {placementInfo.placements.length} · Overflow: {placementInfo.overflow}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('jpg')}
              className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100 text-[11px]"
            >
              <Download className="w-3 h-3" /> JPG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('png')}
              className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100 text-[11px]"
            >
              <Download className="w-3 h-3" /> PNG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('pdf')}
              className="flex items-center justify-center gap-1 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px]"
            >
              <FileDown className="w-3 h-3" /> PDF
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100 text-[12px]"
          >
            <Printer className="w-3.5 h-3.5" /> Print Preview Sheet
          </button>
          {msg && <p className="text-[11px] text-amber-300">{msg}</p>}
        </div>
      </div>

      {/* Right Preview */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 overflow-auto gap-3">
        {!sheetItems.length ? (
          <div className="max-w-md text-center rounded border border-dashed border-[#3d3d46] p-10 text-zinc-400 text-[13px] space-y-2">
            <p className="text-zinc-200 font-medium">Upload customer front/back card images to lay out a print sheet.</p>
            <p className="text-[12px]">
              Supports CR80 PVC card sizing (85.6 × 54 mm), margins, cut guides, and multi-copy A4 / 4×6 printing. Intended strictly for resizing and aligning legitimate customer-supplied images.
            </p>
          </div>
        ) : (
          <canvas
            ref={previewRef}
            className="max-h-[74vh] max-w-full shadow-2xl border border-zinc-700 bg-white"
          />
        )}
      </div>
    </div>
  );
};

const NumInput: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="space-y-1">
    <span className="text-[11px] text-zinc-400">{label}</span>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1 font-mono tabular-nums text-zinc-100"
    />
  </label>
);
