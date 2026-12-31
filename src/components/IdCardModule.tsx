import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Upload, Download, Plus, Trash2, Printer, FileSpreadsheet } from 'lucide-react';
import {
  IdCardProjectState,
  IdCardRecord,
  PaperSizeId,
  PrintSheetItem,
} from '../types/studio';
import { loadImage, readFileAsDataUrl, triggerDownload } from '../utils/imageEngine';
import { exportSingleCanvasToPdf } from '../utils/printEngine';

interface IdCardModuleProps {
  state: IdCardProjectState;
  onChange: (next: IdCardProjectState) => void;
  onOpenPrintSheet: (paper: PaperSizeId, items: PrintSheetItem[], title: string) => void;
}

export const IdCardModule: React.FC<IdCardModuleProps> = ({
  state,
  onChange,
  onOpenPrintSheet,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const activeRecord =
    state.records.find((r) => r.id === state.activeRecordId) || state.records[0];

  const renderCardToCanvas = async (
    target: HTMLCanvasElement,
    record: IdCardRecord,
    side: 'front' | 'back',
    dpiScale = 2
  ) => {
    const isPortrait = state.orientation === 'portrait';
    const wMm = isPortrait ? 54 : 85.6;
    const hMm = isPortrait ? 85.6 : 54;
    const w = Math.round(wMm * 4 * dpiScale);
    const h = Math.round(hMm * 4 * dpiScale);
    target.width = w;
    target.height = h;
    const ctx = target.getContext('2d');
    if (!ctx) return;

    // Background template
    ctx.fillStyle = state.bgTemplate === 'charcoal' ? '#1e1e24' : '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const textMain = state.bgTemplate === 'charcoal' ? '#f4f4f5' : '#111827';
    const textMuted = state.bgTemplate === 'charcoal' ? '#a1a1aa' : '#4b5563';

    if (side === 'front') {
      if (state.bgTemplate === 'band' || state.bgTemplate === 'clean') {
        ctx.fillStyle = state.primaryColor;
        ctx.fillRect(0, 0, w, Math.round(h * 0.23));
        ctx.fillStyle = state.accentColor;
        ctx.fillRect(0, Math.round(h * 0.23), w, Math.round(h * 0.02));
      } else if (state.bgTemplate === 'split') {
        ctx.fillStyle = state.primaryColor;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, h * 0.28);
        ctx.lineTo(0, h * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = state.accentColor;
        ctx.fillRect(0, h * 0.94, w, h * 0.06);
      } else {
        ctx.fillStyle = state.accentColor;
        ctx.fillRect(0, 0, w, Math.round(h * 0.025));
      }

      // Header org logo + title
      const pad = Math.round(w * 0.06);
      let textStartX = pad;
      if (state.logoDataUrl) {
        try {
          const logo = await loadImage(state.logoDataUrl);
          const lSize = Math.round(Math.min(w, h) * 0.14);
          ctx.drawImage(logo, pad, Math.round(h * 0.045), lSize, lSize);
          textStartX = pad + lSize + Math.round(w * 0.03);
        } catch {
          // skip
        }
      }

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(w * (isPortrait ? 0.062 : 0.044))}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(state.orgName, textStartX, Math.round(h * 0.1), w - textStartX - pad);
      ctx.font = `500 ${Math.round(w * (isPortrait ? 0.036 : 0.028))}px "DM Sans", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(state.orgSubtitle, textStartX, Math.round(h * 0.16), w - textStartX - pad);

      if (isPortrait) {
        // Portrait layout photo
        const pw = Math.round(w * 0.48);
        const ph = Math.round(pw * (45 / 35));
        const px = Math.round((w - pw) / 2);
        const py = Math.round(h * 0.28);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(px, py, pw, ph);
        if (record.photoDataUrl) {
          try {
            const pImg = await loadImage(record.photoDataUrl);
            drawCoverImage(ctx, pImg, px, py, pw, ph);
          } catch {
            // fallback
          }
        }
        ctx.strokeStyle = state.accentColor;
        ctx.lineWidth = Math.max(2, Math.round(dpiScale * 1.6));
        ctx.strokeRect(px, py, pw, ph);

        // Name & role
        ctx.textAlign = 'center';
        ctx.fillStyle = textMain;
        ctx.font = `700 ${Math.round(w * 0.068)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(record.fullName.toUpperCase(), w / 2, py + ph + Math.round(h * 0.06), w - pad * 2);
        ctx.fillStyle = state.accentColor;
        ctx.font = `600 ${Math.round(w * 0.042)}px "DM Sans", sans-serif`;
        ctx.fillText(record.roleOrClass, w / 2, py + ph + Math.round(h * 0.105), w - pad * 2);

        // Fields
        ctx.textAlign = 'left';
        const fy = py + ph + Math.round(h * 0.16);
        const step = Math.round(h * 0.048);
        const fFont = Math.round(w * 0.039);
        const rows: Array<[string, string]> = [
          ['ID No.', record.idNumber],
          ['Dept.', record.department],
          ['Phone', record.phone],
          ['Blood', record.bloodGroup],
          ['Valid', record.validThru],
        ];
        rows.forEach(([k, v], i) => {
          ctx.font = `600 ${fFont}px "DM Sans", sans-serif`;
          ctx.fillStyle = textMuted;
          ctx.fillText(k, pad * 1.2, fy + i * step);
          ctx.font = `600 ${fFont}px "JetBrains Mono", monospace`;
          ctx.fillStyle = textMain;
          ctx.fillText(v || '-', pad * 1.2 + Math.round(w * 0.25), fy + i * step);
        });
      } else {
        // Landscape layout
        const pw = Math.round(w * 0.26);
        const ph = Math.round(pw * (45 / 35));
        const px = pad;
        const py = Math.round(h * 0.31);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(px, py, pw, ph);
        if (record.photoDataUrl) {
          try {
            const pImg = await loadImage(record.photoDataUrl);
            drawCoverImage(ctx, pImg, px, py, pw, ph);
          } catch {
            // fallback
          }
        }
        ctx.strokeStyle = state.accentColor;
        ctx.lineWidth = Math.max(2, Math.round(dpiScale * 1.5));
        ctx.strokeRect(px, py, pw, ph);

        const lx = px + pw + Math.round(w * 0.045);
        ctx.textAlign = 'left';
        ctx.fillStyle = textMain;
        ctx.font = `700 ${Math.round(w * 0.048)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(record.fullName.toUpperCase(), lx, py + Math.round(h * 0.07), w - lx - pad);
        ctx.fillStyle = state.accentColor;
        ctx.font = `600 ${Math.round(w * 0.031)}px "DM Sans", sans-serif`;
        ctx.fillText(record.roleOrClass, lx, py + Math.round(h * 0.14), w - lx - pad);

        const rows: Array<[string, string]> = [
          ['ID No.', record.idNumber],
          ['Dept.', record.department],
          ['Phone', record.phone],
          ['Blood', record.bloodGroup],
          ['Valid', record.validThru],
        ];
        rows.forEach(([k, v], i) => {
          const yy = py + Math.round(h * 0.24) + i * Math.round(h * 0.088);
          ctx.font = `600 ${Math.round(w * 0.027)}px "DM Sans", sans-serif`;
          ctx.fillStyle = textMuted;
          ctx.fillText(k, lx, yy);
          ctx.font = `600 ${Math.round(w * 0.027)}px "JetBrains Mono", monospace`;
          ctx.fillStyle = textMain;
          ctx.fillText(v || '-', lx + Math.round(w * 0.14), yy);
        });
      }
    } else {
      // BACK SIDE with QR code, address, terms, signature
      const pad = Math.round(w * 0.075);
      ctx.fillStyle = state.primaryColor;
      ctx.fillRect(0, 0, w, Math.round(h * 0.1));
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.round(w * (isPortrait ? 0.042 : 0.029))}px "DM Sans", sans-serif`;
      ctx.fillText('VERIFICATION & RETURN DETAILS', w / 2, Math.round(h * 0.065));

      // Real QR code
      const qrPayload =
        record.qrText ||
        `${state.orgName} | ${record.fullName} | ID: ${record.idNumber} | Ph: ${record.phone}`;
      try {
        const qrSize = Math.round(Math.min(w, h) * 0.36);
        const qrDataUrl = await QRCode.toDataURL(qrPayload, {
          margin: 1,
          width: qrSize,
          color: { dark: '#111827', light: '#ffffff' },
        });
        const qrImg = await loadImage(qrDataUrl);
        const qx = isPortrait ? Math.round((w - qrSize) / 2) : pad;
        const qy = Math.round(h * 0.18);
        ctx.drawImage(qrImg, qx, qy, qrSize, qrSize);
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect(qx, qy, qrSize, qrSize);

        ctx.textAlign = isPortrait ? 'center' : 'left';
        const tx = isPortrait ? w / 2 : qx + qrSize + Math.round(w * 0.05);
        let ty = isPortrait ? qy + qrSize + Math.round(h * 0.08) : Math.round(h * 0.24);
        const maxTw = isPortrait ? w - pad * 2 : w - tx - pad;

        ctx.fillStyle = textMain;
        ctx.font = `700 ${Math.round(w * (isPortrait ? 0.044 : 0.03))}px "DM Sans", sans-serif`;
        ctx.fillText(`DOB: ${record.dob || '-'}`, tx, ty, maxTw);
        ty += Math.round(h * 0.065);
        ctx.font = `500 ${Math.round(w * (isPortrait ? 0.036 : 0.025))}px "DM Sans", sans-serif`;
        ctx.fillStyle = textMuted;
        wrapText(ctx, record.address, tx, ty, maxTw, Math.round(h * 0.048));

        // Terms
        ty = isPortrait ? Math.round(h * 0.72) : Math.round(h * 0.62);
        ctx.fillStyle = textMuted;
        ctx.font = `400 ${Math.round(w * (isPortrait ? 0.03 : 0.022))}px "DM Sans", sans-serif`;
        wrapText(ctx, state.termsText, tx, ty, maxTw, Math.round(h * 0.04));
      } catch {
        // fallback if QR fails
      }

      // Bottom org return address
      ctx.fillStyle = state.primaryColor;
      ctx.fillRect(0, Math.round(h * 0.87), w, Math.round(h * 0.13));
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `500 ${Math.round(w * (isPortrait ? 0.032 : 0.022))}px "DM Sans", sans-serif`;
      ctx.fillText(`${state.orgAddress} · ${state.orgPhone}`, w / 2, Math.round(h * 0.945), w - pad);
    }

    // Subtle outer hairline border
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = Math.max(1, dpiScale);
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  };

  useEffect(() => {
    if (!canvasRef.current || !activeRecord) return;
    void renderCardToCanvas(canvasRef.current, activeRecord, state.side, 2);
  });

  const updateRecord = (patch: Partial<IdCardRecord>) => {
    onChange({
      ...state,
      records: state.records.map((r) => (r.id === activeRecord.id ? { ...r, ...patch } : r)),
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await readFileAsDataUrl(f);
    updateRecord({ photoDataUrl: url });
    e.target.value = '';
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await readFileAsDataUrl(f);
    onChange({ ...state, logoDataUrl: url });
    e.target.value = '';
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setStatusMsg('CSV/TSV needs a header row and at least one record.');
      return;
    }
    const delim = lines[0].includes('\t') ? '\t' : ',';
    const imported: IdCardRecord[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));
      if (!cols[0]) continue;
      imported.push({
        id: `csv_${Date.now()}_${i}`,
        fullName: cols[0],
        roleOrClass: cols[1] || 'Student / Staff',
        idNumber: cols[2] || `ID-${100 + i}`,
        department: cols[3] || 'General',
        phone: cols[4] || '',
        email: cols[5] || '',
        bloodGroup: cols[6] || '',
        dob: cols[7] || '',
        validThru: cols[8] || '2028',
        address: cols[9] || state.orgAddress,
        photoDataUrl: activeRecord.photoDataUrl,
        qrText: '',
      });
    }
    if (imported.length > 0) {
      onChange({
        ...state,
        records: [...state.records, ...imported],
        activeRecordId: imported[0].id,
      });
      setStatusMsg(`Imported ${imported.length} ID card record(s) from CSV/TSV.`);
    }
    e.target.value = '';
  };

  const exportCurrent = async (fmt: 'png' | 'jpg' | 'pdf') => {
    const tmp = document.createElement('canvas');
    await renderCardToCanvas(tmp, activeRecord, state.side, 3);
    const isP = state.orientation === 'portrait';
    if (fmt === 'png') triggerDownload(tmp.toDataURL('image/png'), `id_${activeRecord.idNumber}_${state.side}.png`);
    else if (fmt === 'jpg') triggerDownload(tmp.toDataURL('image/jpeg', 0.95), `id_${activeRecord.idNumber}_${state.side}.jpg`);
    else exportSingleCanvasToPdf(tmp, isP ? 54 : 85.6, isP ? 85.6 : 54, `id_${activeRecord.idNumber}_${state.side}.pdf`);
    tmp.width = 0;
    tmp.height = 0;
  };

  const handleBatchPrintSheet = async (paper: PaperSizeId) => {
    const isP = state.orientation === 'portrait';
    const items: PrintSheetItem[] = [];
    for (const rec of state.records) {
      const f = document.createElement('canvas');
      await renderCardToCanvas(f, rec, 'front', 2.5);
      items.push({
        dataUrl: f.toDataURL('image/jpeg', 0.94),
        widthMm: isP ? 54 : 85.6,
        heightMm: isP ? 85.6 : 54,
        copies: 1,
        label: `${rec.fullName} (Front)`,
      });
      f.width = 0;
      const b = document.createElement('canvas');
      await renderCardToCanvas(b, rec, 'back', 2.5);
      items.push({
        dataUrl: b.toDataURL('image/jpeg', 0.94),
        widthMm: isP ? 54 : 85.6,
        heightMm: isP ? 85.6 : 54,
        copies: 1,
        label: `${rec.fullName} (Back)`,
      });
      b.width = 0;
    }
    onOpenPrintSheet(paper, items, `Batch ID Cards (${state.records.length} cards front+back)`);
  };

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-hidden bg-[#141416]">
      <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
      <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
      <input ref={csvInputRef} type="file" accept=".csv,.tsv,.txt" onChange={handleCsvImport} className="hidden" />

      {/* Left: Records & Organization */}
      <div className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#303038] bg-[#1c1c20] flex flex-col min-h-0">
        <div className="p-3 border-b border-[#2e2e36] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-400">Card Records ({state.records.length})</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="p-1 rounded bg-[#2e2e36] hover:bg-[#3a3a44] text-zinc-200"
                title="Import CSV / Excel TSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = `rec_${Date.now()}`;
                  const nextRec: IdCardRecord = {
                    ...activeRecord,
                    id,
                    fullName: 'New Member',
                    idNumber: `ID-${state.records.length + 101}`,
                  };
                  onChange({ ...state, records: [...state.records, nextRec], activeRecordId: id });
                }}
                className="p-1 rounded bg-amber-500 text-zinc-950"
                title="Add new ID record"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <select
            value={state.category}
            onChange={(e) => onChange({ ...state, category: e.target.value as IdCardProjectState['category'] })}
            className="w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 text-[12px] text-zinc-100"
          >
            <option value="student">Student ID Card</option>
            <option value="school">School ID Card</option>
            <option value="college">College ID Card</option>
            <option value="employee">Employee ID Card</option>
            <option value="company">Company ID Card</option>
          </select>
        </div>
        <div className="flex-1 overflow-y-auto studio-scroll p-2 space-y-1">
          {state.records.map((r) => (
            <div
              key={r.id}
              className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 cursor-pointer text-[12px] ${
                r.id === activeRecord.id
                  ? 'bg-amber-500/20 border border-amber-500 text-amber-100'
                  : 'bg-[#25252b] border border-transparent text-zinc-300 hover:bg-[#2f2f37]'
              }`}
              onClick={() => onChange({ ...state, activeRecordId: r.id })}
            >
              <div className="min-w-0">
                <div className="font-medium truncate">{r.fullName}</div>
                <div className="text-[10px] font-mono text-zinc-400 truncate">{r.idNumber}</div>
              </div>
              {state.records.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const left = state.records.filter((x) => x.id !== r.id);
                    onChange({ ...state, records: left, activeRecordId: left[0].id });
                  }}
                  className="text-zinc-500 hover:text-red-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Center: Card Preview */}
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
                {s} Side
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  orientation: state.orientation === 'portrait' ? 'landscape' : 'portrait',
                })
              }
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[12px] text-zinc-200 capitalize"
            >
              {state.orientation}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportCurrent('png')}
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[11px] text-zinc-100"
            >
              <Download className="w-3 h-3 inline mr-1" />PNG
            </button>
            <button
              type="button"
              onClick={() => exportCurrent('pdf')}
              className="px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[11px] text-zinc-100"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => handleBatchPrintSheet('a4')}
              className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold"
            >
              <Printer className="w-3 h-3 inline mr-1" />Batch Print A4
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center p-6 overflow-auto gap-3">
          <canvas
            ref={canvasRef}
            className="max-h-[62vh] max-w-full rounded shadow-2xl border border-zinc-700 bg-white"
          />
          {statusMsg && <p className="text-[12px] text-amber-300">{statusMsg}</p>}
        </div>
      </div>

      {/* Right: Properties */}
      <div className="w-full lg:w-[300px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#303038] bg-[#1e1e22] overflow-y-auto studio-scroll p-3.5 space-y-3 text-[12px]">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold"
          >
            <Upload className="w-3.5 h-3.5" /> Photo
          </button>
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100"
          >
            <Upload className="w-3.5 h-3.5" /> Logo
          </button>
        </div>

        <div className="space-y-2 border-b border-[#32323a] pb-3">
          <div className="text-[11px] font-semibold text-amber-400">Card Style & Colors</div>
          <select
            value={state.bgTemplate}
            onChange={(e) => onChange({ ...state, bgTemplate: e.target.value as IdCardProjectState['bgTemplate'] })}
            className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1 text-zinc-100"
          >
            <option value="band">Classic Header Band</option>
            <option value="split">Diagonal Accent Split</option>
            <option value="clean">Minimal Clean</option>
            <option value="charcoal">Studio Dark Charcoal</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-zinc-400">
              Primary
              <input
                type="color"
                value={state.primaryColor}
                onChange={(e) => onChange({ ...state, primaryColor: e.target.value })}
                className="mt-1 w-full h-7 rounded bg-[#2a2a31] border border-[#3f3f49]"
              />
            </label>
            <label className="text-[11px] text-zinc-400">
              Accent
              <input
                type="color"
                value={state.accentColor}
                onChange={(e) => onChange({ ...state, accentColor: e.target.value })}
                className="mt-1 w-full h-7 rounded bg-[#2a2a31] border border-[#3f3f49]"
              />
            </label>
          </div>
        </div>

        <div className="space-y-1.5 border-b border-[#32323a] pb-3">
          <div className="text-[11px] font-semibold text-amber-400">Organization Header</div>
          <Field label="Organization" value={state.orgName} onChange={(v) => onChange({ ...state, orgName: v })} />
          <Field label="Subtitle" value={state.orgSubtitle} onChange={(v) => onChange({ ...state, orgSubtitle: v })} />
          <Field label="Address" value={state.orgAddress} onChange={(v) => onChange({ ...state, orgAddress: v })} />
          <Field label="Phone" value={state.orgPhone} onChange={(v) => onChange({ ...state, orgPhone: v })} />
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-amber-400">Holder Details</div>
          <Field label="Full Name" value={activeRecord.fullName} onChange={(v) => updateRecord({ fullName: v })} />
          <Field label="Class / Role" value={activeRecord.roleOrClass} onChange={(v) => updateRecord({ roleOrClass: v })} />
          <Field label="ID Number" value={activeRecord.idNumber} onChange={(v) => updateRecord({ idNumber: v })} />
          <Field label="Department" value={activeRecord.department} onChange={(v) => updateRecord({ department: v })} />
          <Field label="Phone" value={activeRecord.phone} onChange={(v) => updateRecord({ phone: v })} />
          <Field label="Blood Group" value={activeRecord.bloodGroup} onChange={(v) => updateRecord({ bloodGroup: v })} />
          <Field label="Date of Birth" value={activeRecord.dob} onChange={(v) => updateRecord({ dob: v })} />
          <Field label="Valid Thru" value={activeRecord.validThru} onChange={(v) => updateRecord({ validThru: v })} />
          <Field label="Address" value={activeRecord.address} onChange={(v) => updateRecord({ address: v })} />
          <Field label="QR Payload (optional)" value={activeRecord.qrText} onChange={(v) => updateRecord({ qrText: v })} />
        </div>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const ia = img.naturalWidth / Math.max(1, img.naturalHeight);
  const ta = w / h;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (ia > ta) {
    sw = img.naturalHeight * ta;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / ta;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (let n = 0; n < words.length; n++) {
    const test = line + words[n] + ' ';
    if (ctx.measureText(test).width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, cy);
      line = words[n] + ' ';
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line.trim(), x, cy);
}
