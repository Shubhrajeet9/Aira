// Reloads an open ARIA window after a rebuild, so it never keeps running old
// code that points at replaced files. Never interrupts music: while something
// is playing, the reload waits until playback pauses.

const BUILD = /src="(\/assets\/index-[^"]+\.js)"/;

export function watchForUpdates(isBusy, everyMs = 60000) {
  const mine = document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute("src");
  if (!mine) return () => {}; // Vite dev server: hot reload handles updates
  let checkedAt = 0;
  let updated = false;

  async function check() {
    if (!updated && Date.now() - checkedAt >= everyMs) {
      checkedAt = Date.now();
      try {
        const page = await fetch("/", { cache: "no-store" });
        const latest = BUILD.exec(await page.text())?.[1];
        updated = !!latest && latest !== mine;
      } catch {
        return; // server restarting or offline: try again later
      }
    }
    if (updated && !isBusy()) location.reload();
  }

  const timer = setInterval(check, Math.min(everyMs, 15000));
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}
