import React, { useMemo, useRef } from 'react';
import { jsPDF } from 'jspdf';
import { Plus, Trash2, Printer, Upload, FileDown } from 'lucide-react';
import { BillBookState } from '../types/studio';
import { readFileAsDataUrl } from '../utils/imageEngine';

interface BillBookModuleProps {
  state: BillBookState;
  onChange: (next: BillBookState) => void;
}

export const BillBookModule: React.FC<BillBookModuleProps> = ({ state, onChange }) => {
  const logoRef = useRef<HTMLInputElement | null>(null);
  const sigRef = useRef<HTMLInputElement | null>(null);

  const totals = useMemo(() => {
    const subtotal = state.items.reduce((sum, it) => sum + it.qty * it.rate, 0);
    const afterDiscount = Math.max(0, subtotal - state.discount);
    const gstAmount = state.gstMode === 'none' ? 0 : (afterDiscount * state.gstRate) / 100;
    const grandTotal = afterDiscount + gstAmount;
    return { subtotal, afterDiscount, gstAmount, grandTotal };
  }, [state.items, state.discount, state.gstMode, state.gstRate]);

  const updateItem = (id: string, patch: Partial<BillBookState['items'][number]>) => {
    onChange({
      ...state,
      items: state.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    });
  };

  const handleExportPdf = () => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const left = 16;
    const right = 194;
    let y = 18;

    pdf.setFillColor(state.template === 'modern' ? 24 : 39, state.template === 'modern' ? 24 : 39, state.template === 'modern' ? 27 : 42);
    pdf.rect(0, 0, 210, 30, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.text(state.companyName, left, 14);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.text(state.tagline, left, 21);
    pdf.text(`Ph: ${state.mobile} | ${state.email}`, right, 14, { align: 'right' });
    if (state.gstin) pdf.text(`GSTIN: ${state.gstin}`, right, 21, { align: 'right' });

    y = 42;
    pdf.setTextColor(20, 20, 20);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text(`Bill To: ${state.customerName}`, left, y);
    pdf.text(`Invoice #: ${state.invoiceNumber}`, right, y, { align: 'right' });
    y += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.text(`${state.customerPhone} · ${state.customerAddress}`, left, y);
    pdf.text(`Date: ${state.invoiceDate}`, right, y, { align: 'right' });
    y += 6;
    if (state.customerGstin) {
      pdf.text(`Customer GSTIN: ${state.customerGstin}`, left, y);
      y += 6;
    }

    y += 4;
    pdf.setFillColor(244, 244, 245);
    pdf.rect(left, y - 5, right - left, 8, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.text('#', left + 2, y);
    pdf.text('Description', left + 12, y);
    pdf.text('Qty', 132, y, { align: 'right' });
    pdf.text('Rate', 160, y, { align: 'right' });
    pdf.text('Amount', right - 2, y, { align: 'right' });
    y += 8;

    pdf.setFont('helvetica', 'normal');
    state.items.forEach((it, idx) => {
      pdf.text(String(idx + 1), left + 2, y);
      pdf.text(it.description, left + 12, y);
      pdf.text(String(it.qty), 132, y, { align: 'right' });
      pdf.text(it.rate.toFixed(2), 160, y, { align: 'right' });
      pdf.text((it.qty * it.rate).toFixed(2), right - 2, y, { align: 'right' });
      pdf.setDrawColor(228, 228, 231);
      pdf.line(left, y + 2.5, right, y + 2.5);
      y += 8;
    });

    y += 6;
    const tx = 132;
    pdf.text('Subtotal:', tx, y);
    pdf.text(`Rs. ${totals.subtotal.toFixed(2)}`, right - 2, y, { align: 'right' });
    y += 6;
    if (state.discount > 0) {
      pdf.text('Discount:', tx, y);
      pdf.text(`- Rs. ${state.discount.toFixed(2)}`, right - 2, y, { align: 'right' });
      y += 6;
    }
    if (state.gstMode === 'cgst_sgst') {
      pdf.text(`CGST (${state.gstRate / 2}%):`, tx, y);
      pdf.text(`Rs. ${(totals.gstAmount / 2).toFixed(2)}`, right - 2, y, { align: 'right' });
      y += 6;
      pdf.text(`SGST (${state.gstRate / 2}%):`, tx, y);
      pdf.text(`Rs. ${(totals.gstAmount / 2).toFixed(2)}`, right - 2, y, { align: 'right' });
      y += 6;
    } else if (state.gstMode === 'igst') {
      pdf.text(`IGST (${state.gstRate}%):`, tx, y);
      pdf.text(`Rs. ${totals.gstAmount.toFixed(2)}`, right - 2, y, { align: 'right' });
      y += 6;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text('Grand Total:', tx, y + 2);
    pdf.text(`Rs. ${totals.grandTotal.toFixed(2)}`, right - 2, y + 2, { align: 'right' });

    y += 22;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(state.notes, left, y);
    pdf.text(`For ${state.companyName}`, right, y, { align: 'right' });
    pdf.line(146, y + 18, right, y + 18);
    pdf.text(state.signatoryLabel, right, y + 23, { align: 'right' });

    pdf.save(`invoice_${state.invoiceNumber.replace(/[^a-z0-9]/gi, '_')}.pdf`);
  };

  return (
    <div className="h-full flex flex-col xl:flex-row overflow-hidden bg-[#141416]">
      <input
        ref={logoRef}
        type="file"
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          onChange({ ...state, logoDataUrl: await readFileAsDataUrl(f) });
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={sigRef}
        type="file"
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          onChange({ ...state, signatureDataUrl: await readFileAsDataUrl(f) });
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Left Editor */}
      <div className="no-print w-full xl:w-[340px] shrink-0 bg-[#1e1e22] border-b xl:border-b-0 xl:border-r border-[#303038] overflow-y-auto studio-scroll p-3.5 space-y-3 text-[12px]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-amber-400">Bill Template</span>
          <div className="flex gap-1">
            {(['classic', 'modern', 'compact'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ ...state, template: t })}
                className={`px-2 py-1 rounded text-[11px] capitalize ${
                  state.template === t ? 'bg-amber-500 text-zinc-950 font-semibold' : 'bg-[#2a2a31] text-zinc-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => logoRef.current?.click()}
            className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100 text-[11px]"
          >
            <Upload className="w-3 h-3 text-amber-400" /> Upload Logo
          </button>
          <button
            type="button"
            onClick={() => sigRef.current?.click()}
            className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100 text-[11px]"
          >
            <Upload className="w-3 h-3 text-amber-400" /> Signature PNG
          </button>
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2">
          <div className="text-[11px] font-semibold text-amber-400">Studio / Shop Details</div>
          <Field label="Company Name" value={state.companyName} onChange={(v) => onChange({ ...state, companyName: v })} />
          <Field label="Tagline" value={state.tagline} onChange={(v) => onChange({ ...state, tagline: v })} />
          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Mobile" value={state.mobile} onChange={(v) => onChange({ ...state, mobile: v })} />
            <Field label="GSTIN" value={state.gstin} onChange={(v) => onChange({ ...state, gstin: v })} />
          </div>
          <Field label="Email" value={state.email} onChange={(v) => onChange({ ...state, email: v })} />
          <Field label="Address" value={state.address} onChange={(v) => onChange({ ...state, address: v })} />
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2">
          <div className="text-[11px] font-semibold text-amber-400">Invoice & Customer</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Invoice No." value={state.invoiceNumber} onChange={(v) => onChange({ ...state, invoiceNumber: v })} />
            <Field label="Date" value={state.invoiceDate} onChange={(v) => onChange({ ...state, invoiceDate: v })} />
          </div>
          <Field label="Customer Name" value={state.customerName} onChange={(v) => onChange({ ...state, customerName: v })} />
          <Field label="Customer Phone" value={state.customerPhone} onChange={(v) => onChange({ ...state, customerPhone: v })} />
          <Field label="Customer Address" value={state.customerAddress} onChange={(v) => onChange({ ...state, customerAddress: v })} />
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2">
          <div className="text-[11px] font-semibold text-amber-400">Tax & Discount</div>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="text-[10px] text-zinc-400">
              GST Mode
              <select
                value={state.gstMode}
                onChange={(e) => onChange({ ...state, gstMode: e.target.value as BillBookState['gstMode'] })}
                className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-1 py-1 text-zinc-100"
              >
                <option value="cgst_sgst">CGST+SGST</option>
                <option value="igst">IGST</option>
                <option value="none">No GST</option>
              </select>
            </label>
            <label className="text-[10px] text-zinc-400">
              GST %
              <input
                type="number"
                value={state.gstRate}
                onChange={(e) => onChange({ ...state, gstRate: Math.max(0, Number(e.target.value) || 0) })}
                className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 font-mono text-zinc-100"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Discount (₹)
              <input
                type="number"
                value={state.discount}
                onChange={(e) => onChange({ ...state, discount: Math.max(0, Number(e.target.value) || 0) })}
                className="mt-0.5 w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 font-mono text-zinc-100"
              />
            </label>
          </div>
          <Field label="Notes / Terms" value={state.notes} onChange={(v) => onChange({ ...state, notes: v })} />
        </div>
      </div>

      {/* Right Live Printable Bill */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="no-print px-4 py-2 bg-[#1c1c20] border-b border-[#2e2e36] flex items-center justify-between gap-2">
          <span className="text-[12px] text-zinc-300 font-medium">Live Editable Bill Preview</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  items: [
                    ...state.items,
                    { id: `item_${Date.now()}`, description: 'New Service', qty: 1, rate: 50 },
                  ],
                })
              }
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[12px] text-zinc-100"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" /> Add Row
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex items-center gap-1 px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
            >
              <FileDown className="w-3.5 h-3.5" /> Export PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[12px] text-zinc-100"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto studio-scroll p-6 flex justify-center">
          <div
            className={`print-only-area bg-white text-zinc-900 shadow-2xl w-full ${
              state.template === 'compact' ? 'max-w-[440px]' : 'max-w-[760px]'
            } min-h-[600px] rounded-sm overflow-hidden border border-zinc-300`}
          >
            {/* Header */}
            <div
              className={`px-6 py-5 flex items-start justify-between gap-4 ${
                state.template === 'modern'
                  ? 'bg-zinc-900 text-white border-b-4 border-amber-500'
                  : 'bg-zinc-100 text-zinc-900 border-b border-zinc-300'
              }`}
            >
              <div className="flex items-start gap-3">
                {state.logoDataUrl && (
                  <img
                    src={state.logoDataUrl}
                    alt="Studio logo"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 object-contain rounded bg-white p-0.5"
                  />
                )}
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight">{state.companyName}</h2>
                  <p className="text-xs opacity-80">{state.tagline}</p>
                  <p className="text-[11px] opacity-75 mt-1">{state.address}</p>
                </div>
              </div>
              <div className="text-right text-[11px] font-mono tabular-nums space-y-0.5 shrink-0">
                <div className="font-bold text-amber-500">TAX INVOICE</div>
                <div>{state.mobile}</div>
                <div>{state.email}</div>
                {state.gstin && <div>GSTIN: {state.gstin}</div>}
              </div>
            </div>

            {/* Meta */}
            <div className="px-6 py-4 grid grid-cols-2 gap-4 border-b border-zinc-200 text-xs">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Bill To</div>
                <div className="font-semibold text-sm text-zinc-900 mt-0.5">{state.customerName}</div>
                <div className="text-zinc-600">{state.customerPhone}</div>
                <div className="text-zinc-600">{state.customerAddress}</div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div>
                  <span className="text-zinc-500">Invoice #: </span>
                  <span className="font-semibold">{state.invoiceNumber}</span>
                </div>
                <div className="mt-0.5">
                  <span className="text-zinc-500">Date: </span>
                  <span className="font-semibold">{state.invoiceDate}</span>
                </div>
              </div>
            </div>

            {/* Editable Table */}
            <div className="px-6 py-4">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-zinc-800 text-zinc-600">
                    <th className="py-2 text-left w-8">#</th>
                    <th className="py-2 text-left">Item Description</th>
                    <th className="py-2 text-right w-16">Qty</th>
                    <th className="py-2 text-right w-24">Rate (₹)</th>
                    <th className="py-2 text-right w-24">Total (₹)</th>
                    <th className="no-print py-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {state.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="py-2 font-mono text-zinc-500">{idx + 1}</td>
                      <td className="py-1.5 pr-2">
                        <input
                          type="text"
                          value={it.description}
                          onChange={(e) => updateItem(it.id, { description: e.target.value })}
                          className="w-full bg-transparent focus:bg-amber-50 rounded px-1 py-0.5 focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={it.qty}
                          onChange={(e) => updateItem(it.id, { qty: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full text-right font-mono tabular-nums bg-transparent focus:bg-amber-50 rounded px-1 py-0.5 focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={it.rate}
                          onChange={(e) => updateItem(it.id, { rate: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full text-right font-mono tabular-nums bg-transparent focus:bg-amber-50 rounded px-1 py-0.5 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums font-medium">
                        {(it.qty * it.rate).toFixed(2)}
                      </td>
                      <td className="no-print py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({ ...state, items: state.items.filter((x) => x.id !== it.id) })
                          }
                          className="text-zinc-400 hover:text-red-600"
                          title="Delete row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="mt-6 flex justify-end">
                <div className="w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Subtotal</span>
                    <span className="font-mono tabular-nums">₹ {totals.subtotal.toFixed(2)}</span>
                  </div>
                  {state.discount > 0 && (
                    <div className="flex justify-between text-zinc-700">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">- ₹ {state.discount.toFixed(2)}</span>
                    </div>
                  )}
                  {state.gstMode === 'cgst_sgst' && (
                    <>
                      <div className="flex justify-between text-zinc-600">
                        <span>CGST ({state.gstRate / 2}%)</span>
                        <span className="font-mono tabular-nums">₹ {(totals.gstAmount / 2).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-zinc-600">
                        <span>SGST ({state.gstRate / 2}%)</span>
                        <span className="font-mono tabular-nums">₹ {(totals.gstAmount / 2).toFixed(2)}</span>
                      </div>
                    </>
                  )}
                  {state.gstMode === 'igst' && (
                    <div className="flex justify-between text-zinc-600">
                      <span>IGST ({state.gstRate}%)</span>
                      <span className="font-mono tabular-nums">₹ {totals.gstAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t-2 border-zinc-900 font-bold text-sm">
                    <span>Grand Total</span>
                    <span className="font-mono tabular-nums">₹ {totals.grandTotal.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Footer & Signature */}
              <div className="mt-10 pt-4 border-t border-zinc-200 flex items-end justify-between gap-6 text-xs">
                <div className="max-w-sm text-zinc-600">
                  <div className="font-semibold text-zinc-800 mb-0.5">Terms & Notes</div>
                  <p>{state.notes}</p>
                </div>
                <div className="text-center w-44 shrink-0">
                  <div className="text-[11px] font-medium text-zinc-700 mb-2">For {state.companyName}</div>
                  {state.signatureDataUrl ? (
                    <img
                      src={state.signatureDataUrl}
                      alt="Signature"
                      referrerPolicy="no-referrer"
                      className="h-10 mx-auto object-contain mb-1"
                    />
                  ) : (
                    <div className="h-10" />
                  )}
                  <div className="border-t border-zinc-400 pt-1 text-[11px] text-zinc-600">
                    {state.signatoryLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>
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
    <span className="text-[10px] text-zinc-400">{label}</span>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
    />
  </label>
);
