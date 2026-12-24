// The search microphone, like YouTube's, but it also plays what it finds: say a
// song or an artist in any Indian language (request.mjs). It also understands playback commands ("pause", "next",
// "volume kam karo", "play Kesariya"), which run instead of a search.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Search, X } from "lucide-react";
import { normalizeConfig, SPOKEN } from "./config.mjs";
import { openMicrophone, rms, VoiceError } from "./mic.js";
import { hear, hearOnPhone, oneLanguageOnly } from "./recognize.js";
import { candidates, control } from "./request.mjs";
import { commandFrom } from "./understand.mjs";

const REMOTE_ERRORS = {
  "not-allowed": "Allow the microphone in the small window, then try again.",
  browser: "The microphone needs Chrome or Edge on this computer.",
  network: "Voice search needs the internet.",
  "audio-capture": "No microphone found.",
};

/** The best transcript in each language. */
const perLanguage = (alternatives) => [...new Map([...alternatives].reverse().map((a) => [a.lang || "en-IN", { ...a, lang: a.lang || "en-IN" }])).values()].reverse();

/** What to do with what was heard: a command, a song to find, or null. */
export function decideRequest(alternatives, titles) {
  const heard = perLanguage(alternatives), main = heard.filter((h) => h.lang === "en-IN" || h.lang === "hi-IN");
  const command = commandFrom(alternatives.filter((a) => !a.lang || /^(en|hi|pa|mr)-/.test(a.lang)), titles);
  if (command && !["play", "resume", "playSomething"].includes(command.type)) return command;
  const other = heard.map((h) => control(h.text)).find(Boolean);
  if (other) return other;
  // One language only (a phone): its other guesses are worth looking up too.
  const wanted = candidates(heard.length > 1 ? heard : alternatives.map((a) => ({ ...a, lang: heard[0].lang })));
  // "Gaana bajao" names no song.
  if (command && command.type !== "play" && !wanted.some((w) => !main.length || main.some((m) => m.lang === w.lang))) return command;
  if (wanted.length) return { type: "heard", wanted };
  return heard.length ? { type: "playSomething" } : null;
}

export default function VoiceSearch({ config, close, search, duck, perform, titles = [], remote }) {
  const cfg = normalizeConfig(config);
  const phone = !remote && oneLanguageOnly();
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
          const answer = await remote.listen(SPOKEN);
          if (abort.signal.aborted) return;
          if (answer.error === "aborted") return callbacks.current.close();
          if (answer.error && answer.error !== "no-speech") return setError(REMOTE_ERRORS[answer.error] || "Voice search is unavailable right now.");
          alternatives = answer.alternatives || [];
        } else if (phone) {
          callbacks.current.duck(true);
          setStatus("Listening…");
          ({ alternatives } = await hearOnPhone({ signal: abort.signal, onInterim: setHeard }));
        } else {
        mic = await openMicrophone({ deviceId: cfg.mic, noiseSuppression: cfg.noiseSuppression, sensitivity: cfg.sensitivity });
        if (abort.signal.aborted) return;
        mic.subscribe((frame) => pulse.current?.style.setProperty("--level", String(Math.min(1, rms(frame) * 18))));
        callbacks.current.duck(true);
        setStatus("Listening…");
        ({ alternatives } = await hear({ mic, langs: SPOKEN, language: cfg.language, signal: abort.signal, onInterim: setHeard }));
        }
        if (abort.signal.aborted) return;
        const text = alternatives[0]?.text.replace(/[.!?।]+$/u, "").trim();
        if (!text) {
          setError("Didn't catch that. Try again.");
          return;
        }
        const request = decideRequest(alternatives, callbacks.current.titles);
        if (request?.type === "heard") {
          mic?.close();
          setHeard("");
          setStatus(`Finding “${request.wanted[0].name}”…`);
          await callbacks.current.perform({ ...request, signal: abort.signal });
          if (!abort.signal.aborted) callbacks.current.close();
          return;
        }
        callbacks.current.close();
        if (request) callbacks.current.perform(request);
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
        <p>Say a song or singer in any Indian language and ARIA plays it</p>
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
