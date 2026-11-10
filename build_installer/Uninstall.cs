using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AcmoOCR
{
    static class Uninstaller
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            var confirm = MessageBox.Show(
                "আপনি কি নিশ্চিতভাবে AcmoOCR আপনার কম্পিউটার থেকে সম্পূর্ণ মুছে ফেলতে চান?",
                "AcmoOCR আনইনস্টল",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question);

            if (confirm != DialogResult.Yes) return;

            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string expectedInstalledDir = Path.Combine(localAppData, "AcmoOCR").TrimEnd('\\', '/');

            // 1. Kill running instances
            try
            {
                foreach (var p in Process.GetProcessesByName("AcmoOCR"))
                {
                    if (p.Id != Process.GetCurrentProcess().Id)
                    {
                        try { p.Kill(); } catch { }
                    }
                }
            }
            catch { }

            // 2. Remove Shortcuts
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string desktopLnk = Path.Combine(desktop, "AcmoOCR.lnk");
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);

                string startMenu = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                string startMenuDir = Path.Combine(startMenu, "AcmoOCR");
                if (Directory.Exists(startMenuDir)) Directory.Delete(startMenuDir, true);
                string singleStartLnk = Path.Combine(startMenu, "AcmoOCR.lnk");
                if (File.Exists(singleStartLnk)) File.Delete(singleStartLnk);
            }
            catch { }

            // 3. Remove Registry Uninstall Key
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall", true))
                {
                    if (key != null)
                    {
                        key.DeleteSubKeyTree("AcmoOCR", false);
                    }
                }
            }
            catch { }

            // 4. Delete folder ONLY if it is installed in AppData\Local\AcmoOCR!
            // CRITICAL SAFEGUARD: Never delete development/source project folder!
            bool isInstalledLocation = string.Equals(appDir, expectedInstalledDir, StringComparison.OrdinalIgnoreCase);

            if (isInstalledLocation)
            {
                try
                {
                    string cmd = string.Format("/c ping 127.0.0.1 -n 2 > nul & rmdir /s /q \"{0}\"", appDir);
                    var psi = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = cmd,
                        CreateNoWindow = true,
                        UseShellExecute = false
                    };
                    Process.Start(psi);
                }
                catch { }

                MessageBox.Show(
                    "AcmoOCR সফলভাবে আনইনস্টল করা হয়েছে।",
                    "আনইনস্টল সম্পন্ন",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
            else
            {
                MessageBox.Show(
                    "এটি ডেভেলপমেন্ট/সোর্স কোড ফোল্ডার। ফাইল সুরক্ষিত রাখতে এই ফোল্ডারটি মোছা হয়নি।\nশুধুমাত্র ইনস্টল করা শর্টকাট ও রেজিস্ট্রি ক্লিন করা হয়েছে।",
                    "আনইনস্টল সম্পন্ন (ফাইল সুরক্ষিত)",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
        }
    }
}
