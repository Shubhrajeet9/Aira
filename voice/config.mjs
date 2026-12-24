// Voice assistant settings. Pure module: safe to import from Node tests.

export const ASSISTANT_NAME = "ARIA";
export const WAKE_PHRASE = "Hey ARIA";

// Each language lists the browser recognizers to run at the same time (on
// one microphone), the preferred one first, plus a Whisper profile from
// transcribe.py for the offline backup. Indian English writes Hindi and
// Punjabi words in Roman script, which suits the mostly-Roman music catalog;
// the regional recognizer catches speech that Indian English garbles.
export const LANGUAGES = {
  auto: { label: "Automatic · English + Hindi", browser: ["en-IN", "hi-IN"], whisper: "auto", example: "Hey ARIA, play Perfect by Ed Sheeran" },
  en: { label: "Indian English", browser: ["en-IN"], whisper: "en", example: "Hey ARIA, play Perfect by Ed Sheeran" },
  hinglish: { label: "Hinglish · Hindi + English", browser: ["en-IN", "hi-IN"], whisper: "hinglish", example: "Hey ARIA, Kesariya play karo" },
  hi: { label: "Hindi · हिन्दी", browser: ["hi-IN", "en-IN"], whisper: "hi", example: "हे ARIA, केसरिया बजाओ" },
  punglish: { label: "Punglish · Punjabi + English", browser: ["en-IN", "pa-IN"], whisper: "punglish", example: "Hey ARIA, Brown Munde la deo" },
  pa: { label: "Punjabi · ਪੰਜਾਬੀ", browser: ["pa-IN", "en-IN"], whisper: "pa", example: "ਹੇ ARIA, ਲਵਰ ਲਾ ਦਿਓ" },
  mr: { label: "Marathi · मराठी", browser: ["mr-IN", "en-IN"], whisper: "mr", example: "हे ARIA, झिंगाट वाजव" },
};

// The search microphone listens in all of these at the same time, English and Hindi
// first. A phone's browser can only listen in one: Indian English, which writes song
// names from every language as they sound. Google's free recognizer has no Odia,
// Assamese or Bhojpuri; English and Hindi hear those.
export const SPOKEN = ["en-IN", "hi-IN", "mr-IN", "pa-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "bn-IN", "gu-IN", "ur-IN"];

/** The main locale for a language: used for spoken replies. */
export const mainLocale = (language) => (LANGUAGES[language] || LANGUAGES.auto).browser[0];

export const VOICES = {
  neerja: "Neerja · Indian English",
  swara: "Swara · हिंदी",
  aria: "Aria · American English",
  jenny: "Jenny · American English",
  sonia: "Sonia · British English",
};

export const DEFAULTS = Object.freeze({
  handsFree: false,
  mic: "",
  speak: true,
  persona: "neerja",
  language: "auto",
  sensitivity: 100, // input gain, percent
  listenVolume: 4, // music level while listening, percent of current volume
  noiseSuppression: true,
});

const clamp = (n, lo, hi, fallback) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback);

// Accepts anything (including settings saved by the old assistant) and returns
// a complete, valid config.
export function normalizeConfig(raw = {}) {
  const c = raw && typeof raw === "object" ? raw : {};
  const language = c.language ?? c.recognition;
  return {
    handsFree: c.handsFree === true,
    mic: typeof c.mic === "string" ? c.mic : "",
    speak: c.speak !== false,
    persona: Object.hasOwn(VOICES, c.persona) ? c.persona : DEFAULTS.persona,
    language: Object.hasOwn(LANGUAGES, language) ? language : DEFAULTS.language,
    sensitivity: clamp(Number(c.sensitivity ?? c.intensity), 50, 200, DEFAULTS.sensitivity),
    listenVolume: clamp(Number(c.listenVolume), 0, 30, DEFAULTS.listenVolume),
    noiseSuppression: (c.noiseSuppression ?? c.suppression) !== false,
  };
}

// The reply voice should match the language the user speaks.
export function replyVoice(config) {
  const { persona, language } = normalizeConfig(config);
  return language === "hi" && persona === "neerja" ? "swara" : persona;
}
