/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  BillBookState,
  BusinessCardState,
  CvState,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_BACKGROUND,
  DEFAULT_NAME_DATE,
  DEFAULT_SUIT,
  getEffectivePassportDim,
  IdCardProjectState,
  PaperSizeId,
  PassportEditorState,
  PrintSheetItem,
  PvcPrintState,
  SAMPLE_PORTRAITS,
  SavedProjectRecord,
  StudioModule,
} from './types/studio';
import { QuickAction, ToolboxDock } from './components/ToolboxDock';
import { BrushTool, InspectorTab, PassportModule } from './components/PassportModule';
import { BatchModule } from './components/BatchModule';
import { IdCardModule } from './components/IdCardModule';
import { PvcPrintModule } from './components/PvcPrintModule';
import { BusinessCardModule } from './components/BusinessCardModule';
import { BillBookModule } from './components/BillBookModule';
import { CvMakerModule } from './components/CvMakerModule';
import { PrintSheetModal } from './components/PrintSheetModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { analyzeAutoCorrection, renderPassportCanvas } from './utils/imageEngine';
import {
  DockPreferences,
  loadAutoRecovery,
  loadDockPreferences,
  loadSavedProjects,
  persistSavedProjects,
  saveAutoRecovery,
  saveDockPreferences,
} from './utils/storage';
import {
  backupDesktopDatabase,
  isDesktopApp,
  loadDesktopProjects,
  restoreDesktopDatabase,
  saveDesktopProjects,
  setDesktopAlwaysOnTop,
} from './utils/desktopBridge';

const createInitialPassport = (): PassportEditorState => ({
  sourceName: SAMPLE_PORTRAITS[0].label,
  sourceDataUrl: SAMPLE_PORTRAITS[0].url,
  preset: 'passport',
  customWidthMm: 35,
  customHeightMm: 45,
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  background: { ...DEFAULT_BACKGROUND },
  transform: { offsetX: 0, offsetY: 0, zoom: 1 },
  suit: { ...DEFAULT_SUIT },
  nameDate: { ...DEFAULT_NAME_DATE },
  targetKb: 50,
  borderEnabled: true,
  borderColor: '#111827',
  borderPx: 2,
});

const createInitialIdCard = (): IdCardProjectState => ({
  category: 'student',
  orgName: 'Raj Public Academy',
  orgSubtitle: 'Senior Secondary School',
  orgAddress: 'Station Road, Main Market',
  orgPhone: '+91 98000 12345',
  logoDataUrl: '',
  primaryColor: '#18181b',
  accentColor: '#d97706',
  bgTemplate: 'band',
  orientation: 'portrait',
  side: 'front',
  termsText: 'If found, please return this card to the school office or contact the number listed below.',
  activeRecordId: 'id_1',
  records: [
    {
      id: 'id_1',
      fullName: 'Aarav Verma',
      roleOrClass: 'Class XII – Science',
      idNumber: 'RPA-2026-041',
      department: 'Science Stream',
      phone: '+91 98111 22334',
      email: 'aarav.v@example.com',
      bloodGroup: 'O+',
      dob: '14/05/2008',
      validThru: '03/2027',
      address: '12 Civil Lines, Near Park',
      photoDataUrl: SAMPLE_PORTRAITS[2].url,
      qrText: '',
    },
    {
      id: 'id_2',
      fullName: 'Ananya Nair',
      roleOrClass: 'Class XII – Commerce',
      idNumber: 'RPA-2026-042',
      department: 'Commerce',
      phone: '+91 98222 33445',
      email: 'ananya.n@example.com',
      bloodGroup: 'B+',
      dob: '22/08/2008',
      validThru: '03/2027',
      address: '45 Lake View Road',
      photoDataUrl: SAMPLE_PORTRAITS[1].url,
      qrText: '',
    },
  ],
});

