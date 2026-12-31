import sampleManUrl from '../assets/images/sample_portrait_man_1798706362911.jpg';
import sampleWomanUrl from '../assets/images/sample_portrait_woman_1798706363283.jpg';
import sampleStudentUrl from '../assets/images/sample_portrait_student_1798706361241.jpg';

export type StudioModule =
  | 'passport'
  | 'batch'
  | 'idcard'
  | 'pvc'
  | 'business'
  | 'billbook'
  | 'cv';

export type PhotoSizePreset = 'passport' | 'stamp' | 'b2' | 'visa_us' | 'custom';

export interface PhotoSizeSpec {
  id: PhotoSizePreset;
  label: string;
  widthMm: number;
  heightMm: number;
  aspect: number;
}

export type PaperSizeId = '4x6' | '5x7' | '6x8' | '8x10' | 'a4' | 'custom';

export type SizeUnit = 'mm' | 'cm' | 'in';

export interface PaperSizeSpec {
  id: PaperSizeId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export type BackgroundMode = 'original' | 'solid';

export interface BackgroundSettings {
  mode: BackgroundMode;
  color: string;
  tolerance: number;
  edgeFeather: number;
  hairPreserve: number;
  enabled: boolean;
  prepared: boolean;
}

export interface PhotoAdjustments {
  brightness: number; // -100..100
  contrast: number; // -100..100
  exposure: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
  redBalance: number; // -50..50
  greenBalance: number; // -50..50
  blueBalance: number; // -50..50
  sharpness: number; // 0..100
  smoothSkin: number; // 0..100
  grayscale: boolean;
  rotation: number; // degrees -180..180
}

export interface PhotoTransform {
  offsetX: number; // -1..1 relative to crop
  offsetY: number;
  zoom: number; // 0.5..3
}

export interface NameDateStrip {
  enabled: boolean;
  name: string;
  date: string;
  bgColor: string;
  textColor: string;
  fontSize: number;
  heightPercent: number;
}

export interface SuitOverlayState {
  templateId: string; // 'none' or template id or 'custom'
  customDataUrl: string | null;
  x: number; // -0.5..0.5 relative to crop width
  y: number; // -0.5..0.5 relative to crop height
  scale: number; // 0.4..2.0
  rotation: number; // -30..30
  neckOffset: number; // -0.2..0.2
  shoulderWidth: number; // 0.6..1.5
}

export interface PassportEditorState {
  sourceName: string;
  sourceDataUrl: string;
  preset: PhotoSizePreset;
  customWidthMm: number;
  customHeightMm: number;
  adjustments: PhotoAdjustments;
  background: BackgroundSettings;
  transform: PhotoTransform;
  suit: SuitOverlayState;
  nameDate: NameDateStrip;
  targetKb: number;
  borderEnabled: boolean;
  borderColor: string;
  borderPx: number;
}

export interface BatchPhotoItem {
  id: string;
  name: string;
  dataUrl: string;
  copies: number;
  targetSize: 'passport' | 'stamp' | 'b2' | 'custom';
  customWidthMm?: number;
  customHeightMm?: number;
  selected: boolean;
}

export interface IdCardRecord {
  id: string;
  fullName: string;
  roleOrClass: string;
  idNumber: string;
  department: string;
  phone: string;
  email: string;
  bloodGroup: string;
  dob: string;
  validThru: string;
  address: string;
  photoDataUrl: string;
  qrText: string;
}

export interface IdCardProjectState {
  category: 'student' | 'school' | 'college' | 'employee' | 'company';
  orgName: string;
  orgSubtitle: string;
  orgAddress: string;
  orgPhone: string;
  logoDataUrl: string;
  primaryColor: string;
  accentColor: string;
  bgTemplate: 'clean' | 'band' | 'split' | 'charcoal';
  orientation: 'portrait' | 'landscape';
  side: 'front' | 'back';
  termsText: string;
  records: IdCardRecord[];
  activeRecordId: string;
}

export interface PvcPrintState {
  presetId: string;
  cardWidthMm: number;
  cardHeightMm: number;
  frontDataUrl: string;
  backDataUrl: string;
  includeBack: boolean;
  copiesPerRow: number;
  totalCopies: number;
  marginMm: number;
  gapMm: number;
  cutGuides: boolean;
  paperId: PaperSizeId;
  customPaperW: number;
  customPaperH: number;
  orientation: 'portrait' | 'landscape';
}

export interface BusinessCardState {
  template: 'charcoal' | 'amber-line' | 'ivory' | 'navy';
  widthMm: number;
  heightMm: number;
  side: 'front' | 'back';
  companyName: string;
  tagline: string;
  personName: string;
  designation: string;
  mobile: string;
  email: string;
  website: string;
  address: string;
  services: string;
  logoDataUrl: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Georgia' | 'JetBrains Mono';
}

export interface BillLineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
}

export interface BillBookState {
  template: 'classic' | 'compact' | 'modern';
  companyName: string;
  tagline: string;
  mobile: string;
  email: string;
  address: string;
  gstin: string;
  logoDataUrl: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerGstin: string;
  items: BillLineItem[];
  gstRate: number;
  gstMode: 'cgst_sgst' | 'igst' | 'none';
  discount: number;
  notes: string;
  signatoryLabel: string;
  signatureDataUrl: string;
}

export interface CvEducation {
  id: string;
  degree: string;
  institution: string;
  year: string;
  score: string;
}

export interface CvExperience {
  id: string;
  role: string;
  company: string;
  period: string;
  summary: string;
}

