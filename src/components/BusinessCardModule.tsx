import React, { useEffect, useRef } from 'react';
import { Upload, Download, Printer, FileDown } from 'lucide-react';
import { BusinessCardState, PaperSizeId, PrintSheetItem } from '../types/studio';
import { loadImage, readFileAsDataUrl, triggerDownload } from '../utils/imageEngine';
import { exportSingleCanvasToPdf } from '../utils/printEngine';

const TEMPLATES: Array<{
  id: BusinessCardState['template'];
  label: string;
  bg: string;
  text: string;
  accent: string;
}> = [
  { id: 'charcoal', label: 'Studio Charcoal', bg: '#18181b', text: '#f4f4f5', accent: '#f59e0b' },
  { id: 'amber-line', label: 'Warm White + Amber', bg: '#fafaf9', text: '#18181b', accent: '#d97706' },
  { id: 'navy', label: 'Executive Navy', bg: '#0f172a', text: '#f8fafc', accent: '#eab308' },
  { id: 'ivory', label: 'Classic Ivory', bg: '#fffdf7', text: '#1f2937', accent: '#9a3412' },
];

interface BusinessCardModuleProps {
  state: BusinessCardState;
  onChange: (next: BusinessCardState) => void;
  onOpenPrintSheet: (paper: PaperSizeId, items: PrintSheetItem[], title: string) => void;
}

