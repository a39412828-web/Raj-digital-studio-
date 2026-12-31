import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  Sparkles,
  Download,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  Eraser,
  Paintbrush,
  Eye,
  Upload,
  Printer,
  Check,
  Scissors,
  Grid,
} from 'lucide-react';
import {
  DEFAULT_ADJUSTMENTS,
  getEffectivePassportDim,
  mmToUnit,
  PaperSizeId,
  PassportEditorState,
  PHOTO_SIZES,
  PhotoSizePreset,
  SAMPLE_PORTRAITS,
  SizeUnit,
  STUDIO_BG_SWATCHES,
  unitToMm,
} from '../types/studio';
import {
  canvasToBmpDataUrl,
  exportCanvasToTargetKb,
  readFileAsDataUrl,
  renderPassportCanvas,
  triggerDownload,
} from '../utils/imageEngine';
import { openImageInPhotoshop7 } from '../utils/desktopBridge';
import { getSuitThumbnailDataUrl, SUIT_TEMPLATES } from '../utils/suitTemplates';
import { exportSingleCanvasToPdf } from '../utils/printEngine';

export type InspectorTab = 'enhance' | 'background' | 'suit' | 'output';
export type BrushTool = 'pan' | 'erase' | 'restore' | 'redeye';

interface PassportModuleProps {
  state: PassportEditorState;
  inspectorTab: InspectorTab;
  brushTool: BrushTool;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  onChangeBrushTool: (tool: BrushTool) => void;
  onUpdateState: (updater: (prev: PassportEditorState) => PassportEditorState, pushUndo?: boolean) => void;
  onOpenPrintSheet: (
    paper: PaperSizeId,
    passportDataUrl: string,
    stampDataUrl: string,
    passportMeta: { widthMm: number; heightMm: number; label: string }
  ) => void;
  onOpenFileTriggerRef: React.MutableRefObject<(() => void) | null>;
  onExportPngForPsRef: React.MutableRefObject<(() => void) | null>;
  onAutoCorrect: () => void;
  maskClearToken: number;
  maskVersion: number;
  onBumpMaskVersion: () => void;
}