const createInitialPvc = (): PvcPrintState => ({
  presetId: 'cr80',
  cardWidthMm: 85.6,
  cardHeightMm: 54,
  frontDataUrl: '',
  backDataUrl: '',
  includeBack: true,
  copiesPerRow: 2,
  totalCopies: 4,
  marginMm: 6,
  gapMm: 5,
  cutGuides: true,
  paperId: 'a4',
  customPaperW: 210,
  customPaperH: 297,
  orientation: 'portrait',
});

const createInitialBusiness = (): BusinessCardState => ({
  template: 'charcoal',
  widthMm: 90,
  heightMm: 54,
  side: 'front',
  companyName: 'Raj Digital Studio',
  tagline: 'Passport Photos · ID Cards · Printing',
  personName: 'Rajesh Kumar',
  designation: 'Proprietor & Lead Photographer',
  mobile: '+91 98000 54321',
  email: 'rajdigitalstudio@example.com',
  website: 'www.rajdigitalstudio.in',
  address: 'Main Bazaar Road, Shop #4',
  services: 'Instant Passport & Stamp Photos · PVC & School ID Cards · Lamination · GST Billing · CV Typing',
  logoDataUrl: '',
  bgColor: '#18181b',
  textColor: '#f4f4f5',
  accentColor: '#f59e0b',
  fontFamily: 'Plus Jakarta Sans',
});

const createInitialBill = (): BillBookState => ({
  template: 'modern',
  companyName: 'Raj Digital Studio',
  tagline: 'Photography, ID Card & Print Center',
  mobile: '+91 98000 54321',
  email: 'rajdigitalstudio@example.com',
  address: 'Main Bazaar Road, Shop #4, Near Bus Stand',
  gstin: '27AAACR0000A1Z5',
  logoDataUrl: '',
  invoiceNumber: 'RDS-2026-108',
  invoiceDate: new Date().toLocaleDateString('en-GB'),
  customerName: 'Vikram Singh',
  customerPhone: '+91 98333 44556',
  customerAddress: 'Model Town, Sector 2',
  customerGstin: '',
  items: [
    { id: 'b1', description: 'Passport Photo Set (8 Copies, 4×6 Glossy)', qty: 2, rate: 60 },
    { id: 'b2', description: 'PVC ID Card Printing (Front & Back)', qty: 1, rate: 120 },
    { id: 'b3', description: 'Resume Typing & Laser Printout', qty: 2, rate: 40 },
  ],
  gstRate: 18,
  gstMode: 'cgst_sgst',
  discount: 0,
  notes: 'Thank you for visiting Raj Digital Studio. Goods/prints checked before delivery.',
  signatoryLabel: 'Authorized Signatory',
  signatureDataUrl: '',
});

const createInitialCv = (): CvState => ({
  template: 'executive',
  accentColor: '#d97706',
  fontFamily: 'Plus Jakarta Sans',
  photoDataUrl: SAMPLE_PORTRAITS[0].url,
  fullName: 'Rahul Sharma',
  headline: 'Senior Photo Editor & Studio Operator',
  phone: '+91 98444 55667',
  email: 'rahul.sharma@example.com',
  location: 'Jaipur, Rajasthan',
  website: '',
  objective:
    'Detail-focused digital studio specialist with 5+ years of experience in passport photography, Adobe Photoshop retouching, ID card batch printing, and customer service.',
  education: [
    {
      id: 'ed1',
      degree: 'Bachelor of Computer Applications (BCA)',
      institution: 'Rajasthan University',
      year: '2021',
      score: '74%',
    },
    {
      id: 'ed2',
      degree: 'Senior Secondary (12th)',
      institution: 'RBSE Board',
      year: '2018',
      score: '79%',
    },
  ],
  experience: [
    {
      id: 'ex1',
      role: 'Lead Studio Technician',
      company: 'Raj Digital Studio',
      period: '2022 – Present',
      summary:
        'Manage daily passport photo editing, background replacement, school ID card batch creation, PVC printing, and customer GST invoicing.',
    },
  ],
  skills: ['Adobe Photoshop 7.0', 'Passport & Stamp Layouts', 'ID Card Batch CSV', 'CorelDRAW', 'GST Billing'],
  languages: 'Hindi, English',
  customSections: [
    {
      id: 'cs1',
      title: 'Equipment & Software',
      content: 'DSLR Studio Lighting, Epson Inkjet Photo Printers, Thermal Lamination, CR80 Card Cutter.',
    },
  ],
});

