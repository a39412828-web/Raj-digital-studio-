import { SavedProjectRecord } from '../types/studio';

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.rajDesktop?.isElectron);
}

export async function setDesktopAlwaysOnTop(enabled: boolean): Promise<boolean> {
  if (!window.rajDesktop) return enabled;
  return window.rajDesktop.setAlwaysOnTop(enabled);
}

export async function saveDesktopFile(
  filename: string,
  dataUrlOrText: string,
  encoding: 'base64' | 'utf8' = 'base64'
): Promise<{ handled: boolean; ok: boolean; canceled?: boolean; filePath?: string; error?: string }> {
  if (!window.rajDesktop) return { handled: false, ok: false };
  const res = await window.rajDesktop.saveFile(filename, dataUrlOrText, encoding);
  return { handled: true, ...res };
}

export async function loadDesktopProjects(): Promise<SavedProjectRecord[] | null> {
  if (!window.rajDesktop) return null;
  try {
    return await window.rajDesktop.loadProjects();
  } catch {
    return null;
  }
}

export async function saveDesktopProjects(projects: SavedProjectRecord[]): Promise<boolean> {
  if (!window.rajDesktop) return false;
  const res = await window.rajDesktop.saveProjects(projects);
  return Boolean(res?.ok);
}

export async function backupDesktopDatabase() {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.backupDatabase();
}

export async function restoreDesktopDatabase() {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.restoreDatabase();
}

export async function openImageInPhotoshop7(filename: string, dataUrl: string) {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.openInPhotoshop7(filename, dataUrl);
}

export async function getDesktopAppInfo() {
  if (!window.rajDesktop) return null;
  try {
    return await window.rajDesktop.getInfo();
  } catch {
    return null;
  }
}

export async function openDesktopDataDir() {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.openDataDir();
}

export async function selectPhotoshop7Exe() {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.selectPhotoshop7Exe();
}

export async function clearPhotoshop7Exe() {
  if (!window.rajDesktop) return null;
  return window.rajDesktop.clearPhotoshop7Exe();
}