export interface CvCustomSection {
  id: string;
  title: string;
  content: string;
}

export interface CvState {
  template: 'executive' | 'classic' | 'compact';
  accentColor: string;
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Georgia';
  photoDataUrl: string;
  fullName: string;
  headline: string;
  phone: string;
  email: string;
  location: string;
  website: string;
  objective: string;
  education: CvEducation[];
  experience: CvExperience[];
  skills: string[];
  languages: string;
  customSections: CvCustomSection[];
}

export interface PrintSheetItem {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  copies: number;
  label?: string;
}

export interface SavedProjectRecord {
  id: string;
  name: string;
  customerName: string;
  folder: string;
  module: StudioModule;
  updatedAt: string;
  thumbnailDataUrl?: string;
  payload: {
    passport?: PassportEditorState;
    idCard?: IdCardProjectState;
    business?: BusinessCardState;
    billBook?: BillBookState;
    cv?: CvState;
  };
}

export const PHOTO_SIZES: Record<PhotoSizePreset, PhotoSizeSpec> = {
  passport: { id: 'passport', label: 'Passport (35×45 mm)', widthMm: 35, heightMm: 45, aspect: 35 / 45 },
  stamp: { id: 'stamp', label: 'Stamp (20×25 mm)', widthMm: 20, heightMm: 25, aspect: 20 / 25 },
  b2: { id: 'b2', label: 'B2 Size (30×40 mm)', widthMm: 30, heightMm: 40, aspect: 30 / 40 },
  visa_us: { id: 'visa_us', label: 'Square (51×51 mm)', widthMm: 51, heightMm: 51, aspect: 1 },
  custom: { id: 'custom', label: 'Custom Size', widthMm: 35, heightMm: 45, aspect: 35 / 45 },
};

export const PAPER_SIZES: Record<PaperSizeId, PaperSizeSpec> = {
  '4x6': { id: '4x6', label: '4×6 in', widthMm: 101.6, heightMm: 152.4 },
  '5x7': { id: '5x7', label: '5×7 in', widthMm: 127, heightMm: 177.8 },
  '6x8': { id: '6x8', label: '6×8 in', widthMm: 152.4, heightMm: 203.2 },
  '8x10': { id: '8x10', label: '8×10 in', widthMm: 203.2, heightMm: 254 },
  a4: { id: 'a4', label: 'A4 (210×297 mm)', widthMm: 210, heightMm: 297 },
  custom: { id: 'custom', label: 'Custom', widthMm: 101.6, heightMm: 152.4 },
};

export function mmToUnit(mm: number, unit: SizeUnit): number {
  if (unit === 'cm') return Math.round((mm / 10) * 100) / 100;
  if (unit === 'in') return Math.round((mm / 25.4) * 100) / 100;
  return Math.round(mm * 10) / 10;
}

export function unitToMm(val: number, unit: SizeUnit): number {
  if (unit === 'cm') return val * 10;
  if (unit === 'in') return val * 25.4;
  return val;
}

export function getEffectivePassportDim(state: PassportEditorState): { widthMm: number; heightMm: number; label: string } {
  if (state.preset === 'custom') {
    return {
      widthMm: Math.max(10, Math.round(state.customWidthMm * 10) / 10),
      heightMm: Math.max(10, Math.round(state.customHeightMm * 10) / 10),
      label: 'Custom Photo',
    };
  }
  const spec = PHOTO_SIZES[state.preset];
  return {
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
    label: state.preset === 'passport' ? 'Passport' : state.preset === 'stamp' ? 'Stamp' : state.preset === 'b2' ? 'B2' : 'Square',
  };
}

export const SAMPLE_PORTRAITS = [
  {
    id: 'man',
    label: 'Studio Portrait A',
    url: sampleManUrl,
  },
  {
    id: 'woman',
    label: 'Studio Portrait B',
    url: sampleWomanUrl,
  },
  {
    id: 'student',
    label: 'Student Portrait',
    url: sampleStudentUrl,
  },
];

export const DEFAULT_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 0,
  contrast: 0,
  exposure: 0,
  saturation: 0,
  warmth: 0,
  redBalance: 0,
  greenBalance: 0,
  blueBalance: 0,
  sharpness: 0,
  smoothSkin: 0,
  grayscale: false,
  rotation: 0,
};

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  mode: 'original',
  color: '#1e73be',
  tolerance: 34,
  edgeFeather: 18,
  hairPreserve: 45,
  enabled: false,
  prepared: false,
};

export const DEFAULT_SUIT: SuitOverlayState = {
  templateId: 'none',
  customDataUrl: null,
  x: 0,
  y: 0.34,
  scale: 1.0,
  rotation: 0,
  neckOffset: 0,
  shoulderWidth: 1.0,
};

export const DEFAULT_NAME_DATE: NameDateStrip = {
  enabled: false,
  name: 'RAHUL SHARMA',
  date: new Date().toLocaleDateString('en-GB'),
  bgColor: '#ffffff',
  textColor: '#111111',
  fontSize: 22,
  heightPercent: 14,
};

export const STUDIO_BG_SWATCHES = [
  { id: 'blue', label: 'Blue', hex: '#1e73be' },
  { id: 'grey', label: 'Grey', hex: '#9ca3af' },
  { id: 'green', label: 'Green', hex: '#228b57' },
  { id: 'cyan', label: 'Cyan', hex: '#2db8c8' },
  { id: 'red', label: 'Red', hex: '#c82333' },
  { id: 'white', label: 'White', hex: '#ffffff' },
];
