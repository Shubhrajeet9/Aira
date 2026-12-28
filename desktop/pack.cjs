// Makes dist/ARIA, whose "ARIA Setup" installs ARIA (setup.cjs), and from it
// ARIA-Windows.zip, which ARIA's own updates use (update.cjs), and
// ARIA-Setup.exe, the same in one file (setup.cs), which the website offers.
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
const exe = path.join(out, "ARIA Setup.exe");
fs.renameSync(path.join(out, "electron.exe"), exe);
fs.rmSync(path.join(out, "resources", "default_app.asar"), { force: true });
const app = path.join(out, "resources", "app");
fs.mkdirSync(app, { recursive: true });
for (const file of ["main.cjs", "preload.cjs", "voice.cjs", "google.cjs", "offline.html", "icon.ico", "setup.cjs", "setup-preload.cjs", "setup.html", "update.cjs"]) fs.copyFileSync(here(file), path.join(app, file));
const { name, productName, version, main } = require("./package.json");
fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name, productName, version, main }));

brand(exe).then(() => {
  const zip = here("dist", "ARIA-Windows.zip");
  fs.rmSync(zip, { force: true });
  execFileSync(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", zip, "-C", out, ...fs.readdirSync(out)]);
  // The C# compiler that comes with Windows.
  const single = here("dist", "ARIA-Setup.exe");
  execFileSync(path.join(process.env.SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"), ["/nologo", "/target:winexe", "/platform:x64", "/optimize",
    "/win32icon:" + here("icon.ico"), `/resource:${zip},ARIA-Windows.zip`, "/r:System.IO.Compression.dll", "/r:System.IO.Compression.FileSystem.dll", "/out:" + single, here("setup.cs")], { stdio: "inherit" });
  console.log(`Ready: ${single} (${Math.round(fs.statSync(single).size / 1e6)} MB)`);
});
