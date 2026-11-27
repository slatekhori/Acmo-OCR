using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using System.Windows.Forms;

namespace AcmoOCR
{
    static class Program
    {
        private static Process serverProcess = null;
        private static NotifyIcon trayIcon = null;
        private static ContextMenuStrip trayMenu = null;
        private static string appDir = "";
        private static readonly int Port = 5000;

        private static Mutex singleInstanceMutex = null;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            appDir = AppDomain.CurrentDomain.BaseDirectory;

            bool createdNew;
            singleInstanceMutex = new Mutex(true, "AcmoOCR_SingleInstance_Mutex", out createdNew);
            if (!createdNew)
            {
                // Another instance is already running; just bring up the window
                LaunchAppWindow();
                return;
            }

            // 1. Check if server already running
            if (!IsServerRunning(Port))
            {
                string nodePath = FindNodePath();
                if (string.IsNullOrEmpty(nodePath))
                {
                    var res = MessageBox.Show(
                        "Node.js is required to run AcmoOCR, but it was not found on your computer.\n\nWould you like to open the Node.js download page now?",
                        "Node.js Required - AcmoOCR",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Warning);

                    if (res == DialogResult.Yes)
                    {
                        Process.Start("https://nodejs.org/");
                    }
                    return;
                }

                string serverScript = Path.Combine(appDir, "server.js");
                if (!File.Exists(serverScript))
                {
                    string fallback1 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AcmoOCR", "server.js");
                    string fallback2 = @"D:\Paul Store\CyberCaffe Software\AcmoOCR\server.js";
                    if (File.Exists(fallback1)) serverScript = fallback1;
                    else if (File.Exists(fallback2)) serverScript = fallback2;
                }

                if (!File.Exists(serverScript))
                {
                    MessageBox.Show(
                        "server.js file not found: " + serverScript,
                        "File Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                StartServer(nodePath, serverScript);
            }

            // 2. Setup System Tray
            SetupTray();

            // 3. Open in Dedicated Desktop Application Window
            ThreadPool.QueueUserWorkItem(_ =>
            {
                // Wait for port 5000 to be responsive
                for (int i = 0; i < 35; i++)
                {
                    if (IsServerRunning(Port)) break;
                    Thread.Sleep(300);
                }

                LaunchAppWindow();
            });

            Application.Run();
            GC.KeepAlive(singleInstanceMutex);
        }

        private static void LaunchAppWindow()
        {
            try
            {
                string browserPath = FindAppBrowser();
                string url = "http://localhost:" + Port;

                if (!string.IsNullOrEmpty(browserPath))
                {
                    string profileDir = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "AcmoOCR", "AppProfileV3");

                    string defaultSubDir = Path.Combine(profileDir, "Default");
                    if (!Directory.Exists(defaultSubDir))
                    {
                        try { Directory.CreateDirectory(defaultSubDir); } catch { }
                    }

                    // Disable browser translate & save-password prompts in profile preferences
                    string prefsPath = Path.Combine(defaultSubDir, "Preferences");
                    if (!File.Exists(prefsPath))
                    {
                        try
                        {
                            File.WriteAllText(
                                prefsPath,
                                "{\"credentials_enable_service\":false,\"profile\":{\"password_manager_enabled\":false,\"password_manager_leak_detection\":false},\"translate\":{\"enabled\":false},\"translate_blocked_languages\":[\"bn\",\"en\"]}");
                        }
                        catch { }
                    }

                    string args = string.Format(
                        "--app=\"{0}\" --user-data-dir=\"{1}\" --window-size=1360,860 --no-first-run --no-default-browser-check --disable-extensions --disable-component-extensions-with-background-pages --disable-default-apps --disable-sync --disable-translate --disable-save-password-bubble --disable-features=Translate,TranslateUI,msEdgeSidebarV2,msEdgeShoppingAssist,PasswordManagerOnboarding",
                        url, profileDir);

                    var psi = new ProcessStartInfo
                    {
                        FileName = browserPath,
                        Arguments = args,
                        UseShellExecute = false
                    };

                    Process.Start(psi);
                }
                else
                {
                    // Fallback to default browser if neither Edge nor Chrome is found
                    Process.Start(url);
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("LaunchAppWindow error: " + ex.Message);
                try { Process.Start("http://localhost:" + Port); } catch { }
            }
        }

        private static string FindAppBrowser()
        {
            string[] candidates = new string[]
            {
                // Microsoft Edge (pre-installed on all Windows 10/11)
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
                // Google Chrome
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google", "Chrome", "Application", "chrome.exe")
            };

            foreach (var path in candidates)
            {
                if (File.Exists(path)) return path;
            }
            return null;
        }

        private static bool IsServerRunning(int port)
        {
            try
            {
                using (var client = new TcpClient())
                {
                    var result = client.BeginConnect("127.0.0.1", port, null, null);
                    bool success = result.AsyncWaitHandle.WaitOne(600);
                    if (!success) return false;
                    client.EndConnect(result);
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static string FindNodePath()
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (var p in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(p)) continue;
                string candidate = Path.Combine(p.Trim(), "node.exe");
                if (File.Exists(candidate)) return candidate;
            }

            string[] defaults = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe")
            };

            foreach (var d in defaults)
            {
                if (File.Exists(d)) return d;
            }

            return null;
        }

        private static void StartServer(string nodePath, string scriptPath)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = nodePath,
                    Arguments = "\"" + scriptPath + "\"",
                    WorkingDirectory = appDir,
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
                psi.EnvironmentVariables["PYTHONUTF8"] = "1";

                serverProcess = Process.Start(psi);
                AppDomain.CurrentDomain.ProcessExit += (s, e) => StopServer();
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Failed to start AcmoOCR server:\n" + ex.Message,
                    "Server Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }

        private static void StopServer()
        {
            if (serverProcess != null && !serverProcess.HasExited)
            {
                try
                {
                    serverProcess.Kill();
                }
                catch { }
                serverProcess = null;
            }
        }

        private static void StopAllAndExit()
        {
            StopServer();
            if (trayIcon != null)
            {
                trayIcon.Visible = false;
                trayIcon.Dispose();
                trayIcon = null;
            }
            Application.Exit();
        }

        private static void SetupTray()
        {
            trayMenu = new ContextMenuStrip();

            var openItem = new ToolStripMenuItem("🖥️ Open AcmoOCR Window", null, (s, e) =>
            {
                ThreadPool.QueueUserWorkItem(_ => LaunchAppWindow());
            });
            openItem.Font = new Font(openItem.Font, FontStyle.Bold);

            var restartItem = new ToolStripMenuItem("🔄 Restart Server", null, (s, e) =>
            {
                StopServer();
                Thread.Sleep(800);
                string nodePath = FindNodePath();
                if (!string.IsNullOrEmpty(nodePath))
                {
                    StartServer(nodePath, Path.Combine(appDir, "server.js"));
                    trayIcon.ShowBalloonTip(2000, "AcmoOCR", "Server restarted successfully.", ToolTipIcon.Info);
                }
            });

            var exitItem = new ToolStripMenuItem("❌ Exit", null, (s, e) =>
            {
                StopAllAndExit();
            });

            trayMenu.Items.Add(openItem);
            trayMenu.Items.Add(restartItem);
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add(exitItem);

            Icon icon = null;
            string iconPath = Path.Combine(appDir, "app.ico");
            if (File.Exists(iconPath))
            {
                try { icon = new Icon(iconPath); } catch { }
            }
            if (icon == null) icon = SystemIcons.Application;

            trayIcon = new NotifyIcon
            {
                Icon = icon,
                ContextMenuStrip = trayMenu,
                Text = "AcmoOCR - Desktop Application",
                Visible = true
            };

            trayIcon.DoubleClick += (s, e) =>
            {
                ThreadPool.QueueUserWorkItem(_ => LaunchAppWindow());
            };
        }
    }
}