export const BusinessCardModule: React.FC<BusinessCardModuleProps> = ({
  state,
  onChange,
  onOpenPrintSheet,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoRef = useRef<HTMLInputElement | null>(null);

  const renderCard = async (target: HTMLCanvasElement, side: 'front' | 'back', scale = 2) => {
    const w = Math.round(state.widthMm * 5 * scale);
    const h = Math.round(state.heightMm * 5 * scale);
    target.width = w;
    target.height = h;
    const ctx = target.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = state.bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle template accents
    if (state.template === 'charcoal' || state.template === 'navy') {
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(0, h - Math.round(h * 0.045), w, Math.round(h * 0.045));
      ctx.fillRect(Math.round(w * 0.06), Math.round(h * 0.08), Math.round(w * 0.14), Math.round(h * 0.015));
    } else {
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(0, 0, Math.round(w * 0.025), h);
    }

    const pad = Math.round(w * 0.075);
    const fontFace = `"${state.fontFamily}", sans-serif`;

    if (side === 'front') {
      let logoEndX = pad;
      if (state.logoDataUrl) {
        try {
          const logo = await loadImage(state.logoDataUrl);
          const lSize = Math.round(h * 0.24);
          ctx.drawImage(logo, pad, Math.round(h * 0.16), lSize, lSize);
          logoEndX = pad + lSize + Math.round(w * 0.04);
        } catch {
          // skip
        }
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = state.textColor;
      ctx.font = `700 ${Math.round(h * 0.12)}px ${fontFace}`;
      ctx.fillText(state.companyName, logoEndX, Math.round(h * 0.27), w - logoEndX - pad);

      ctx.fillStyle = state.accentColor;
      ctx.font = `500 ${Math.round(h * 0.058)}px ${fontFace}`;
      ctx.fillText(state.tagline, logoEndX, Math.round(h * 0.36), w - logoEndX - pad);

      // Divider
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = Math.max(1, scale);
      ctx.beginPath();
      ctx.moveTo(pad, Math.round(h * 0.49));
      ctx.lineTo(w - pad, Math.round(h * 0.49));
      ctx.stroke();

      // Person
      ctx.fillStyle = state.textColor;
      ctx.font = `700 ${Math.round(h * 0.088)}px ${fontFace}`;
      ctx.fillText(state.personName, pad, Math.round(h * 0.62));
      ctx.fillStyle = state.accentColor;
      ctx.font = `500 ${Math.round(h * 0.052)}px ${fontFace}`;
      ctx.fillText(state.designation, pad, Math.round(h * 0.7));

      // Contact info
      ctx.fillStyle = state.textColor;
      ctx.font = `500 ${Math.round(h * 0.048)}px "JetBrains Mono", monospace`;
      ctx.fillText(`Tel: ${state.mobile}`, pad, Math.round(h * 0.8));
      ctx.fillText(state.email, pad, Math.round(h * 0.875));
      ctx.font = `400 ${Math.round(h * 0.044)}px ${fontFace}`;
      ctx.fillText(state.address, w - pad, Math.round(h * 0.875), w * 0.48);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = state.accentColor;
      ctx.font = `700 ${Math.round(h * 0.125)}px ${fontFace}`;
      ctx.fillText(state.companyName, w / 2, Math.round(h * 0.34), w - pad * 2);

      ctx.fillStyle = state.textColor;
      ctx.font = `500 ${Math.round(h * 0.062)}px ${fontFace}`;
      ctx.fillText(state.services, w / 2, Math.round(h * 0.5), w - pad * 2);

      ctx.font = `500 ${Math.round(h * 0.052)}px "JetBrains Mono", monospace`;
      ctx.fillText(`${state.mobile}  ·  ${state.website || state.email}`, w / 2, Math.round(h * 0.68), w - pad * 2);

      ctx.font = `400 ${Math.round(h * 0.048)}px ${fontFace}`;
      ctx.fillText(state.address, w / 2, Math.round(h * 0.79), w - pad * 2);
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    void renderCard(canvasRef.current, state.side, 2);
  });

  const handleExport = async (fmt: 'jpg' | 'png' | 'pdf') => {
    const tmp = document.createElement('canvas');
    await renderCard(tmp, state.side, 3);
    if (fmt === 'jpg') triggerDownload(tmp.toDataURL('image/jpeg', 0.95), `business_card_${state.side}.jpg`);
    else if (fmt === 'png') triggerDownload(tmp.toDataURL('image/png'), `business_card_${state.side}.png`);
    else exportSingleCanvasToPdf(tmp, state.widthMm, state.heightMm, `business_card_${state.side}.pdf`);
    tmp.width = 0;
    tmp.height = 0;
  };

  const handleA4Sheet = async () => {
    const f = document.createElement('canvas');
    await renderCard(f, state.side, 2.5);
    const items: PrintSheetItem[] = [
      {
        dataUrl: f.toDataURL('image/jpeg', 0.95),
        widthMm: state.widthMm,
        heightMm: state.heightMm,
        copies: 10,
        label: `Business Card (${state.side})`,
      },
    ];
    f.width = 0;
    onOpenPrintSheet('a4', items, 'Business Cards A4 10-Up Print Sheet');
  };

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-hidden bg-[#141416]">
      <input
        ref={logoRef}
        type="file"
        accept="image/*"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const url = await readFileAsDataUrl(file);
          onChange({ ...state, logoDataUrl: url });
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Preview stage */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="px-4 py-2 bg-[#1c1c20] border-b border-[#2e2e36] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(['front', 'back'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ ...state, side: s })}
                className={`px-3 py-1 rounded text-[12px] font-semibold capitalize ${
                  state.side === s ? 'bg-amber-500 text-zinc-950' : 'bg-[#2d2d35] text-zinc-200'
                }`}
              >
                {s}
              </button>
            ))}
            <span className="text-[11px] font-mono text-zinc-400 pl-2">
              {state.widthMm} × {state.heightMm} mm
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleExport('jpg')}
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[11px] text-zinc-100"
            >
              <Download className="w-3 h-3 inline mr-1" />JPG
            </button>
            <button
              type="button"
              onClick={() => handleExport('png')}
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[11px] text-zinc-100"
            >
              PNG
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[11px] text-zinc-100"
            >
              <FileDown className="w-3 h-3 inline mr-1" />PDF
            </button>
            <button
              type="button"
              onClick={handleA4Sheet}
              className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold"
            >
              <Printer className="w-3 h-3 inline mr-1" />A4 10-Up Sheet
            </button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
          <canvas
            ref={canvasRef}
            className="max-w-full max-h-[60vh] rounded shadow-2xl border border-zinc-700"
          />
        </div>
      </div>

      {/* Controls */}
      <div className="w-full lg:w-[320px] shrink-0 bg-[#1e1e22] border-t lg:border-t-0 lg:border-l border-[#303038] overflow-y-auto studio-scroll p-3.5 space-y-3 text-[12px]">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-amber-400">Templates</div>
          <div className="grid grid-cols-2 gap-1.5">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...state,
                    template: t.id,
                    bgColor: t.bg,
                    textColor: t.text,
                    accentColor: t.accent,
                  })
                }
                className={`px-2 py-1.5 rounded border text-[11px] text-left ${
                  state.template === t.id
                    ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                    : 'border-[#3a3a44] bg-[#2a2a31] text-zinc-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => logoRef.current?.click()}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100"
        >
          <Upload className="w-3.5 h-3.5 text-amber-400" /> Upload Company Logo
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <label className="text-[10px] text-zinc-400">
            BG
            <input
              type="color"
              value={state.bgColor}
              onChange={(e) => onChange({ ...state, bgColor: e.target.value })}
              className="mt-0.5 w-full h-7 rounded bg-[#2a2a31] border border-[#3f3f49]"
            />
          </label>
          <label className="text-[10px] text-zinc-400">
            Text
            <input
              type="color"
              value={state.textColor}
              onChange={(e) => onChange({ ...state, textColor: e.target.value })}
              className="mt-0.5 w-full h-7 rounded bg-[#2a2a31] border border-[#3f3f49]"
            />
          </label>
          <label className="text-[10px] text-zinc-400">
            Accent
            <input
              type="color"
              value={state.accentColor}
              onChange={(e) => onChange({ ...state, accentColor: e.target.value })}
              className="mt-0.5 w-full h-7 rounded bg-[#2a2a31] border border-[#3f3f49]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <label className="text-[10px] text-zinc-400">
            W (mm)
            <input
              type="number"
              value={state.widthMm}
              onChange={(e) => onChange({ ...state, widthMm: Math.max(50, Number(e.target.value) || 90) })}
              className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1 font-mono text-zinc-100"
            />
          </label>
          <label className="text-[10px] text-zinc-400">
            H (mm)
            <input
              type="number"
              value={state.heightMm}
              onChange={(e) => onChange({ ...state, heightMm: Math.max(30, Number(e.target.value) || 54) })}
              className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1 font-mono text-zinc-100"
            />
          </label>
          <label className="text-[10px] text-zinc-400">
            Font
            <select
              value={state.fontFamily}
              onChange={(e) =>
                onChange({ ...state, fontFamily: e.target.value as BusinessCardState['fontFamily'] })
              }
              className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-1 py-1 text-zinc-100"
            >
              <option value="Plus Jakarta Sans">Jakarta</option>
              <option value="DM Sans">DM Sans</option>
              <option value="Georgia">Georgia</option>
              <option value="JetBrains Mono">Mono</option>
            </select>
          </label>
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2.5">
          <TextInput label="Company Name" value={state.companyName} onChange={(v) => onChange({ ...state, companyName: v })} />
          <TextInput label="Tagline" value={state.tagline} onChange={(v) => onChange({ ...state, tagline: v })} />
          <TextInput label="Full Name" value={state.personName} onChange={(v) => onChange({ ...state, personName: v })} />
          <TextInput label="Designation" value={state.designation} onChange={(v) => onChange({ ...state, designation: v })} />
          <TextInput label="Mobile Number" value={state.mobile} onChange={(v) => onChange({ ...state, mobile: v })} />
          <TextInput label="Email" value={state.email} onChange={(v) => onChange({ ...state, email: v })} />
          <TextInput label="Website" value={state.website} onChange={(v) => onChange({ ...state, website: v })} />
          <TextInput label="Address" value={state.address} onChange={(v) => onChange({ ...state, address: v })} />
          <TextInput label="Services (Back)" value={state.services} onChange={(v) => onChange({ ...state, services: v })} />
        </div>
      </div>
    </div>
  );
};

const TextInput: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="block space-y-0.5">
    <span className="text-[11px] text-zinc-400">{label}</span>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
    />
  </label>
);
