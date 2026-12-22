// ARIA's spoken replies and listening chimes.

let tones;
export function chime(up = true) {
  try {
    tones ||= new AudioContext();
    tones.resume();
    const t = tones.currentTime;
    const osc = new OscillatorNode(tones, { type: "sine", frequency: up ? 660 : 880 });
    const gain = new GainNode(tones, { gain: 0.0001 });
    osc.frequency.exponentialRampToValueAtTime(up ? 990 : 520, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(tones.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  } catch {
    // Audio output unavailable: chimes are optional.
  }
}

function browserVoice(lang) {
  const voices = speechSynthesis.getVoices();
  const base = lang.split("-")[0];
  return (
    voices.find((v) => v.lang === lang && /natural|online|google/i.test(v.name)) ||
    voices.find((v) => v.lang === lang) ||
    voices.find((v) => v.lang.startsWith(base))
  );
}

function speakInBrowser(text, lang, signal) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voice = browserVoice(lang);
    if (voice) u.voice = voice;
    u.rate = 1.05;
    u.onend = u.onerror = () => resolve();
    signal.addEventListener("abort", () => {
      speechSynthesis.cancel();
      resolve();
    });
    speechSynthesis.speak(u);
  });
}

/**
 * Speak `text`. Uses the neural voice from the ARIA server, or the browser's
 * built-in voice when the server can't. Resolves when finished or aborted.
 */
export function say(text, { voice = "neerja", lang = "en-IN", signal }) {
  if (!text || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const audio = new Audio("/api/tts?voice=" + encodeURIComponent(voice) + "&text=" + encodeURIComponent(text));
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      audio.pause();
      audio.removeAttribute("src");
      resolve();
    };
    const fallback = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      speakInBrowser(text, lang, signal).then(resolve);
    };
    const guard = setTimeout(done, 15000);
    signal.addEventListener("abort", done);
    audio.onended = done;
    audio.onerror = fallback;
    audio.play().catch(fallback);
  });
}
