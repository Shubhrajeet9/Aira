// Which song did they ask for? The search microphone hears one request in many
// languages at once, so the same words arrive in several scripts, some of them
// misheard. The likeliest few are looked up in the catalogue, and the song they
// lead to decides. Pure: safe to import from Node tests.

// India's scripts share one order in Unicode, so one table reads nine of them.
const CONSONANTS = "k kh g gh n ch chh j jh n t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h".split(" ");
const VOWELS = { 5: "a", 6: "a", 7: "i", 8: "i", 9: "u", 10: "u", 11: "ri", 12: "l", 13: "e", 14: "e", 15: "e", 16: "ai", 17: "o", 18: "o", 19: "o", 20: "au" };
const SIGNS = { 0x3e: "a", 0x3f: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri", 0x44: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai", 0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au" };
const OTHERS = { "ൺ": "n", "ൻ": "n", "ർ": "r", "ൽ": "l", "ൾ": "l", "ൿ": "k", "ৎ": "t", "ৰ": "r", "ৱ": "v", "ੱ": "", "ੰ": "n" };
const NUKTA = { 0x58: "k", 0x59: "kh", 0x5a: "g", 0x5b: "z", 0x5c: "r", 0x5d: "rh", 0x5e: "f", 0x5f: "y" };
const URDU = { "ا": "a", "آ": "a", "أ": "a", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z", "ر": "r", "ڑ": "r", "ز": "z", "ژ": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "g", "ف": "f", "ق": "k", "ک": "k", "ك": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o", "ؤ": "o", "ہ": "h", "ھ": "h", "ۃ": "t", "ی": "i", "ي": "i", "ئ": "i", "ے": "e" };

/** Any Indian script in English letters, roughly as it sounds. */
export function romanize(text) {
  let out = "", open = false; // open: the last consonant still has its own "a"
  const chars = [...String(text || "").normalize("NFC")];
  chars.forEach((ch, i) => {
    const code = ch.codePointAt(0);
    if (ch in OTHERS || !(code >= 0x900 && code < 0xd80)) {
      if (open && ch in OTHERS) out += "a";
      open = false;
      out += OTHERS[ch] ?? URDU[ch] ?? ch;
      return;
    }
    const at = (code - 0x900) % 0x80;
    if (at === 0x4d) { open = false; return; } // no vowel
    if (at in SIGNS) { out += SIGNS[at]; open = false; return; }
    if (at === 0x3c) return;
    const plain = at in VOWELS ? VOWELS[at] : at === 1 || at === 2 || at === 0x70 ? "n" : at >= 0x66 && at <= 0x6f ? String(at - 0x66) : null;
    const letter = plain ?? NUKTA[at] ?? CONSONANTS[at - 0x15];
    if (letter === undefined) return;
    if (open) out += "a";
    out += letter;
    // The "a" at the end of a word isn't said.
    open = plain === null && /[\u0900-\u0d7f]/.test(chars[i + 1] || "");
  });
  return out.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/n(?=[pb])/g, "m");
}

// The same word, spelled the many ways people write it in English letters…
const spelled = (word) => word.replace(/[^a-z0-9]/g, "").replace(/x/g, "ks").replace(/ph/g, "f").replace(/ck|q/g, "k").replace(/([kgtdpbcjs])h/g, "$1")
  .replace(/w/g, "v").replace(/ee|y/g, "i").replace(/oo/g, "u").replace(/(.)\1+/g, "$1");
