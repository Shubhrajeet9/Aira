import { get, set } from "idb-keyval";
const old = "http://127.0.0.1:5187",
  current = "http://localhost:5187";
const keys =
  "playing queue history likes lists analog walkmanFinish volume taste dial catalog autoplay position".split(
    " ",
  );
export function boot(render) {
  const el = document.getElementById("root");
  function screen(title, text) {
    el.innerHTML =
      '<div style="max-width:460px;margin:18vh auto;padding:36px;color:white;font:16px/1.6 system-ui;background:linear-gradient(135deg,#49091c,#161619);border-radius:22px"><strong>ARIA</strong><h1></h1><p></p><div id="choices"></div></div>';
    el.querySelector("h1").textContent = title;
    el.querySelector("p").textContent = text;
  }
  function button(label, action) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = action;
    b.style.cssText =
      "background:#e32241;padding:12px 18px;border-radius:30px;margin:5px;color:white";
    el.querySelector("#choices").append(b);
  }
  if (location.origin === old) {
    if (!localStorage.getItem("lists")) return location.replace(current);
    screen(
      "New playback address",
      "Copy your saved playlists, preferences and imported files to localhost on this device. The original library stays here.",
    );
    let target;
    button("Copy library and open", () => {
      target = window.open(current + "/#copy", "_blank");
    });
    button("Open without copying", () => location.assign(current));
    window.addEventListener("message", async (e) => {
      if (e.source !== target || e.origin !== current || e.data !== "ready")
        return;
      try {
        const songs = (await get("songs")) || [];
        target.postMessage(
          {
            songs,
            settings: Object.fromEntries(
              keys.map((k) => [k, localStorage.getItem(k)]),
            ),
          },
          current,
        );
      } catch {
        screen("Copy failed", "Your original files are unchanged.");
      }
    });
    return;
  }
  if (
    location.origin === current &&
    location.hash === "#copy" &&
    window.opener
  ) {
    screen("Copy library", "Waiting for the original ARIA tab…");
    window.addEventListener("message", async (e) => {
      if (e.source !== window.opener || e.origin !== old) return;
      const { songs, settings } = e.data;
      try {
        const existing = (await get("songs")) || [];
        if (existing.length || localStorage.getItem("lists")) {
          screen(
            "Library already present",
            "Your current library was left unchanged. You can merge playlists, likes and imported songs here.",
          );
          button("Merge libraries", async () => {
            try {
              const merged = new Map(
                [...songs, ...existing].map((a) => [a.id, a]),
              );
              await set("songs", [...merged.values()]);
              for (const k of ["catalog", "lists", "taste"]) {
                const a = JSON.parse(settings[k] || "{}"),
                  b = JSON.parse(localStorage.getItem(k) || "{}");
                if (k === "lists")
                  for (const name of Object.keys(a))
                    if (Array.isArray(b[name]))
                      b[name] = [...new Set([...b[name], ...a[name]])];
                localStorage.setItem(k, JSON.stringify({ ...a, ...b }));
              }
              for (const k of ["likes", "history"])
                localStorage.setItem(
                  k,
                  JSON.stringify([
                    ...new Set([
                      ...JSON.parse(localStorage.getItem(k) || "[]"),
                      ...JSON.parse(settings[k] || "[]"),
                    ]),
                  ]),
                );
              location.replace(current + "/");
            } catch {
              screen(
                "Merge incomplete",
                "The originals are still available at the old address.",
              );
            }
          });
          button("Keep current library", () => location.replace(current + "/"));
          return;
        }
        await set("songs", songs);
        for (const k of keys)
          if (settings[k] != null) localStorage.setItem(k, settings[k]);
        location.replace(current + "/");
      } catch {
        screen(
          "Copy incomplete",
          "Check browser storage. The originals are unchanged.",
        );
      }
    });
    window.opener.postMessage("ready", old);
    return;
  }
  render();
}
