// ARIA-Setup.exe: one file that holds the program (ARIA-Windows.zip). It unpacks
// it to a temporary folder, opens its setup window (setup.cjs), and tidies up.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("ARIA Setup")]
[assembly: AssemblyProduct("ARIA")]
[assembly: AssemblyCompany("Shubhrajeet9")]

static class Setup {
  [STAThread]
  static void Main() {
    Application.EnableVisualStyles();
    var folder = Path.Combine(Path.GetTempPath(), "ARIA-Setup-" + Guid.NewGuid().ToString("N"));
    var bar = new ProgressBar { Dock = DockStyle.Bottom, Height = 8, Maximum = 100 };
    var text = new Label { Text = "Opening ARIA Setup\u2026", Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter };
    var window = new Form { Text = "ARIA Setup", ClientSize = new Size(360, 110), StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
      ControlBox = false, BackColor = Color.FromArgb(11, 10, 13), ForeColor = Color.White, Font = new Font("Segoe UI", 11), Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) };
    window.Controls.Add(text);
    window.Controls.Add(bar);
    Exception problem = null;
    window.Shown += delegate {
      new Thread(() => {
        try { Unpack(folder, part => window.BeginInvoke((Action)(() => bar.Value = part))); }
        catch (Exception error) { problem = error; }
        window.BeginInvoke((Action)window.Close);
      }).Start();
    };
    Application.Run(window);
    try {
      if (problem != null) throw problem;
      using (var setup = Process.Start(new ProcessStartInfo(Path.Combine(folder, "ARIA Setup.exe")) { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() })) setup.WaitForExit();
    } catch (Exception error) {
      MessageBox.Show("ARIA Setup couldn't open.\n\n" + error.Message, "ARIA Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
    for (var i = 0; i < 10 && Directory.Exists(folder); i++) {
      try { Directory.Delete(folder, true); } catch { Thread.Sleep(500); } // its helpers are still closing
    }
  }

  static void Unpack(string folder, Action<int> progress) {
    using (var zip = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("ARIA-Windows.zip"))) {
      long total = 0, done = 0;
      foreach (var entry in zip.Entries) total += entry.Length;
      foreach (var entry in zip.Entries) {
        var to = Path.Combine(folder, entry.FullName.Replace('/', '\\'));
        if (entry.FullName.EndsWith("/")) { Directory.CreateDirectory(to); continue; }
        Directory.CreateDirectory(Path.GetDirectoryName(to));
        entry.ExtractToFile(to);
        progress((int)((done += entry.Length) * 100 / total));
      }
    }
  }
}
