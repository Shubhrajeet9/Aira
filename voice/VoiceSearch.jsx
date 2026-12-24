// The search microphone, like YouTube's: say a song, artist or album to
// search for it. It also understands playback commands ("pause", "next",
// "volume kam karo", "play Kesariya"), which run instead of a search.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Search, X } from "lucide-react";
import { LANGUAGES, normalizeConfig } from "./config.mjs";
import { openMicrophone, rms, VoiceError } from "./mic.js";
import { hear } from "./recognize.js";
import { commandFrom } from "./understand.mjs";

const REMOTE_ERRORS = {
  "not-allowed": "Allow the microphone in the small window, then try again.",
  browser: "The microphone needs Chrome or Edge on this computer.",
  network: "Voice search needs the internet.",
  "audio-capture": "No microphone found.",
};

export default function VoiceSearch({ config, close, search, duck, perform, titles = [], remote }) {
  const cfg = normalizeConfig(config);
  const [status, setStatus] = useState("Starting microphone…");
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const pulse = useRef();
  const callbacks = useRef();
  callbacks.current = { close, search, duck, perform, titles };

  useEffect(() => {
    const abort = new AbortController();
    let mic = null;
    (async () => {
      setError("");
      setHeard("");
      setStatus("Starting microphone…");
      try {
        let alternatives;
        if (remote) {
          // ARIA for Windows: a small browser window listens (desktop/voice.cjs).
          callbacks.current.duck(true);
          setStatus("Speak in the small window…");
          const answer = await remote.listen((LANGUAGES[cfg.language] || LANGUAGES.auto).browser);
          if (abort.signal.aborted) return;
          if (answer.error === "aborted") return callbacks.current.close();
          if (answer.error && answer.error !== "no-speech") return setError(REMOTE_ERRORS[answer.error] || "Voice search is unavailable right now.");
          alternatives = answer.alternatives || [];
        } else {
        mic = await openMicrophone({ deviceId: cfg.mic, noiseSuppression: cfg.noiseSuppression, sensitivity: cfg.sensitivity });
        if (abort.signal.aborted) return;
        mic.subscribe((frame) => pulse.current?.style.setProperty("--level", String(Math.min(1, rms(frame) * 18))));
        callbacks.current.duck(true);
        setStatus("Listening…");
        ({ alternatives } = await hear({ mic, language: cfg.language, signal: abort.signal, onInterim: setHeard }));
        }
        if (abort.signal.aborted) return;
        const text = alternatives[0]?.text.replace(/[.!?।]+$/u, "").trim();
        if (!text) {
          setError("Didn't catch that. Try again.");
          return;
        }
        const command = callbacks.current.perform && commandFrom(alternatives, callbacks.current.titles);
        callbacks.current.close();
        if (command) callbacks.current.perform(command);
        else callbacks.current.search(text);
      } catch (e) {
        if (!abort.signal.aborted) setError(e instanceof VoiceError ? e.message : "Voice search is unavailable right now.");
      } finally {
        mic?.close();
        callbacks.current.duck(false);
      }
    })();
    const onKey = (e) => e.key === "Escape" && callbacks.current.close();
    window.addEventListener("keydown", onKey);
    return () => {
      abort.abort();
      remote?.stopListening();
      mic?.close();
      window.removeEventListener("keydown", onKey);
    };
  }, [attempt]);

  return createPortal(
    <div className="shade search-shade" onClick={close}>
      <section className="speech-search" role="dialog" aria-modal="true" aria-label="Voice search" onClick={(e) => e.stopPropagation()}>
        <div>
          <Search size={18} />
          Voice search
          <button autoFocus aria-label="Close voice search" onClick={close}>
            <X />
          </button>
        </div>
        <h2 role="status">{error || heard || status}</h2>
        <p>Say a song, artist or album, or “pause”, “next”, “play Kesariya”</p>
        <span className="search-pulse" ref={pulse}>
          <Mic size={34} />
        </span>
        {error && (
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        )}
      </section>
    </div>,
    document.body,
  );
}
