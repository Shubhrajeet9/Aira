// On-device wake word: "Hey ARIA" / "OK ARIA" / "Hi ARIA".
//
// Runs the small Vosk English model in a Web Worker with a grammar limited to
// the wake phrases. No audio leaves the computer until the phrase is heard.
// A bare "aria" is not accepted, so a song lyric or a name in conversation
// doesn't wake the assistant.

import { SAMPLE_RATE, VoiceError } from "./mic.js";

const MODEL_URL = "/english.tar.gz?v=2";
const GRAMMAR = ["hey aria", "ok aria", "okay aria", "hi aria", "[unk]"];
const WAKE = /\b(?:hey|ok|okay|hi) aria\b/;
const COOLDOWN_MS = 1000;

let modelPromise = null;
function loadModel() {
  modelPromise ||= import("vosk-browser")
    .then(({ createModel }) => createModel(new URL(MODEL_URL, location.origin).href))
    .catch((error) => {
      modelPromise = null; // allow a retry later
      throw error;
    });
  return modelPromise;
}

/**
 * Start listening for the wake phrase on `mic`.
 * Detection pauses itself after a wake; call resume() when the turn ends.
 */
export async function createWakeDetector(mic, onWake) {
  let model;
  try {
    model = await loadModel();
  } catch {
    throw new VoiceError("wake-model", "Couldn't load the wake word model. Use the ARIA button instead.");
  }
  let recognizer = null;
  let paused = false;
  let closed = false;
  let quietUntil = 0;

  const debug = !!globalThis.localStorage?.ariaVoiceDebug;
  const check = ({ result }) => {
    const text = result?.partial ?? result?.text ?? "";
    if (debug && text) console.debug("[voice] wake heard:", text);
    if (paused || closed || Date.now() < quietUntil || !WAKE.test(text)) return;
    paused = true;
    onWake();
  };
  const fresh = () => {
    recognizer?.remove();
    recognizer = new model.KaldiRecognizer(SAMPLE_RATE, JSON.stringify(GRAMMAR));
    recognizer.on("partialresult", check);
    recognizer.on("result", check);
  };
  fresh();
  const unsubscribe = mic.subscribe((frame) => {
    if (!paused && !closed) recognizer.acceptWaveformFloat(frame, SAMPLE_RATE);
  });

  return {
    pause() {
      paused = true;
    },
    resume() {
      if (closed) return;
      // Start clean so audio from the last command can't trigger a wake.
      fresh();
      quietUntil = Date.now() + COOLDOWN_MS;
      paused = false;
    },
    close() {
      closed = true;
      unsubscribe();
      recognizer?.remove();
      recognizer = null;
      // The model stays loaded for the next session; it is ~40 MB to fetch.
    },
  };
}
