// Speech to text for one request.
//
// Primary: the browser's recognizer (Google in Chrome, Microsoft in Edge).
// Free, accurate for Indian English, Hindi and Punjabi, and needs internet.
// Backup: Whisper on the ARIA server (transcribe.py). While the browser
// recognizer listens we also record the same audio, so when it fails, is
// offline, or hears nothing usable, Whisper transcribes that recording and the
// user doesn't have to repeat themselves.

import { joinSpeechParts } from "../intents.mjs";
import { LANGUAGES } from "./config.mjs";
import { isIncomplete } from "./understand.mjs";
import { concat, rms, SAMPLE_RATE, VoiceError } from "./mic.js";

const BrowserRecognition =
  typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

// Errors after which the browser recognizer won't work this page session.
const BROWSER_FATAL = new Set(["network", "service-not-allowed", "language-not-supported"]);
let browserBroken = false;

export const browserRecognitionAvailable = () => !!BrowserRecognition && !browserBroken && navigator.onLine !== false;

const MAX_SECONDS = 15; // transcribe.py accepts up to 16 s
const SPEECH_LEVEL = 0.01;

// How long a pause ends the request. YouTube finishes ~1 s after you stop.
const PAUSE_MS = 800;
const PAUSE_INCOMPLETE_MS = 2000; // "play Perfect by …": wait for the rest
const FINAL_WAIT_MS = 700; // after stop(), Google sends its final text in ~0.1 s
const FINAL_GRACE_MS = 150; // languages finalise within ~20 ms of each other
const MANY_GRACE_MS = 400; // with many languages at once, the last ones need a little longer

/**
 * Listen once with the browser recognizer, in one or more languages at the
 * same time (each language is a separate recognizer on the same track).
 * Resolves, never rejects.
 * @returns {Promise<{results: Array<{lang: string, alternatives: Array<{text: string, confidence: number}>}>, error: string|null}>}
 */
