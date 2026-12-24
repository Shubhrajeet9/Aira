// The microphone in ARIA for Windows. Google's and Microsoft's speech services
// only answer their own browsers, so a small Chrome or Edge window does the
// listening. Its page is served by this program, on this computer only, while
// it listens, and what it hears comes straight back.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const child = require("child_process");

const PORT = 47113; // always the same, so the browser remembers that ARIA may use the microphone
const LANGS = /^[a-z]{2}-[A-Z]{2}$/;

function browser() {
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean);
  for (const where of ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"])
    for (const root of roots) if (fs.existsSync(path.join(root, where))) return path.join(root, where);
  return "";
}
const openWindow = (url, at) => {
  const exe = browser();
  if (!exe) throw new Error("no browser");
  child.spawn(exe, ["--app=" + url, "--window-size=400,330", ...(at ? [`--window-position=${at.x},${at.y}`] : [])], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
};

const page = (langs) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>ARIA is listening</title>
<style>body{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;text-align:center;background:linear-gradient(140deg,#4a0f20,#141114 65%);color:#fff;font:15px/1.5 "Segoe UI",system-ui}
i{width:84px;height:84px;border-radius:50%;background:#e8304f;display:grid;place-items:center;animation:p 1.4s infinite}svg{width:36px}h1{font-size:21px;margin:6px 20px 0}p{margin:0 24px;color:#ffffffb8}
@keyframes p{50%{box-shadow:0 0 0 16px #e8304f33}}@media(prefers-reduced-motion:reduce){i{animation:none}}</style>
<i><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/></svg></i>
<h1 id="t" role="status">Listening…</h1><p id="n">Say a song or singer in any Indian language</p>
<script>
const langs=${JSON.stringify(langs)},T=document.getElementById("t"),R=window.SpeechRecognition||window.webkitSpeechRecognition;
let sent=false,settle;
const send=(body)=>{if(sent)return;sent=true;clearTimeout(settle);all.forEach(s=>{try{s.rec.abort()}catch{}});fetch("heard",{method:"POST",body:JSON.stringify(body)}).catch(()=>{}).then(()=>window.close())};
const all=R?langs.map(lang=>({lang,rec:new R(),finals:[],now:""})):[];
const result=()=>({alternatives:all.flatMap(s=>(s.finals.length?s.finals.at(-1).map(a=>({...a,text:[...s.finals.slice(0,-1).map(f=>f[0].text),a.text].join(" ")})):s.now?[{text:s.now,confidence:.5}]:[]).map(a=>({...a,lang:s.lang})))});
if(!R)send({error:"browser"});
for(const s of all){
  Object.assign(s.rec,{lang:s.lang,continuous:true,interimResults:true,maxAlternatives:5});
  s.rec.onresult=e=>{s.finals=[];s.now="";for(const r of e.results){const alts=Array.from(r,a=>({text:a.transcript.trim(),confidence:a.confidence})).filter(a=>a.text);if(alts.length)r.isFinal?s.finals.push(alts):s.now=alts[0].text}
    T.textContent=(all.find(x=>x.finals.length||x.now)===s?[...s.finals.map(f=>f[0].text),s.now].join(" "):T.textContent)||"Listening…";
    const heard=all.slice(0,2).filter(x=>x.finals.length||x.now);clearTimeout(settle);
    settle=setTimeout(()=>send(result()),heard.length&&heard.every(x=>x.finals.length&&!x.now)?400:1100)};
  s.rec.onerror=e=>{s.error=e.error;if(e.error==="not-allowed")T.textContent="Allow the microphone to talk to ARIA"};
  s.rec.onend=()=>{s.ended=true;if(all.every(x=>x.ended)){const r=result();send(r.alternatives.length?r:{error:all[0].error||"no-speech"})}};
}
// Every language hears the same microphone. Chrome takes it as a track; others open it themselves.
if(R)navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}).then(stream=>{
  const track=stream.getAudioTracks()[0];
  for(const s of all)try{s.rec.start(track)}catch{try{s.rec.start()}catch{s.ended=true}}
},e=>send({error:e.name==="NotFoundError"?"audio-capture":"not-allowed"}));
addEventListener("keydown",e=>e.key==="Escape"&&send({error:"aborted"}));
addEventListener("pagehide",()=>{if(!sent)navigator.sendBeacon("heard",JSON.stringify({error:"aborted"}))});
</script></html>`;

let current = null;
/** Listens once. Resolves to { alternatives } or { error }; never rejects. */
function listen({ langs, at, open = openWindow, port = PORT, wait = 45000 }) {
  current?.({ error: "aborted" });
  langs = (Array.isArray(langs) ? langs : []).filter((l) => LANGS.test(l)).slice(0, 12);
  if (!langs.length) langs = ["en-IN", "hi-IN"];
  return new Promise((resolve) => {
    const key = "/" + crypto.randomBytes(16).toString("hex") + "/";
    let timer;
    const done = (answer) => {
      if (current !== done) return;
      current = null;
      clearTimeout(timer);
      resolve(answer);
      server.close();
      setTimeout(() => server.closeAllConnections(), 300);
    };
    current = done;
    const server = http.createServer((req, res) => {
      if (req.headers.host !== `127.0.0.1:${server.address()?.port}`) return res.writeHead(403).end();
      if (req.method === "GET" && req.url === key) return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(page(langs));
      if (req.method !== "POST" || req.url !== key + "heard") return res.writeHead(404).end();
      let body = "";
      req.on("data", (d) => { body += d; if (body.length > 60000) req.destroy(); });
      req.on("end", () => {
        res.end();
        try {
          const { alternatives, error } = JSON.parse(body);
          done(Array.isArray(alternatives) && alternatives.length
            ? { alternatives: alternatives.slice(0, 60).map((a) => ({ text: String(a.text).slice(0, 300), confidence: Number(a.confidence) || 0, lang: String(a.lang) })) }
            : { error: String(error || "no-speech") });
        } catch { done({ error: "no-speech" }); }
      });
    });
    server.on("error", () => done({ error: "busy" }));
    server.listen(port, "127.0.0.1", () => {
      timer = setTimeout(() => done({ error: "no-speech" }), wait);
      try { open(`http://127.0.0.1:${server.address().port}${key}`, at); } catch { done({ error: "browser" }); }
    });
  });
}
module.exports = { listen, stop: () => current?.({ error: "aborted" }) };
