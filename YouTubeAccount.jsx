// Settings: bring in YouTube likes and playlists with a Google sign-in.
import React, { useEffect } from "react";

const count = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;
const G = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export default function YouTubeAccount({ data, busy, prepared, prepare, signIn, signOut, available }) {
  useEffect(() => { if (available) prepare(); }, [available]);
  if (!available && !data) return null;
  return (
    <section className="aria-settings youtube-account">
      <strong>Your YouTube music</strong>
      <p>{data
        ? `${count(data.likes.length, "liked song")} and ${count(data.lists.length, "playlist")}, brought in on ${new Date(data.at).toLocaleDateString()}. They shape your radio and mixes, and are in your Library.`
        : "Sign in to bring in your YouTube likes and playlists. ARIA starts from your taste and keeps learning as you listen."}</p>
      <div className="tool-row">
        {available && <button className="google-button" disabled={(busy && !window.ariaDesktop) || !prepared} onClick={signIn}><G />{busy === "browser" ? "Continue in your browser…" : busy ? "Bringing in your music…" : data ? "Update from YouTube" : "Sign in with Google"}</button>}
        {data && <button className="pill" onClick={signOut}>Remove from ARIA</button>}
      </div>
      <p><small>It stays on this device and is deleted after 30 days unless you update it. ARIA can't see your listening history or change your account. <a href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a> · <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">Google permissions</a></small></p>
    </section>
  );
}
