// "Install ARIA": the browser's own install dialog, as on YouTube.
// Chrome and Edge announce that the app can be installed once, often before
// React has mounted, so the event is kept here for the button.
import { useEffect, useState } from "react";

let offer = null;
const listeners = new Set();
const tell = (event) => {
  offer = event;
  listeners.forEach((fn) => fn(offer));
};
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault(); // shown from ARIA's button; the address bar icon stays
  tell(event);
});
window.addEventListener("appinstalled", () => tell(null));

/** True in the installed app (it fills the screen on phones), false in a browser tab. */
export const installed = () =>
  matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)").matches || !!navigator.standalone || !!window.ariaDesktop;

/** In a browser on Windows, where ARIA has its own program to offer. */
export const onWindows = () => /Windows NT/.test(navigator.userAgent) && !installed();

/** A function that opens the install dialog, or null when there's nothing to install. */
export function useInstall() {
  const [event, setEvent] = useState(offer);
  useEffect(() => {
    listeners.add(setEvent);
    setEvent(offer);
    return () => listeners.delete(setEvent);
  }, []);
  if (!event || installed()) return null;
  return () => {
    tell(null); // each offer can be used once; the browser sends another if declined
    event.prompt();
  };
}

// sw.js only shows a help page when ARIA's server isn't running.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("[install]", error));
