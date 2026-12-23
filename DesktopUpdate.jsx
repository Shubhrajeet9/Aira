// Updates to ARIA for Windows itself (desktop/update.cjs). The site inside it
// updates like any page: see update.js.
import { useEffect, useState } from "react";
import { Download } from "lucide-react";

const updates = window.ariaDesktop?.updates;
const working = (state) => ["checking", "downloading", "installing"].includes(state.status);

/** The Windows program's version and update, or null in a browser. */
export function useDesktopUpdate() {
  const [state, setState] = useState(null);
  useEffect(() => { updates?.watch(setState); }, []);
  return state;
}

export function UpdateRow({ state }) {
  const { version, next, status, part } = state;
  const say = {
    idle: "Check for updates", checking: "Checking…", none: "Up to date", unknown: "Couldn't check. Try again",
    ready: `Update to ${next}`, downloading: `Downloading ${Math.round(part * 100)}%`, installing: "Restarting…", failed: "Update failed. Try again",
  }[status];
  return (
    <button disabled={working(state)} onClick={() => (next ? updates.start() : updates.check())}>
      <Download />ARIA for Windows {version}<small>{say}</small>
    </button>
  );
}

export function UpdatePill({ state }) {
  const [later, setLater] = useState(null);
  const { next, status, part } = state;
  if (!next || later === next || status === "checking") return null;
  return (
    <div className="update-pill" role="status">
      {status === "downloading" ? `Updating ARIA… ${Math.round(part * 100)}%` : status === "installing" ? "Restarting ARIA…"
        : status === "failed" ? "ARIA couldn't update" : `ARIA ${next} for Windows is ready`}
      {!working(state) && <span>
        <button className="later" onClick={() => setLater(next)}>Later</button>
        <button onClick={() => updates.start()}>{status === "failed" ? "Try again" : "Update"}</button>
      </span>}
    </div>
  );
}
