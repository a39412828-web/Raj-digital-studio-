import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Save,
  FolderOpen,
  Search,
  Trash2,
  Download,
  Upload,
  FilePlus2,
  History,
  Wand2,
  CheckCircle2,
} from 'lucide-react';
import { SavedProjectRecord } from '../types/studio';
import { downloadProjectJson } from '../utils/storage';
import {
  downloadTextFile,
  generatePhotoshop7JsxHint,
  generatePhotoshop7VbsScript,
} from '../utils/photoshopBridge';
import {
  backupDesktopDatabase,
  clearPhotoshop7Exe,
  getDesktopAppInfo,
  isDesktopApp,
  openDesktopDataDir,
  restoreDesktopDatabase,
  selectPhotoshop7Exe,
} from '../utils/desktopBridge';
import { DesktopAppInfo, DesktopPs7DetectResult } from '../types/desktop';

interface ProjectManagerModalProps {
  open: boolean;
  initialTab: 'projects' | 'photoshop';
  projects: SavedProjectRecord[];
  autoRecovery: SavedProjectRecord | null;
  onClose: () => void;
  onSaveCurrent: (name: string, customerName: string, folder: string) => void;
  onOpenProject: (project: SavedProjectRecord) => void;
  onDeleteProject: (id: string) => void;
  onNewProject: () => void;
  onImportJsonProject: (project: SavedProjectRecord) => void;
  onRestoreRecovery: () => void;
  onExportCurrentPngForPs: () => void;
  onReplaceAllProjects: (projects: SavedProjectRecord[]) => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  open,
  initialTab,
  projects,
  autoRecovery,
  onClose,
  onSaveCurrent,
  onOpenProject,
  onDeleteProject,
  onNewProject,
  onImportJsonProject,
  onRestoreRecovery,
  onExportCurrentPngForPs,
  onReplaceAllProjects,
}) => {
  const [tab, setTab] = useState<'projects' | 'photoshop'>(initialTab);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('All');
  const [projectName, setProjectName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [folderName, setFolderName] = useState('Passport Orders');
  const [msg, setMsg] = useState('');
  const [ps7Info, setPs7Info] = useState<DesktopPs7DetectResult | null>(null);
  const [appInfo, setAppInfo] = useState<DesktopAppInfo | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const desktopMode = isDesktopApp();

  React.useEffect(() => {
    setTab(initialTab);
    if (open && desktopMode && window.rajDesktop) {
      window.rajDesktop.detectPhotoshop7().then(setPs7Info).catch(() => setPs7Info(null));
      void getDesktopAppInfo().then(setAppInfo);
    }
  }, [initialTab, open, desktopMode]);

  const folders = useMemo(() => {
    const s = new Set<string>(['All', 'Passport Orders', 'ID Cards', 'Business & Bills', 'CVs']);
    projects.forEach((p) => {
      if (p.folder) s.add(p.folder);
    });
    return Array.from(s);
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const matchFolder = folderFilter === 'All' || p.folder === folderFilter;
      const matchText =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.folder.toLowerCase().includes(q);
      return matchFolder && matchText;
    });
  }, [projects, search, folderFilter]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nm = projectName.trim() || `Order ${new Date().toLocaleDateString('en-GB')}`;
    onSaveCurrent(nm, customerName.trim() || 'Walk-in Customer', folderName.trim() || 'General');
    setProjectName('');
    setMsg(`Saved "${nm}" locally.`);
  };

  const handleBackupDb = async () => {
    if (desktopMode) {
      const res = await backupDesktopDatabase();
      if (res?.ok) setMsg(`Database backup saved to ${res.filePath}`);
      else if (res && !res.canceled) setMsg(res.error || 'Backup failed.');
      return;
    }
    downloadTextFile(
      JSON.stringify({ app: 'Raj Passport Studio', exportedAt: new Date().toISOString(), projects }, null, 2),
      `raj-studio-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    setMsg(`Downloaded JSON backup (${projects.length} projects).`);
  };

  const handleRestoreDb = async () => {
    if (desktopMode) {
      const res = await restoreDesktopDatabase();
      if (res?.ok && Array.isArray(res.projects)) {
        onReplaceAllProjects(res.projects);
        setMsg(`Restored ${res.projects.length} projects from backup.`);
      } else if (res && !res.canceled) {
        setMsg(res.error || 'Restore failed.');
      }
      return;
    }
    fileRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SavedProjectRecord | { projects?: SavedProjectRecord[] };
      if ('projects' in parsed && Array.isArray(parsed.projects)) {
        onReplaceAllProjects(parsed.projects);
        setMsg(`Restored ${parsed.projects.length} projects from backup.`);
      } else {
        const single = parsed as SavedProjectRecord;
        if (!single.id || !single.payload) throw new Error('Invalid project file');
        onImportJsonProject(single);
        setMsg(`Imported "${single.name}".`);
      }
    } catch {
      setMsg('Invalid .rps.json project or backup file.');
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] rounded border border-[#42424d] bg-[#1e1e22] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-[#26262c] border-b border-[#3a3a42]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('projects')}
              className={`px-3 py-1.5 rounded text-[12px] font-semibold transition-colors ${
                tab === 'projects'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-[#32323a] text-zinc-200 hover:bg-[#3f3f49]'
              }`}
            >
              Projects & Customers
            </button>
            <button
              type="button"
              onClick={() => setTab('photoshop')}
              className={`px-3 py-1.5 rounded text-[12px] font-semibold transition-colors flex items-center gap-1.5 ${
                tab === 'photoshop'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-[#32323a] text-zinc-200 hover:bg-[#3f3f49]'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              Photoshop 7.0 & Offline Guide
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#3a3a42]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-4">
          {tab === 'projects' ? (
            <div className="space-y-4">
              {autoRecovery && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                  <div className="flex items-center gap-2 text-[12px] text-amber-200">
                    <History className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      Auto-recovery snapshot available from{' '}
                      <span className="font-mono">{new Date(autoRecovery.updatedAt).toLocaleString()}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onRestoreRecovery}
                    className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold"
                  >
                    Restore Snapshot
                  </button>
                </div>
              )}

              {/* Save form */}
              <form
                onSubmit={handleSave}
                className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded border border-[#34343c] bg-[#25252b] p-3"
              >
                <input
                  type="text"
                  placeholder="Project / order name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="rounded bg-[#1b1b1f] border border-[#3c3c46] px-2.5 py-1.5 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Customer name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="rounded bg-[#1b1b1f] border border-[#3c3c46] px-2.5 py-1.5 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <select
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  className="rounded bg-[#1b1b1f] border border-[#3c3c46] px-2.5 py-1.5 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option>Passport Orders</option>
                  <option>ID Cards</option>
                  <option>Business & Bills</option>
                  <option>CVs</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold py-1.5"
                >
                  <Save className="w-3.5 h-3.5" /> Save Current Work
                </button>
              </form>

              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search project or customer..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full rounded bg-[#25252b] border border-[#3a3a42] pl-8 pr-2.5 py-1.5 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={folderFilter}
                    onChange={(e) => setFolderFilter(e.target.value)}
                    className="rounded bg-[#25252b] border border-[#3a3a42] px-2.5 py-1.5 text-[12px] text-zinc-100"
                  >
                    {folders.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onNewProject}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#32323a] hover:bg-[#3f3f49] border border-[#42424d] text-[12px] text-zinc-100"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" /> New
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBackupDb()}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#32323a] hover:bg-[#3f3f49] border border-[#42424d] text-[12px] text-zinc-100"
                  >
                    <Download className="w-3.5 h-3.5" /> Backup DB
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRestoreDb()}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#32323a] hover:bg-[#3f3f49] border border-[#42424d] text-[12px] text-zinc-100"
                  >
                    <Upload className="w-3.5 h-3.5" /> {desktopMode ? 'Restore DB' : 'Import / Restore'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
              </div>

              {msg && <p className="text-[12px] text-amber-300">{msg}</p>}

              {/* Saved projects table */}
              {filtered.length === 0 ? (
                <div className="rounded border border-dashed border-[#3d3d46] p-8 text-center text-[13px] text-zinc-400">
                  No saved projects yet. Use &ldquo;Save Current Work&rdquo; above to store customer jobs offline in this studio.
                </div>
              ) : (
                <div className="overflow-x-auto rounded border border-[#34343c]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#26262c] text-zinc-400 border-b border-[#34343c]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Project</th>
                        <th className="py-2 px-3 font-medium">Customer</th>
                        <th className="py-2 px-3 font-medium">Folder</th>
                        <th className="py-2 px-3 font-medium">Updated</th>
                        <th className="py-2 px-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2e2e35]">
                      {filtered.map((p) => (
                        <tr key={p.id} className="hover:bg-[#26262c]">
                          <td className="py-2 px-3 font-medium text-zinc-100">{p.name}</td>
                          <td className="py-2 px-3 text-zinc-300">{p.customerName}</td>
                          <td className="py-2 px-3 text-zinc-400">{p.folder}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-zinc-400">
                            {new Date(p.updatedAt).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenProject(p);
                                  onClose();
                                }}
                                className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500 hover:text-zinc-950 text-amber-300 text-[11px] font-medium"
                              >
                                <FolderOpen className="w-3 h-3 inline mr-1" />
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadProjectJson(p)}
                                className="p-1.5 rounded bg-[#32323a] hover:bg-[#40404a] text-zinc-200"
                                title="Download editable .rps.json"
                              >
                                <Download className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteProject(p.id)}
                                className="p-1.5 rounded bg-[#32323a] hover:bg-red-900/60 text-zinc-300 hover:text-red-200"
                                title="Delete project"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 text-[13px] text-zinc-300">
              <div className="rounded border border-[#3a3a42] bg-[#25252b] p-4 space-y-2">
                <h3 className="font-display text-sm font-semibold text-amber-400">
                  Adobe Photoshop 7.0 Companion Handoff
                </h3>
                <p className="text-zinc-300 leading-relaxed">
                  Adobe Photoshop 7.0 does not support modern UXP/CEP panel plugins. The reliable way to pair this studio with Photoshop 7.0 on Windows 7 (32-bit, 2 GB RAM) is high-resolution BMP/PNG/JPG handoff with safe direct launch inside the Windows desktop app or the bundled VBScript launcher.
                </p>
                {desktopMode && (
                  <div className="rounded border border-[#3c3c46] bg-[#1b1b20] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="font-mono text-amber-300">
                        {ps7Info?.installed
                          ? `Photoshop 7.0: ${ps7Info.path}`
                          : 'Photoshop 7.0 not found automatically (optional).'}
                      </span>
                      {ps7Info?.customPath ? (
                        <span className="text-[11px] text-zinc-400">Custom path saved</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await selectPhotoshop7Exe();
                          if (res && res.ok) {
                            setPs7Info(res);
                          } else if (res && res.error) {
                            setPs7Info((prev) => ({
                              installed: prev?.installed ?? false,
                              path: prev?.path ?? null,
                              error: res.error,
                            }));
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#32323a] hover:bg-[#40404a] border border-[#42424d] text-zinc-100 text-[11px] font-medium"
                      >
                        Select Photoshop.exe…
                      </button>
                      {ps7Info?.customPath && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await clearPhotoshop7Exe();
                            if (res) setPs7Info(res);
                          }}
                          className="px-2.5 py-1 rounded bg-[#2a2a31] hover:bg-[#3a3a44] border border-[#3d3d46] text-zinc-300 text-[11px]"
                        >
                          Reset to Auto-Detect
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openDesktopDataDir()}
                        className="px-2.5 py-1 rounded bg-[#2a2a31] hover:bg-[#3a3a44] border border-[#3d3d46] text-zinc-200 text-[11px]"
                      >
                        Open Data Folder
                      </button>
                    </div>
                    {ps7Info?.error && (
                      <p className="text-[11px] text-red-300">{ps7Info.error}</p>
                    )}
                    {appInfo && (
                      <p className="text-[11px] font-mono text-zinc-400">
                        v{appInfo.version} · {appInfo.isPortable ? 'Portable Mode' : 'Installed Mode'} · {appInfo.arch} · Data: {appInfo.dataDir}
                      </p>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onExportCurrentPngForPs}
                    className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
                  >
                    Export High-Res PNG for PS 7.0
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        generatePhotoshop7VbsScript('studio_passport.png'),
                        'OpenInPhotoshop7.vbs'
                      )
                    }
                    className="px-3 py-1.5 rounded bg-[#32323a] hover:bg-[#40404a] border border-[#42424d] text-zinc-100 text-[12px] font-medium"
                  >
                    Download OpenInPhotoshop7.vbs
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(generatePhotoshop7JsxHint(), 'OpenInPhotoshopCS.jsx')
                    }
                    className="px-3 py-1.5 rounded bg-[#32323a] hover:bg-[#40404a] border border-[#42424d] text-zinc-100 text-[12px] font-medium"
                  >
                    Download CS/CC Script (.jsx)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded border border-[#34343c] bg-[#25252b] p-4 space-y-2">
                  <h4 className="font-semibold text-zinc-100 text-[12px] uppercase tracking-wide">
                    Daily Workflow with Photoshop 7.0
                  </h4>
                  <ol className="space-y-1.5 text-[12px] text-zinc-300 list-decimal pl-4">
                    <li>Edit background, skin smoothing, or suit in Raj Passport Studio.</li>
                    <li>Click &ldquo;Export High-Res PNG for PS 7.0&rdquo; to save an uncompressed image.</li>
                    <li>Open the PNG in Photoshop 7.0 (or double-click OpenInPhotoshop7.vbs).</li>
                    <li>Apply any custom local Action (.atn) for printer calibration, then re-import if needed.</li>
                  </ol>
                </div>
                <div className="rounded border border-[#34343c] bg-[#25252b] p-4 space-y-2">
                  <h4 className="font-semibold text-zinc-100 text-[12px] uppercase tracking-wide">
                    Platform Note & Low-RAM Optimization
                  </h4>
                  <ul className="space-y-1.5 text-[12px] text-zinc-300">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>All photo tools, print sheets, QR codes, and PDFs run completely client-side with zero internet API calls.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>Previews render at reduced resolution and release temporary canvas buffers after export to keep RAM usage low.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        {desktopMode
                          ? 'Running as the standalone offline desktop app. All outbound HTTP/HTTPS requests are blocked at startup for strict offline operation.'
                          : 'Running in browser preview mode. Use the Windows 7 32-bit desktop build (Electron 22 ia32) for native dialogs, portable USB data storage, and direct Photoshop 7.0 launching.'}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
