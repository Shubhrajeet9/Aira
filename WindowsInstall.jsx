// The top of Settings in a browser on Windows: the program from desktop/, whose
// Walkman stays on the desktop. .github/workflows/windows.yml builds the download.
import { Download } from "lucide-react";

const download = "https://github.com/Shubhrajeet9/Aira/releases/latest/download/ARIA-Setup.exe";

export default function WindowsInstall({ browser }) {
  return (
    <section className="aria-settings windows-install" aria-label="ARIA for Windows">
      <div>
        <strong>ARIA for Windows</strong>
        <a className="primary" href={download}><Download />Download</a>
      </div>
      <p>Close ARIA and its Walkman stays on your desktop, still playing. It keeps its own likes and playlists, and has no voice search.</p>
      <p>Open <b>ARIA-Setup.exe</b> (160 MB) when it's downloaded. ARIA isn't signed, so Windows may warn that the publisher is unknown.</p>
      {browser && <button onClick={browser}>Install the browser version instead</button>}
    </section>
  );
}
