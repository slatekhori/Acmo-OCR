using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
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
            this.Size = new Size(540, 500);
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
                Text = "AcmoOCR ইনস্টলেশন উইজার্ড",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                Location = new Point(20, 16),
                AutoSize = true,
                BackColor = Color.Transparent
            };

            Label lblSubtitle = new Label
            {
                Text = "স্মার্ট বাংলা ও ইংরেজি OCR এবং AI ভিশন কনভার্টার",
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
                Text = "সিস্টেম রিকোয়ারমেন্টস চেক (Dependencies)",
                Location = new Point(20, 95),
                Size = new Size(485, 80),
                ForeColor = Color.FromArgb(15, 23, 42)
            };

            lblNodeStatus = new Label
            {
                Location = new Point(16, 26),
                AutoSize = true,
                Text = "Node.js যাচাই করা হচ্ছে..."
            };

            lblPythonStatus = new Label
            {
                Location = new Point(16, 48),
                AutoSize = true,
                Text = "Python 3 যাচাই করা হচ্ছে..."
            };

            grpDep.Controls.Add(lblNodeStatus);
            grpDep.Controls.Add(lblPythonStatus);
            this.Controls.Add(grpDep);

            // 3. Destination Folder Selection
            GroupBox grpDest = new GroupBox
            {
                Text = "ইনস্টলেশন ফোল্ডার নির্বাচন (Destination Folder)",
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
                Text = "ব্রাউজ...",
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
                Text = "অতিরিক্ত অপশন (Shortcuts & Launch)",
                Location = new Point(20, 270),
                Size = new Size(485, 85),
                ForeColor = Color.FromArgb(15, 23, 42)
            };

            chkDesktop = new CheckBox
            {
                Text = "ডেস্কটপে শর্টকাট তৈরি করুন (Create Desktop Shortcut)",
                Location = new Point(16, 25),
                AutoSize = true,
                Checked = true
            };

            chkStartMenu = new CheckBox
            {
                Text = "স্টার্ট মেন্যুতে শর্টকাট যুক্ত করুন (Create Start Menu Shortcut)",
                Location = new Point(16, 50),
                AutoSize = true,
                Checked = true
            };

            grpOptions.Controls.Add(chkDesktop);
            grpOptions.Controls.Add(chkStartMenu);
            this.Controls.Add(grpOptions);

            // 5. Progress Bar and Status
            progressBar = new ProgressBar
            {
                Location = new Point(20, 365),
                Size = new Size(485, 20),
                Visible = false
            };
            this.Controls.Add(progressBar);

            lblStatus = new Label
            {
                Location = new Point(20, 390),
                Size = new Size(485, 20),
                Text = "ইনস্টল করার জন্য প্রস্তুত। 'ইনস্টল করুন' বাটনে ক্লিক করুন।",
                ForeColor = Color.FromArgb(71, 85, 105),
                Font = new Font("Segoe UI", 9f)
            };
            this.Controls.Add(lblStatus);

            chkLaunch = new CheckBox
            {
                Text = "ইনস্টলেশন শেষে AcmoOCR চালু করুন",
                Location = new Point(20, 420),
                AutoSize = true,
                Checked = true,
                ForeColor = Color.FromArgb(15, 23, 42),
                Font = new Font("Segoe UI", 9f, FontStyle.Bold)
            };
            this.Controls.Add(chkLaunch);

            // 6. Action Buttons
            btnInstall = new Button
            {
                Text = "ইনস্টল করুন (Install)",
                Location = new Point(275, 415),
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
                Text = "বাতিল (Cancel)",
                Location = new Point(415, 415),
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
            string nodePath = FindExecutable("node.exe");
            if (!string.IsNullOrEmpty(nodePath))
            {
                lblNodeStatus.Text = "✓ Node.js সনাক্ত হয়েছে: " + nodePath;
                lblNodeStatus.ForeColor = Color.FromArgb(22, 163, 74);
            }
            else
            {
                lblNodeStatus.Text = "⚠️ Node.js পাওয়া যায়নি (https://nodejs.org থেকে ইনস্টল করুন)";
                lblNodeStatus.ForeColor = Color.FromArgb(217, 119, 6);
            }

            // Check Python
            string pythonPath = FindExecutable("python.exe");
            if (!string.IsNullOrEmpty(pythonPath))
            {
                lblPythonStatus.Text = "✓ Python সনাক্ত হয়েছে: " + pythonPath;
                lblPythonStatus.ForeColor = Color.FromArgb(22, 163, 74);
            }
            else
            {
                lblPythonStatus.Text = "ℹ️ Python ঐচ্ছিক (EasyOCR ইঞ্জিনের জন্য প্রয়োজন)";
                lblPythonStatus.ForeColor = Color.FromArgb(100, 116, 139);
            }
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

        private void BtnBrowse_Click(object sender, EventArgs e)
        {
            using (var fbd = new FolderBrowserDialog())
            {
                fbd.Description = "AcmoOCR ইনস্টল করার ফোল্ডার নির্বাচন করুন";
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
            lblStatus.Text = "ইনস্টলেশন শুরু হচ্ছে...";

            string targetDir = txtDest.Text.Trim();
            bool makeDesktop = chkDesktop.Checked;
            bool makeStart = chkStartMenu.Checked;
            bool launchAfter = chkLaunch.Checked;

            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    // 1. Create Target Directory
                    UpdateProgress(20, "ফোল্ডার তৈরি করা হচ্ছে: " + targetDir);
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
                        UpdateProgress(step, fn + " এক্সট্রাক্ট করা হচ্ছে...");

                        using (var stream = asm.GetManifestResourceStream(fn))
                        {
                            if (stream != null)
                            {
                                string destFile = Path.Combine(targetDir, fn);
                                using (var fs = new FileStream(destFile, FileMode.Create, FileAccess.Write))
                                {
                                    stream.CopyTo(fs);
                                }
                            }
                        }
                    }

                    // 3. Create Shortcuts
                    UpdateProgress(80, "শর্টকাট তৈরি করা হচ্ছে...");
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
                    UpdateProgress(90, "উইন্ডোজ রেজিস্ট্রি কনফিগার করা হচ্ছে...");
                    RegisterUninstall(targetDir, exePath, iconPath);

                    UpdateProgress(100, "অভিনন্দন! ইনস্টলেশন সফলভাবে সম্পন্ন হয়েছে।");

                    this.Invoke((MethodInvoker)delegate
                    {
                        btnCancel.Text = "সম্পন্ন (Finish)";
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
                            "AcmoOCR আপনার কম্পিউটারে সফলভাবে ইনস্টল হয়েছে!\n\nডেস্কটপে 'AcmoOCR' আইকন তৈরি করা হয়েছে।",
                            "ইনস্টলেশন সম্পন্ন",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information);

                        this.Close();
                    });
                }
                catch (Exception ex)
                {
                    this.Invoke((MethodInvoker)delegate
                    {
                        lblStatus.Text = "ত্রুটি: " + ex.Message;
                        lblStatus.ForeColor = Color.Red;
                        btnCancel.Enabled = true;
                        MessageBox.Show(
                            "ইনস্টল করার সময় ত্রুটি হয়েছে:\n" + ex.Message,
                            "ইনস্টলেশন ত্রুটি",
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
