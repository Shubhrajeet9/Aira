// An installed ARIA opens even when its server is off. Show how to start it
// instead of the browser's error page. Nothing is cached, so ARIA itself is
// always the current version.
const local = ["localhost", "127.0.0.1"].includes(self.location.hostname);
const title = local ? "ARIA isn't running" : "You're offline";
const help = local
  ? "Open the <b>ARIA</b> shortcut on your desktop or in the Start menu. This window will continue by itself."
  : "ARIA needs the internet to play music. It will continue by itself when you're back online.";
const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="margin:0;background:#101012;color:#fff;font:16px/1.6 system-ui">
<main style="max-width:420px;margin:20vh auto;padding:36px;background:linear-gradient(135deg,#49091c,#161619);border-radius:22px">
<strong style="color:#ff5265">ARIA</strong><h1 style="margin:.3em 0">${title}</h1>
<p>${help}</p>
<p role="status" style="opacity:.7">Waiting for ARIA…</p></main>
<script>setInterval(()=>fetch("/api/health",{cache:"no-store"}).then(r=>r.ok&&location.reload()).catch(()=>{}),2000)</script>
</body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => new Response(page, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })),
  );
});
