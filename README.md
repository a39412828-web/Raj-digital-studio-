# Raj Passport Studio

Offline-first photo studio desktop software designed for **Windows 7 SP1 32-bit (IA-32 / x86)** systems with **2 GB RAM**, built on **React + Vite + Electron 22.3.27**.

## Included Studio Modules
- **Passport Toolkit:** Open photo, auto correction, skin smoothing, manual adjustments, suit + shirt overlays, Passport / Stamp / B2 / Custom (`mm`, `cm`, `in`) sizes, B&W, Name & Date, exact KB JPEG export, background replacement & cutout brushes, undo/redo, JPG / PNG / 24-bit BMP / PDF exports, and Photoshop 7.0 handoff.
- **Batch Passport / Stamp:** Multi-photo batch sheet creation.
- **ID Card Studio:** Student/employee cards with QR codes and print sheets.
- **PVC & Normal Print:** CR80 and custom card print sheet layouts (`4×6`, `5×7`, `6×8`, `8×10`, `A4`, Custom).
- **Business Card Designer:** Ready templates and printable sheet export.
- **GST Bill Book:** Customer invoices with CGST/SGST calculation and printing.
- **CV / Resume Maker:** Formatted CV builder with print/PDF output.

## Windows 7 32-bit Distribution Packages
Pushing to `main` / `master` runs `.github/workflows/windows-build.yml` on `windows-2022` and builds:
- **`Raj-Passport-Studio-Setup.exe`** — NSIS 32-bit installer (custom folder, Desktop & Start Menu shortcuts, uninstaller preserving customer data).
- **`Raj-Passport-Studio-Portable.exe`** — Standalone 32-bit portable app (keeps data in `Raj-Passport-Studio-Data` beside the executable when writable, ideal for USB drives).
- **`SHA256SUMS.txt`** — File integrity checksums.

Pushing a version tag (e.g., `git tag v1.0.0 && git push origin v1.0.0`) automatically publishes a **GitHub Release** with both installers attached.

> **Honest Build & Testing Status:** This Linux workspace validates the TypeScript/React/Vite frontend, Electron main/preload syntax, and offline CSS/asset compatibility. Actual `.exe` packaging and PE IA-32 header verification run in GitHub Actions on `windows-2022`, and final runtime testing on real **Windows 7 SP1 32-bit (2 GB RAM)** hardware or a VM must be performed after downloading the generated installers.

## Security Limitations (Windows 7 & Electron 22)
Windows 7 and Electron 22.3.27 no longer receive upstream security patches. To reduce exposure:
- The Electron shell runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.
- Outbound `http://` and `https://` requests are blocked at startup (`session.defaultSession.webRequest.onBeforeRequest`), and external fonts are stripped during Electron builds.
- Keep Windows 7 offline or isolated from untrusted browsing, and never embed personal access tokens inside source files.

## Local Data, Backup & Restore
- **Installed Mode:** `%APPDATA%\Raj Passport Studio\data\`
- **Portable Mode:** `Raj-Passport-Studio-Data\` beside the portable `.exe` (falls back to `%APPDATA%` if read-only).
- Files stored: `projects.json`, `projects.backup.json` (automatic rolling safety backup before restore), `settings.json` (including saved Photoshop 7.0 executable path and `schemaVersion`), and `window-state.json`.
- Use **Save Project → Backup DB** / **Restore DB** (or **File** menu) to export/restore customer records. Both installer upgrades and uninstalls preserve customer data (`deleteAppDataOnUninstall: false`).

## Keyboard Shortcuts
- `Ctrl + S` — Open Save Project / Customer Database modal
- `Ctrl + O` — Open photo into Passport Toolkit
- `Ctrl + Z` / `Ctrl + Y` — Undo / Redo (when not typing inside a text field)

See [`WINDOWS_7_BUILD_GUIDE.md`](./WINDOWS_7_BUILD_GUIDE.md) for step-by-step installation, Photoshop 7.0 setup, updating, and compatibility checklist details.
