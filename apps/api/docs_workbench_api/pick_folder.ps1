# Modern Windows folder picker for Docs Workbench.
#
# Opens the Explorer-style "open folder" dialog (IFileOpenDialog with
# FOS_PICKFOLDERS) — address bar, Quick Access, search — instead of the cramped
# legacy FolderBrowserDialog tree. This is the dialog ZenNotes uses.
#
# Contract (shared by folder_picker.py and the Electron shell):
#   - The caller PREPENDS `$DwStartPath = '<windows path>';` before this body and
#     ships the whole thing via `powershell.exe -STA -EncodedCommand <base64>`,
#     so nothing crosses the WSL->Windows boundary as a fragile quoted argument.
#   - On success the chosen absolute path is written to stdout (last line).
#   - On cancel nothing is written (exit 0) — callers treat empty stdout as
#     "cancelled".
#   - Prepend `$DwCompileOnly = $true;` to compile the interop and print
#     COMPILE_OK without showing a dialog (used by the test pipeline).

$ErrorActionPreference = 'Stop'

$code = @'
using System;
using System.Runtime.InteropServices;

namespace DwPicker
{
    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IShellItem
    {
        void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
        void GetParent(out IShellItem ppsi);
        void GetDisplayName(int sigdnName, out IntPtr ppszName);
        void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
        void Compare(IShellItem psi, uint hint, out int piOrder);
    }

    // IModalWindow::Show is the first slot, then the IFileDialog methods in order.
    [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr parent);
        void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
        void SetFileTypeIndex(uint iFileType);
        void GetFileTypeIndex(out uint piFileType);
        void Advise(IntPtr pfde, out uint pdwCookie);
        void Unadvise(uint dwCookie);
        void SetOptions(uint fos);
        void GetOptions(out uint pfos);
        void SetDefaultFolder(IShellItem psi);
        void SetFolder(IShellItem psi);
        void GetFolder(out IShellItem ppsi);
        void GetCurrentSelection(out IShellItem ppsi);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
        void GetResult(out IShellItem ppsi);
        void AddPlace(IShellItem psi, int fdap);
        void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
        void Close(int hr);
        void SetClientGuid(ref Guid guid);
        void ClearClientData();
        void SetFilter(IntPtr pFilter);
    }

    [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
    public class FileOpenDialog { }

    public static class Picker
    {
        const uint FOS_PICKFOLDERS = 0x20;
        const uint FOS_FORCEFILESYSTEM = 0x40;
        const int SIGDN_FILESYSPATH = unchecked((int)0x80058000);

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        static extern void SHCreateItemFromParsingName(
            [MarshalAs(UnmanagedType.LPWStr)] string pszPath, IntPtr pbc,
            [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
            [MarshalAs(UnmanagedType.Interface)] out IShellItem ppv);

        [DllImport("user32.dll")]
        static extern IntPtr GetForegroundWindow();

        public static string Pick(string startPath, string title, string okLabel)
        {
            // Own the dialog to whatever window is in front right now (the
            // browser the user just clicked Browse in). A parentless dialog
            // launched from this background interop process opens behind the
            // browser; owning it to the foreground window pulls it in front.
            // This is far cheaper than spinning up a WinForms owner form.
            IntPtr owner = GetForegroundWindow();
            IFileDialog dialog = (IFileDialog)(new FileOpenDialog());
            uint options;
            dialog.GetOptions(out options);
            dialog.SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM);
            if (!string.IsNullOrEmpty(title)) dialog.SetTitle(title);
            if (!string.IsNullOrEmpty(okLabel)) dialog.SetOkButtonLabel(okLabel);
            if (!string.IsNullOrEmpty(startPath))
            {
                try
                {
                    IShellItem start;
                    Guid iidShellItem = new Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE");
                    SHCreateItemFromParsingName(startPath, IntPtr.Zero, iidShellItem, out start);
                    if (start != null) dialog.SetFolder(start);
                }
                catch { /* a missing/odd start path just opens the default location */ }
            }
            // Owning the dialog to a top-most window forces it to open in the
            // foreground; with IntPtr.Zero the dialog can spawn behind the
            // browser because powershell.exe is a background interop process.
            int hr = dialog.Show(owner);
            if (hr != 0) return null; // S_OK is 0; cancel/error is anything else
            IShellItem result;
            dialog.GetResult(out result);
            IntPtr pszPath;
            result.GetDisplayName(SIGDN_FILESYSPATH, out pszPath);
            string path = Marshal.PtrToStringUni(pszPath);
            Marshal.FreeCoTaskMem(pszPath);
            return path;
        }
    }
}
'@

try {
    Add-Type -TypeDefinition $code -Language CSharp -ErrorAction Stop | Out-Null
    if ($DwCompileOnly) { [Console]::Out.WriteLine('COMPILE_OK'); return }
    $start = if ($null -ne $DwStartPath) { [string]$DwStartPath } else { '' }
    $selected = [DwPicker.Picker]::Pick($start, 'Select docs folder', 'Select Folder')
    if ($selected) { [Console]::Out.WriteLine($selected) }
}
catch {
    if ($DwCompileOnly) {
        [Console]::Error.WriteLine('COMPILE_FAIL: ' + $_.Exception.Message)
        exit 2
    }
    # Last-resort fallback so a COM/interop failure still lets the user pick.
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = 'Select docs folder'
    $dialog.ShowNewFolderButton = $false
    if ($DwStartPath) { $dialog.SelectedPath = [string]$DwStartPath }
    if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        [Console]::Out.WriteLine($dialog.SelectedPath)
    }
}
