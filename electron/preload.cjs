/**
 * Secure Preload Bridge for Raj Passport Studio
 * Exposes only narrow, validated desktop capabilities via contextBridge.
 */

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rajDesktop', {
  isElectron: true,
  getInfo: () => ipcRenderer.invoke('app:getInfo'),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('win:setAlwaysOnTop', Boolean(enabled)),
  getAlwaysOnTop: () => ipcRenderer.invoke('win:getAlwaysOnTop'),
  openDataDir: () => ipcRenderer.invoke('win:openDataDir'),
  openImages: (multiple) => ipcRenderer.invoke('dialog:openImages', { multiple: Boolean(multiple) }),
  saveFile: (filename, content, encoding) =>
    ipcRenderer.invoke('dialog:saveFile', {
      filename: String(filename || ''),
      content: String(content || ''),
      encoding: encoding === 'utf8' ? 'utf8' : 'base64',
    }),
  loadProjects: () => ipcRenderer.invoke('db:loadProjects'),
  saveProjects: (projects) => ipcRenderer.invoke('db:saveProjects', projects),
  backupDatabase: () => ipcRenderer.invoke('db:backup'),
  restoreDatabase: () => ipcRenderer.invoke('db:restore'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  detectPhotoshop7: () => ipcRenderer.invoke('ps7:detect'),
  selectPhotoshop7Exe: () => ipcRenderer.invoke('ps7:selectExe'),
  clearPhotoshop7Exe: () => ipcRenderer.invoke('ps7:clearExe'),
  openInPhotoshop7: (filename, dataUrl) =>
    ipcRenderer.invoke('ps7:openImage', {
      filename: String(filename || 'studio_passport.bmp'),
      dataUrl: String(dataUrl || ''),
    }),
  onMenuAction: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, action) => callback(String(action));
    ipcRenderer.on('menu:action', listener);
    return () => ipcRenderer.removeListener('menu:action', listener);
  },
});