function listenInBrowser({ langs, track, signal, onInterim, firstSpeechMs = 7000, maxMs = 15000 }) {
  return new Promise((resolve) => {
    const sessions = langs.map((lang) => ({ lang, rec: new BrowserRecognition(), finals: [], interim: null, ended: false, error: null }));
    let heardAnything = false;
    let stopping = false;
    let done = false;
    let settle = null;
    const timers = [];

    const alternativesOf = (s) => {
      const prefix = joinSpeechParts(s.finals.slice(0, -1).map((alts) => alts[0].text));
      const join = (...parts) => joinSpeechParts(parts.filter(Boolean));
      if (s.finals.length) {
        const tail = s.interim?.text || "";
        return s.finals.at(-1).map((a) => ({ text: join(prefix, a.text, tail), confidence: a.confidence }));
      }
      // Google hadn't finalised yet: its latest words are nearly always right.
      return s.interim ? [{ text: s.interim.text, confidence: Math.max(0.5, s.interim.confidence || 0), final: false }] : [];
    };

    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      clearTimeout(settle);
      signal.removeEventListener("abort", onAbort);
      for (const s of sessions) {
        s.rec.onresult = s.rec.onerror = s.rec.onend = null;
        try {
          s.rec.abort();
        } catch {}
      }
      const results = sessions.map((s) => ({ lang: s.lang, alternatives: alternativesOf(s) }));
      const failed = sessions.filter((s) => s.error);
      // Report an error only when every recognizer failed and none heard anything.
      const error = failed.length === sessions.length && !results.some((r) => r.alternatives.length) ? failed[0].error : null;
      resolve({ results, error });
    };
    // Ask every recognizer for its final text, then finish.
    const wrapUp = () => {
      if (stopping || done) return;
      stopping = true;
      for (const s of sessions)
        try {
          s.rec.stop();
        } catch {}
      timers.push(setTimeout(finish, FINAL_WAIT_MS));
    };
    const onAbort = () => finish();
    signal.addEventListener("abort", onAbort);

    const primaryText = () => {
      for (const s of sessions.slice(0, 2)) {
        const text = joinSpeechParts([...s.finals.map((a) => a[0].text), s.interim?.text].filter(Boolean));
        if (text) return text;
      }
      return "";
    };

    for (const s of sessions) {
      const { rec } = s;
      rec.lang = s.lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.onresult = (event) => {
        // event.results holds the whole session: rebuild instead of appending.
        s.finals = [];
        s.interim = null;
        for (const result of event.results) {
          const alts = Array.from(result, (a) => ({ text: a.transcript.trim(), confidence: a.confidence })).filter((a) => a.text);
          if (!alts.length) continue;
          if (result.isFinal) s.finals.push(alts);
          else s.interim = alts[0];
        }
        if (s.finals.length || s.interim) heardAnything = true;
        if (stopping) {
          if (sessions.every((x) => x.ended || x.finals.length)) finish();
          return;
        }
        const said = primaryText();
        onInterim?.(said);
        clearTimeout(settle);
        // Google marks a result final when it detects the end of speech. Once
        // every recognizer that heard something has done so, answer at once
        // (a short grace lets the other language's final arrive).
        // Of many languages, some never finalise: English and Hindi, the first two, decide.
        const heard = sessions.slice(0, 2).filter((x) => x.finals.length || x.interim);
        const allFinal = heard.length && heard.every((x) => x.finals.length && !x.interim);
        if (allFinal && !isIncomplete(said)) settle = setTimeout(finish, sessions.length > 2 ? MANY_GRACE_MS : FINAL_GRACE_MS);
        else settle = setTimeout(wrapUp, isIncomplete(said) ? PAUSE_INCOMPLETE_MS : PAUSE_MS);
      };
      rec.onerror = (event) => {
        if (event.error !== "no-speech" && event.error !== "aborted") {
          s.error = event.error;
          // A language the browser lacks only disables that one recognizer.
          if (event.error !== "language-not-supported" && BROWSER_FATAL.has(event.error)) browserBroken = true;
        }
      };
      rec.onend = () => {
        s.ended = true;
        if (sessions.every((x) => x.ended)) finish();
      };
    }

    timers.push(setTimeout(() => !heardAnything && finish(), firstSpeechMs));
    timers.push(setTimeout(wrapUp, maxMs));
    for (const s of sessions) {
      try {
        // Chrome listens to our processed track (gain, filtering, chosen mic).
        // Without it, Chrome's own capture may not hear the selected mic.
        track ? s.rec.start(track) : s.rec.start();
      } catch {
        try {
          s.rec.start();
        } catch {
          s.error = "start";
          s.ended = true;
        }
      }
    }
    if (sessions.every((s) => s.ended)) finish();
  });
}

/** Record from the mic until stop() is called. */
function record(mic, lead = []) {
  const frames = [...lead];
  const unsubscribe = mic.subscribe((f) => frames.push(f));
  return () => {
    unsubscribe();
    return concat(frames.slice(-Math.floor((MAX_SECONDS * SAMPLE_RATE) / 1024)));
  };
}

/** Record one utterance using simple voice activity detection. */
export function captureSpeech(mic, { signal, lead = [], firstSpeechMs = 7000 } = {}) {
  return new Promise((resolve) => {
    const frames = [...lead];
    let noise = 0.002,
      loud = 0,
      quiet = 0,
      done = false;
    const finish = (audio) => {
      if (done) return;
      done = true;
      unsubscribe();
      clearTimeout(noSpeech);
      signal?.removeEventListener("abort", onAbort);
      resolve(audio);
    };
    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort);
    const noSpeech = setTimeout(() => !loud && finish(null), firstSpeechMs);
    const unsubscribe = mic.subscribe((frame) => {
      const level = rms(frame);
      const voiced = level > Math.max(0.006, Math.min(0.055, noise * 3));
      frames.push(frame);
      if (voiced) {
        loud++;
        quiet = 0;
      } else {
        quiet++;
        noise = 0.9 * noise + 0.1 * level;
      }
      // Speech followed by ~1.2-1.7 s of quiet ends the request.
      const ended = loud >= 3 && quiet >= (loud < 18 ? 27 : 19);
      if (ended || frames.length * 1024 >= MAX_SECONDS * SAMPLE_RATE) finish(concat(frames));
    });
  });
}

