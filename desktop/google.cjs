// Signing in with Google from ARIA for Windows. Google refuses to sign anyone in
// inside another program's window, so it happens in the listener's own browser: on
// a page that this program serves, on this computer only, until it's done. What
// comes back is a short-lived permission to read their YouTube likes and playlists.
const http = require("http"), crypto = require("crypto");

const PORT = 47114; // http://localhost:47114 is one of ARIA's addresses in its Google project
const CLIENT = /^[\w-]+\.apps\.googleusercontent\.com$/;
const SCOPE = "https://www.googleapis.com/auth/youtube.readonly";

const page = (client) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sign in to ARIA</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:16px;text-align:center;background:linear-gradient(140deg,#4a0f20,#141114 65%);color:#fff;font:16px/1.55 "Segoe UI",system-ui}
h1{font-size:28px;margin:0 20px;letter-spacing:-.02em}p{margin:0 24px;max-width:430px;color:#ffffffc4}button{margin-top:8px;padding:13px 26px;border:0;border-radius:30px;background:#fff;color:#1b161b;font:600 16px "Segoe UI",system-ui;cursor:pointer}button:disabled{opacity:.5;cursor:default}button[hidden]{display:none}button:focus-visible{outline:3px solid #ff7d8e;outline-offset:3px}</style>
<h1 id="t">Sign in to ARIA</h1><p id="n" role="status">Bring your YouTube likes and playlists into ARIA for Windows. ARIA can't change anything in your account.</p><button id="b" disabled>Continue with Google</button>
<script>
const T=document.getElementById("t"),N=document.getElementById("n"),B=document.getElementById("b"),SCOPE=${JSON.stringify(SCOPE)};
let sent=false,ask;
const say=(t,n,again)=>{T.textContent=t;N.textContent=n;B.hidden=!again};
const send=(body)=>{sent=true;return fetch("done",{method:"POST",body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw 0;say("You're signed in","ARIA is bringing in your music. You can close this tab.")}).catch(()=>say("ARIA didn't answer","Go back to ARIA and choose Sign in with Google again."))};
function ready(){
  const oauth=google.accounts.oauth2;
  ask=oauth.initTokenClient({client_id:${JSON.stringify(client)},scope:SCOPE,
    callback:a=>a.error||!oauth.hasGrantedAllScopes(a,SCOPE)?say("ARIA needs your permission","Allow ARIA to view your YouTube account to bring in your music.",true):send({token:a.access_token}),
    error_callback:e=>e&&e.type==="popup_failed_to_open"&&say("Your browser blocked Google's window","Allow pop-ups for this page, then try again.",true)});
  B.disabled=false;B.focus();
}
B.onclick=()=>ask.requestAccessToken();
addEventListener("pagehide",()=>{if(!sent)navigator.sendBeacon("done",JSON.stringify({error:"closed"}))});
</script><script src="https://accounts.google.com/gsi/client" onload="ready()" onerror="say('Couldn\\'t reach Google','Check your connection, then reload this page from ARIA.')"></script></html>`;

let current = null;
/** Signs in once. Resolves to { token } or { error }; never rejects. */
function signIn({ client, open, port = PORT, wait = 600000 }) {
  current?.({ error: "closed" });
  if (!CLIENT.test(client)) return Promise.resolve({ error: "failed" });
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
      if (req.headers.host !== `localhost:${server.address()?.port}`) return res.writeHead(403).end();
      // Google's sign-in checks which address asked, from the referrer.
      if (req.method === "GET" && req.url === key) return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "origin" }).end(page(client));
      if (req.method !== "POST" || req.url !== key + "done") return res.writeHead(404).end();
      let body = "";
      req.on("data", (d) => { body += d; if (body.length > 8000) req.destroy(); });
      req.on("end", () => {
        res.end();
        let answer = {};
        try { answer = JSON.parse(body); } catch {}
        done(typeof answer?.token === "string" && /^[\w.~+/=-]{20,4096}$/.test(answer.token) ? { token: answer.token } : { error: "closed" });
      });
    });
    server.on("error", () => done({ error: "busy" }));
    server.listen(port, "127.0.0.1", () => {
      timer = setTimeout(() => done({ error: "closed" }), wait);
      Promise.resolve().then(() => open(`http://localhost:${server.address().port}${key}`)).catch(() => done({ error: "browser" }));
    });
  });
}
module.exports = { signIn };