// …and only how it sounds: Tamil writes p and b, t and d, k and g with one letter.
const sound = (word) => spelled(word).replace(/b/g, "p").replace(/d/g, "t").replace(/g/g, "k").replace(/zh?|[cj]/g, "s").replace(/(.)\1+/g, "$1").replace(/(?<=.)a$/, "");
const wordsOf = (text) => romanize(text).split(/[^a-z0-9]+/).filter(Boolean);
function alike(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

// "play the song …", "… gaana lagao", "… பாட்டு போடு", as people ask for a song.
const set = (text) => new Set(text.trim().split(/\s+/).map((w) => spelled(romanize(w))));
const ASKING = set(`play please song songs track music gana gaana gaane geet sangeet sunao sunaiye bajao bajaiye lagao lagaiye chalao chalaiye chalu
  karo kar kardo karna do dena dijiye deo zara jara mujhe youtube
  गाना गाने गीत सॉन्ग सांग प्ले करो बजाओ लगाओ सुनाओ चलाओ गाणं गाणे गाणी लाव लावा वाजव वाजवा ऐकव
  பாட்டு பாடல் பாடலை பாட்டை பாடல்கள் போடு போடுங்க போடுங்கள் சாங் ப்ளே பண்ணு paattu padal podu pannu
  పాట పాటలు పాటను పెట్టు పెట్టండి వేయి ప్లే చేయి చెయ్యి సాంగ్ pata paatalu pettu cheyi
  ಹಾಡು ಹಾಡನ್ನು ಹಾಡುಗಳು ಹಾಕು ಹಾಕಿ ಪ್ಲೇ ಮಾಡು ಮಾಡಿ ಸಾಂಗ್ haadu haaku haaki maadi
  പാട്ട് പാട്ടുകൾ ഗാനം ഇടൂ ഇടുക വെക്കൂ വയ്ക്കൂ പ്ലേ ചെയ്യൂ ചെയ്യുക സോങ്
  গান গানটা গানটি চালাও বাজাও শোনাও প্লে করো সং gaan chalao bajao
  ગીત ગીતો ગાનું ગાના વગાડો વગાડ ચલાવો સાંગ સોંગ પ્લે કરો vagado
  ਗਾਣਾ ਗੀਤ ਲਾਓ ਲਾ ਦਿਓ ਚਲਾਓ ਵਜਾਓ ਸੁਣਾਓ ਸੌਂਗ ਪਲੇ ਕਰੋ laado
  म्यूजिक म्यूज़िक மியூசிக் మ్యూజిక్ ಮ್ಯೂಸಿಕ್ മ്യൂസിക് মিউজিক মিউজিক મ્યુઝિક ਮਿਊਜ਼ਿਕ میوزک
  گانا گانے چلاؤ بجاؤ سناؤ لگاؤ کرو پلے سونگ`);
const NOT_FIRST = set("do kar geet gaana gana la laa vagad pata karo song music"); // titles start with these too
const WHOSE = set("ke ka ki kee ko cha chi che chya da di de के का की चा ची चे च्या ਦਾ ਦੇ ਦੀ");
const asks = (word) => ASKING.has(spelled(romanize(word)));
/** The request without "play", "gaana lagao", "பாட்டு போடு" and the like. */
export function nameIn(text) {
  const words = String(text || "").normalize("NFC").replace(/[.,!?।"“”]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.every(asks)) return "";
  while (asks(words[0]) && !NOT_FIRST.has(spelled(romanize(words[0])))) words.shift();
  const was = words.length;
  while (asks(words.at(-1))) words.pop();
  if (words.length < was && words.length > 1 && WHOSE.has(spelled(romanize(words.at(-1))))) words.pop(); // "Arijit ke gaane"
  return words.join(" ");
}

const BY = new Set(["by", "bai", "se", "from", "ka", "ki", "ke"]);
/** How well a found song fits what was said: 1 when every word is in its title or singers. */
export function fits(name, song) {
  const words = wordsOf(name), asked = words.length > 1 ? words.filter((w) => !BY.has(w)) : words, given = wordsOf([song.title, song.artist].join(" "));
  if (!asked.length || !given.length) return 0;
  // Words split differently: "Butta Bomma" and "Buttabomma".
  const runs = [...given, ...given.slice(1).map((w, i) => given[i] + w), ...given.slice(2).map((w, i) => given[i] + given[i + 1] + w)];
  const score = (key) => {
    const there = runs.map(key).filter(Boolean), best = (w) => Math.max(0, ...there.map((t) => alike(key(w), t)));
    const mean = (list) => list.reduce((n, w) => n + best(w) * w.length, 0) / list.reduce((n, w) => n + w.length, 0);
    const pairs = [];
    for (let i = 0; i < asked.length; i++) {
      const both = i + 1 < asked.length && asked[i] + asked[i + 1];
      pairs.push(both && best(both) > Math.max(best(asked[i]), best(asked[i + 1])) ? (i++, both) : asked[i]);
    }
    return Math.max(mean(asked), mean(pairs));
  };
  return 0.6 * score(sound) + 0.4 * score(spelled);
}

const nearness = (a, b) => alike(wordsOf(a).map(sound).join(""), wordsOf(b).map(sound).join(""));

/**
 * The likeliest things that were said, best first.
 * @param {Array<{lang: string, text: string, confidence?: number, final?: boolean}>} heard one per language, the main ones first
 */
export function candidates(heard, most = 5) {
  const all = heard.map((h, i) => ({ ...h, name: nameIn(h.text), at: i })).filter((h) => h.name && (h.confidence ?? 1) >= 0.1);
  for (const h of all) {
    const others = all.filter((o) => o !== h);
    // A language that heard what the others heard is probably right.
    const agree = others.map((o) => nearness(h.name, o.name)).sort((a, b) => b - a).slice(0, 3);
    h.sure = h.final === false ? 0.6 : h.confidence || 0.5;
    h.weight = h.sure + (agree.length ? agree.reduce((a, b) => a + b, 0) / agree.length : 0.5);
  }
  const main = all.filter((h) => h.lang === "en-IN" || h.lang === "hi-IN");
  const rest = all.filter((h) => !main.includes(h)).sort((a, b) => b.weight - a.weight);
  const seen = new Set();
  return [...main, ...rest].filter((h) => !seen.has(h.name) && seen.add(h.name)).slice(0, most);
}

const short = (a) => String(a.title || "").split(/\s*[([|]|\s-\s/)[0];
const title = (a) => wordsOf(short(a)).map(sound).join("");
/**
 * Decide from what each candidate found.
 * @param {Array<{name: string, weight: number, songs: object[]}>} found
 * @returns {{name: string, song: object, songs: object[], artist: boolean, fit: number, times: number} | null} `times`: how many candidates led to it
 */
export function decide(found) {
  const votes = new Map();
  for (const f of found) {
    const mine = new Map(); // each candidate votes once for a title
    // More words that fit are better proof: "Bombay" could be a piece of something longer.
    const length = 0.6 + Math.min(16, romanize(f.name).replace(/[^a-z0-9]/g, "").length) / 20;
    f.songs.slice(0, 5).forEach((song, place) => {
      const fit = fits(f.name, song), key = title(song) || song.id;
      // "Mauli Mauli" means that song, not a long title with Mauli in it.
      const whole = fits(short(song), { title: f.name });
      const value = f.weight * length * (fit ** 2 + 0.15) * (0.6 + 0.4 * whole) * (1 - place * 0.08);
      if (value > (mine.get(key)?.value || 0)) mine.set(key, { value, song, fit });
    });
    for (const [key, { value, song, fit }] of mine) {
      const vote = votes.get(key) || { value: 0, best: 0, times: new Set() };
      vote.value += value;
      vote.times.add(f.name);
      if (value > vote.best) Object.assign(vote, { best: value, song, songs: f.songs, name: f.name, fit });
      votes.set(key, vote);
    }
  }
  const win = [...votes.values()].sort((a, b) => b.value - a.value)[0];
  if (!win) return null;
  // "Arijit Singh": everything found is by the singer who was named.
  const by = win.songs.filter((a) => fits(win.name, { title: "", artist: a.artist }) > 0.85);
  const artist = by.length >= 3 && fits(win.name, { title: win.song.title, artist: "" }) < 0.8;
  return { name: win.name, song: artist ? by[0] : win.song, songs: artist ? by : win.fit < 0.55 ? win.songs : [win.song], artist, fit: win.fit, times: win.times.size };
}

// "Pause", "next" and "previous" in the languages intents.mjs doesn't read.
const CONTROLS = Object.entries({
  pause: "pause stop நிறுத்து நிறுத்துங்கள் ఆపు ఆపండి ఆపేయి ನಿಲ್ಲಿಸು ನಿಲ್ಲಿಸಿ നിർത്തൂ നിർത്തുക থামাও থামান বন্ধ थांबव थांबवा બંધ રોકો અટકાવો ਰੋਕੋ ਬੰਦ روکو بند",
  next: "next அடுத்த తరువాత తర్వాత తరువాతి తదుపరి ಮುಂದಿನ അടുത്ത পরের পরবর্তী पुढचं पुढचे पुढील આગળનું આગલું પછીનું ਅਗਲਾ ਅਗਲੀ اگلا اگلی",
  previous: "previous முந்தைய మునుపటి ಹಿಂದಿನ മുമ്പത്തെ আগের मागचं मागील પાછલું ਪਿਛਲਾ پچھلا پچھلی",
}).map(([type, words]) => [type, set(words)]);
/** A whole request that is only a control, such as "அடுத்த பாட்டு" (next song), or null. */
export function control(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).map((w) => spelled(romanize(w)));
  if (!words.length || words.length > 4) return null;
  const found = CONTROLS.find(([, names]) => words.some((w) => names.has(w)));
  return found && words.every((w) => found[1].has(w) || ASKING.has(w)) ? { type: found[0] } : null;
}
