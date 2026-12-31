/**
 * Photoshop 7.0 Companion Helper.
 * Honest, practical offline bridge for Windows 7 32-bit studio setups:
 * Photoshop 7.0 predates modern UXP/CEP panels, so the reliable offline handoff
 * is clean PNG/JPG export + Windows Script Host (.vbs) / Action (.atn) automation.
 */

export function generatePhotoshop7VbsScript(targetImageName = 'studio_passport.png'): string {
  return `' Raj Passport Studio - Adobe Photoshop 7.0 Handoff Script (Windows 7 32-bit)
' Double-click after saving ${targetImageName} into C:\\RajPassportStudio\\Handoff\\
Option Explicit
Dim psApp, docRef, filePath
filePath = "C:\\RajPassportStudio\\Handoff\\${targetImageName}"

On Error Resume Next
Set psApp = CreateObject("Photoshop.Application")
If Err.Number <> 0 Then
  MsgBox "Adobe Photoshop 7.0 is not installed or COM automation is unavailable.", 48, "Raj Passport Studio"
  WScript.Quit 1
End If
On Error GoTo 0

psApp.Visible = True
Set docRef = psApp.Open(filePath)
docRef.ResizeImage , , 300, 1
' Tip: Record your favorite sharpening or print Action inside Photoshop 7.0
' and trigger it here with: psApp.DoAction "YourActionName", "RajStudioSet"
`;
}

export function generatePhotoshop7JsxHint(): string {
  return `// Optional helper for Photoshop CS/CC (note: PS 7.0 uses VBScript or Action sets)
// For Photoshop 7.0 specifically, use the included OpenInPhotoshop7.vbs script.
#target photoshop
app.bringToFront();
var f = File.openDialog("Select exported image from Raj Passport Studio");
if (f != null) {
  open(f);
}
`;
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
