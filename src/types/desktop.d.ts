import { SavedProjectRecord } from './studio';

export interface DesktopAppInfo {
  isElectron: boolean;
  isPortable?: boolean;
  version: string;
  schemaVersion?: number;
  platform: string;
  arch: string;
  dataDir: string;
  ps7Detected: boolean;
  ps7Path: string | null;
  ps7CustomPath?: string;
}

export interface DesktopSettings {
  schemaVersion: number;
  ps7Path: string;
  recentFiles: string[];
}

export interface DesktopPs7DetectResult {
  ok?: boolean;
  canceled?: boolean;
  installed: boolean;
  path: string | null;
  customPath?: string;
  error?: string;
}

export interface DesktopImagePick {
  name: string;
  dataUrl: string;
}

export interface DesktopSaveResult {
  ok: boolean;
  canceled?: boolean;
  filePath?: string;
  error?: string;
}

export interface DesktopRestoreResult {
  ok: boolean;
  canceled?: boolean;
  projects?: SavedProjectRecord[];
  error?: string;
}

export interface DesktopPs7Result {
  ok: boolean;
  savedPath?: string;
  psExe?: string;
  error?: string;
}

export interface RajDesktopApi {
  isElectron: boolean;
  getInfo: () => Promise<DesktopAppInfo>;
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  getAlwaysOnTop: () => Promise<boolean>;
  openDataDir: () => Promise<{ ok: boolean; error: string }>;
  openImages: (multiple?: boolean) => Promise<DesktopImagePick[]>;
  saveFile: (
    filename: string,
    content: string,
    encoding?: 'base64' | 'utf8'
  ) => Promise<DesktopSaveResult>;
  loadProjects: () => Promise<SavedProjectRecord[]>;
  saveProjects: (projects: SavedProjectRecord[]) => Promise<{ ok: boolean; error?: string }>;
  backupDatabase: () => Promise<DesktopSaveResult>;
  restoreDatabase: () => Promise<DesktopRestoreResult>;
  getSettings: () => Promise<DesktopSettings>;
  saveSettings: (patch: Partial<DesktopSettings>) => Promise<{ ok: boolean; settings?: DesktopSettings; error?: string }>;
  detectPhotoshop7: () => Promise<DesktopPs7DetectResult>;
  selectPhotoshop7Exe: () => Promise<DesktopPs7DetectResult>;
  clearPhotoshop7Exe: () => Promise<DesktopPs7DetectResult>;
  openInPhotoshop7: (filename: string, dataUrl: string) => Promise<DesktopPs7Result>;
  onMenuAction: (callback: (action: string) => void) => () => void;
}

declare global {
  interface Window {
    rajDesktop?: RajDesktopApi;
  }
}

export {};
