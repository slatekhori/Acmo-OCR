using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AcmoOCR
{
    public class SetupForm : Form
    {
        private TextBox txtDest;
        private Button btnBrowse;
        private CheckBox chkDesktop;
        private CheckBox chkStartMenu;
        private CheckBox chkInstallEasyOcr;
        private CheckBox chkLaunch;
        private ProgressBar progressBar;
        private Label lblStatus;
        private Button btnInstall;
        private Button btnCancel;
        private Label lblNodeStatus;
        private Label lblPythonStatus;

        private readonly string defaultDestPath;

        public SetupForm()
        {
            defaultDestPath = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "AcmoOCR");

            InitializeComponent();
            CheckDependencies();
        }

        private void InitializeComponent()
        {
            this.Text = "AcmoOCR Setup Wizard";
            this.Size = new Size(540, 535);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = true;
            this.BackColor = Color.FromArgb(248, 250, 252);
            this.Font = new Font("Segoe UI", 9.25f, FontStyle.Regular);

            // Try load icon
            try
            {
                var asm = Assembly.GetExecutingAssembly();
                using (var s = asm.GetManifestResourceStream("app.ico"))
                {
                    if (s != null) this.Icon = new Icon(s);
                }
            }
            catch { }

            // 1. Header Banner Panel
            Panel pnlHeader = new Panel
            {
                Dock = DockStyle.Top,
                Height = 85,
                BackColor = Color.FromArgb(79, 70, 229)
            };
            pnlHeader.Paint += (s, e) =>
            {
                using (LinearGradientBrush brush = new LinearGradientBrush(
                    pnlHeader.ClientRectangle,
                    Color.FromArgb(79, 70, 229),
                    Color.FromArgb(124, 58, 237),
                    LinearGradientMode.Horizontal))
                {
                    e.Graphics.FillRectangle(brush, pnlHeader.ClientRectangle);
                }
            };

            Label lblTitle = new Label
            {
                Text = "AcmoOCR Setup Wizard",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                Location = new Point(20, 16),
                AutoSize = true,
                BackColor = Color.Transparent
            };

            Label lblSubtitle = new Label
            {
                Text = "Smart Bengali & English OCR and AI Vision Converter",
                ForeColor = Color.FromArgb(224, 231, 255),
                Font = new Font("Segoe UI", 9.5f),
                Location = new Point(22, 48),
                AutoSize = true,
                BackColor = Color.Transparent
            };

            pnlHeader.Controls.Add(lblTitle);
            pnlHeader.Controls.Add(lblSubtitle);
            this.Controls.Add(pnlHeader);

            // 2. Dependency Status Box
            GroupBox grpDep = new GroupBox
            {
                Text = "System Requirements Check (Dependencies)",
                Location = new Point(20, 95),
                Size = new Size(485, 80),
                ForeColor = Color.FromArgb(15, 23, 42)
            };

            lblNodeStatus = new Label
            {
                Location = new Point(16, 26),
                AutoSize = true,
                Text = "Checking Node.js..."
            };

            lblPythonStatus = new Label
            {
                Location = new Point(16, 48),
                AutoSize = true,
                Text = "Checking Python 3..."
            };

            grpDep.Controls.Add(lblNodeStatus);
            grpDep.Controls.Add(lblPythonStatus);
            this.Controls.Add(grpDep);

            // 3. Destination Folder Selection
            GroupBox grpDest = new GroupBox
            {
                Text = "Destination Folder",
                Location = new Point(20, 185),
                Size = new Size(485, 75),
                ForeColor = Color.FromArgb(15, 23, 42)
            };

            txtDest = new TextBox
            {
                Location = new Point(16, 30),
                Size = new Size(360, 25),
                Text = defaultDestPath,
                ReadOnly = true,
                BackColor = Color.White
            };

            btnBrowse = new Button
            {
                Text = "Browse...",
                Location = new Point(386, 28),
                Size = new Size(85, 28),
                Cursor = Cursors.Hand
            };
            btnBrowse.Click += BtnBrowse_Click;

            grpDest.Controls.Add(txtDest);
            grpDest.Controls.Add(btnBrowse);
            this.Controls.Add(grpDest);

            // 4. Options Group
            GroupBox grpOptions = new GroupBox
            {
                Text = "Additional Options (Shortcuts & Engine Setup)",
                Location = new Point(20, 270),
                Size = new Size(485, 112),
                ForeColor = Color.FromArgb(15, 23, 42)
            };

            chkDesktop = new CheckBox
            {
                Text = "Create Desktop Shortcut",
                Location = new Point(16, 24),
                AutoSize = true,
                Checked = true
            };

            chkStartMenu = new CheckBox
            {
                Text = "Create Start Menu Shortcut",
                Location = new Point(16, 49),
                AutoSize = true,
                Checked = true
            };

            chkInstallEasyOcr = new CheckBox
            {
                Text = "Auto-setup EasyOCR Engine (Downloads Python & AI packages if missing)",
                Location = new Point(16, 74),
                AutoSize = true,
                Checked = true
            };

            grpOptions.Controls.Add(chkDesktop);
            grpOptions.Controls.Add(chkStartMenu);
            grpOptions.Controls.Add(chkInstallEasyOcr);
            this.Controls.Add(grpOptions);

            // 5. Progress Bar and Status
            progressBar = new ProgressBar
            {
                Location = new Point(20, 392),
                Size = new Size(485, 20),
                Visible = false
            };
            this.Controls.Add(progressBar);

            lblStatus = new Label
            {
                Location = new Point(20, 417),
                Size = new Size(485, 20),
                Text = "Ready to install. Click 'Install' to continue.",
                ForeColor = Color.FromArgb(71, 85, 105),
                Font = new Font("Segoe UI", 9f)
            };
            this.Controls.Add(lblStatus);

            chkLaunch = new CheckBox
            {
                Text = "Launch AcmoOCR after installation",
                Location = new Point(20, 450),
                AutoSize = true,
                Checked = true,
                ForeColor = Color.FromArgb(15, 23, 42),
                Font = new Font("Segoe UI", 9f, FontStyle.Bold)
            };
            this.Controls.Add(chkLaunch);

            // 6. Action Buttons
            btnInstall = new Button
            {
                Text = "Install",
                Location = new Point(275, 444),
                Size = new Size(130, 35),
                BackColor = Color.FromArgb(79, 70, 229),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Click += BtnInstall_Click;

            btnCancel = new Button
            {
                Text = "Cancel",
                Location = new Point(415, 444),
                Size = new Size(90, 35),
                Cursor = Cursors.Hand
            };
            btnCancel.Click += (s, e) => this.Close();

            this.Controls.Add(btnInstall);
            this.Controls.Add(btnCancel);
        }

        private void CheckDependencies()
        {
            // Check Node.js
            string nodePath = FindNodeExecutable();
            if (!string.IsNullOrEmpty(nodePath))
            {
                lblNodeStatus.Text = "✓ Node.js detected: " + nodePath;
                lblNodeStatus.ForeColor = Color.FromArgb(22, 163, 74);
            }
            else
            {
                lblNodeStatus.Text = "ℹ️ Node.js not found — will be auto-downloaded & installed";
                lblNodeStatus.ForeColor = Color.FromArgb(217, 119, 6);
            }

            // Check Python
            string pythonPath = FindPythonExecutable();
            if (!string.IsNullOrEmpty(pythonPath))
            {
                lblPythonStatus.Text = "✓ Python detected: " + pythonPath;
                lblPythonStatus.ForeColor = Color.FromArgb(22, 163, 74);
            }
            else
            {
                lblPythonStatus.Text = "ℹ️ Python not found — auto-installed if EasyOCR is checked";
                lblPythonStatus.ForeColor = Color.FromArgb(100, 116, 139);
            }
        }

        private string FindNodeExecutable()
        {
            string found = FindExecutable("node.exe");
            if (!string.IsNullOrEmpty(found)) return found;
            string[] common = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe")
            };
            foreach (var c in common)
            {
                if (File.Exists(c)) return c;
            }
            return null;
        }

        private string FindPythonExecutable()
        {
            string found = FindExecutable("python.exe");
            if (!string.IsNullOrEmpty(found) && !found.ToLower().Contains("windowsapps")) return found;
            string localPyRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Python");
            string[] dirs = new string[]
            {
                Path.Combine(localPyRoot, "Python313"),
                Path.Combine(localPyRoot, "Python312"),
                Path.Combine(localPyRoot, "Python311"),
                Path.Combine(localPyRoot, "Python310"),
                @"C:\Python312",
                @"C:\Python311"
            };
            foreach (var d in dirs)
            {
                string cand = Path.Combine(d, "python.exe");
                if (File.Exists(cand)) return cand;
            }
            return null;
        }

        private void RefreshEnvironmentPath()
        {
            try
            {
                string machinePath = Environment.GetEnvironmentVariable("PATH", EnvironmentVariableTarget.Machine) ?? "";
                string userPath = Environment.GetEnvironmentVariable("PATH", EnvironmentVariableTarget.User) ?? "";
                Environment.SetEnvironmentVariable("PATH", machinePath + ";" + userPath, EnvironmentVariableTarget.Process);
            }
            catch { }
        }

        private int RunProcessAndWait(string fileName, string arguments, int timeoutMs)
        {
            var psi = new ProcessStartInfo(fileName, arguments)
            {
                CreateNoWindow = true,
                UseShellExecute = false
            };
            using (var p = Process.Start(psi))
            {
                if (p == null) return -1;
                if (!p.WaitForExit(timeoutMs))
                {
                    try { p.Kill(); } catch { }
                    return -1;
                }
                return p.ExitCode;
            }
        }

        private void DownloadFileWithProgress(string url, string destPath, int basePct, int spanPct, string label)
        {
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
            using (var client = new WebClient())
            {
                client.Headers.Add("User-Agent", "AcmoOCR-Setup/1.0");
                int lastPct = -1;
                client.DownloadProgressChanged += (s, ev) =>
                {
                    int pct = basePct + (ev.ProgressPercentage * spanPct / 100);
                    if (pct != lastPct)
                    {
                        lastPct = pct;
                        UpdateProgress(pct, string.Format("{0} ({1}%)", label, ev.ProgressPercentage));
                    }
                };
                var done = new ManualResetEventSlim(false);
                Exception dlErr = null;
                client.DownloadFileCompleted += (s, ev) =>
                {
                    dlErr = ev.Error;
                    done.Set();
                };
                client.DownloadFileAsync(new Uri(url), destPath);
                done.Wait();
                if (dlErr != null) throw dlErr;
            }
        }

        private void EnsureNodeInstalled()
        {
            if (!string.IsNullOrEmpty(FindNodeExecutable())) return;

            UpdateProgress(8, "Node.js not found. Installing via winget...");
            string winget = FindExecutable("winget.exe");
            if (!string.IsNullOrEmpty(winget))
            {
                RunProcessAndWait(winget, "install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements", 300000);
                RefreshEnvironmentPath();
                if (!string.IsNullOrEmpty(FindNodeExecutable())) return;
            }

            string msiPath = Path.Combine(Path.GetTempPath(), "acmo_nodejs_lts.msi");
            string nodeUrl = Environment.Is64BitOperatingSystem
                ? "https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi"
                : "https://nodejs.org/dist/v20.18.0/node-v20.18.0-x86.msi";

            DownloadFileWithProgress(nodeUrl, msiPath, 8, 10, "Downloading Node.js LTS");
            UpdateProgress(18, "Installing Node.js silently...");
            int exit = RunProcessAndWait("msiexec.exe", string.Format("/i \"{0}\" /qn /norestart", msiPath), 300000);
            try { if (File.Exists(msiPath)) File.Delete(msiPath); } catch { }
            RefreshEnvironmentPath();

            if (exit != 0 && string.IsNullOrEmpty(FindNodeExecutable()))
            {
                throw new Exception("Automatic Node.js installation failed. Please install Node.js from https://nodejs.org and retry.");
            }
        }

        private string EnsurePythonInstalled()
        {
            string py = FindPythonExecutable();
            if (!string.IsNullOrEmpty(py)) return py;

            UpdateProgress(58, "Python not found. Installing Python 3.12...");
            string winget = FindExecutable("winget.exe");
            if (!string.IsNullOrEmpty(winget))
            {
                RunProcessAndWait(winget, "install -e --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements", 300000);
                RefreshEnvironmentPath();
                py = FindPythonExecutable();
                if (!string.IsNullOrEmpty(py)) return py;
            }

            string exePath = Path.Combine(Path.GetTempPath(), "acmo_python_setup.exe");
            string pyUrl = Environment.Is64BitOperatingSystem
                ? "https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe"
                : "https://www.python.org/ftp/python/3.12.8/python-3.12.8.exe";

            DownloadFileWithProgress(pyUrl, exePath, 58, 10, "Downloading Python 3.12");
            UpdateProgress(68, "Installing Python 3.12 silently...");
            RunProcessAndWait(exePath, "/quiet InstallAllUsers=0 PrependPath=1 Include_test=0", 300000);
            try { if (File.Exists(exePath)) File.Delete(exePath); } catch { }
            RefreshEnvironmentPath();

            py = FindPythonExecutable();
            if (string.IsNullOrEmpty(py))
            {
                throw new Exception("Automatic Python installation failed.");
            }
            return py;
        }

        private void EnsureEasyOcrVenv(string targetDir)
        {
            string targetVenv = Path.Combine(targetDir, ".venv");
            string venvPython = Path.Combine(targetVenv, "Scripts", "python.exe");
            if (File.Exists(venvPython)) return;

            // Fast path on dev machine: link existing .venv junction
            string sourceVenv = @"D:\Paul Store\CyberCaffe Software\AcmoOCR\.venv";
            if (Directory.Exists(sourceVenv))
            {
                RunProcessAndWait("cmd.exe", string.Format("/c mklink /J \"{0}\" \"{1}\"", targetVenv, sourceVenv), 15000);
                if (File.Exists(venvPython)) return;
            }

            string sysPython = EnsurePythonInstalled();
            UpdateProgress(70, "Creating Python virtual environment...");
            RunProcessAndWait(sysPython, string.Format("-m venv \"{0}\"", targetVenv), 120000);
            if (!File.Exists(venvPython)) return;

            UpdateProgress(73, "Installing EasyOCR AI packages (this may take a few minutes)...");
            RunProcessAndWait(venvPython, "-m pip install --upgrade pip", 180000);
            RunProcessAndWait(venvPython, "-m pip install easyocr", 900000);
        }

        private string FindExecutable(string exeName)
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (var p in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(p)) continue;
                string candidate = Path.Combine(p.Trim(), exeName);
                if (File.Exists(candidate)) return candidate;
            }
            return null;
        }

        private void StopRunningAcmoOcrProcesses()
        {
            try
            {
                int currentPid = Process.GetCurrentProcess().Id;
                foreach (var proc in Process.GetProcessesByName("AcmoOCR"))
                {
                    if (proc.Id == currentPid) continue;
                    try
                    {
                        proc.Kill();
                        proc.WaitForExit(3000);
                    }
                    catch { }
                }

                // Also stop any node/python worker running on port 5000 or spawned by AcmoOCR
                var psi = new ProcessStartInfo("cmd.exe", "/c taskkill /F /IM AcmoOCR.exe >nul 2>&1 & for /f \"tokens=5\" %a in ('netstat -aon ^| findstr :5000 ^| findstr LISTENING') do taskkill /F /PID %a >nul 2>&1")
                {
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                var p = Process.Start(psi);
                if (p != null) p.WaitForExit(3000);
                Thread.Sleep(500);
            }
            catch { }
        }

        private void BtnBrowse_Click(object sender, EventArgs e)
        {
            using (var fbd = new FolderBrowserDialog())
            {
                fbd.Description = "Select folder to install AcmoOCR";
                fbd.SelectedPath = txtDest.Text;
                if (fbd.ShowDialog() == DialogResult.OK)
                {
                    txtDest.Text = fbd.SelectedPath;
                }
            }
        }

        private void BtnInstall_Click(object sender, EventArgs e)
        {
            btnInstall.Enabled = false;
            btnCancel.Enabled = false;
            btnBrowse.Enabled = false;
            progressBar.Visible = true;
            progressBar.Value = 10;
            lblStatus.Text = "Starting installation...";

            string targetDir = txtDest.Text.Trim();
            bool makeDesktop = chkDesktop.Checked;
            bool makeStart = chkStartMenu.Checked;
            bool installEasyOcr = chkInstallEasyOcr.Checked;
            bool launchAfter = chkLaunch.Checked;

            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    // 0. Ensure Node.js is installed (auto-download if missing)
                    EnsureNodeInstalled();

                    // 0.5 Stop any running AcmoOCR instance so in-place updates succeed
                    UpdateProgress(18, "Closing running AcmoOCR processes...");
                    StopRunningAcmoOcrProcesses();

                    // 1. Create Target Directory
                    UpdateProgress(20, "Creating directory: " + targetDir);
                    if (!Directory.Exists(targetDir))
                    {
                        Directory.CreateDirectory(targetDir);
                    }

                    // 2. Extract embedded resources
                    string[] filesToExtract = new string[]
                    {
                        "AcmoOCR.exe",
                        "server.js",
                        "index.html",
                        "style.css",
                        "app.js",
                        "easyocr_worker.py",
                        "app.ico",
                        "Icon.png",
                        "Start-AcmoOCR.bat",
                        "Uninstall.exe",
                        "README.md"
                    };

                    var asm = Assembly.GetExecutingAssembly();
                    int step = 25;
                    int stepSpan = 50 / filesToExtract.Length;

                    foreach (var fn in filesToExtract)
                    {
                        step += stepSpan;
                        UpdateProgress(step, "Extracting " + fn + "...");

                        using (var stream = asm.GetManifestResourceStream(fn))
                        {
                            if (stream != null)
                            {
                                string destFile = Path.Combine(targetDir, fn);
                                for (int attempt = 0; attempt < 5; attempt++)
                                {
                                    try
                                    {
                                        stream.Position = 0;
                                        using (var fs = new FileStream(destFile, FileMode.Create, FileAccess.Write, FileShare.None))
                                        {
                                            stream.CopyTo(fs);
                                        }
                                        break;
                                    }
                                    catch (IOException)
                                    {
                                        if (attempt == 4) throw;
                                        Thread.Sleep(400);
                                    }
                                }
                            }
                        }
                    }

                    // 2.5 Setup Python .venv & EasyOCR if selected
                    if (installEasyOcr)
                    {
                        try
                        {
                            EnsureEasyOcrVenv(targetDir);
                        }
                        catch (Exception pyEx)
                        {
                            UpdateProgress(78, "EasyOCR setup skipped: " + pyEx.Message);
                        }
                    }

                    // 3. Create Shortcuts
                    UpdateProgress(80, "Creating shortcuts...");
                    string exePath = Path.Combine(targetDir, "AcmoOCR.exe");
                    string iconPath = Path.Combine(targetDir, "app.ico");

                    if (makeDesktop)
                    {
                        string desktopPath = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                        CreateShortcut(
                            Path.Combine(desktopPath, "AcmoOCR.lnk"),
                            exePath,
                            targetDir,
                            iconPath,
                            "AcmoOCR - Smart Bengali & English OCR");
                    }

                    if (makeStart)
                    {
                        string startPrograms = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                        string startFolder = Path.Combine(startPrograms, "AcmoOCR");
                        if (!Directory.Exists(startFolder)) Directory.CreateDirectory(startFolder);

                        CreateShortcut(
                            Path.Combine(startFolder, "AcmoOCR.lnk"),
                            exePath,
                            targetDir,
                            iconPath,
                            "AcmoOCR - Smart Bengali & English OCR");

                        CreateShortcut(
                            Path.Combine(startFolder, "Uninstall AcmoOCR.lnk"),
                            Path.Combine(targetDir, "Uninstall.exe"),
                            targetDir,
                            iconPath,
                            "Uninstall AcmoOCR");
                    }

                    // 4. Register in Windows Control Panel (Add/Remove Programs)
                    UpdateProgress(90, "Configuring Windows registry...");
                    RegisterUninstall(targetDir, exePath, iconPath);

                    UpdateProgress(100, "Installation completed successfully!");

                    this.Invoke((MethodInvoker)delegate
                    {
                        btnCancel.Text = "Finish";
                        btnCancel.Enabled = true;

                        if (launchAfter)
                        {
                            try
                            {
                                Process.Start(new ProcessStartInfo
                                {
                                    FileName = exePath,
                                    WorkingDirectory = targetDir
                                });
                            }
                            catch { }
                        }

                        MessageBox.Show(
                            "AcmoOCR has been installed successfully on your computer!\n\nA desktop shortcut for 'AcmoOCR' has been created.",
                            "Installation Complete",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information);

                        this.Close();
                    });
                }
                catch (Exception ex)
                {
                    this.Invoke((MethodInvoker)delegate
                    {
                        lblStatus.Text = "Error: " + ex.Message;
                        lblStatus.ForeColor = Color.Red;
                        btnCancel.Enabled = true;
                        MessageBox.Show(
                            "An error occurred during installation:\n" + ex.Message,
                            "Installation Error",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error);
                    });
                }
            });
        }

        private void UpdateProgress(int val, string status)
        {
            if (this.IsDisposed || !this.IsHandleCreated) return;
            this.Invoke((MethodInvoker)delegate
            {
                progressBar.Value = Math.Min(100, Math.Max(0, val));
                lblStatus.Text = status;
            });
        }

        private void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string iconPath, string desc)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType != null)
                {
                    dynamic shell = Activator.CreateInstance(shellType);
                    dynamic shortcut = shell.CreateShortcut(shortcutPath);
                    shortcut.TargetPath = targetPath;
                    shortcut.WorkingDirectory = workingDir;
                    shortcut.IconLocation = iconPath + ",0";
                    shortcut.Description = desc;
                    shortcut.Save();
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("Shortcut creation error: " + ex.Message);
            }
        }

        private void RegisterUninstall(string installDir, string exePath, string iconPath)
        {
            try
            {
                using (RegistryKey parent = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                {
                    using (RegistryKey appKey = parent.CreateSubKey("AcmoOCR"))
                    {
                        appKey.SetValue("DisplayName", "AcmoOCR (Bengali & English OCR)");
                        appKey.SetValue("DisplayVersion", "2.5.0");
                        appKey.SetValue("Publisher", "AcmoOCR Team");
                        appKey.SetValue("InstallLocation", installDir);
                        appKey.SetValue("DisplayIcon", iconPath);
                        appKey.SetValue("UninstallString", "\"" + Path.Combine(installDir, "Uninstall.exe") + "\"");
                        appKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
                        appKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                    }
                }
            }
            catch { }
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }
}
