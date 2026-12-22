// A window left open keeps running the version it started with. Look for a newer
// one whenever ARIA comes back into view, and every 15 minutes.
import { useEffect, useState } from "react";

const bundle = /\/assets\/index-[\w-]+\.js/;
const running = document.querySelector('script[type="module"][src*="/assets/index-"]')?.src.match(bundle)?.[0];

/** True once a newer version is available. `idle()` says a reload would interrupt nothing. */
export function useUpdate(idle) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!running) return; // development server
    let last = 0;
    async function check() {
      if (document.hidden || Date.now() - last < 30000) return;
      last = Date.now();
      try {
        const response = await fetch("/", { cache: "no-store" });
        const latest = response.ok && (await response.text()).match(bundle)?.[0];
        if (!latest || latest === running) return;
        if (idle()) location.reload();
        else setReady(true);
      } catch {
        // Offline: look again next time.
      }
    }
    const timer = setInterval(check, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return ready;
}
