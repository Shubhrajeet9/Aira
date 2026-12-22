// Inject the source's exact CASD recording in a private test shelf.
// Pass --live to use actual playback instead of a controllable test clock.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const source=require("./public/casd.json").records.find(x=>x.title==="Gloria");
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try {
    const live=process.argv.includes("--live");
    const page=await browser.newPage();
    page.setDefaultTimeout(live ? 22000 : 8000);
    const track={title:source.title,artist:source.artist,duration:source.duration,
      id:"yt:"+source.video,src:"yt:"+source.video,audioId:source.video,cover:"/1.jpg"};
    await page.route("**/api/home",r=>r.fulfill({json:[{title:"Test",tracks:[track]}]}));
    await page.route("**/api/related?*",r=>r.fulfill({json:[]}));
    await page.route("**/api/lyrics?*",r=>r.fulfill({json:{none:true}}));
    if(!live) await page.addInitScript(()=>{
      window.YT={Player:class {
        constructor(el,{events}){this.events=events;setTimeout(()=>events.onReady(),10)}
        setVolume(){}
        loadVideoById(){this.events.onStateChange({data:1})}
        getDuration(){return 228.6}
        getCurrentTime(){return window.testTime??2}
      }};
    });
    await page.goto((process.env.ORIGIN||'http://localhost:5187'));
    await page.getByRole("button",{name:"Trending",exact:true}).click();
    await page.locator(".shelf .ghost").first().click();
    await page.waitForFunction(()=>Number(document.querySelector(".seek input").value)>1);
    await page.keyboard.press("Escape");
    await page.getByRole("button",{name:"Guitar chords",exact:true}).click();
    await page.locator(".chord-credit").filter({hasText:"Guitar A1"}).waitFor();
    const expectChord=c=>page.waitForFunction(chord=>document.querySelector('[data-testid="current-chord"]')?.textContent===chord,c);
    await expectChord("A");
    if(!live) await page.evaluate(()=>window.testTime=9);
    await expectChord("E");
    await page.getByLabel("Capo fret").selectOption("2");
    await expectChord("D");
    assert.equal(await page.locator(".guitar-changes strong").last().textContent(),"E");
    console.log("CASD Gloria timed changes and capo passed",live?"live":"simulated clock");
  }finally{await browser.close()}
})();