const hasSpeech = (audio) => {
  if (!audio || audio.length < SAMPLE_RATE / 2) return false;
  for (let i = 0; i + 1024 <= audio.length; i += 1024) if (rms(audio.subarray(i, i + 1024)) > SPEECH_LEVEL) return true;
  return false;
};

/** Transcribe with Whisper on the ARIA server. */
export async function transcribeOnServer(audio, profile, signal) {
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-Aria-Profile": profile },
    body: audio,
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
  });
  if (!response.ok) throw new VoiceError("server", "The ARIA server couldn't transcribe that.");
  const { text = "" } = await response.json();
  return text.trim();
}

/** Phones: one recognizer at a time, and it needs the microphone to itself. */
export const oneLanguageOnly = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Hear one request on a phone, with no recording and so no Whisper backup. */
export async function hearOnPhone({ signal, onInterim }) {
  if (!BrowserRecognition) throw new VoiceError("unsupported", "Voice search isn't available in this browser. Open ARIA in Chrome.");
  const { results, error } = await listenInBrowser({ langs: ["en-IN"], signal, onInterim });
  if (error === "not-allowed") throw new VoiceError("permission", "Allow the microphone for ARIA in your browser, then try again.");
  if (error === "network") throw new VoiceError("network", "Voice search needs the internet.");
  if (error && error !== "aborted") throw new VoiceError("unsupported", "Voice search isn't available here. Open ARIA in Chrome.");
  return { alternatives: results.flatMap((r) => r.alternatives.map((a) => ({ ...a, confidence: a.confidence || 0.5, lang: r.lang }))), engine: "browser" }; // Android often reports 0
}

/**
 * Hear one request.
 * @param {object} o
 * @param {string[]} [o.langs] listen in these instead of the ones for `language`
 * @param {(alternatives: Array<{text:string,confidence?:number}>) => boolean} o.accept
 *   whether a browser result is good enough; otherwise the Whisper backup runs
 * @returns {Promise<{alternatives: Array<{text:string,confidence?:number}>, engine: string}>}
 */
export async function hear({ mic, language, langs, signal, onInterim, lead = [], accept = (alts) => alts.length > 0 }) {
  const lang = LANGUAGES[language] || LANGUAGES.auto;
  if (browserRecognitionAvailable()) {
    const stopRecording = record(mic, lead);
    const result = await listenInBrowser({ langs: langs || lang.browser, track: mic.track, signal, onInterim });
    const audio = stopRecording();
    if (signal.aborted) return { alternatives: [], engine: "browser" };
    // Every language's alternatives, the preferred language first.
    result.alternatives = result.results.flatMap((r) => r.alternatives.map((a) => ({ ...a, lang: r.lang })));
    if (result.error === "not-allowed")
      throw new VoiceError("permission", "Allow microphone access in your browser to talk to ARIA.");
    if (result.error && result.error !== "aborted") console.warn("[voice] browser recognition:", result.error);
    if (accept(result.alternatives)) return { alternatives: result.alternatives, engine: "browser" };
    if (hasSpeech(audio)) {
      const text = await transcribeOnServer(audio, lang.whisper, signal);
      return { alternatives: text ? [{ text }] : result.alternatives, engine: "whisper" };
    }
    // Silence and no error: the user didn't say anything.
    if (!result.error || result.error === "aborted") return { alternatives: result.alternatives, engine: "browser" };
    // The browser recognizer failed before the user spoke (offline, blocked
    // service): keep listening with the local recognizer instead.
    lead = audio.length ? [audio] : [];
  }
  const audio = await captureSpeech(mic, { signal, lead });
  if (!audio || signal.aborted) return { alternatives: [], engine: "whisper" };
  onInterim?.("…");
  const text = await transcribeOnServer(audio, lang.whisper, signal);
  if (text) onInterim?.(text);
  return { alternatives: text ? [{ text }] : [], engine: "whisper" };
}
