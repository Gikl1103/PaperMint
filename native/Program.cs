using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PaperMint;

static class Program
{
    internal static bool Check { get; private set; }
    internal static string Root => Check
        ? Path.Combine(AppContext.BaseDirectory, "_mint_verify")
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PaperMint");

    [STAThread]
    static void Main(string[] args)
    {
        Check = args.Length == 1 && args[0] == "--self-test";
        ApplicationConfiguration.Initialize();
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => Failure(e.Exception);
        try
        {
            Directory.CreateDirectory(Root);
            using var window = new MintWindow();
            Application.Run(window);
        }
        catch (Exception ex) { Failure(ex); }
    }

    internal static void Failure(Exception ex)
    {
        if (Check)
        {
            File.WriteAllText(Path.Combine(Root, "failure.txt"), ex.ToString());
            Environment.Exit(1);
        }
        var message = ex is WebView2RuntimeNotFoundException
            ? "需要 Microsoft Edge WebView2 运行时。也可以直接用 Edge 或 Chrome 打开独立版 PaperMint.html。"
            : ex.Message;
        MessageBox.Show(message, "PaperMint · 薄荷打印助手", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
}

sealed class MintWindow : Form
{
    const string Home = "https://app.papermint.invalid/";
    readonly WebView2 view = new() { Dock = DockStyle.Fill };
    readonly HashSet<CoreWebView2DownloadOperation> pending = new();
    readonly TaskCompletionSource<string> saved = new(TaskCreationOptions.RunContinuationsAsynchronously);
    bool running;

    public MintWindow()
    {
        Text = "PaperMint   ·   薄荷打印助手";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath);
        BackColor = Color.FromArgb(244,248,245);
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1380,940);
        MinimumSize = new Size(840,620);
        WindowState = FormWindowState.Maximized;
        if (Program.Check)
        {
            StartPosition = FormStartPosition.Manual;
            WindowState = FormWindowState.Normal;
            ShowInTaskbar = false;
            Location = new Point(-9500,0);
            ClientSize = new Size(1370,940);
        }
        Controls.Add(view);
        Shown += async (_,_) =>
        {
            try { await Start(); }
            catch (Exception ex) { Program.Failure(ex); Close(); }
        };
        FormClosing += (_, e) =>
        {
            if (pending.Count > 0 || running)
            {
                e.Cancel = true;
                if (!Program.Check) MessageBox.Show(this, "文件仍在处理中，请稍候再退出。", "PaperMint");
            }
        };
    }

    static byte[] Asset(string file)
    {
        using var source = Assembly.GetExecutingAssembly().GetManifestResourceStream(file)
            ?? throw new InvalidDataException("资源未打包 " + file);
        using var target = new MemoryStream();
        source.CopyTo(target);
        return target.ToArray();
    }

