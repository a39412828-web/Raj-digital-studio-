import { SavedProjectRecord } from '../types/studio';
import { saveDesktopFile } from './desktopBridge';

const PROJECTS_KEY = 'rps_projects_v1';
const AUTORECOVER_KEY = 'rps_autorecover_v1';
const DOCK_STATE_KEY = 'rps_dock_state_v1';

export interface DockPreferences {
  floating: boolean;
  minimized: boolean;
  alwaysOnTop: boolean;
  posX: number;
  posY: number;
  width: number;
}

export function loadSavedProjects(): SavedProjectRecord[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedProjects(projects: SavedProjectRecord[]): boolean {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects.slice(0, 40)));
    return true;
  } catch {
    // Handle storage quota gently if photos are large
    const trimmed = projects.slice(0, 12).map((p) => ({
      ...p,
      thumbnailDataUrl: undefined,
    }));
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }
}

export function saveAutoRecovery(record: SavedProjectRecord) {
  try {
    localStorage.setItem(AUTORECOVER_KEY, JSON.stringify(record));
  } catch {
    // ignore quota limits for silent recovery snapshots
  }
}

export function loadAutoRecovery(): SavedProjectRecord | null {
  try {
    const raw = localStorage.getItem(AUTORECOVER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedProjectRecord;
  } catch {
    return null;
  }
}

export function clearAutoRecovery() {
  try {
    localStorage.removeItem(AUTORECOVER_KEY);
  } catch {
    // ignore
  }
}

export function downloadProjectJson(project: SavedProjectRecord) {
  const safeName = project.name.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'raj_studio_project';
  const filename = `${safeName}.rps.json`;
  const json = JSON.stringify(project, null, 2);
  void saveDesktopFile(filename, json, 'utf8').then((res) => {
    if (res.handled) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

export function loadDockPreferences(): DockPreferences {
  const defaults: DockPreferences = {
    floating: false,
    minimized: false,
    alwaysOnTop: true,
    posX: 16,
    posY: 64,
    width: 248,
  };
  try {
    const raw = localStorage.getItem(DOCK_STATE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveDockPreferences(prefs: DockPreferences) {
  try {
    localStorage.setItem(DOCK_STATE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
