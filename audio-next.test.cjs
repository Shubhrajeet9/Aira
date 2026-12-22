const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(35000);
    const forbidden=[];
    page.on("frameattached",()=>forbidden.push("iframe"));
    page.on("popup",()=>forbidden.push("popup"));
    page.on("request",r=>{
      if(/youtube(?:-nocookie)?\.com\/(embed|iframe_api|s\/player)/.test(r.url())) forbidden.push("player request");
    });
    page.on("pageerror",e=>forbidden.push(e.message));
    await page.addInitScript(()=>{
      window.audioEvents=[];
      window.Audio=class extends Audio {
        constructor(...args){
          super(...args);
          if(args.length) return;
          window.music=this;
          for(const name of ["playing","ended","error"])
            this.addEventListener(name,()=>window.audioEvents.push([name,this.currentSrc]));
        }
      };
    });
    await page.goto((process.env.ORIGIN||'http://localhost:5187'),{waitUntil:"domcontentloaded"});
    const search=page.locator(".search input");
    await search.fill("Faded Alan Walker");
    await search.press("Enter");
    const row=page.locator("main .row").filter({hasText:/Alan Walker/i}).filter({hasText:/Faded/i}).first();
    await row.locator(".track").click();
    const pane=page.locator(".listening");
    await pane.waitFor();
    const assertPlaying=async()=>{
      await page.waitForFunction(()=>window.music && !music.paused && music.readyState>=2 && music.currentTime>1 && music.duration>90);
      assert.equal(await page.locator("iframe").count(),0);
      assert.deepEqual(forbidden,[]);
      assert.equal(page.context().pages().length,1);
      assert.equal(await pane.locator(".listen-nav [aria-pressed=true]").textContent(),"Up next");
      assert.equal(await page.locator(".artwork-only").count(),0);
      console.log(await pane.locator(".record-meta").innerText(),await page.evaluate(()=>[music.currentTime,music.duration]));
    };
    await assertPlaying();
    assert.match(await pane.locator(".record-meta").innerText(),/Faded/i);
    await pane.locator(".queue-body .row").first().waitFor();
    const first=await page.evaluate(()=>music.currentSrc);
    const next=await pane.locator(".queue-body .row .track span").first().evaluate(el=>el.firstChild.textContent);
    await pane.locator(".artwork-switch").getByText("Flags",{exact:true}).click();
    await pane.locator("canvas").waitFor();
    await pane.locator(".artwork-switch").getByText("Cards",{exact:true}).click();
    await page.evaluate(()=>{music.currentTime=music.duration-3});
    await page.waitForFunction(old=>audioEvents.some(([event,src])=>event==="ended" && src===old) && music.currentSrc!==old,first);
    await assertPlaying();
    assert.equal(await pane.locator(".record-meta strong").textContent(),next);
    assert.ok(await page.evaluate(()=>!audioEvents.some(([type])=>type==="error")));
    console.log("Real audio, natural end, queue order, Cards/Flags, Up next, no player frames or popups passed");
  } finally { await browser.close(); }
})()
