import React, { useRef, useState } from 'react';
import { Upload, Sparkles, Printer, Trash2, CheckSquare, Square, Download } from 'lucide-react';
import {
  BatchPhotoItem,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_BACKGROUND,
  DEFAULT_NAME_DATE,
  DEFAULT_SUIT,
  PaperSizeId,
  PHOTO_SIZES,
  PrintSheetItem,
  SAMPLE_PORTRAITS,
  STUDIO_BG_SWATCHES,
} from '../types/studio';
import {
  analyzeAutoCorrection,
  readFileAsDataUrl,
  renderPassportCanvas,
  triggerDownload,
} from '../utils/imageEngine';

interface BatchModuleProps {
  onOpenPrintSheet: (paper: PaperSizeId, items: PrintSheetItem[], title: string) => void;
}

export const BatchModule: React.FC<BatchModuleProps> = ({ onOpenPrintSheet }) => {
  const [items, setItems] = useState<BatchPhotoItem[]>(() =>
    SAMPLE_PORTRAITS.map((sp, i) => ({
      id: `sample_${i}`,
      name: sp.label,
      dataUrl: sp.url,
      copies: i === 0 ? 4 : 2,
      targetSize: 'passport',
      selected: true,
    }))
  );
  const [bgEnabled, setBgEnabled] = useState(false);
  const [bgColor, setBgColor] = useState('#1e73be');
  const [autoFix, setAutoFix] = useState(true);
  const [borderEnabled, setBorderEnabled] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [msg, setMsg] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleImportMultiple = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added: BatchPhotoItem[] = [];
    for (const file of files) {
      const dataUrl = await readFileAsDataUrl(file);
      added.push({
        id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        dataUrl,
        copies: 4,
        targetSize: 'passport',
        selected: true,
      });
    }
    setItems((prev) => [...prev, ...added]);
    setMsg(`Added ${added.length} photo(s) to batch queue.`);
    e.target.value = '';
  };

  const applySizeToAll = (sz: 'passport' | 'stamp' | 'b2', copies?: number) => {
    setItems((prev) =>
      prev.map((it) =>
        it.selected ? { ...it, targetSize: sz, copies: copies ?? it.copies } : it
      )
    );
    setMsg(`Updated selected photos to ${sz.toUpperCase()}${copies ? ` (${copies} copies each)` : ''}.`);
  };

  const buildProcessedBatch = async (
    overrideSize?: 'passport' | 'stamp',
    overrideCopies?: number
  ): Promise<PrintSheetItem[]> => {
    const chosen = items.filter((i) => i.selected);
    const out: PrintSheetItem[] = [];
    for (const it of chosen) {
      const sz = overrideSize ?? it.targetSize;
      const spec =
        sz === 'custom'
          ? {
              widthMm: Math.max(10, it.customWidthMm || 35),
              heightMm: Math.max(10, it.customHeightMm || 45),
            }
          : PHOTO_SIZES[sz];
      const adj = autoFix
        ? { ...DEFAULT_ADJUSTMENTS, ...(await analyzeAutoCorrection(it.dataUrl)) }
        : DEFAULT_ADJUSTMENTS;
      const canvas = document.createElement('canvas');
      await renderPassportCanvas({
        targetCanvas: canvas,
        state: {
          sourceName: it.name,
          sourceDataUrl: it.dataUrl,
          preset: sz,
          customWidthMm: spec.widthMm,
          customHeightMm: spec.heightMm,
          adjustments: adj,
          background: {
            ...DEFAULT_BACKGROUND,
            enabled: bgEnabled,
            mode: bgEnabled ? 'solid' : 'original',
            color: bgColor,
          },
          transform: { offsetX: 0, offsetY: 0, zoom: 1 },
          suit: DEFAULT_SUIT,
          nameDate: DEFAULT_NAME_DATE,
          targetKb: 50,
          borderEnabled,
          borderColor: '#111827',
          borderPx: 2,
        },
        sizeOverride: sz,
        outputWidthPx: sz === 'stamp' ? 236 : Math.max(240, Math.round((spec.widthMm / 25.4) * 300)),
      });
      out.push({
        dataUrl: canvas.toDataURL('image/jpeg', 0.94),
        widthMm: spec.widthMm,
        heightMm: spec.heightMm,
        copies: overrideCopies ?? it.copies,
        label: it.name,
      });
      canvas.width = 0;
      canvas.height = 0;
    }
    return out;
  };

  const handleOpenSet = async (
    paper: PaperSizeId,
    label: string,
    overrideSize?: 'passport' | 'stamp',
    overrideCopies?: number
  ) => {
    if (!items.some((i) => i.selected)) {
      setMsg('Select at least one photo first.');
      return;
    }
    setProcessing(true);
    setMsg('Processing batch photos...');
    try {
      const built = await buildProcessedBatch(overrideSize, overrideCopies);
      onOpenPrintSheet(paper, built, label);
      setMsg(`Prepared ${built.length} photo(s) for ${label}.`);
    } finally {
      setProcessing(false);
    }
  };

  const handleBatchDownloadSingles = async () => {
    const selected = items.filter((i) => i.selected);
    if (!selected.length) return;
    setProcessing(true);
    try {
      const built = await buildProcessedBatch();
      built.forEach((b, idx) => {
        triggerDownload(b.dataUrl, `batch_${idx + 1}_${b.widthMm}x${b.heightMm}.jpg`);
      });
      setMsg(`Downloaded ${built.length} cropped photo(s).`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#141416] overflow-hidden">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={handleImportMultiple}
        className="hidden"
      />

      {/* Top toolbar */}
      <div className="px-4 py-3 bg-[#1c1c20] border-b border-[#2e2e35] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
          >
            <Upload className="w-3.5 h-3.5" /> Import Multiple Photos
          </button>
          <button
            type="button"
            onClick={() => applySizeToAll('passport', 8)}
            className="px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-100"
          >
            8 Passport Set
          </button>
          <button
            type="button"
            onClick={() => applySizeToAll('stamp', 12)}
            className="px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-100"
          >
            12 Stamp Set
          </button>
          <button
            type="button"
            onClick={() => applySizeToAll('passport')}
            className="px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-200"
          >
            Crop in Passport
          </button>
          <button
            type="button"
            onClick={() => applySizeToAll('stamp')}
            className="px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-200"
          >
            Crop in Stamp
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={handleBatchDownloadSingles}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-100"
          >
            <Download className="w-3.5 h-3.5" /> Save Individual JPGs
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => handleOpenSet('4x6', 'Batch Print Sheet (4×6)')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> {processing ? 'Processing...' : 'Build 4×6 Sheet'}
          </button>
        </div>
      </div>

      {/* Batch Options Strip */}
      <div className="px-4 py-2 bg-[#1a1a1f] border-b border-[#2c2c34] flex flex-wrap items-center gap-5 text-[12px]">
        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={autoFix}
            onChange={(e) => setAutoFix(e.target.checked)}
            className="accent-amber-500"
          />
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Multi Photo Auto Correction
        </label>

        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={bgEnabled}
            onChange={(e) => setBgEnabled(e.target.checked)}
            className="accent-amber-500"
          />
          Batch Background Replacement
        </label>

        {bgEnabled && (
          <div className="flex items-center gap-1.5">
            {STUDIO_BG_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                onClick={() => setBgColor(sw.hex)}
                title={sw.label}
                className={`w-5 h-5 rounded-sm border ${
                  bgColor === sw.hex ? 'border-amber-400 ring-1 ring-amber-400' : 'border-zinc-500'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
        )}

        <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={borderEnabled}
            onChange={(e) => setBorderEnabled(e.target.checked)}
            className="accent-amber-500"
          />
          Thin cut border
        </label>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            disabled={processing}
            onClick={() => handleOpenSet('4x6', '8 Passport Set (4×6)', 'passport', 8)}
            className="px-2 py-1 rounded bg-[#2d2d35] hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-mono text-zinc-200"
          >
            Quick 8-Set
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => handleOpenSet('4x6', '12 Stamp Set (4×6)', 'stamp', 12)}
            className="px-2 py-1 rounded bg-[#2d2d35] hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-mono text-zinc-200"
          >
            Quick 12-Set
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => handleOpenSet('8x10', 'Batch 8×10 Sheet')}
            className="px-2 py-1 rounded bg-[#2d2d35] hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-mono text-zinc-200"
          >
            8×10 Sheet
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => handleOpenSet('a4', 'Batch A4 Sheet')}
            className="px-2 py-1 rounded bg-[#2d2d35] hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-mono text-zinc-200"
          >
            A4 Sheet
          </button>
        </div>
      </div>

      {/* Photo Grid */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4">
        {msg && <div className="mb-3 text-[12px] text-amber-300">{msg}</div>}
        {items.length === 0 ? (
          <div className="rounded border border-dashed border-[#3a3a42] p-12 text-center text-zinc-400 text-[13px]">
            No photos in batch queue. Click &ldquo;Import Multiple Photos&rdquo; to load customer images.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {items.map((it) => (
              <div
                key={it.id}
                className={`rounded border p-3 bg-[#1e1e22] flex gap-3 ${
                  it.selected ? 'border-amber-500/70' : 'border-[#33333b] opacity-70'
                }`}
              >
                <img
                  src={it.dataUrl}
                  alt={it.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-24 object-cover rounded border border-[#3f3f4a] bg-zinc-800 shrink-0"
                />
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === it.id ? { ...x, selected: !x.selected } : x))
                        )
                      }
                      className="flex items-center gap-1.5 text-left min-w-0"
                    >
                      {it.selected ? (
                        <CheckSquare className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      )}
                      <span className="text-[12px] font-medium text-zinc-100 truncate">
                        {it.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                      className="text-zinc-500 hover:text-red-300"
                      title="Remove from batch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={it.targetSize}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === it.id
                                ? {
                                    ...x,
                                    targetSize: e.target.value as 'passport' | 'stamp' | 'b2' | 'custom',
                                    customWidthMm: x.customWidthMm ?? 35,
                                    customHeightMm: x.customHeightMm ?? 45,
                                  }
                                : x
                            )
                          )
                        }
                        className="rounded bg-[#2a2a31] border border-[#3f3f49] px-1.5 py-1 text-zinc-100"
                      >
                        <option value="passport">Passport</option>
                        <option value="stamp">Stamp</option>
                        <option value="b2">B2 Size</option>
                        <option value="custom">Custom</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <span className="text-zinc-400">Qty</span>
                        <input
                          type="number"
                          min={1}
                          max={40}
                          value={it.copies}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id
                                  ? { ...x, copies: Math.max(1, Number(e.target.value) || 1) }
                                  : x
                              )
                            )
                          }
                          className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-1.5 py-1 font-mono tabular-nums text-zinc-100"
                        />
                      </div>
                    </div>
                    {it.targetSize === 'custom' && (
                      <div className="grid grid-cols-2 gap-1">
                        <input
                          type="number"
                          min={10}
                          max={200}
                          title="Custom Width (mm)"
                          placeholder="W mm"
                          value={it.customWidthMm ?? 35}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id
                                  ? { ...x, customWidthMm: Math.max(10, Number(e.target.value) || 35) }
                                  : x
                              )
                            )
                          }
                          className="rounded bg-[#1b1b1f] border border-[#3f3f49] px-1.5 py-0.5 font-mono text-[10px] text-zinc-100"
                        />
                        <input
                          type="number"
                          min={10}
                          max={250}
                          title="Custom Height (mm)"
                          placeholder="H mm"
                          value={it.customHeightMm ?? 45}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id
                                  ? { ...x, customHeightMm: Math.max(10, Number(e.target.value) || 45) }
                                  : x
                              )
                            )
                          }
                          className="rounded bg-[#1b1b1f] border border-[#3f3f49] px-1.5 py-0.5 font-mono text-[10px] text-zinc-100"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
