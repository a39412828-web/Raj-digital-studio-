# Raj Passport Studio — Windows 7 32-bit Guide & Test Checklist

## 1. Build & Publish via GitHub Actions
1. Push this project to GitHub (`main` or `master`) using the GitHub sync panel or `git push`.
   - Never commit personal access tokens. The workflow uses GitHub's built-in `GITHUB_TOKEN`.
2. Open **Actions → Windows 7 32-bit Build**.
   - Node.js 22 builds the Vite 8 frontend with `ELECTRON_BUILD=true` (strips external Google Fonts links, emits relative `./` paths, targets Chrome 108).
   - `electron@22.3.27` (`ia32`) and `electron-builder@24.13.3` package the app for Windows 7 SP1 32-bit without modifying `package.json`.
   - A PE header check confirms `Raj Passport Studio.exe`, `Raj-Passport-Studio-Setup.exe`, and `Raj-Passport-Studio-Portable.exe` are genuine **32-bit x86 (`0x014c`)** binaries.
   - Outputs `Raj-Passport-Studio-Setup.exe`, `Raj-Passport-Studio-Portable.exe`, and `SHA256SUMS.txt`.
3. Tag a release to publish downloadable links under **Releases**:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

## 2. Installing on Windows 7 SP1 (32-bit, 2 GB RAM)
- Confirm **Windows 7 Service Pack 1 (SP1)** is installed.
- **Installer:** Run `Raj-Passport-Studio-Setup.exe` (custom folder, Desktop & Start Menu shortcuts, uninstaller).
- **Portable:** Copy `Raj-Passport-Studio-Portable.exe` to any writable folder or USB drive and launch directly without installation.

## 3. Adobe Photoshop 7.0 Setup
1. Open **Save Project → Photoshop 7.0 & Offline Guide**.
2. The app auto-checks standard `Program Files\Adobe\Photoshop 7.0` folders.
3. If installed elsewhere (for example on `D:\`), click **Select Photoshop.exe…** to choose it once—your path is remembered in `settings.json`.
4. In **Passport → Output**, export **JPG**, **PNG**, **24-bit BMP (~300 DPI)**, or **PDF**, or click **Open Exported BMP in Photoshop 7.0**.
5. Click **Reset to Auto-Detect** anytime; Raj Passport Studio works completely standalone even if Photoshop is not installed.

## 4. Backup, Restore & Safe Updates
- Click **Save Project → Backup DB** (or **File → Backup Customer Database…**) to save a JSON backup (`schemaVersion: 1`) including all projects.
- Before upgrading, save a backup copy, then run the newer `Raj-Passport-Studio-Setup.exe` or replace `Raj-Passport-Studio-Portable.exe`.
- Customer data is stored outside the install directory and preserved on updates and uninstalls (`deleteAppDataOnUninstall: false`).
- Restoring a backup automatically saves the previous database to `projects.backup.json` first.

## 5. Compatibility Verification Status
| Check | Status |
|---|---|
| React + TypeScript type-check (`tsc --noEmit`) | Verified locally |
| Offline Electron Vite build (`base: './'`, Chrome 108, no Google Fonts) | Verified locally |
| Tailwind v4 CSS compatibility check (hex fallbacks for Chrome 108) | Verified locally |
| Electron main & preload syntax (`node --check`) | Verified locally |
| Electron Builder IA-32 EXE build & PE `0x014c` check | Configured in `.github/workflows/windows-build.yml` (runs on `windows-2022`) |
| Runtime test on real Windows 7 SP1 32-bit / 2 GB RAM hardware or VM | **Not yet performed** — run after downloading EXEs |
