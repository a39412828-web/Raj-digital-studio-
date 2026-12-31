import React, { useRef, useState } from 'react';
import {
  Camera,
  Layers,
  CreditCard,
  Printer,
  Briefcase,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Sparkles,
  Droplets,
  Shirt,
  Contrast,
  Type,
  HardDriveDownload,
  Pin,
  Minimize2,
  Maximize2,
  Move,
  GripHorizontal,
  ChevronDown,
  ChevronRight,
  Wand2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Undo2,
  Redo2,
  Scissors,
  Check,
  PanelLeftClose,
} from 'lucide-react';
import {
  PaperSizeId,
  STUDIO_BG_SWATCHES,
  StudioModule,
} from '../types/studio';
import { DockPreferences } from '../utils/storage';

export type QuickAction =
  | 'open_photo'
  | 'auto_correct'
  | 'smooth_skin'
  | 'toggle_manual'
  | 'toggle_suit'
  | 'size_passport'
  | 'size_stamp'
  | 'size_b2'
  | 'size_custom'
  | 'toggle_bw'
  | 'toggle_namedate'
  | 'open_kb'
  | 'bg_prepare'
  | 'bg_done'
  | 'bg_remove'
  | 'bg_restore_mode'
  | 'bg_erase_mode'
  | 'move_up'
  | 'move_down'
  | 'move_left'
  | 'move_right'
  | 'zoom_in'
  | 'zoom_out'
  | 'reset_pos'
  | 'undo'
  | 'redo';

interface ToolboxDockProps {
  activeModule: StudioModule;
  onSelectModule: (m: StudioModule) => void;
  dockPrefs: DockPreferences;
  onUpdateDockPrefs: (next: DockPreferences) => void;
  onQuickAction: (action: QuickAction) => void;
  onBgColorPick: (hex: string) => void;
  currentBgColor: string;
  bgEnabled: boolean;
  bgPrepared: boolean;
  isBw: boolean;
  isNameDate: boolean;
  currentPreset: string;
  canUndo: boolean;
  canRedo: boolean;
  onOpenPrintShortcut: (paper: PaperSizeId) => void;
  onOpenProjects: () => void;
  onOpenPhotoshop: () => void;
}