    async Task Start()
    {
        var loader = Asset("loader.bin");
        string dir = Path.Combine(Program.Root, "runtime-1.0.3179.45");
        Directory.CreateDirectory(dir);
        string path = Path.Combine(dir, "WebView2Loader.dll");
        if (!File.Exists(path) || !File.ReadAllBytes(path).SequenceEqual(loader))
        {
            string temp = Path.Combine(dir, Guid.NewGuid().ToString("N") + ".tmp");
            File.WriteAllBytes(temp, loader);
            File.Move(temp, path, true);
        }
        CoreWebView2Environment.SetLoaderDllFolderPath(dir);
        var options = new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-sync");
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Root, "WebCache"), options);
        if (IsDisposed) return;
        await view.EnsureCoreWebView2Async(env);
        var core = view.CoreWebView2;
        view.AllowExternalDrop = true;
        var prefs = core.Settings;
        prefs.AreDevToolsEnabled = false;
        prefs.AreDefaultContextMenusEnabled = false;
        prefs.IsStatusBarEnabled = false;
        prefs.AreHostObjectsAllowed = false;
        prefs.IsPasswordAutosaveEnabled = false;
        prefs.IsGeneralAutofillEnabled = false;
        prefs.AreBrowserAcceleratorKeysEnabled = false;
        prefs.IsWebMessageEnabled = false;
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        var content = Asset("paper.html");
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) =>
        {
            string uri = e.Request.Uri;
            if (uri == Home && e.Request.Method == "GET")
                e.Response = env.CreateWebResourceResponse(new MemoryStream(content, false), 200, "OK",
                    "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer");
            else if (uri.StartsWith("http:", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("https:", StringComparison.OrdinalIgnoreCase))
                e.Response = env.CreateWebResourceResponse(new MemoryStream(), 204, "No Content", "Cache-Control: no-store");
        };
        bool started = false;
        var online = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        core.NavigationStarting += (_, e) => { if (e.Uri != Home || started) e.Cancel = true; else started = true; };
        core.NavigationCompleted += (_, e) =>
        {
            if (e.IsSuccess) online.TrySetResult();
            else online.TrySetException(new IOException("启动失败 " + e.WebErrorStatus));
        };
        core.DownloadStarting += SaveGenerated;
        core.Navigate(Home);
        await online.Task.WaitAsync(TimeSpan.FromSeconds(45));
        if (Program.Check) await Verify(core);
    }

    void SaveGenerated(object _, CoreWebView2DownloadStartingEventArgs e)
    {
        var item = e.DownloadOperation;
        string name = Path.GetFileName(e.ResultFilePath);
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (!item.Uri.StartsWith("blob:" + Home, StringComparison.Ordinal)
            || ext is not (".pdf" or ".zip" or ".txt" or ".csv" or ".json" or ".html"))
        {
            e.Cancel = true;
            return;
        }
        e.Handled = true;
        pending.Add(item);
        item.StateChanged += (_, _) =>
        {
            if (item.State == CoreWebView2DownloadState.InProgress) return;
            pending.Remove(item);
            if (item.State == CoreWebView2DownloadState.Completed) saved.TrySetResult(item.ResultFilePath);
            if (item.State == CoreWebView2DownloadState.Interrupted && item.InterruptReason != CoreWebView2DownloadInterruptReason.UserCanceled)
            {
                if (Program.Check) Program.Failure(new IOException("保存中断 " + item.InterruptReason));
                else BeginInvoke(new Action(() => MessageBox.Show(this, "文件未写完，请检查存储空间后重试。", "PaperMint")));
            }
        };
        if (Program.Check)
        {
            e.ResultFilePath = Path.Combine(Program.Root, "proof-" + Guid.NewGuid().ToString("N") + ext);
            return;
        }
        var hold = e.GetDeferral();
        BeginInvoke(new Action(() =>
        {
            try
            {
                using var dialog = new SaveFileDialog
                {
                    Title = "另存为新文件 · PaperMint",
                    FileName = name,
                    DefaultExt = ext.TrimStart('.'),
                    Filter = $"输出文件 (*{ext})|*{ext}",
                    AddExtension = true,
                    OverwritePrompt = true
                };
                while (true)
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK)
                    {
                        e.Cancel = true;
                        pending.Remove(item);
                        break;
                    }
                    if (!Path.GetExtension(dialog.FileName).Equals(ext, StringComparison.OrdinalIgnoreCase))
                    {
                        MessageBox.Show(this, "请保留原有扩展名 " + ext, "PaperMint");
                        continue;
                    }
                    if (File.Exists(dialog.FileName))
                    {
                        MessageBox.Show(this, "为保护原稿，请使用尚未占用的新文件名。", "PaperMint");
                        continue;
                    }
                    e.ResultFilePath = dialog.FileName;
                    break;
                }
            }
            catch (Exception ex) { e.Cancel = true; pending.Remove(item); Program.Failure(ex); }
            finally { hold.Complete(); }
        }));
    }

    async Task Verify(CoreWebView2 core)
    {
        running = true;
        await core.ExecuteScriptAsync("""
        window.selftest='working';
        (async()=>{
          await applyExample('studio');
          if(Studio.pages.length!==3)throw Error('sample');
          Studio.mode='book';
          const p=await makeProof();
          if(p.doc.numPages!==2)throw Error('imposition');
          const a=await p.doc.getPage(1),c=await paintPDF(a,.9);
          if(!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(k=>k<150))throw Error('blank');
          await applyExample('batch');
          const jobs=await buildJobs();
          if(jobs.filter(([name])=>name.endsWith('.pdf')).length!==2)throw Error('jobs');
          if(document.querySelectorAll('[data-tab]').length!==3)throw Error('tabs');
          downloadStudio(p);
          window.selftest='ok'
        })().catch(e=>window.selftest='error '+e.message);
        """);
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(70));
        while (true)
        {
            await Task.Delay(150, limit.Token);
            var value = JsonSerializer.Deserialize<string>(await core.ExecuteScriptAsync("window.selftest"));
            if (value == "ok") break;
            if (value != "working") throw new InvalidDataException(value ?? "No test result");
        }
        string file = await saved.Task.WaitAsync(TimeSpan.FromSeconds(20));
        var pdf = File.ReadAllBytes(file);
        if (pdf.Length < 1200 || !pdf.AsSpan().StartsWith("%PDF-"u8)) throw new InvalidDataException("Not a PDF.");
        File.WriteAllText(Path.Combine(Program.Root, "passed.json"),
            JsonSerializer.Serialize(new { ok = true, jobs = 2, booklet = 2, download = true }));
        running = false;
        Close();
    }
}
