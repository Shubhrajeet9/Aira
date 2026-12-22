// Turns recognizer output into one command. Pure: safe to import from Node.
import { wake, voiceIntent } from "../intents.mjs";
import { titleHint } from "../speech.mjs";

// Whisper invents these on silence or music; never treat them as requests.
const HALLUCINATION = /^(?:thank you|thanks for watching|please subscribe|subscribe|music|you|hey|okay|ok|bye|hmm+|uh+|um+)$/i;

const plain = (text) => String(text || "").trim().replace(/[.!?।,]+$/u, "").trim();

// Speech services often deliver the verb, title and artist in separate
// chunks. While the text ends like this, wait a little longer for the rest.
export function isIncomplete(text) {
  return /^(?:play|play a song|play the song|put on|प्ले)$|\s(?:by|from|ke|ka|ki|di|dee|da|de|बाय|दी|की|का|ਦੀ|ਦਾ|ਦੇ)$/i.test(plain(text));
}

/**
 * Pick the most useful alternative and parse it.
 * @param {Array<string|{text:string, confidence?:number}>} alternatives best first
 * @param {string[]} titles titles in the user's library, for matching
 * @returns {{command: object, text: string} | null} null when nothing usable was said
 */
export function understand(alternatives, titles = []) {
  let best = null;
  alternatives.forEach((alt, rank) => {
    const raw = plain(typeof alt === "string" ? alt : alt?.text);
    if (!raw) return;
    const { awake, rest } = wake(raw);
    const text = plain(rest);
    if (!text || HALLUCINATION.test(text)) return;
    const command = voiceIntent(text, titles);
    if (command.type === "listen") return;
    const confidence = typeof alt === "object" && Number.isFinite(alt.confidence) && alt.confidence > 0 ? alt.confidence : 0.5;
    const known = command.query && titleHint(command.query, titles)?.score === 1;
    const score =
      confidence +
      (command.performer ? 0.55 : known ? 0.25 : 0) +
      (command.guess || command.type === "unclear" ? 0 : 0.2) +
      (awake ? 0.1 : 0) -
      rank * 0.04;
    if (!best || score > best.score) best = { command, text, score };
  });
  return best && { command: best.command, text: best.text };
}

// Replies from the app can be a string or {text, speak, retry, start, after}.
export function normalizeReply(result) {
  if (typeof result === "string") return { text: result, speak: false };
  return { text: "", speak: false, ...(result || {}) };
}

// For the search microphone: a spoken playback command ("pause", "next",
// "volume kam karo", "play Kesariya") or null, meaning "search for it".
// A bare name ("Kesariya") is a search, as on YouTube.
const NOT_COMMANDS = new Set(["unclear", "listen", "cancel", "sleep"]);
export function commandFrom(alternatives, titles = []) {
  const heard = understand(alternatives, titles);
  if (!heard || NOT_COMMANDS.has(heard.command.type)) return null;
  if (heard.command.type === "play" && heard.command.guess) return null;
  return heard.command;
}