const MODULE_ITEMS: Array<{ id: StudioModule; label: string; icon: React.ReactNode }> = [
  { id: 'passport', label: 'Passport Studio', icon: <Camera className="w-3.5 h-3.5" /> },
  { id: 'batch', label: 'Batch Passport', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'idcard', label: 'ID Card Studio', icon: <CreditCard className="w-3.5 h-3.5" /> },
  { id: 'pvc', label: 'PVC & Normal Print', icon: <Printer className="w-3.5 h-3.5" /> },
  { id: 'business', label: 'Business Card', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'billbook', label: 'Bill Book (GST)', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  { id: 'cv', label: 'CV / Resume', icon: <FileText className="w-3.5 h-3.5" /> },
];

export const ToolboxDock: React.FC<ToolboxDockProps> = ({
  activeModule,
  onSelectModule,
  dockPrefs,
  onUpdateDockPrefs,
  onQuickAction,
  onBgColorPick,
  currentBgColor,
  bgEnabled,
  bgPrepared,
  isBw,
  isNameDate,
  currentPreset,
  canUndo,
  canRedo,
  onOpenPrintShortcut,
  onOpenProjects,
  onOpenPhotoshop,
}) => {
  const [openGroups, setOpenGroups] = useState({
    modules: true,
    passport: true,
    background: true,
    position: false,
    print: true,
  });

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; origW: number } | null>(null);

  const toggleGroup = (key: keyof typeof openGroups) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const startDrag = (e: React.MouseEvent) => {
    if (!dockPrefs.floating) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: dockPrefs.posX,
      origY: dockPrefs.posY,
    };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const nx = Math.max(4, Math.min(window.innerWidth - 180, dragRef.current.origX + (ev.clientX - dragRef.current.startX)));
      const ny = Math.max(4, Math.min(window.innerHeight - 60, dragRef.current.origY + (ev.clientY - dragRef.current.startY)));
      onUpdateDockPrefs({ ...dockPrefs, posX: nx, posY: ny });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizeRef.current = { startX: e.clientX, origW: dockPrefs.width };
    const onMove = (ev: MouseEvent) => {
      if (!resizeRef.current) return;
      const nw = Math.max(210, Math.min(340, resizeRef.current.origW + (ev.clientX - resizeRef.current.startX)));
      onUpdateDockPrefs({ ...dockPrefs, width: nw });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (dockPrefs.minimized) {
    return (
      <div
        className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded bg-[#222226] border border-amber-500/70 px-3 py-2 shadow-xl"
      >
        <span className="text-xs font-semibold tracking-wide text-amber-400">Raj Toolbox</span>
        <button
          type="button"
          onClick={() => onUpdateDockPrefs({ ...dockPrefs, minimized: false })}
          className="flex items-center gap-1 rounded bg-[#36363c] hover:bg-[#46464f] px-2 py-1 text-[11px] font-medium text-zinc-100 whitespace-nowrap"
          title="Restore Toolbox"
        >
          <Maximize2 className="w-3 h-3" />
          Restore
        </button>
      </div>
    );
  }

  const wrapperClass = dockPrefs.floating
    ? `no-print fixed ${dockPrefs.alwaysOnTop ? 'z-50' : 'z-20'} max-h-[calc(100vh-24px)] rounded border border-[#45454d] bg-[#1e1e22] shadow-2xl flex flex-col overflow-hidden`
    : 'no-print relative h-full shrink-0 border-r border-[#333339] bg-[#1e1e22] flex flex-col overflow-hidden';

  const wrapperStyle: React.CSSProperties = dockPrefs.floating
    ? { left: dockPrefs.posX, top: dockPrefs.posY, width: dockPrefs.width }
    : { width: dockPrefs.width };

  return (
    <aside className={wrapperClass} style={wrapperStyle}>
      {/* Compact PTK-style Title Bar */}
      <div
        onMouseDown={startDrag}
        className={`flex items-center justify-between gap-1 px-2.5 py-2 bg-[#2a2a30] border-b border-[#3a3a42] select-none ${
          dockPrefs.floating ? 'cursor-move' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {dockPrefs.floating && <GripHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
          <span className="font-display text-[11px] font-bold tracking-wider text-amber-400 truncate uppercase">
            Studio Toolbox
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateDockPrefs({ ...dockPrefs, alwaysOnTop: !dockPrefs.alwaysOnTop })}
            className={`p-1 rounded transition-colors ${
              dockPrefs.alwaysOnTop
                ? 'bg-amber-500/20 text-amber-400'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#3a3a42]'
            }`}
            title={dockPrefs.alwaysOnTop ? 'Always on top enabled' : 'Pin always on top'}
          >
            <Pin className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateDockPrefs({ ...dockPrefs, floating: !dockPrefs.floating })}
            className={`p-1 rounded transition-colors ${
              dockPrefs.floating
                ? 'bg-amber-500/20 text-amber-400'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#3a3a42]'
            }`}
            title={dockPrefs.floating ? 'Dock toolbox to left side' : 'Detach as floating toolbox'}
          >
            {dockPrefs.floating ? <PanelLeftClose className="w-3 h-3" /> : <Move className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => onUpdateDockPrefs({ ...dockPrefs, minimized: true })}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#3a3a42]"
            title="Minimize toolbox"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Scrollable Tool Groups */}
      <div className="flex-1 overflow-y-auto studio-scroll p-2 space-y-2">
        {/* Undo / Redo + Utility Strip */}
        <div className="grid grid-cols-4 gap-1">
          <ToolBtn
            icon={<Undo2 className="w-3 h-3" />}
            label="Undo"
            disabled={!canUndo}
            onClick={() => onQuickAction('undo')}
            compact
          />
          <ToolBtn
            icon={<Redo2 className="w-3 h-3" />}
            label="Redo"
            disabled={!canRedo}
            onClick={() => onQuickAction('redo')}
            compact
          />
          <ToolBtn
            icon={<FolderOpen className="w-3 h-3" />}
            label="Files"
            onClick={onOpenProjects}
            compact
          />
          <ToolBtn
            icon={<Wand2 className="w-3 h-3" />}
            label="PS 7.0"
            onClick={onOpenPhotoshop}
            compact
          />
        </div>

        {/* Section 1: Studio Modules */}
        <SectionHeader
          title="Toolkit Modules"
          open={openGroups.modules}
          onToggle={() => toggleGroup('modules')}
        />
        {openGroups.modules && (
          <div className="space-y-1">
            {MODULE_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectModule(item.id)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[12px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-[#2c2c32] text-zinc-200 hover:bg-[#3a3a42] border border-[#3a3a42]'
                  }`}
                >
                  <span className={active ? 'text-zinc-950' : 'text-amber-400'}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Section 2: Passport One-Click Actions */}
        <SectionHeader
          title="Passport Actions"
          open={openGroups.passport}
          onToggle={() => toggleGroup('passport')}
        />
        {openGroups.passport && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onQuickAction('open_photo')}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open Photo
            </button>
            <div className="grid grid-cols-2 gap-1">
              <ToolBtn
                icon={<Sparkles className="w-3 h-3 text-amber-400" />}
                label="Auto Fix"
                onClick={() => onQuickAction('auto_correct')}
              />
              <ToolBtn
                icon={<Droplets className="w-3 h-3 text-amber-400" />}
                label="Smooth Skin"
                onClick={() => onQuickAction('smooth_skin')}
              />
              <ToolBtn
                icon={<Shirt className="w-3 h-3 text-amber-400" />}
                label="Suit + Shirt"
                onClick={() => onQuickAction('toggle_suit')}
              />
              <ToolBtn
                icon={<Contrast className="w-3 h-3 text-amber-400" />}
                label="B & W"
                active={isBw}
                onClick={() => onQuickAction('toggle_bw')}
              />
              <ToolBtn
                icon={<Type className="w-3 h-3 text-amber-400" />}
                label="Name & Date"
                active={isNameDate}
                onClick={() => onQuickAction('toggle_namedate')}
              />
              <ToolBtn
                icon={<HardDriveDownload className="w-3 h-3 text-amber-400" />}
                label="KB Size"
                onClick={() => onQuickAction('open_kb')}
              />
            </div>

            <div className="grid grid-cols-4 gap-1 pt-0.5">
              <ToolBtn
                label="Passport"
                active={currentPreset === 'passport'}
                onClick={() => onQuickAction('size_passport')}
                compact
              />
              <ToolBtn
                label="Stamp"
                active={currentPreset === 'stamp'}
                onClick={() => onQuickAction('size_stamp')}
                compact
              />
              <ToolBtn
                label="B2"
                active={currentPreset === 'b2'}
                onClick={() => onQuickAction('size_b2')}
                compact
              />
              <ToolBtn
                label="Custom"
                active={currentPreset === 'custom'}
                onClick={() => onQuickAction('size_custom')}
                compact
              />
            </div>
          </div>
        )}

        {/* Section 3: Background Change */}
        <SectionHeader
          title="Background Change"
          open={openGroups.background}
          onToggle={() => toggleGroup('background')}
        />
        {openGroups.background && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1">
              <ToolBtn
                icon={<Scissors className="w-3 h-3 text-amber-400" />}
                label="Prepare"
                active={bgPrepared}
                onClick={() => onQuickAction('bg_prepare')}
              />
              <ToolBtn
                icon={<Check className="w-3 h-3 text-amber-400" />}
                label="Done"
                active={bgEnabled}
                onClick={() => onQuickAction('bg_done')}
              />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <ToolBtn label="Erase Brush" onClick={() => onQuickAction('bg_erase_mode')} compact />
              <ToolBtn label="Restore Brush" onClick={() => onQuickAction('bg_restore_mode')} compact />
            </div>
            <div className="grid grid-cols-7 gap-1 items-center pt-0.5">
              {STUDIO_BG_SWATCHES.map((sw) => {
                const selected = bgEnabled && currentBgColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onBgColorPick(sw.hex)}
                    title={`Background: ${sw.label}`}
                    className={`h-6 w-full rounded-sm border transition-transform ${
                      selected
                        ? 'border-amber-400 ring-1 ring-amber-400 scale-105'
                        : 'border-zinc-500 hover:border-amber-300'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
              <label
                title="Custom background color"
                className="h-6 w-full rounded-sm border border-zinc-500 hover:border-amber-300 overflow-hidden relative flex items-center justify-center bg-[#333339] cursor-pointer"
              >
                <span className="text-[9px] font-mono text-zinc-200">+</span>
                <input
                  type="color"
                  value={currentBgColor}
                  onChange={(e) => onBgColorPick(e.target.value)}
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* Section 4: Photo Position */}
        <SectionHeader
          title="Photo Position"
          open={openGroups.position}
          onToggle={() => toggleGroup('position')}
        />
        {openGroups.position && (
          <div className="space-y-1">
            <div className="grid grid-cols-3 gap-1">
              <ToolBtn icon={<ZoomIn className="w-3 h-3" />} label="In" onClick={() => onQuickAction('zoom_in')} compact />
              <ToolBtn icon={<ArrowUp className="w-3 h-3" />} label="Up" onClick={() => onQuickAction('move_up')} compact />
              <ToolBtn icon={<ZoomOut className="w-3 h-3" />} label="Out" onClick={() => onQuickAction('zoom_out')} compact />
              <ToolBtn icon={<ArrowLeft className="w-3 h-3" />} label="Left" onClick={() => onQuickAction('move_left')} compact />
              <ToolBtn icon={<RotateCcw className="w-3 h-3" />} label="Reset" onClick={() => onQuickAction('reset_pos')} compact />
              <ToolBtn icon={<ArrowRight className="w-3 h-3" />} label="Right" onClick={() => onQuickAction('move_right')} compact />
            </div>
            <button
              type="button"
              onClick={() => onQuickAction('move_down')}
              className="w-full flex items-center justify-center gap-1 py-1 rounded bg-[#32323a] hover:bg-[#40404a] border border-[#42424d] text-[11px] text-zinc-200"
            >
              <ArrowDown className="w-3 h-3" /> Down
            </button>
          </div>
        )}

        {/* Section 5: Print Layout Shortcuts */}
        <SectionHeader
          title="Print Sheets"
          open={openGroups.print}
          onToggle={() => toggleGroup('print')}
        />
        {openGroups.print && (
          <div className="grid grid-cols-5 gap-1">
            {(['4x6', '5x7', '6x8', '8x10', 'a4'] as PaperSizeId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => onOpenPrintShortcut(pid)}
                className="py-1.5 rounded bg-[#36363e] hover:bg-amber-500 hover:text-zinc-950 border border-[#484852] text-[10px] font-mono font-semibold text-zinc-100 transition-colors"
              >
                {pid.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Resize edge handle */}
      <div
        onMouseDown={startResize}
        title="Drag to resize toolbox width"
        className="w-1.5 cursor-col-resize hover:bg-amber-500/60 transition-colors absolute top-0 right-0 bottom-0"
      />
    </aside>
  );
};

const SectionHeader: React.FC<{ title: string; open: boolean; onToggle: () => void }> = ({
  title,
  open,
  onToggle,
}) => (
  <button
    type="button"
    onClick={onToggle}
    className="w-full flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold text-amber-400 tracking-wide border-b border-[#34343c] hover:text-amber-300"
  >
    <span>{title}</span>
    {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
  </button>
);

const ToolBtn: React.FC<{
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick: () => void;
}> = ({ label, icon, active, disabled, compact, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`flex items-center justify-center gap-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
      compact ? 'px-1 py-1.5' : 'px-2 py-1.5'
    } ${
      disabled
        ? 'bg-[#252529] border-[#313136] text-zinc-500'
        : active
        ? 'bg-amber-500/20 border-amber-500 text-amber-200'
        : 'bg-[#32323a] border-[#42424d] text-zinc-100 hover:bg-[#40404a]'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);
