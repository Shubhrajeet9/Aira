// Makes dist/ARIA and a shortcut, "Install ARIA", that opens its setup window.
// ARIA.exe installs itself (setup.cjs): Windows' Smart App Control blocked a
// separate unsigned installer.
const { execFileSync } = require("child_process"), fs = require("fs"), path = require("path");
const here = (...p) => path.join(__dirname, ...p), out = here("dist", "ARIA");

// Gives the program ARIA's icon and name in place of Electron's.
async function brand(exe) {
  const { NtExecutable, NtExecutableResource, Resource, Data } = await import("resedit");
  const file = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = NtExecutableResource.from(file);
  const icons = Data.IconFile.from(fs.readFileSync(here("icon.ico"))).icons.map((icon) => icon.data);
  for (const { id, lang } of Resource.IconGroupEntry.fromEntries(res.entries))
    Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, icons);
  const [info] = Resource.VersionInfo.fromEntries(res.entries);
  info.setStringValues(info.getAllLanguagesForStringValues()[0], { FileDescription: "ARIA", ProductName: "ARIA" });
  info.outputToResourceEntries(res.entries);
  res.outputResource(file);
  fs.writeFileSync(exe, Buffer.from(file.generate()));
}

execFileSync(process.execPath, [here("node_modules", "electron", "install.js")], { stdio: "inherit" }); // checks the published checksum
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(here("node_modules", "electron", "dist"), out, { recursive: true });
fs.renameSync(path.join(out, "electron.exe"), path.join(out, "ARIA.exe"));
fs.rmSync(path.join(out, "resources", "default_app.asar"), { force: true });
const app = path.join(out, "resources", "app");
fs.mkdirSync(app, { recursive: true });
for (const file of ["main.cjs", "preload.cjs", "offline.html", "icon.ico", "setup.cjs", "setup-preload.cjs", "setup.html"]) fs.copyFileSync(here(file), path.join(app, file));
const { name, productName, version, main } = require("./package.json");
fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name, productName, version, main }));

const quote = (s) => "'" + s.replace(/'/g, "''") + "'", link = here("dist", "Install ARIA.lnk");
execFileSync("powershell", ["-NoProfile", "-Command",
  `$s=(New-Object -ComObject WScript.Shell).CreateShortcut(${quote(link)});$s.TargetPath=${quote(path.join(out, "ARIA.exe"))};$s.WorkingDirectory=${quote(out)};$s.IconLocation=${quote(path.join(app, "icon.ico"))};$s.Description='Install ARIA';$s.Save()`]);
brand(path.join(out, "ARIA.exe")).then(() => console.log("Ready: " + link));
