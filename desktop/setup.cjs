// Installs and uninstalls ARIA for this Windows user. ARIA.exe does it itself:
// opened from anywhere but its installed place, it shows the setup window.
const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const { execFileSync, spawn } = require("child_process");
const fs = require("original-fs"), os = require("os"), path = require("path");
const { version } = require("./package.json");

const root = process.env.ARIA_SETUP_ROOT; // tests keep out of the real places
const usual = () => root ? { dir: path.join(root, "ARIA"), links: [path.join(root, "ARIA.lnk")], key: "HKCU\\Software\\ARIA-setup-check" } : ({
  dir: path.join(process.env.LOCALAPPDATA, "Programs", "ARIA"),
  links: [path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", "ARIA.lnk"), path.join(app.getPath("desktop"), "ARIA.lnk")],
  key: "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ARIA",
});
const running = path.dirname(process.execPath);
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const installed = () => same(running, usual().dir);

async function install(progress = () => {}, { dir, links, key } = usual(), from = running, tries = 1) {
  const fresh = dir + ".new", old = dir + ".old", exe = path.join(dir, "ARIA.exe");
  for (const left of [fresh, old]) fs.rmSync(left, { recursive: true, force: true });
  const files = fs.readdirSync(from, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.join(f.parentPath, f.name)).map((file) => ({ file, size: fs.statSync(file).size }));
  const total = files.reduce((sum, f) => sum + f.size, 0);
  let done = 0;
  for (const { file, size } of files) {
    const to = path.join(fresh, path.relative(from, file).replace(/^ARIA Setup\.exe$/, "ARIA.exe"));
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.copyFile(file, to);
    progress((done += size) / total);
  }
  // Swap the whole folder, so a failed update leaves the ARIA you had.
  while (fs.existsSync(dir)) {
    try { fs.renameSync(dir, old); }
    catch {
      if (--tries > 0) { await new Promise((next) => setTimeout(next, 500)); continue; } // an update: ARIA is still closing
      fs.rmSync(fresh, { recursive: true, force: true });
      throw new Error("ARIA is open. Close it and its Walkman, then try again.");
    }
  }
  fs.renameSync(fresh, dir);
  fs.rmSync(old, { recursive: true, force: true });

  for (const link of links) {
    fs.mkdirSync(path.dirname(link), { recursive: true });
    shell.writeShortcutLink(link, { target: exe, cwd: dir, icon: exe, iconIndex: 0, description: "ARIA music player", appUserModelId: "com.aria.desktop" });
  }
  // Windows' list of installed apps.
  const add = (name, type, value) => execFileSync("reg", ["add", key, "/v", name, "/t", type, "/d", String(value), "/f"], { windowsHide: true, stdio: "ignore" });
  add("DisplayName", "REG_SZ", "ARIA");
  add("DisplayIcon", "REG_SZ", exe);
  add("DisplayVersion", "REG_SZ", version);
  add("Publisher", "REG_SZ", "Shubhrajeet9");
  add("InstallLocation", "REG_SZ", dir);
  add("UninstallString", "REG_SZ", `"${exe}" --uninstall`);
  add("EstimatedSize", "REG_DWORD", Math.round(total / 1024));
  add("NoModify", "REG_DWORD", 1);
  add("NoRepair", "REG_DWORD", 1);
  return exe;
}

// A running program can't delete its own folder, so that waits until it ends.
function remove({ dir, links, key } = usual(), data = null, pid = process.pid) {
  for (const link of links) fs.rmSync(link, { force: true });
  try { execFileSync("reg", ["delete", key, "/f"], { windowsHide: true, stdio: "ignore" }); } catch {}
  // Started by a first PowerShell, because Windows ends ARIA's own helpers with it.
  const wait = "Wait-Process -Id $env:ARIA_PID -Timeout 30 -ErrorAction SilentlyContinue;"
    + "foreach($f in $env:ARIA_REMOVE.Split([char]124)){foreach($i in 1..15){if(!(Test-Path -LiteralPath $f)){break};"
    + "Remove-Item -LiteralPath $f -Recurse -Force -ErrorAction SilentlyContinue;Start-Sleep -Milliseconds 700}}";
  execFileSync("powershell", ["-NoProfile", "-Command", `Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','${wait}'`],
    { windowsHide: true, stdio: "ignore", cwd: os.tmpdir(), env: { ...process.env, ARIA_PID: String(pid), ARIA_REMOVE: [dir, data].filter(Boolean).join("|") } });
}

async function askUninstall() {
  if (!installed()) return false;
  const { response, checkboxChecked } = await dialog.showMessageBox({
    type: "question", title: "Uninstall ARIA", message: "Uninstall ARIA from this computer?",
    detail: "Your likes, playlists and settings are kept for next time, unless you tick the box.",
    checkboxLabel: "Also delete my likes, playlists and settings", buttons: ["Uninstall", "Cancel"], defaultId: 0, cancelId: 1, noLink: true,
  });
  if (response !== 0) return false;
  remove(usual(), checkboxChecked ? app.getPath("userData") : null);
  return true;
}

function openSetup(updating) {
  const win = new BrowserWindow({ width: 460, height: 480, useContentSize: true, resizable: false, maximizable: false, fullscreenable: false,
    title: "ARIA Setup", icon: path.join(__dirname, "icon.ico"), backgroundColor: "#0b0a0d", autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "setup-preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.loadFile(path.join(__dirname, "setup.html"), { search: updating ? "update" : "" });
  let busy = false, exe;
  win.on("close", (event) => busy && event.preventDefault()); // finish copying first
  ipcMain.handle("setup:install", async () => {
    if (busy) return {};
    busy = true;
    try {
      exe = await install((part) => { win.setProgressBar(part); win.webContents.send("setup:progress", part); }, usual(), running, updating ? 40 : 1);
      return { ok: true };
    } catch (error) { return { error: error.message }; }
    finally { busy = false; win.setProgressBar(-1); }
  });
  ipcMain.on("setup:open", () => {
    if (!exe) return;
    spawn(exe, [], { detached: true, stdio: "ignore", cwd: path.dirname(exe) }).unref();
    app.quit();
  });
  return win;
}

module.exports = { askUninstall, install, installed, openSetup, remove };