const TOP_NAV_MODULES: Array<{ id: StudioModule; label: string }> = [
  { id: 'passport', label: 'Passport' },
  { id: 'batch', label: 'Batch' },
  { id: 'idcard', label: 'ID Cards' },
  { id: 'pvc', label: 'PVC Print' },
  { id: 'business', label: 'Business' },
  { id: 'billbook', label: 'Bill Book' },
  { id: 'cv', label: 'CV Maker' },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<StudioModule>('passport');
  const [dockPrefs, setDockPrefs] = useState<DockPreferences>(() => loadDockPreferences());

  // Passport editor + undo/redo stack
  const [passport, setPassport] = useState<PassportEditorState>(() => createInitialPassport());
  const [undoStack, setUndoStack] = useState<PassportEditorState[]>([]);
  const [redoStack, setRedoStack] = useState<PassportEditorState[]>([]);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('enhance');
  const [brushTool, setBrushTool] = useState<BrushTool>('pan');
  const [maskClearToken, setMaskClearToken] = useState(0);
  const [maskVersion, setMaskVersion] = useState(0);

  // Other modules
  const [idCard, setIdCard] = useState<IdCardProjectState>(() => createInitialIdCard());
  const [pvcPrint, setPvcPrint] = useState<PvcPrintState>(() => createInitialPvc());
  const [business, setBusiness] = useState<BusinessCardState>(() => createInitialBusiness());
  const [billBook, setBillBook] = useState<BillBookState>(() => createInitialBill());
  const [cv, setCv] = useState<CvState>(() => createInitialCv());

  // Print sheet modal state
  const [printModal, setPrintModal] = useState<{
    open: boolean;
    title: string;
    paper: PaperSizeId;
    items: PrintSheetItem[];
  }>({ open: false, title: 'Print Sheet Designer', paper: '4x6', items: [] });

  // Projects / Photoshop modal
  const [projects, setProjects] = useState<SavedProjectRecord[]>(() => loadSavedProjects());
  const [autoRecovery, setAutoRecovery] = useState<SavedProjectRecord | null>(() => loadAutoRecovery());
  const [projectModal, setProjectModal] = useState<{ open: boolean; tab: 'projects' | 'photoshop' }>({
    open: false,
    tab: 'projects',
  });

  const openFileTriggerRef = useRef<(() => void) | null>(null);
  const exportPngForPsRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    saveDockPreferences(dockPrefs);
    if (isDesktopApp()) {
      void setDesktopAlwaysOnTop(dockPrefs.alwaysOnTop);
    }
  }, [dockPrefs]);

  // Hydrate projects from local Electron disk database and subscribe to native menu actions
  useEffect(() => {
    if (!isDesktopApp()) return;
    let active = true;
    void loadDesktopProjects().then((diskProjects) => {
      if (active && Array.isArray(diskProjects) && diskProjects.length > 0) {
        setProjects(diskProjects);
        persistSavedProjects(diskProjects);
      }
    });
    const unsubscribe = window.rajDesktop?.onMenuAction((action) => {
      if (action === 'backup-db') {
        void backupDesktopDatabase();
      } else if (action === 'restore-db') {
        void restoreDesktopDatabase().then((res) => {
          if (res?.ok && Array.isArray(res.projects)) {
            setProjects(res.projects);
            persistSavedProjects(res.projects);
          }
        });
      }
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const handleUndoRef = useRef<() => void>(() => {});
  const handleRedoRef = useRef<() => void>(() => {});

  // Desktop keyboard shortcuts (Ctrl+S Save, Ctrl+O Open Photo, Ctrl+Z/Y Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        setProjectModal({ open: true, tab: 'projects' });
      } else if (key === 'o') {
        e.preventDefault();
        setActiveModule('passport');
        window.setTimeout(() => openFileTriggerRef.current?.(), 40);
      } else if (!isTyping && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndoRef.current();
      } else if (!isTyping && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedoRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-recovery snapshot (debounced 4s)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const snap: SavedProjectRecord = {
        id: 'recovery',
        name: 'Auto-Recovery Session',
        customerName: 'Active Workspace',
        folder: 'Recovery',
        module: activeModule,
        updatedAt: new Date().toISOString(),
        payload: {
          passport: { ...passport, sourceDataUrl: passport.sourceDataUrl.startsWith('/src/') ? passport.sourceDataUrl : '' },
          idCard,
          business,
          billBook,
          cv,
        },
      };
      // If passport uses a local file URL, keep it only when small enough
      if (passport.sourceDataUrl.length < 400000) {
        snap.payload.passport!.sourceDataUrl = passport.sourceDataUrl;
      } else {
        snap.payload.passport!.sourceDataUrl = SAMPLE_PORTRAITS[0].url;
      }
      saveAutoRecovery(snap);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [activeModule, passport, idCard, business, billBook, cv]);

  const updatePassport = (
    updater: (prev: PassportEditorState) => PassportEditorState,
    pushUndo = false
  ) => {
    setPassport((prev) => {
      if (pushUndo) {
        setUndoStack((s) => [...s.slice(-24), prev]);
        setRedoStack([]);
      }
      return updater(prev);
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, passport]);
    setPassport(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, passport]);
    setPassport(next);
  };

  handleUndoRef.current = handleUndo;
  handleRedoRef.current = handleRedo;

  const handleAutoCorrect = async () => {
    if (!passport.sourceDataUrl) return;
    const fixes = await analyzeAutoCorrection(passport.sourceDataUrl);
    updatePassport(
      (p) => ({
        ...p,
        adjustments: {
          ...p.adjustments,
          ...fixes,
        },
      }),
      true
    );
  };

  const getDefaultCopies = (paper: PaperSizeId) => {
    if (paper === '4x6') return { main: 8, stamp: 4 };
    if (paper === '8x10') return { main: 20, stamp: 12 };
    if (paper === 'a4') return { main: 24, stamp: 12 };
    return { main: 12, stamp: 8 };
  };

  const openPrintFromPassport = async (paper: PaperSizeId) => {
    const dimInfo = getEffectivePassportDim(passport);
    const counts = getDefaultCopies(paper);
    const pCanvas = document.createElement('canvas');
    const sCanvas = document.createElement('canvas');
    await renderPassportCanvas({
      targetCanvas: pCanvas,
      state: passport,
      sizeOverride: passport.preset,
      outputWidthPx: Math.max(240, Math.round((dimInfo.widthMm / 25.4) * 300)),
    });
    await renderPassportCanvas({ targetCanvas: sCanvas, state: passport, sizeOverride: 'stamp', outputWidthPx: 236 });
    const items: PrintSheetItem[] = [
      {
        dataUrl: pCanvas.toDataURL('image/jpeg', 0.94),
        widthMm: dimInfo.widthMm,
        heightMm: dimInfo.heightMm,
        copies: counts.main,
        label: dimInfo.label,
      },
      {
        dataUrl: sCanvas.toDataURL('image/jpeg', 0.94),
        widthMm: 20,
        heightMm: 25,
        copies: counts.stamp,
        label: 'Stamp',
      },
    ];
    pCanvas.width = 0;
    sCanvas.width = 0;
    setPrintModal({
      open: true,
      paper,
      title: `${dimInfo.label} & Stamp Sheet (${paper.toUpperCase()})`,
      items,
    });
  };

  const handleQuickAction = (action: QuickAction) => {
    switch (action) {
      case 'undo':
        handleUndo();
        break;
      case 'redo':
        handleRedo();
        break;
      case 'open_photo':
        setActiveModule('passport');
        window.setTimeout(() => openFileTriggerRef.current?.(), 40);
        break;
      case 'auto_correct':
        setActiveModule('passport');
        setInspectorTab('enhance');
        void handleAutoCorrect();
        break;
      case 'smooth_skin':
        setActiveModule('passport');
        setInspectorTab('enhance');
        updatePassport(
          (p) => ({
            ...p,
            adjustments: {
              ...p.adjustments,
              smoothSkin: p.adjustments.smoothSkin >= 45 ? 0 : 48,
            },
          }),
          true
        );
        break;
      case 'toggle_manual':
        setActiveModule('passport');
        setInspectorTab('enhance');
        break;
      case 'toggle_suit':
        setActiveModule('passport');
        setInspectorTab('suit');
        break;
      case 'size_passport':
        setActiveModule('passport');
        updatePassport((p) => ({ ...p, preset: 'passport' }), true);
        break;
      case 'size_stamp':
        setActiveModule('passport');
        updatePassport((p) => ({ ...p, preset: 'stamp' }), true);
        break;
      case 'size_b2':
        setActiveModule('passport');
        updatePassport((p) => ({ ...p, preset: 'b2' }), true);
        break;
      case 'size_custom':
        setActiveModule('passport');
        setInspectorTab('output');
        updatePassport((p) => ({ ...p, preset: 'custom' }), true);
        break;
      case 'toggle_bw':
        setActiveModule('passport');
        updatePassport(
          (p) => ({ ...p, adjustments: { ...p.adjustments, grayscale: !p.adjustments.grayscale } }),
          true
        );
        break;
      case 'toggle_namedate':
        setActiveModule('passport');
        setInspectorTab('output');
        updatePassport(
          (p) => ({ ...p, nameDate: { ...p.nameDate, enabled: !p.nameDate.enabled } }),
          true
        );
        break;
      case 'open_kb':
        setActiveModule('passport');
        setInspectorTab('output');
        break;
      case 'bg_prepare':
        setActiveModule('passport');
        setInspectorTab('background');
        updatePassport(
          (p) => ({ ...p, background: { ...p.background, prepared: true, enabled: true, mode: 'solid' } }),
          true
        );
        break;
      case 'bg_done':
        setActiveModule('passport');
        setBrushTool('pan');
        updatePassport(
          (p) => ({ ...p, background: { ...p.background, prepared: false, enabled: true, mode: 'solid' } }),
          true
        );
        break;
      case 'bg_remove':
        setActiveModule('passport');
        setInspectorTab('background');
        updatePassport(
          (p) => ({ ...p, background: { ...p.background, enabled: true, mode: 'solid' } }),
          true
        );
        break;
      case 'bg_erase_mode':
        setActiveModule('passport');
        setInspectorTab('background');
        setBrushTool('erase');
        break;
      case 'bg_restore_mode':
        setActiveModule('passport');
        setInspectorTab('background');
        setBrushTool('restore');
        break;
      case 'move_up':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, offsetY: p.transform.offsetY - 0.03 } }));
        break;
      case 'move_down':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, offsetY: p.transform.offsetY + 0.03 } }));
        break;
      case 'move_left':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, offsetX: p.transform.offsetX - 0.03 } }));
        break;
      case 'move_right':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, offsetX: p.transform.offsetX + 0.03 } }));
        break;
      case 'zoom_in':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, zoom: Math.min(2.6, p.transform.zoom + 0.08) } }));
        break;
      case 'zoom_out':
        updatePassport((p) => ({ ...p, transform: { ...p.transform, zoom: Math.max(0.6, p.transform.zoom - 0.08) } }));
        break;
      case 'reset_pos':
        updatePassport((p) => ({ ...p, transform: { offsetX: 0, offsetY: 0, zoom: 1 } }));
        setMaskClearToken((n) => n + 1);
        break;
    }
  };

  const handleSaveCurrentProject = (name: string, customerName: string, folder: string) => {
    const rec: SavedProjectRecord = {
      id: `proj_${Date.now()}`,
      name,
      customerName,
      folder,
      module: activeModule,
      updatedAt: new Date().toISOString(),
      payload: { passport, idCard, business, billBook, cv },
    };
    const next = [rec, ...projects];
    setProjects(next);
    persistSavedProjects(next);
    if (isDesktopApp()) void saveDesktopProjects(next);
  };

  const handleOpenProject = (proj: SavedProjectRecord) => {
    if (proj.payload.passport) setPassport(proj.payload.passport);
    if (proj.payload.idCard) setIdCard(proj.payload.idCard);
    if (proj.payload.business) setBusiness(proj.payload.business);
    if (proj.payload.billBook) setBillBook(proj.payload.billBook);
    if (proj.payload.cv) setCv(proj.payload.cv);
    setActiveModule(proj.module || 'passport');
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    setProjects(next);
    persistSavedProjects(next);
    if (isDesktopApp()) void saveDesktopProjects(next);
  };

  const handleNewProject = () => {
    setPassport(createInitialPassport());
    setUndoStack([]);
    setRedoStack([]);
    setMaskClearToken((n) => n + 1);
    setProjectModal({ open: false, tab: 'projects' });
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#141416] text-zinc-100">
      {/* Clean 3-Zone Studio Top Header */}
      <header className="no-print h-12 shrink-0 flex items-center justify-between gap-8 px-4 bg-[#1c1c20] border-b border-[#32323a]">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            setActiveModule('passport');
          }}
          className="font-display text-sm font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
        >
          Raj Passport Studio
        </a>

        <nav className="hidden md:flex items-center gap-5 text-[12px] font-medium text-zinc-400">
          {TOP_NAV_MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveModule(m.id)}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                activeModule === m.id
                  ? 'text-amber-400 border-amber-500'
                  : 'border-transparent hover:text-zinc-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setProjectModal({ open: true, tab: 'projects' })}
            className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Save Project
          </button>
        </div>
      </header>

      {/* Main Desktop Studio Shell: Compact Vertical Toolbox + Active Module Canvas */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <ToolboxDock
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          dockPrefs={dockPrefs}
          onUpdateDockPrefs={setDockPrefs}
          onQuickAction={handleQuickAction}
          onBgColorPick={(hex) => {
            setActiveModule('passport');
            setInspectorTab('background');
            updatePassport(
              (p) => ({
                ...p,
                background: { ...p.background, enabled: true, mode: 'solid', color: hex },
              }),
              true
            );
          }}
          currentBgColor={passport.background.color}
          bgEnabled={passport.background.enabled}
          bgPrepared={passport.background.prepared}
          isBw={passport.adjustments.grayscale}
          isNameDate={passport.nameDate.enabled}
          currentPreset={passport.preset}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onOpenPrintShortcut={(paper) => void openPrintFromPassport(paper)}
          onOpenProjects={() => setProjectModal({ open: true, tab: 'projects' })}
          onOpenPhotoshop={() => setProjectModal({ open: true, tab: 'photoshop' })}
        />

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
          {activeModule === 'passport' && (
            <PassportModule
              state={passport}
              inspectorTab={inspectorTab}
              brushTool={brushTool}
              onChangeInspectorTab={setInspectorTab}
              onChangeBrushTool={setBrushTool}
              onUpdateState={updatePassport}
              onOpenPrintSheet={(paper, pUrl, sUrl, passportMeta) => {
                const counts = getDefaultCopies(paper);
                setPrintModal({
                  open: true,
                  paper,
                  title: `${passportMeta.label} & Stamp Layout (${paper.toUpperCase()})`,
                  items: [
                    {
                      dataUrl: pUrl,
                      widthMm: passportMeta.widthMm,
                      heightMm: passportMeta.heightMm,
                      copies: counts.main,
                      label: passportMeta.label,
                    },
                    {
                      dataUrl: sUrl,
                      widthMm: 20,
                      heightMm: 25,
                      copies: counts.stamp,
                      label: 'Stamp',
                    },
                  ],
                });
              }}
              onOpenFileTriggerRef={openFileTriggerRef}
              onExportPngForPsRef={exportPngForPsRef}
              onAutoCorrect={() => void handleAutoCorrect()}
              maskClearToken={maskClearToken}
              maskVersion={maskVersion}
              onBumpMaskVersion={() => setMaskVersion((v) => v + 1)}
            />
          )}

          {activeModule === 'batch' && (
            <BatchModule
              onOpenPrintSheet={(paper, items, title) =>
                setPrintModal({ open: true, paper, items, title })
              }
            />
          )}

          {activeModule === 'idcard' && (
            <IdCardModule
              state={idCard}
              onChange={setIdCard}
              onOpenPrintSheet={(paper, items, title) =>
                setPrintModal({ open: true, paper, items, title })
              }
            />
          )}

          {activeModule === 'pvc' && <PvcPrintModule state={pvcPrint} onChange={setPvcPrint} />}

          {activeModule === 'business' && (
            <BusinessCardModule
              state={business}
              onChange={setBusiness}
              onOpenPrintSheet={(paper, items, title) =>
                setPrintModal({ open: true, paper, items, title })
              }
            />
          )}

          {activeModule === 'billbook' && <BillBookModule state={billBook} onChange={setBillBook} />}

          {activeModule === 'cv' && <CvMakerModule state={cv} onChange={setCv} />}
        </main>
      </div>

      {/* Unified 300 DPI Print Sheet Designer */}
      <PrintSheetModal
        open={printModal.open}
        title={printModal.title}
        initialPaper={printModal.paper}
        items={printModal.items}
        onClose={() => setPrintModal((p) => ({ ...p, open: false }))}
        onChangeItems={(nextItems) => setPrintModal((p) => ({ ...p, items: nextItems }))}
      />

      {/* Project Manager & Photoshop 7.0 Companion */}
      <ProjectManagerModal
        open={projectModal.open}
        initialTab={projectModal.tab}
        projects={projects}
        autoRecovery={autoRecovery}
        onClose={() => setProjectModal((p) => ({ ...p, open: false }))}
        onSaveCurrent={handleSaveCurrentProject}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
        onNewProject={handleNewProject}
        onImportJsonProject={(proj) => {
          const next = [proj, ...projects.filter((p) => p.id !== proj.id)];
          setProjects(next);
          persistSavedProjects(next);
          if (isDesktopApp()) void saveDesktopProjects(next);
          handleOpenProject(proj);
        }}
        onReplaceAllProjects={(nextProjects) => {
          setProjects(nextProjects);
          persistSavedProjects(nextProjects);
          if (isDesktopApp()) void saveDesktopProjects(nextProjects);
        }}
        onRestoreRecovery={() => {
          if (autoRecovery) {
            handleOpenProject(autoRecovery);
            setAutoRecovery(null);
            setProjectModal({ open: false, tab: 'projects' });
          }
        }}
        onExportCurrentPngForPs={() => {
          if (activeModule === 'passport' && exportPngForPsRef.current) {
            exportPngForPsRef.current();
          } else {
            setActiveModule('passport');
            window.setTimeout(() => exportPngForPsRef.current?.(), 100);
          }
        }}
      />
    </div>
  );
}