export const PassportModule: React.FC<PassportModuleProps> = ({
  state,
  inspectorTab,
  brushTool,
  onChangeInspectorTab,
  onChangeBrushTool,
  onUpdateState,
  onOpenPrintSheet,
  onOpenFileTriggerRef,
  onExportPngForPsRef,
  onAutoCorrect,
  maskClearToken,
  maskVersion,
  onBumpMaskVersion,
}) => {
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const passportPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const stampPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const suitInputRef = useRef<HTMLInputElement | null>(null);

  const [showGuides, setShowGuides] = useState(true);
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>('mm');
  const [brushSize, setBrushSize] = useState(22);
  const [redEyePoints, setRedEyePoints] = useState<Array<{ nx: number; ny: number; r: number }>>([]);
  const [kbReport, setKbReport] = useState<{ sizeKb: number; quality: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const drawingRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const suitThumbnails = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of SUIT_TEMPLATES) {
      if (s.id !== 'none') map[s.id] = getSuitThumbnailDataUrl(s.id);
    }
    return map;
  }, []);

  // Initialize offscreen manual mask canvas
  useEffect(() => {
    if (!maskCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 420;
      c.height = 540;
      maskCanvasRef.current = c;
    }
  }, []);

  useEffect(() => {
    if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
      onBumpMaskVersion();
    }
    setRedEyePoints([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maskClearToken, state.sourceDataUrl]);

  // Wire toolbox Open Photo & PS7 PNG handoff
  useEffect(() => {
    onOpenFileTriggerRef.current = () => fileInputRef.current?.click();
    onExportPngForPsRef.current = () => {
      void exportFullRes('png', 'studio_passport.png');
    };
  });

  // Render main canvas + separate Passport & Stamp live previews
  useEffect(() => {
    let cancelled = false;
    const renderAll = async () => {
      if (!mainCanvasRef.current) return;
      await renderPassportCanvas({
        targetCanvas: mainCanvasRef.current,
        state,
        outputWidthPx: 420,
        manualMaskCanvas: maskCanvasRef.current,
        redEyePoints,
        showGuides,
      });
      if (cancelled) return;

      if (passportPreviewRef.current) {
        await renderPassportCanvas({
          targetCanvas: passportPreviewRef.current,
          state,
          sizeOverride: state.preset,
          outputWidthPx: 180,
          manualMaskCanvas: maskCanvasRef.current,
          redEyePoints,
          showGuides: false,
        });
      }
      if (cancelled) return;

      if (stampPreviewRef.current) {
        await renderPassportCanvas({
          targetCanvas: stampPreviewRef.current,
          state,
          sizeOverride: 'stamp',
          outputWidthPx: 150,
          manualMaskCanvas: maskCanvasRef.current,
          redEyePoints,
          showGuides: false,
        });
      }
    };
    renderAll();
    return () => {
      cancelled = true;
    };
  }, [state, showGuides, maskVersion, redEyePoints]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onUpdateState(
        (prev) => ({
          ...prev,
          sourceName: file.name,
          sourceDataUrl: dataUrl,
          transform: { offsetX: 0, offsetY: 0, zoom: 1 },
        }),
        true
      );
      setStatusMsg(`Loaded ${file.name}`);
      setKbReport(null);
    } catch {
      setStatusMsg('Could not open that image file.');
    }
    e.target.value = '';
  };

  const handleSuitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onUpdateState(
        (prev) => ({
          ...prev,
          suit: { ...prev.suit, templateId: 'custom', customDataUrl: dataUrl },
        }),
        true
      );
      setStatusMsg(`Loaded custom suit PNG: ${file.name}`);
    } catch {
      setStatusMsg('Could not read suit PNG.');
    }
    e.target.value = '';
  };

  const paintMaskAt = (clientX: number, clientY: number) => {
    if (!mainCanvasRef.current || !maskCanvasRef.current) return;
    const rect = mainCanvasRef.current.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const mc = maskCanvasRef.current;
    const ctx = mc.getContext('2d');
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(nx * mc.width, ny * mc.height, brushSize, 0, Math.PI * 2);
    // Blue channel = erase, Red channel = restore
    ctx.fillStyle = brushTool === 'erase' ? 'rgba(0,0,255,1)' : 'rgba(255,0,0,1)';
    ctx.fill();
    onBumpMaskVersion();
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (brushTool === 'erase' || brushTool === 'restore') {
      drawingRef.current = true;
      paintMaskAt(e.clientX, e.clientY);
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (brushTool === 'redeye' && mainCanvasRef.current) {
      const rect = mainCanvasRef.current.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      setRedEyePoints((prev) => [...prev, { nx, ny, r: 0.045 }]);
      setStatusMsg('Applied red-eye spot reduction.');
    } else {
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        ox: state.transform.offsetX,
        oy: state.transform.offsetY,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if ((brushTool === 'erase' || brushTool === 'restore') && drawingRef.current) {
      paintMaskAt(e.clientX, e.clientY);
    } else if (panStartRef.current && mainCanvasRef.current) {
      const rect = mainCanvasRef.current.getBoundingClientRect();
      const dx = (e.clientX - panStartRef.current.x) / rect.width;
      const dy = (e.clientY - panStartRef.current.y) / rect.height;
      onUpdateState(
        (prev) => ({
          ...prev,
          transform: {
            ...prev.transform,
            offsetX: Math.max(-0.8, Math.min(0.8, panStartRef.current!.ox + dx)),
            offsetY: Math.max(-0.8, Math.min(0.8, panStartRef.current!.oy + dy)),
          },
        }),
        false
      );
    }
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current = false;
    panStartRef.current = null;
  };

  const getCurrentDimensionsMm = () => {
    if (state.preset === 'custom') {
      return { widthMm: state.customWidthMm, heightMm: state.customHeightMm };
    }
    const spec = PHOTO_SIZES[state.preset];
    return { widthMm: spec.widthMm, heightMm: spec.heightMm };
  };

  const exportFullRes = async (format: 'jpg' | 'png' | 'bmp' | 'pdf' | 'kb' | 'ps7', customName?: string) => {
    const { widthMm, heightMm } = getCurrentDimensionsMm();
    const outW = Math.round((widthMm / 25.4) * 300); // true 300 DPI
    const tmp = document.createElement('canvas');
    await renderPassportCanvas({
      targetCanvas: tmp,
      state,
      outputWidthPx: outW,
      manualMaskCanvas: maskCanvasRef.current,
      redEyePoints,
      showGuides: false,
    });

    const baseName = customName || `raj_${state.preset}_${Date.now()}`;
    if (format === 'png') {
      triggerDownload(tmp.toDataURL('image/png'), baseName.endsWith('.png') ? baseName : `${baseName}.png`);
      setStatusMsg('Saved 300 DPI PNG.');
    } else if (format === 'jpg') {
      triggerDownload(tmp.toDataURL('image/jpeg', 0.94), `${baseName}.jpg`);
      setStatusMsg('Saved 300 DPI JPG.');
    } else if (format === 'bmp') {
      const bmpUrl = canvasToBmpDataUrl(tmp);
      triggerDownload(bmpUrl, baseName.endsWith('.bmp') ? baseName : `${baseName}.bmp`);
      setStatusMsg('Saved 300 DPI 24-bit BMP (Photoshop 7.0 compatible).');
    } else if (format === 'ps7') {
      const bmpUrl = canvasToBmpDataUrl(tmp);
      const bmpName = baseName.endsWith('.bmp') ? baseName : `${baseName}.bmp`;
      const res = await openImageInPhotoshop7(bmpName, bmpUrl);
      if (res) {
        setStatusMsg(
          res.ok
            ? `Opened ${bmpName} in Photoshop 7.0.`
            : res.error || 'Could not launch Photoshop 7.0 automatically. BMP saved locally.'
        );
      } else {
        triggerDownload(bmpUrl, bmpName);
        setStatusMsg('Downloaded 24-bit BMP. Open it in Photoshop 7.0 (desktop app launches PS 7.0 directly).');
      }
    } else if (format === 'kb') {
      const res = exportCanvasToTargetKb(tmp, state.targetKb);
      setKbReport({ sizeKb: res.sizeKb, quality: res.quality });
      triggerDownload(res.dataUrl, `raj_${state.preset}_${state.targetKb}kb.jpg`);
      setStatusMsg(`Exported ${res.sizeKb} KB JPEG (quality ${res.quality}%).`);
    } else {
      exportSingleCanvasToPdf(tmp, widthMm, heightMm, `${baseName}.pdf`);
      setStatusMsg(`Saved ${widthMm}×${heightMm} mm PDF.`);
    }
    tmp.width = 0;
    tmp.height = 0;
  };

  const triggerPrintSheet = async (paper: PaperSizeId) => {
    const dimInfo = getEffectivePassportDim(state);
    const pCanvas = document.createElement('canvas');
    const sCanvas = document.createElement('canvas');
    await renderPassportCanvas({
      targetCanvas: pCanvas,
      state,
      sizeOverride: state.preset,
      outputWidthPx: Math.max(240, Math.round((dimInfo.widthMm / 25.4) * 300)),
      manualMaskCanvas: maskCanvasRef.current,
      redEyePoints,
      showGuides: false,
    });
    await renderPassportCanvas({
      targetCanvas: sCanvas,
      state,
      sizeOverride: 'stamp',
      outputWidthPx: 236,
      manualMaskCanvas: maskCanvasRef.current,
      redEyePoints,
      showGuides: false,
    });
    const pUrl = pCanvas.toDataURL('image/jpeg', 0.95);
    const sUrl = sCanvas.toDataURL('image/jpeg', 0.95);
    pCanvas.width = 0;
    sCanvas.width = 0;
    onOpenPrintSheet(paper, pUrl, sUrl, dimInfo);
  };

  const dim = getCurrentDimensionsMm();
  const dimInfo = getEffectivePassportDim(state);

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />
      <input
        ref={suitInputRef}
        type="file"
        accept="image/png,image/*"
        onChange={handleSuitUpload}
        className="hidden"
      />

      {/* Center Workspace: Photo Stage + Separate Passport & Stamp Previews */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#141416] overflow-hidden">
        {/* Compact Action Sub-bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#1c1c20] border-b border-[#2e2e35]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" /> Open Photo
            </button>
            <button
              type="button"
              onClick={onAutoCorrect}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3b3b45] border border-[#3f3f4a] text-zinc-100 text-[12px] font-medium whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Auto Fix
            </button>
            <div className="hidden sm:flex items-center gap-1 pl-1">
              {SAMPLE_PORTRAITS.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() =>
                    onUpdateState(
                      (prev) => ({
                        ...prev,
                        sourceName: sp.label,
                        sourceDataUrl: sp.url,
                        transform: { offsetX: 0, offsetY: 0, zoom: 1 },
                      }),
                      true
                    )
                  }
                  className={`px-2 py-1 rounded text-[11px] border whitespace-nowrap ${
                    state.sourceDataUrl === sp.url
                      ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                      : 'border-[#383842] bg-[#26262c] text-zinc-300 hover:bg-[#32323a]'
                  }`}
                >
                  {sp.id === 'man' ? 'Sample 1' : sp.id === 'woman' ? 'Sample 2' : 'Sample 3'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGuides((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] border whitespace-nowrap ${
                showGuides
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                  : 'border-[#383842] bg-[#26262c] text-zinc-300'
              }`}
            >
              <Grid className="w-3 h-3" /> Guides
            </button>
            <button
              type="button"
              onClick={() => onChangeInspectorTab('output')}
              className="text-[11px] font-mono tabular-nums text-amber-300 hover:text-amber-200 px-2 py-1 rounded border border-[#383842] bg-[#26262c] whitespace-nowrap"
              title="Click to customize photo width & height"
            >
              {dim.widthMm}×{dim.heightMm} mm · 300 DPI
            </button>
          </div>
        </div>

        {/* Main Canvas Stage + Side Previews */}
        <div className="flex-1 min-h-0 flex flex-col xl:flex-row items-center justify-center gap-6 p-4 overflow-auto">
          {/* Interactive Canvas */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative rounded border border-[#3f3f48] checker-bg p-2 shadow-2xl">
              <canvas
                ref={mainCanvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className={`max-h-[58vh] w-auto block touch-none ${
                  brushTool === 'pan'
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-crosshair'
                }`}
              />
            </div>

            {/* Position / Zoom Bar */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 bg-[#1e1e22] border border-[#34343c] rounded px-2.5 py-1.5">
              <IconBtn
                title="Move Left"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, offsetX: p.transform.offsetX - 0.03 },
                  }))
                }
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </IconBtn>
              <IconBtn
                title="Move Right"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, offsetX: p.transform.offsetX + 0.03 },
                  }))
                }
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </IconBtn>
              <IconBtn
                title="Move Up"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, offsetY: p.transform.offsetY - 0.03 },
                  }))
                }
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </IconBtn>
              <IconBtn
                title="Move Down"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, offsetY: p.transform.offsetY + 0.03 },
                  }))
                }
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </IconBtn>
              <div className="h-4 w-px bg-[#3a3a42] mx-1" />
              <IconBtn
                title="Zoom Out"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, zoom: Math.max(0.6, p.transform.zoom - 0.08) },
                  }))
                }
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </IconBtn>
              <span className="text-[11px] font-mono tabular-nums text-zinc-300 w-11 text-center">
                {Math.round(state.transform.zoom * 100)}%
              </span>
              <IconBtn
                title="Zoom In"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { ...p.transform, zoom: Math.min(2.6, p.transform.zoom + 0.08) },
                  }))
                }
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </IconBtn>
              <IconBtn
                title="Reset Position"
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    transform: { offsetX: 0, offsetY: 0, zoom: 1 },
                  }))
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </IconBtn>
            </div>
            {statusMsg && <p className="text-[12px] text-amber-300">{statusMsg}</p>}
          </div>

          {/* Separate Passport & Stamp Previews */}
          <div className="flex xl:flex-col items-start gap-4 shrink-0">
            <div className="rounded border border-[#34343c] bg-[#1e1e22] p-3 flex flex-col items-center gap-2">
              <div className="w-full flex items-center justify-between text-[11px] gap-2">
                <span className="font-semibold text-amber-400">{dimInfo.label} Preview</span>
                <span className="font-mono text-zinc-400">
                  {dimInfo.widthMm}×{dimInfo.heightMm} mm
                </span>
              </div>
              <canvas
                ref={passportPreviewRef}
                className="w-[126px] h-auto border border-zinc-600 bg-white shadow"
              />
            </div>

            <div className="rounded border border-[#34343c] bg-[#1e1e22] p-3 flex flex-col items-center gap-2">
              <div className="w-full flex items-center justify-between text-[11px] gap-2">
                <span className="font-semibold text-amber-400">Stamp Preview</span>
                <span className="font-mono text-zinc-400">20×25 mm</span>
              </div>
              <canvas
                ref={stampPreviewRef}
                className="w-[96px] h-auto border border-zinc-600 bg-white shadow"
              />
            </div>

            {/* Print Shortcut Buttons */}
            <div className="rounded border border-[#34343c] bg-[#1e1e22] p-3 w-full space-y-2">
              <div className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                Print Layouts
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['4x6', '5x7', '6x8', '8x10', 'a4'] as PaperSizeId[]).map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => triggerPrintSheet(pid)}
                    className="px-2 py-1.5 rounded bg-[#2d2d35] hover:bg-amber-500 hover:text-zinc-950 border border-[#3f3f49] text-[11px] font-mono font-semibold text-zinc-100 transition-colors"
                  >
                    {pid.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Studio Inspector Panel */}
      <div className="w-full lg:w-[310px] shrink-0 bg-[#1e1e22] border-t lg:border-t-0 lg:border-l border-[#333339] flex flex-col min-h-0">
        {/* Inspector Tabs */}
        <div className="grid grid-cols-4 border-b border-[#34343c] bg-[#25252b]">
          {(
            [
              { id: 'enhance', label: 'Enhance' },
              { id: 'background', label: 'BG' },
              { id: 'suit', label: 'Suit' },
              { id: 'output', label: 'Output' },
            ] as Array<{ id: InspectorTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeInspectorTab(t.id)}
              className={`py-2.5 text-[12px] font-semibold transition-colors border-b-2 ${
                inspectorTab === t.id
                  ? 'border-amber-500 text-amber-400 bg-[#1e1e22]'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-4">
          {inspectorTab === 'enhance' && (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onAutoCorrect}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Auto Correct
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState((p) => ({ ...p, adjustments: { ...DEFAULT_ADJUSTMENTS } }), true)
                  }
                  className="px-2.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#40404a] text-[12px] text-zinc-200"
                >
                  Reset
                </button>
              </div>

              <SliderRow
                label="Smooth Skin"
                value={state.adjustments.smoothSkin}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, smoothSkin: v } }))
                }
              />
              <SliderRow
                label="Brightness"
                value={state.adjustments.brightness}
                min={-60}
                max={60}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, brightness: v } }))
                }
              />
              <SliderRow
                label="Contrast"
                value={state.adjustments.contrast}
                min={-50}
                max={60}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, contrast: v } }))
                }
              />
              <SliderRow
                label="Exposure"
                value={state.adjustments.exposure}
                min={-50}
                max={50}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, exposure: v } }))
                }
              />
              <SliderRow
                label="White Balance (Warmth)"
                value={state.adjustments.warmth}
                min={-50}
                max={50}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, warmth: v } }))
                }
              />
              <SliderRow
                label="Saturation"
                value={state.adjustments.saturation}
                min={-100}
                max={80}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, saturation: v } }))
                }
              />
              <SliderRow
                label="Sharpness"
                value={state.adjustments.sharpness}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, sharpness: v } }))
                }
              />
              <SliderRow
                label="Rotation (°)"
                value={state.adjustments.rotation}
                min={-30}
                max={30}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, rotation: v } }))
                }
              />

              <div className="border-t border-[#32323a] pt-3 space-y-2.5">
                <div className="text-[11px] font-semibold text-amber-400">Color Balance</div>
                <SliderRow
                  label="Red"
                  value={state.adjustments.redBalance}
                  min={-40}
                  max={40}
                  onChange={(v) =>
                    onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, redBalance: v } }))
                  }
                />
                <SliderRow
                  label="Green"
                  value={state.adjustments.greenBalance}
                  min={-40}
                  max={40}
                  onChange={(v) =>
                    onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, greenBalance: v } }))
                  }
                />
                <SliderRow
                  label="Blue"
                  value={state.adjustments.blueBalance}
                  min={-40}
                  max={40}
                  onChange={(v) =>
                    onUpdateState((p) => ({ ...p, adjustments: { ...p.adjustments, blueBalance: v } }))
                  }
                />
              </div>

              <div className="border-t border-[#32323a] pt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState(
                      (p) => ({ ...p, adjustments: { ...p.adjustments, grayscale: !p.adjustments.grayscale } }),
                      true
                    )
                  }
                  className={`flex-1 py-1.5 rounded border text-[12px] font-medium ${
                    state.adjustments.grayscale
                      ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                      : 'bg-[#2c2c34] border-[#3f3f4a] text-zinc-200'
                  }`}
                >
                  Black & White
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBrushTool(brushTool === 'redeye' ? 'pan' : 'redeye')}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded border text-[12px] font-medium ${
                    brushTool === 'redeye'
                      ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                      : 'bg-[#2c2c34] border-[#3f3f4a] text-zinc-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> Red-Eye
                </button>
              </div>
              {redEyePoints.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRedEyePoints([])}
                  className="w-full text-[11px] text-zinc-400 hover:text-amber-300 underline"
                >
                  Clear {redEyePoints.length} red-eye correction(s)
                </button>
              )}
            </>
          )}

          {inspectorTab === 'background' && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState(
                      (p) => ({
                        ...p,
                        background: { ...p.background, prepared: true, enabled: true, mode: 'solid' },
                      }),
                      true
                    )
                  }
                  className="flex items-center justify-center gap-1 py-2 rounded bg-[#2e2e36] hover:bg-[#3a3a44] border border-[#42424d] text-[12px] font-medium text-zinc-100"
                >
                  <Scissors className="w-3.5 h-3.5 text-amber-400" /> Prepare
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeBrushTool('pan');
                    onUpdateState(
                      (p) => ({
                        ...p,
                        background: { ...p.background, prepared: false, enabled: true, mode: 'solid' },
                      }),
                      true
                    );
                    setStatusMsg('Background applied.');
                  }}
                  className="flex items-center justify-center gap-1 py-2 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
                >
                  <Check className="w-3.5 h-3.5" /> Done
                </button>
              </div>

              <label className="flex items-center gap-2 text-[12px] text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.background.enabled}
                  onChange={(e) =>
                    onUpdateState(
                      (p) => ({
                        ...p,
                        background: {
                          ...p.background,
                          enabled: e.target.checked,
                          mode: e.target.checked ? 'solid' : 'original',
                        },
                      }),
                      true
                    )
                  }
                  className="accent-amber-500"
                />
                Enable automatic background replacement
              </label>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-amber-400">Studio Background Colors</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {STUDIO_BG_SWATCHES.map((sw) => {
                    const active =
                      state.background.enabled &&
                      state.background.color.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() =>
                          onUpdateState(
                            (p) => ({
                              ...p,
                              background: {
                                ...p.background,
                                enabled: true,
                                mode: 'solid',
                                color: sw.hex,
                              },
                            }),
                            true
                          )
                        }
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[11px] ${
                          active
                            ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                            : 'border-[#3b3b44] bg-[#2a2a31] text-zinc-200 hover:bg-[#34343d]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-black/30 shrink-0"
                          style={{ backgroundColor: sw.hex }}
                        />
                        {sw.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] text-zinc-300">Custom color</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-zinc-400">{state.background.color}</span>
                    <input
                      type="color"
                      value={state.background.color}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          background: {
                            ...p.background,
                            enabled: true,
                            mode: 'solid',
                            color: e.target.value,
                          },
                        }))
                      }
                      className="w-8 h-7 rounded bg-[#2a2a31] border border-[#3f3f4a] p-0.5"
                    />
                  </div>
                </div>
              </div>

              <SliderRow
                label="Detection Tolerance"
                value={state.background.tolerance}
                min={8}
                max={90}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, background: { ...p.background, tolerance: v } }))
                }
              />
              <SliderRow
                label="Edge Refinement"
                value={state.background.edgeFeather}
                min={0}
                max={60}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, background: { ...p.background, edgeFeather: v } }))
                }
              />
              <SliderRow
                label="Hair-Edge Preservation"
                value={state.background.hairPreserve}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateState((p) => ({ ...p, background: { ...p.background, hairPreserve: v } }))
                }
              />

              <div className="border-t border-[#32323a] pt-3 space-y-2">
                <div className="text-[11px] font-semibold text-amber-400">Manual Cutout Brush</div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeBrushTool('pan')}
                    className={`py-1.5 rounded border text-[11px] ${
                      brushTool === 'pan'
                        ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                        : 'bg-[#2c2c34] border-[#3f3f4a] text-zinc-200'
                    }`}
                  >
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeBrushTool('erase')}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] ${
                      brushTool === 'erase'
                        ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                        : 'bg-[#2c2c34] border-[#3f3f4a] text-zinc-200'
                    }`}
                  >
                    <Eraser className="w-3 h-3" /> Erase
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeBrushTool('restore')}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] ${
                      brushTool === 'restore'
                        ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                        : 'bg-[#2c2c34] border-[#3f3f4a] text-zinc-200'
                    }`}
                  >
                    <Paintbrush className="w-3 h-3" /> Restore
                  </button>
                </div>
                <SliderRow
                  label="Brush Size (px)"
                  value={brushSize}
                  min={5}
                  max={60}
                  onChange={setBrushSize}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (maskCanvasRef.current) {
                      const ctx = maskCanvasRef.current.getContext('2d');
                      ctx?.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
                      onBumpMaskVersion();
                      setStatusMsg('Cleared manual cutout brush strokes.');
                    }
                  }}
                  className="w-full py-1.5 rounded bg-[#2a2a31] hover:bg-[#36363f] border border-[#3f3f49] text-[11px] text-zinc-300"
                >
                  Clear Manual Brush Mask
                </button>
              </div>
            </>
          )}

          {inspectorTab === 'suit' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-amber-400">Formal Suit & Shirt</span>
                <button
                  type="button"
                  onClick={() => suitInputRef.current?.click()}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-[11px] text-zinc-200"
                >
                  <Upload className="w-3 h-3" /> Custom PNG
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {SUIT_TEMPLATES.map((tpl) => {
                  const active = state.suit.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onUpdateState(
                          (p) => ({
                            ...p,
                            suit: {
                              ...p.suit,
                              templateId: tpl.id,
                            },
                          }),
                          true
                        )
                      }
                      className={`flex flex-col items-center gap-1 p-1.5 rounded border text-[11px] transition-colors ${
                        active
                          ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                          : 'border-[#383842] bg-[#26262c] text-zinc-300 hover:bg-[#31313a]'
                      }`}
                    >
                      <div className="w-full h-14 checker-bg rounded-sm flex items-center justify-center overflow-hidden">
                        {tpl.id === 'none' ? (
                          <span className="text-[10px] text-zinc-400">No Suit</span>
                        ) : (
                          <img
                            src={suitThumbnails[tpl.id]}
                            alt={tpl.label}
                            referrerPolicy="no-referrer"
                            className="h-full w-auto object-contain"
                          />
                        )}
                      </div>
                      <span className="truncate w-full text-center">{tpl.label}</span>
                    </button>
                  );
                })}
              </div>

              {state.suit.templateId !== 'none' && (
                <div className="border-t border-[#32323a] pt-3 space-y-2.5">
                  <div className="text-[11px] font-semibold text-amber-400">Manual Suit Alignment</div>
                  <SliderRow
                    label="Vertical / Neck Position"
                    value={Math.round(state.suit.y * 100)}
                    min={0}
                    max={65}
                    onChange={(v) =>
                      onUpdateState((p) => ({ ...p, suit: { ...p.suit, y: v / 100 } }))
                    }
                  />
                  <SliderRow
                    label="Horizontal Shift"
                    value={Math.round(state.suit.x * 100)}
                    min={-30}
                    max={30}
                    onChange={(v) =>
                      onUpdateState((p) => ({ ...p, suit: { ...p.suit, x: v / 100 } }))
                    }
                  />
                  <SliderRow
                    label="Size / Scale (%)"
                    value={Math.round(state.suit.scale * 100)}
                    min={50}
                    max={170}
                    onChange={(v) =>
                      onUpdateState((p) => ({ ...p, suit: { ...p.suit, scale: v / 100 } }))
                    }
                  />
                  <SliderRow
                    label="Shoulder Width (%)"
                    value={Math.round(state.suit.shoulderWidth * 100)}
                    min={70}
                    max={140}
                    onChange={(v) =>
                      onUpdateState((p) => ({ ...p, suit: { ...p.suit, shoulderWidth: v / 100 } }))
                    }
                  />
                  <SliderRow
                    label="Tilt / Rotation (°)"
                    value={state.suit.rotation}
                    min={-20}
                    max={20}
                    onChange={(v) =>
                      onUpdateState((p) => ({ ...p, suit: { ...p.suit, rotation: v } }))
                    }
                  />
                </div>
              )}
            </>
          )}

          {inspectorTab === 'output' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold text-amber-400">Photo Size Preset</div>
                  <div className="flex items-center rounded bg-[#2a2a31] border border-[#3d3d46] p-0.5 text-[10px]">
                    {(['mm', 'cm', 'in'] as SizeUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setSizeUnit(u)}
                        className={`px-1.5 py-0.5 rounded font-mono ${
                          sizeUnit === u ? 'bg-amber-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['passport', 'stamp', 'b2', 'visa_us', 'custom'] as PhotoSizePreset[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onUpdateState((p) => ({ ...p, preset: k }), true)}
                      className={`px-2 py-1.5 rounded border text-[11px] text-left ${
                        state.preset === k
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200 font-semibold'
                          : 'border-[#3a3a44] bg-[#2a2a31] text-zinc-200'
                      }`}
                    >
                      {PHOTO_SIZES[k].label}
                    </button>
                  ))}
                </div>

                <div className="rounded bg-[#25252b] border border-[#383842] p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300 font-medium">Custom Photo Dimensions ({sizeUnit})</span>
                    <span className="font-mono text-zinc-500">
                      {dim.widthMm}×{dim.heightMm} mm
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-zinc-400">
                      Width ({sizeUnit})
                      <input
                        type="number"
                        step={sizeUnit === 'mm' ? 1 : 0.1}
                        min={sizeUnit === 'mm' ? 10 : sizeUnit === 'cm' ? 1 : 0.4}
                        value={mmToUnit(dim.widthMm, sizeUnit)}
                        onChange={(e) => {
                          const raw = Number(e.target.value) || 0;
                          const mm = Math.max(10, Math.min(200, Math.round(unitToMm(raw, sizeUnit) * 10) / 10));
                          onUpdateState((p) => ({
                            ...p,
                            preset: 'custom',
                            customWidthMm: mm,
                            customHeightMm: p.preset === 'custom' ? p.customHeightMm : dim.heightMm,
                          }));
                        }}
                        className="mt-1 w-full rounded bg-[#1b1b1f] border border-[#3f3f49] px-2 py-1 font-mono tabular-nums text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                      />
                    </label>
                    <label className="text-[10px] text-zinc-400">
                      Height ({sizeUnit})
                      <input
                        type="number"
                        step={sizeUnit === 'mm' ? 1 : 0.1}
                        min={sizeUnit === 'mm' ? 10 : sizeUnit === 'cm' ? 1 : 0.4}
                        value={mmToUnit(dim.heightMm, sizeUnit)}
                        onChange={(e) => {
                          const raw = Number(e.target.value) || 0;
                          const mm = Math.max(10, Math.min(250, Math.round(unitToMm(raw, sizeUnit) * 10) / 10));
                          onUpdateState((p) => ({
                            ...p,
                            preset: 'custom',
                            customWidthMm: p.preset === 'custom' ? p.customWidthMm : dim.widthMm,
                            customHeightMm: mm,
                          }));
                        }}
                        className="mt-1 w-full rounded bg-[#1b1b1f] border border-[#3f3f49] px-2 py-1 font-mono tabular-nums text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Name & Date */}
              <div className="border-t border-[#32323a] pt-3 space-y-2">
                <label className="flex items-center gap-2 text-[12px] font-semibold text-amber-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.nameDate.enabled}
                    onChange={(e) =>
                      onUpdateState(
                        (p) => ({ ...p, nameDate: { ...p.nameDate, enabled: e.target.checked } }),
                        true
                      )
                    }
                    className="accent-amber-500"
                  />
                  Print Name & Date Strip
                </label>
                {state.nameDate.enabled && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Applicant Name"
                      value={state.nameDate.name}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          nameDate: { ...p.nameDate, name: e.target.value },
                        }))
                      }
                      className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2.5 py-1.5 text-[12px] text-zinc-100"
                    />
                    <input
                      type="text"
                      placeholder="Date (DD/MM/YYYY)"
                      value={state.nameDate.date}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          nameDate: { ...p.nameDate, date: e.target.value },
                        }))
                      }
                      className="w-full rounded bg-[#2a2a31] border border-[#3f3f49] px-2.5 py-1.5 text-[12px] font-mono text-zinc-100"
                    />
                    <SliderRow
                      label="Font Size"
                      value={state.nameDate.fontSize}
                      min={14}
                      max={34}
                      onChange={(v) =>
                        onUpdateState((p) => ({
                          ...p,
                          nameDate: { ...p.nameDate, fontSize: v },
                        }))
                      }
                    />
                  </div>
                )}
              </div>

              {/* Border */}
              <div className="border-t border-[#32323a] pt-3 flex items-center justify-between">
                <label className="flex items-center gap-2 text-[12px] text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.borderEnabled}
                    onChange={(e) =>
                      onUpdateState((p) => ({ ...p, borderEnabled: e.target.checked }), true)
                    }
                    className="accent-amber-500"
                  />
                  Photo Border
                </label>
                <input
                  type="color"
                  value={state.borderColor}
                  onChange={(e) => onUpdateState((p) => ({ ...p, borderColor: e.target.value }))}
                  className="w-8 h-6 rounded bg-[#2a2a31] border border-[#3f3f4a]"
                />
              </div>

              {/* Target KB Compressor */}
              <div className="border-t border-[#32323a] pt-3 space-y-2">
                <div className="text-[11px] font-semibold text-amber-400">JPEG Target KB Size</div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={state.targetKb}
                    onChange={(e) =>
                      onUpdateState((p) => ({ ...p, targetKb: Math.max(10, Number(e.target.value) || 50) }))
                    }
                    className="w-20 rounded bg-[#2a2a31] border border-[#3f3f49] px-2 py-1.5 text-[12px] font-mono tabular-nums text-zinc-100"
                  />
                  <span className="text-[11px] text-zinc-400">KB</span>
                  <button
                    type="button"
                    onClick={() => exportFullRes('kb')}
                    className="flex-1 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
                  >
                    Export KB JPG
                  </button>
                </div>
                <div className="flex gap-1">
                  {[20, 35, 50, 100].map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => onUpdateState((p) => ({ ...p, targetKb: kb }))}
                      className="flex-1 py-1 rounded bg-[#2a2a31] hover:bg-[#36363f] border border-[#3d3d46] text-[10px] font-mono text-zinc-300"
                    >
                      {kb} KB
                    </button>
                  ))}
                </div>
                {kbReport && (
                  <p className="text-[11px] font-mono text-amber-300">
                    Last output: {kbReport.sizeKb} KB · {kbReport.quality}% quality
                  </p>
                )}
              </div>

              {/* Direct Single Exports */}
              <div className="border-t border-[#32323a] pt-3 space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => exportFullRes('jpg')}
                    className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3c3c46] border border-[#42424d] text-[11px] font-medium text-zinc-100"
                  >
                    <Download className="w-3 h-3" /> JPG
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFullRes('png')}
                    className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3c3c46] border border-[#42424d] text-[11px] font-medium text-zinc-100"
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFullRes('bmp')}
                    className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3c3c46] border border-[#42424d] text-[11px] font-medium text-zinc-100"
                  >
                    <Download className="w-3 h-3" /> BMP
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFullRes('pdf')}
                    className="flex items-center justify-center gap-1 py-1.5 rounded bg-[#2e2e36] hover:bg-[#3c3c46] border border-[#42424d] text-[11px] font-medium text-zinc-100"
                  >
                    <Download className="w-3 h-3" /> PDF
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => exportFullRes('ps7')}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#32323c] hover:bg-[#40404c] border border-amber-500/40 text-[11px] font-semibold text-amber-300"
                >
                  Open Exported BMP in Photoshop 7.0
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-zinc-300">{label}</span>
      <span className="font-mono tabular-nums text-amber-300">{value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);

const IconBtn: React.FC<{
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, onClick, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="p-1.5 rounded bg-[#2b2b32] hover:bg-[#3a3a44] border border-[#3e3e48] text-zinc-200"
  >
    {children}
  </button>
);
