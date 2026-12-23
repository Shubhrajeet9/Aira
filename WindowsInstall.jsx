// "Install ARIA" on Windows: the program from desktop/, whose Walkman stays on
// the desktop. .github/workflows/windows.yml builds the download.
import { Download } from "lucide-react";

const download = "https://github.com/Shubhrajeet9/Aira/releases/latest/download/ARIA-Windows.zip";

export default function WindowsInstall({ browser }) {
  return (
    <div className="windows-install sheet-scroll">
      <p>Close ARIA and its Walkman stays on your desktop, still playing.</p>
      <a className="primary" href={download}><Download />Download for Windows</a>
      <small>160 MB, for Windows 10 and 11</small>
      <ol>
        <li>Open <b>ARIA-Windows.zip</b> in your downloads and choose <b>Extract all</b>.</li>
        <li>In the new folder, open <b>ARIA Setup</b>.</li>
        <li>Windows warns that the publisher is unknown, because ARIA isn't signed. Choose <b>Run</b>, then <b>Install</b>.</li>
      </ol>
      <p>It keeps its own likes and playlists, and has no voice search.</p>
      {browser && <button onClick={browser}>Install the browser version instead</button>}
    </div>
  );
}
