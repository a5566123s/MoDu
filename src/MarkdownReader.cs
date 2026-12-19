using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("墨读 Markdown 阅读器")]
[assembly: AssemblyProduct("墨读")]
[assembly: AssemblyDescription("简洁、纯本地的 Windows Markdown 阅读器")]
[assembly: AssemblyCompany("")]
[assembly: AssemblyVersion("1.3.1.0")]
[assembly: AssemblyFileVersion("1.3.1.0")]

namespace MoDu
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string initialFile = null;
            if (args != null && args.Length > 0 && !string.IsNullOrEmpty(args[0]))
            {
                initialFile = args[0];
            }

            try
            {
                Application.Run(new ReaderForm(initialFile));
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.ToString(), "墨读启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    internal sealed class ReaderForm : Form
    {
        private readonly string _appDir;
        private readonly string _initialFile;
        private WebView2 _webView;
        private int _docHostCounter;
        private string _currentFilePath;
        private bool _hasFileBaseline;
        private long _baselineLength;
        private long _baselineWriteTicks;
        private bool _fullScreen;
        private FormBorderStyle _oldBorder;
        private FormWindowState _oldState;
        private Rectangle _oldBounds;

        public ReaderForm(string initialFile)
        {
            _appDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
            _initialFile = initialFile;

            Text = "墨读 · Markdown 阅读器";
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(1280, 880);
            MinimumSize = new Size(720, 520);
            AutoScaleMode = AutoScaleMode.None;
            BackColor = Color.FromArgb(244, 241, 233);
            DoubleBuffered = true;
            KeyPreview = true;

            try { Icon = new Icon(Path.Combine(_appDir, "app.ico")); }
            catch { }

            _webView = new WebView2();
            _webView.Dock = DockStyle.Fill;
            Controls.Add(_webView);
        }

        protected override async void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            ApplyInitialWindowSize();

            if (!Directory.Exists(_appDir))
            {
                MessageBox.Show(this,
                    "找不到阅读器界面文件夹：\n" + _appDir + "\n\n请确认 app 文件夹与 墨读.exe 放在同一目录。",
                    "墨读", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }

            try
            {
                string userData = GetWritableUserDataFolder();

                CoreWebView2Environment environment =
                    await CoreWebView2Environment.CreateAsync(null, userData, null);
                await _webView.EnsureCoreWebView2Async(environment);

                ConfigureWebView();
                NavigateInitial();
            }
            catch (Exception ex)
            {
                ShowStartupError(ex);
            }
        }

        [DllImport("user32.dll")]
        private static extern uint GetDpiForSystem();

        private void ApplyInitialWindowSize()
        {
            int dpi = 96;
            try { dpi = (int)GetDpiForSystem(); }
            catch { dpi = DeviceDpi; }
            if (dpi < 96) dpi = 96;

            float scale = dpi / 96f;
            int width = (int)(1280 * scale);
            int height = (int)(860 * scale);

            Rectangle area = Screen.FromControl(this).WorkingArea;
            width = Math.Min(width, Math.Max(760, area.Width - 48));
            height = Math.Min(height, Math.Max(520, area.Height - 48));

            int minWidth = Math.Min((int)(760 * scale), Math.Max(640, area.Width - 48));
            int minHeight = Math.Min((int)(520 * scale), Math.Max(420, area.Height - 48));
            MinimumSize = new Size(minWidth, minHeight);
            Size = new Size(width, height);
            Location = new Point(
                area.Left + Math.Max(0, (area.Width - width) / 2),
                area.Top + Math.Max(0, (area.Height - height) / 2));
        }

        private string GetWritableUserDataFolder()
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MoDu", "WebView2"),
                Path.Combine(_appDir, ".webview2"),
                Path.Combine(Path.GetTempPath(), "MoDu", "WebView2")
            };

            Exception last = null;
            foreach (string candidate in candidates)
            {
                try
                {
                    Directory.CreateDirectory(candidate);
                    return candidate;
                }
                catch (Exception ex)
                {
                    last = ex;
                }
            }
            throw new IOException("无法创建 WebView2 数据目录。", last);
        }

        private void ConfigureWebView()
        {
            CoreWebView2 core = _webView.CoreWebView2;

            core.Settings.AreDefaultContextMenusEnabled = true;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsZoomControlEnabled = true;
            try { core.Settings.AreBrowserAcceleratorKeysEnabled = false; }
            catch { }

            core.NewWindowRequested += OnNewWindowRequested;
            core.WebMessageReceived += OnWebMessageReceived;
            core.DocumentTitleChanged += OnDocumentTitleChanged;
            core.PermissionRequested += OnPermissionRequested;
        }

        private void NavigateInitial()
        {
            CoreWebView2 core = _webView.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(
                "modu.app", _appDir, CoreWebView2HostResourceAccessKind.Allow);

            string target = "https://modu.app/index.html";
            string fullPath = null;
            string name = null;
            string docUrl = null;

            if (!string.IsNullOrEmpty(_initialFile))
            {
                try
                {
                    fullPath = Path.GetFullPath(_initialFile);
                    if (File.Exists(fullPath))
                    {
                        string dir = Path.GetDirectoryName(fullPath);
                        name = Path.GetFileName(fullPath);
                        SetCurrentFile(fullPath);
                        string host = "doc" + (++_docHostCounter) + ".local";
                        core.SetVirtualHostNameToFolderMapping(
                            host, dir, CoreWebView2HostResourceAccessKind.Allow);
                        docUrl = "https://" + host + "/" + Uri.EscapeDataString(name);
                    }
                    else
                    {
                        MessageBox.Show(this,
                            "找不到这个文件：\n" + fullPath,
                            "墨读", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                }
                catch (Exception ex)
                {
                    MessageBox.Show(this,
                        "无法打开这个文件：\n" + ex.Message,
                        "墨读", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
            }

            if (docUrl != null)
            {
                target += "?open=" + Uri.EscapeDataString(docUrl)
                        + "&name=" + Uri.EscapeDataString(name)
                        + "&path=" + Uri.EscapeDataString(fullPath);
            }

            _webView.Source = new Uri(target);
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string message;
            try { message = e.TryGetWebMessageAsString(); }
            catch (ArgumentException) { return; }
            if (message == null) return;

            if (message.StartsWith("open-external:", StringComparison.Ordinal))
            {
                try
                {
                    string url = Encoding.UTF8.GetString(
                        Convert.FromBase64String(message.Substring("open-external:".Length)));
                    if (!OpenExternal(url))
                    {
                        PostError("无法用系统默认浏览器打开链接。请检查 Windows 默认浏览器设置。");
                    }
                }
                catch
                {
                    PostError("链接地址无效，无法打开。");
                }
                return;
            }
            if (message.StartsWith("save:", StringComparison.Ordinal))
            {
                SaveDocument(message.Substring("save:".Length), false, false);
                return;
            }
            if (message.StartsWith("save-force:", StringComparison.Ordinal))
            {
                SaveDocument(message.Substring("save-force:".Length), false, true);
                return;
            }
            if (message.StartsWith("save-as:", StringComparison.Ordinal))
            {
                string payload = message.Substring("save-as:".Length);
                BeginInvoke(new Action(delegate { SaveDocument(payload, true, false); }));
                return;
            }
            if (message.StartsWith("prepare-draft:", StringComparison.Ordinal))
            {
                string payload = message.Substring("prepare-draft:".Length);
                BeginInvoke(new Action(delegate { PrepareDraft(payload); }));
                return;
            }
            if (message == "refresh-baseline")
            {
                RefreshFileBaseline();
                return;
            }

            if (message == "pick")
            {
                // 不要在 WebMessageReceived 回调里直接弹模态框；
                // 先让回调返回，再在下一个消息循环里打开选择框。
                BeginInvoke(new Action(PickFile));
            }
            else if (message == "print")
            {
                BeginInvoke(new Action(delegate
                {
                    try { _webView.CoreWebView2.ShowPrintUI(); }
                    catch { }
                }));
            }
        }

        private void PickFile()
        {
            using (OpenFileDialog dialog = new OpenFileDialog())
            {
                dialog.Title = "打开 Markdown 文件";
                dialog.Filter = "Markdown 文件|*.md;*.markdown;*.mdown;*.mkd;*.txt|所有文件|*.*";
                dialog.CheckFileExists = true;
                dialog.Multiselect = false;

                if (dialog.ShowDialog(this) != DialogResult.OK) return;

                string selected = dialog.FileName;
                // 等对话框完全关闭后再回传消息，避免和 WebView2 的
                // postMessage 调用栈互相阻塞。
                BeginInvoke(new Action(delegate { OpenDocument(selected); }));
            }
        }

        private void OpenDocument(string filePath)
        {
            try
            {
                string fullPath = Path.GetFullPath(filePath);
                string dir = Path.GetDirectoryName(fullPath);
                string name = Path.GetFileName(fullPath);
                SetCurrentFile(fullPath);
                string host = "doc" + (++_docHostCounter) + ".local";

                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    host, dir, CoreWebView2HostResourceAccessKind.Allow);

                // 动态建立的虚拟主机映射，在当前页面里直接 fetch 会被跨域
                // 拦截；带参数重新加载页面，让映射在导航前生效。
                string url = "https://" + host + "/" + Uri.EscapeDataString(name);
                string target = "https://modu.app/index.html"
                              + "?open=" + Uri.EscapeDataString(url)
                              + "&name=" + Uri.EscapeDataString(name)
                              + "&path=" + Uri.EscapeDataString(fullPath);
                _webView.Source = new Uri(target);
            }
            catch (Exception ex)
            {
                PostError("无法打开这个文件：" + ex.Message);
            }
        }

        private void SaveDocument(string payload, bool saveAs, bool force)
        {
            try
            {
                string fileName = null;
                string text;

                if (saveAs)
                {
                    int separator = payload.IndexOf(':');
                    if (separator <= 0) throw new FormatException("保存数据格式不正确");
                    fileName = Encoding.UTF8.GetString(Convert.FromBase64String(payload.Substring(0, separator)));
                    text = Encoding.UTF8.GetString(Convert.FromBase64String(payload.Substring(separator + 1)));
                }
                else
                {
                    text = Encoding.UTF8.GetString(Convert.FromBase64String(payload));
                }

                string targetPath = _currentFilePath;
                bool reloadAfterSave = saveAs || string.IsNullOrEmpty(targetPath);
                if (reloadAfterSave)
                {
                    using (SaveFileDialog dialog = new SaveFileDialog())
                    {
                        dialog.Title = "保存 Markdown 文件";
                        dialog.Filter = "Markdown 文件|*.md;*.markdown;*.mdown;*.mkd;*.txt|所有文件|*.*";
                        dialog.FileName = string.IsNullOrEmpty(fileName) ? "未命名.md" : fileName;
                        dialog.DefaultExt = "md";
                        dialog.AddExtension = true;
                        dialog.OverwritePrompt = true;

                        if (dialog.ShowDialog(this) != DialogResult.OK)
                        {
                            PostSaveResult(false, true, null, null);
                            return;
                        }
                        targetPath = dialog.FileName;
                    }
                }

                targetPath = Path.GetFullPath(targetPath);
                if (Directory.Exists(targetPath)) throw new IOException("目标路径是一个文件夹");

                if (!reloadAfterSave && !force && HasExternalChange(targetPath))
                {
                    PostSaveConflict(File.Exists(targetPath) ? "modified" : "deleted");
                    return;
                }

                bool hasBom = false;
                bool useCrlf = false;
                if (File.Exists(targetPath))
                {
                    byte[] oldBytes = File.ReadAllBytes(targetPath);
                    hasBom = oldBytes.Length >= 3
                          && oldBytes[0] == 0xEF && oldBytes[1] == 0xBB && oldBytes[2] == 0xBF;
                    for (int i = 0; i + 1 < oldBytes.Length; i++)
                    {
                        if (oldBytes[i] == 0x0D && oldBytes[i + 1] == 0x0A)
                        {
                            useCrlf = true;
                            break;
                        }
                    }
                }

                if (useCrlf) text = text.Replace("\r\n", "\n").Replace("\n", "\r\n");
                byte[] data = new UTF8Encoding(hasBom).GetBytes(text);

                string directory = Path.GetDirectoryName(targetPath);
                string tempPath = Path.Combine(
                    directory,
                    "." + Path.GetFileName(targetPath) + "." + Guid.NewGuid().ToString("N") + ".tmp");
                string backupPath = null;

                try
                {
                    using (FileStream stream = new FileStream(
                        tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
                    {
                        stream.Write(data, 0, data.Length);
                        stream.Flush(true);
                    }

                    if (File.Exists(targetPath))
                    {
                        // 同目录原子替换；旧版本由 File.Replace 放进 .bak。
                        backupPath = targetPath + ".bak";
                        File.Replace(tempPath, targetPath, backupPath, true);
                    }
                    else
                    {
                        File.Move(tempPath, targetPath);
                    }
                }
                finally
                {
                    if (File.Exists(tempPath))
                    {
                        try { File.Delete(tempPath); } catch { }
                    }
                }

                SetCurrentFile(targetPath);
                if (reloadAfterSave)
                {
                    // 另存为可能换了目录，重新建立映射并加载，
                    // 这样新位置的相对图片和后续保存都指向正确文件。
                    OpenDocument(targetPath);
                }
                else
                {
                    PostSaveResult(true, false, targetPath, null, backupPath);
                }
            }
            catch (Exception ex)
            {
                PostSaveResult(false, false, null, "保存失败：" + ex.Message);
            }
        }

        private void PrepareDraft(string payload)
        {
            try
            {
                string path = Encoding.UTF8.GetString(Convert.FromBase64String(payload));
                string fullPath = Path.GetFullPath(path);
                string dir = Path.GetDirectoryName(fullPath);
                if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir))
                {
                    throw new DirectoryNotFoundException("原文件所在目录不存在");
                }

                string name = Path.GetFileName(fullPath);
                string host = "doc" + (++_docHostCounter) + ".local";
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    host, dir, CoreWebView2HostResourceAccessKind.Allow);
                SetCurrentFile(fullPath);

                string baseUrl = "https://" + host + "/";
                string url = baseUrl + Uri.EscapeDataString(name);
                string json = "{\"type\":\"draft-ready\",\"url\":" + JsonString(url)
                            + ",\"baseUrl\":" + JsonString(baseUrl)
                            + ",\"name\":" + JsonString(name)
                            + ",\"path\":" + JsonString(fullPath) + "}";
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch (Exception ex)
            {
                PostError("无法恢复草稿：" + ex.Message);
            }
        }

        private void SetCurrentFile(string path)
        {
            _currentFilePath = path;
            _hasFileBaseline = false;
            _baselineLength = 0;
            _baselineWriteTicks = 0;

            if (string.IsNullOrEmpty(path)) return;
            try
            {
                FileInfo info = new FileInfo(path);
                if (info.Exists)
                {
                    _hasFileBaseline = true;
                    _baselineLength = info.Length;
                    _baselineWriteTicks = info.LastWriteTimeUtc.Ticks;
                }
            }
            catch { }
        }

        private void RefreshFileBaseline()
        {
            SetCurrentFile(_currentFilePath);
        }

        private bool HasExternalChange(string path)
        {
            if (!_hasFileBaseline) return false;
            try
            {
                FileInfo info = new FileInfo(path);
                if (!info.Exists) return true;
                return info.Length != _baselineLength
                    || info.LastWriteTimeUtc.Ticks != _baselineWriteTicks;
            }
            catch
            {
                return true;
            }
        }

        private void PostSaveConflict(string reason)
        {
            try
            {
                string json = "{\"type\":\"save-conflict\",\"reason\":" + JsonString(reason) + "}";
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private void PostSaveResult(bool ok, bool canceled, string path, string message, string backupPath = null)
        {
            try
            {
                string name = string.IsNullOrEmpty(path) ? null : Path.GetFileName(path);
                string json = "{\"type\":\"save-result\",\"ok\":" + (ok ? "true" : "false")
                            + ",\"canceled\":" + (canceled ? "true" : "false")
                            + ",\"path\":" + JsonString(path)
                            + ",\"name\":" + JsonString(name)
                            + ",\"message\":" + JsonString(message)
                            + ",\"backup\":" + JsonString(backupPath) + "}";
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            if (!OpenExternal(e.Uri))
            {
                PostError("无法用系统默认浏览器打开链接：" + e.Uri);
            }
        }

        private void OnPermissionRequested(object sender, CoreWebView2PermissionRequestedEventArgs e)
        {
            e.State = CoreWebView2PermissionState.Deny;
        }

        private void OnDocumentTitleChanged(object sender, object e)
        {
            string title = _webView.CoreWebView2.DocumentTitle;
            if (!string.IsNullOrEmpty(title)) Text = title;
        }

        private static bool OpenExternal(string url)
        {
            if (string.IsNullOrEmpty(url)) return false;
            try
            {
                Uri uri = new Uri(url);
                if (uri.Scheme == Uri.UriSchemeHttp ||
                    uri.Scheme == Uri.UriSchemeHttps ||
                    uri.Scheme == Uri.UriSchemeMailto)
                {
                    string target = uri.AbsoluteUri;
                    try
                    {
                        System.Diagnostics.Process.Start(
                            new System.Diagnostics.ProcessStartInfo(target) { UseShellExecute = true });
                        return true;
                    }
                    catch
                    {
                        // 某些默认浏览器/Shell 关联会让 Process.Start 抛错，
                        // 用 Windows 自带的 URL 处理器再试一次。
                        string safe = target.Replace("\"", "%22");
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(
                            "rundll32.exe",
                            "url.dll,FileProtocolHandler \"" + safe + "\"")
                        {
                            UseShellExecute = false,
                            CreateNoWindow = true,
                            WindowStyle = System.Diagnostics.ProcessWindowStyle.Hidden
                        });
                        return true;
                    }
                }
            }
            catch { }
            return false;
        }

        private void PostError(string message)
        {
            try
            {
                string json = "{\"type\":\"error\",\"message\":" + JsonString(message) + "}";
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private static string JsonString(string value)
        {
            if (value == null) return "null";
            StringBuilder sb = new StringBuilder(value.Length + 8);
            sb.Append('"');
            foreach (char c in value)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20)
                            sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else
                            sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.F11)
            {
                ToggleFullScreen();
                return true;
            }
            if (keyData == Keys.Escape && _fullScreen)
            {
                ToggleFullScreen();
                return true;
            }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        private void ToggleFullScreen()
        {
            if (!_fullScreen)
            {
                _oldBorder = FormBorderStyle;
                _oldState = WindowState;
                _oldBounds = Bounds;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
                _fullScreen = true;
            }
            else
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = _oldBorder;
                Bounds = _oldBounds;
                WindowState = _oldState;
                _fullScreen = false;
            }
        }

        private void ShowStartupError(Exception ex)
        {
            string message =
                "阅读器窗口初始化失败。\n\n" +
                "这通常是因为系统缺少 Microsoft Edge WebView2 运行时。\n" +
                "Windows 11 和较新的 Windows 10 一般已自带；如果没有，可从微软官网下载安装：\n" +
                "https://developer.microsoft.com/microsoft-edge/webview2/\n\n" +
                "错误信息：\n" + ex.Message;

            DialogResult result = MessageBox.Show(this, message, "墨读",
                MessageBoxButtons.OKCancel, MessageBoxIcon.Error);

            if (result == DialogResult.OK)
            {
                try
                {
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(
                        Path.Combine(_appDir, "index.html")) { UseShellExecute = true });
                }
                catch { }
            }
            Close();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && _webView != null)
            {
                _webView.Dispose();
                _webView = null;
            }
            base.Dispose(disposing);
        }
    }
}
