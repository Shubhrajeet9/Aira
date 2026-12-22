// Turns a spoken sentence into a music command. Handles English, Hinglish and
// common Hindi phrasings. Pure functions so it can be tested with node.
const L = "\\p{L}\\p{N}";
const before = `(?<![${L}])`,
  after = `(?![${L}])`;
const NAME =
  "aria|arya|ariya|aarya|aaria|ariyah|ariah|aria's|आरिया|आर्या|आरया|एरिया|ਆਰੀਆ|ਆਰਿਆ";
const LOOSE = "area|ariel|arya's|harya|ria|aariya|a riya|a ria|ari a|ar ya|a rear|a r i a|अर्या|अरिआ|रिया"; // only accepted after a greeting
const GREET = "hey|hi|hay|ok|okay|hello|he|ae|ay|a|हे|हाय|ऐ|ए|हेलो|हैलो|ਓਕੇ|ਹੇ|ਓਕ|ओके";
const wakeRe = new RegExp(
  `${before}(?:(?:${GREET})[\\s,.!]+(?:${NAME}|${LOOSE})|(?:${NAME}))${after}[\\s,.!?।]*`,
  "iu",
);

export function wake(text) {
  const m = wakeRe.exec(text);
  if (m) return { awake: true, rest: text.slice(m.index + m[0].length).trim() };
  // Indian English can merge "Hey Aria" into a similar-sounding phrase.
  // Require both a leading address and an explicit music request in that case.
  const near = /^(?:se|hey|he|hay|hi)\s+(?:hariya[rh]?|harya|ariyar|aariya[rh]?)[\s,.!]+(.+)$/i.exec(text.trim());
  if (near && /^(?:play|pause|next|skip|volume)\b|\s(?:chalaao?|bajaao?|chala do|baja do|चलाओ|बजाओ)[.?!।]*$/i.test(near[1]))
    return { awake: true, rest: near[1] };
  return { awake: false, rest: text.trim() };
}

function clean(text) {
  return (
    " " +
    text
      .toLowerCase()
      .replace(/[“”"!?.,;:¿¡।]/g, " ")
      .replace(/\s+/g, " ")
      .trim() +
    " "
  )
    .replace(
      / (please|pls|plz|can you|could you|would you|will you|kindly|zara|jara|for me|right now|now please)(?= )/g,
      " ",
    )
    .replace(/^ (i want to|i wanna|i'd like to|i would like to|let's|lets) /, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const words = (n) =>
  ({
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
    nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40,
    fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
    half: 50,
  })[n];
function number(text) {
  const d = /(\d+)/.exec(text);
  if (d) return +d[1];
  for (const w of text.split(" ")) if (words(w)) return words(w);
  return null;
}

const PLAY_SUFFIX =
  /^(.+?) (?:song |gaana |gana |music )?(chalao|chala do|chalado|chalaiye|chala dijiye|bajao|baja do|bajado|bajaiye|laga do|lagado|lagao|lagaiye|sunao|suna do|sunado|play karo|play kar do|play kardo|play kijiye|chalaao|bajaao|चलाओ|चला दो|बजाओ|बजा दो|लगाओ|लगा दो|सुनाओ|प्ले करो)$/;

import { spokenWords, normalizeTitle, titleHint, hindiTitles } from "./speech.mjs";

// Browser recognition can repeat the end of one segment at the start of the next.
// Preserve repeated lyrics inside one segment and only merge matching boundaries.
export function joinSpeechParts(parts) {
  const merged=[];
  const key=s=>s.normalize("NFC").toLowerCase().replace(/[.,!?।]/g,"");
  for(const part of parts){
    const words=part.trim().split(/\s+/).filter(Boolean);
    let overlap=Math.min(merged.length,words.length);
    while(overlap && !words.slice(0,overlap).every((word,i)=>key(word)===key(merged[merged.length-overlap+i]))) overlap--;
    merged.push(...words.slice(overlap));
  }
  return merged.join(" ");
}

export function voiceIntent(text, titles = []) {
  let original = " " + text.normalize("NFC").replace(/[।,.!?]/g, " ").replace(/\s+/g, " ") + " ";
  original = original.replace(/(?:माझ्यासाठी|मला|कृपया)\s+/gu," ")
    .replace(/(शीरन|अतुल|सिंह)(?:चा|चे|ची|चं)\s/gu,"$1 यांचे ")
    .replace(/\s+(?:(?:गाणं|गाणे|गाण|गाना|song)\s+)?(?:वाजव|वाजवा|लाव|लावा|चालू कर|वाजव ना|vajav|vaajav|vajva|lava|laav|লাগাও|বাজাও|போடு|వినిపించు)\s*$/iu," chalao ");
  if (/[\u0900-\u0a7f]/.test(original)) {
    for (const [name, title] of hindiTitles)
      original = original.replace(" " + name.normalize("NFC") + " ", " " + title + " ");
  }
  const phrase = spokenWords(original).trim()
    .replace(/\b(?:ed|edd|ad)\s+(?:shee?ran|shiran|sharon|sheeran|sheeren|shearon|shear[ae]n|shirin|sheran)\b/ig,"ed sheeran")
    .replace(/(\S)\s+(?:bye|buy|bai)\s+(?=\S)/gi, "$1 by ")
    .replace(/\b(?:jh?|zh?)ing\s*aa?th?\b/ig,"zingaat")
    .replace(/(?:\s+(?:gaana|gana|gane))?\s+(?:[wv]aa?[jz]\s*a{0,2}\s*[vw]a?|[wv]aa?jao|laav|लावून दे|वाजवून दाखव|वाजवून दे)(?: na| ना)?$/i," chalao")
    .replace(/\s+(?:laa? (?:deo|dio|diyo|deyo|dyo|do)|laga (?:deo|dio)|ਲਾ ਦਿਉ|ਲਾ ਦੇਓ)(?: ji)?$/i," chalao")
    .replace(/\b(?:mala|mazyasathi)\s+/i,"")
    .replace(/\s+(?:chala|laga|baja|la|suna)\s+(?:deyo|diyo|de|deo|dijiye|do ji|de ji)[.!?]*$/i," chalao")
    .replace(/\s+(?:laado|lao|la do|vajao|vajaa do|chala deyo|chalaa do)[.!?]*$/i," chalao")
    .replace(/^(?:uh+|um+|hmm+|achha|accha|mujhe|mere liye)\s+/i, "")
    .replace(/ play karna$/i, " play karo")
    .replace(/\s+(?:bai|bye|buy)\s+(?=.+\s+(?:bajaao|bajao|chalaao|chalao|baja do|chala do)\b)/i, " by ");
  // A recognizer can append nearby conversation after the request.
  const request = phrase.split(/\s+(?:\*{2,}|\[inaudible\])\s+/i)
    .map(part => part.match(/^(.+?\s+(?:bajao|bajaao|chalao|chalaao|baja do|chala do))(?=\s|[.?!,]|$)/i)?.[1])
    .find(Boolean);
  const parsed = intent(request || phrase);
  if (parsed.type !== "play") return parsed;
  const cleanPhrase=clean(request || phrase);
  if (/^(?:play )?(?:uh+|um+|hmm+|something else|whatever|i don'?t know|inaudible|unknown)(?: (?:uh+|um+|hmm+))*$|(?:^| )by$|\[inaudible\]|\*{2,}/i.test(cleanPhrase))
    return {type:"unclear"};
  // Keep title and artist separate even though the catalog accepts one search string.
  const bare=cleanPhrase.replace(PLAY_SUFFIX,"$1").replace(/ (on|from) (youtube( music)?|spotify|yt music)$/,"")
    .replace(/^(?:play|put on|listen to|queue|sunao)\s+/,"")
    .replace(/^(?:the )?(?:song|track|gaana) /,"").replace(/ (?:song|gaana|gana)$/,"");
  const by=bare.match(/^(.+) by (.+)$/);
  const possessive=bare.match(/^(.+?) (?:यांचे|यांचा|यांचं|यांची|चा|चे|ची|चं|ka|ki|ke|da|di) (.+)$/);
  const artistFirst=possessive && /(?:singh|sheeran|aujla|khurrana|atul|mangeshkar|shreya ghoshal|kumar|rahman|swift|dosanjh|diljit|dhillon|badshah|karan aujla)$/i.test(possessive[1]);
  if (!parsed.artist && (by || artistFirst)) {
    const song=normalizeTitle(by ? by[1] : possessive[2]).split(" by ")[0];
    const performer=normalizeTitle(by ? by[2] : possessive[1])
      .replace(/^(ed sheeran)(?: (?:ed )?sheeran)+$/,"$1");
    if (/^(?:uh+|um+|hmm+|someone|something|unknown|somebody)$/.test(performer)) return {type:"unclear"};
    return {...parsed,query:song+" "+performer,song,performer};
  }
  const query = normalizeTitle(parsed.query).replace(/ by /, " ")
    .replace(/\b(aujla|singh|bars)\s+\1\b/gi, "$1");
  const hint = !parsed.artist && titleHint(query, titles);
  return { ...parsed, query: hint?.score === 1 ? hint.title : query };
}

export function intent(raw) {
  let t = clean(raw);
  if (!t) return { type: "listen" };
  const has = (re) => re.test(t);

  if (has(/^(stop listening|go to sleep|goodbye|bye|cancel|never ?mind|nothing|turn off (the )?(mic|microphone|assistant))$/))
    return { type: t.includes("cancel") || t.includes("mind") || t === "nothing" ? "cancel" : "sleep" };

  if (has(/^(show|open|display|turn on|give me|bring up)( me)? (the )?(lyrics|lyric|bol)|^lyrics( on| dikhao| dikha do)?$|lyrics dikhao|lyrics dikha do/))
    return { type: "lyrics", on: true };
  if (has(/^(hide|close|turn off|remove) (the )?(lyrics|lyric)|^lyrics (off|band|hatao)/)) return { type: "lyrics", on: false };
  if (has(/(what('s| is)? ?(playing|this song|the song|song is this|this)|which song|what song|who (sings|is singing|sang) (this|it)|song (ka )?naam|kaun sa gaana|konsa gaana|ye kaunsa)/))
    return { type: "nowPlaying" };

  const timer = /(sleep timer|stop (playing |the music |music )?(in|after)|turn off (in|after)|pause (in|after)) ?(\w+) ?(min|minute|minutes|hour|hours)?/.exec(t);
  if (timer) {
    const n = number(timer[6]) || 30;
    return { type: "sleepTimer", minutes: /hour/.test(timer[7] || "") ? n * 60 : n };
  }
  if (has(/(cancel|stop|turn off) (the )?sleep timer/)) return { type: "sleepTimer", minutes: 0 };

  // volume
  if (has(/^(un ?mute|sound on|awaaz (on|chalu))/)) return { type: "unmute" };
  if (has(/^(mute|silence|sound off|awaaz band)/)) return { type: "mute" };
  if (has(/(volume|valium|volium|valyum|volum|vollume|sound|awaaz|aawaz|awaz|avaaz|aavaaz|आवाज|आवाज़|वॉल्यूम|वॉल्युम|वाल्यूम|वल्यूम|वल्युम|वोल्यूम|louder|quieter|softer|turn (it )?(up|down)|loud|tez|dheere|dheema)/)) {
    const n = number(t);
    if (n !== null && n <= 100) return { type: "volume", value: n <= 10 && !/percent|%/.test(t) ? n / 10 : n / 100 };
    if (has(/(max|maximum|full|poora|pura|highest)/)) return { type: "volume", value: 1 };
    if (has(/(min|minimum|lowest)/)) return { type: "volume", value: 0.1 };
    const lot = has(/(a lot|much|bahut|zyada|more|bit more)/) ? 0.25 : 0.15;
    if (has(/(down|decrease|lower|reduce|quieter|softer|kam|dheere|dheema|ghatao|कम|less)/)) return { type: "volumeBy", delta: -lot };
    if (has(/(up|increase|raise|higher|louder|loud|badhao|badha|tez|zyada|बढ़ाओ|बढ़ा|बढाओ|more)/)) return { type: "volumeBy", delta: lot };
  }

  if (has(/^(restart|start over|replay|play (it|this|the song) again|from the (beginning|start)|start from the beginning|dobara|phir se|fir se|shuru se)/))
    return { type: "restart" };

  const seek = /(skip|jump|go|fast|move|forward|rewind|back) ?(ahead|forward|back|backward|backwards)? ?(by )?(\w+)? ?(seconds?|secs?|minutes?|mins?)/.exec(t);
  if (seek) {
    const n = (number(seek[4] || "") || 10) * (/min/.test(seek[5]) ? 60 : 1);
    const backwards = /back|rewind/.test(seek[1] + " " + (seek[2] || ""));
    return { type: "seek", delta: backwards ? -n : n };
  }

  if (has(/^(next|skip|agla|agli|agle|अगला|अगली|change (the |this )?song|another song|different song|gaana badlo|gana badlo|song badlo|dusra|doosra|play next|play the next|next one|skip this|skip it|skip song)/))
    return { type: "next" };
  if (has(/^(previous|prev|go back|back|last song|play (the )?previous|play (the )?last song|pichla|pichhla|pichle|पिछला|pehle wala|pehla wala)/))
    return { type: "previous" };

  if (has(/^(shuffle|turn on shuffle|shuffle on|mix it up)/)) return { type: "shuffle", on: !has(/off/) };
  if (has(/^(turn off shuffle|stop shuffl|no shuffle|unshuffle)/)) return { type: "shuffle", on: false };
  if (has(/^(repeat|loop|turn on repeat|put (it|this) on repeat)/) || has(/on repeat$/)) {
    if (has(/off|stop|no /)) return { type: "repeat", mode: 0 };
    return { type: "repeat", mode: has(/all|queue|playlist|everything/) ? 2 : 1 };
  }
  if (has(/^(turn off repeat|stop repeat|no repeat|stop loop)/)) return { type: "repeat", mode: 0 };

  if (has(/(more like this|similar songs|songs like this|play (a )?radio|start (a )?radio|radio)/))
    return { type: "radio" };
  if (has(/^(unlike|dislike|remove (this|it) from (my )?(liked|favou?rites))/)) return { type: "unlike" };
  if (has(/(^like|i like this|i love this|love this|favou?rite this|save (this|it|the song)|add (this|it) to (my )?(liked|favou?rites|likes)|like (this|it|the song))/))
    return { type: "like" };


  if (has(/^((the )?(gaana|gana|music|song|गाना) )?(pause|stop|hold on|hold it|wait|ruko|ruk jao|rok do|rok|band karo|band kar do|band|chup|shut up|रोको|रोक दो|बंद करो|बंद)/))
    return { type: "pause" };
  if (has(/^(resume|continue|unpause|keep playing|start playing|start music|start the music|play( the)?( music| song| it| something| songs| some music)?$|chalu karo|chalu|chalao$|bajao$|shuru karo|start$|play kar(?:o| do)?$|gaana chalao|gana chalao|music chalao|चलाओ$|बजाओ$)/)) {
    if (has(/something|some music|songs$/)) return { type: "playSomething" };
    return { type: "resume" };
  }

  let query = null,
    artist = false;
  const suffix = PLAY_SUFFIX.exec(t);
  if (suffix) query = suffix[1].replace(/^(?:play|प्ले) /,"");
  const lead = /^(?:play|put on|put|listen to|i want to hear|let me hear|start|queue|sunao|sunaao|प्ले) (.+)$/.exec(t);
  if (!query && lead) query = lead[1];
  if (!query) return { type: "play", query: t, guess: true };

  const by = /^(?:(?:some |all |top |latest |new |best |popular |hit )?(?:songs?|music|tracks|hits|gaane|gane) (?:by|of|from) )(.+)$/.exec(query);
  const tail = /^(?:some |all |top |latest |new |best |popular )?(.+?) (?:songs|hits|gaane|gane|ke gaane|ke songs|ke gane)$/.exec(query);
  if (by) (query = by[1]), (artist = true);
  else if (tail) (query = tail[1]), (artist = true);
  else if (/^some /.test(query)) (query = query.slice(5)), (artist = true);
  query = query
    .replace(/ (on|from) (youtube( music)?|spotify|yt music)$/, "")
    .replace(/^(the )?(song|songs|track|gaana|gana|music) /, "")
    .replace(/ (song|gaana|gana|wala gaana|wala song|wala|ka gaana|ki song)$/, "")
    .trim();
  query = query.replace(/ by /, " ").trim();
  if (!query) return { type: "resume" };
  return { type: "play", query, artist };
}

// Controls that are safe to run before the speaker finishes (fast path).
export const instant = new Set(["pause", "next", "previous", "mute", "unmute", "like", "restart"]);
