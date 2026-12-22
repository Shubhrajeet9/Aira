const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try {
    const p=await b.newPage();
 await require("./fixture-audio.cjs")(p);
    p.setDefaultTimeout(12000);
    const sample="The sun is shining today";
    const track={title:"Test",artist:"Test",id:"sample",src:"/1.wav",cover:"/1.jpg",duration:40};
    await p.route("**/api/home",r=>r.fulfill({json:[{title:"Test",tracks:[track]}]}));
    await p.route("**/api/lyrics?*",r=>r.fulfill({json:{synced:[{t:0,text:sample},{t:15,text:sample}]}}));
    let calls=0;
    p.on("request",r=>{if(r.url().startsWith("https://api.mymemory.translated.net/"))calls++});
    await p.goto((process.env.ORIGIN||'http://localhost:5187'),{waitUntil:"domcontentloaded"});
    await p.getByRole("button",{name:"Trending",exact:true}).click();
    await p.locator(".shelf .ghost").first().click();
    await p.locator('footer [aria-label="Lyrics"]').click();
    await p.getByRole("button",{name:"Translate",exact:true}).click();
    assert.equal(calls,0);
    await p.locator(".lyric-tools form .primary").click();
    await p.locator(".lyrics-lines p span").last().waitFor();
    assert.match(await p.locator(".lyrics-lines p span").first().innerText(),/[ऀ-ॿ]/);
    assert.equal(calls,1);
    await p.locator(".lyrics-lines p").last().click();
    await p.locator(".lyrics-lines p.on").last().waitFor();
    await p.locator(".lyric-tools > button").first().click();
    await p.getByText("Original only").click();
    await p.locator(".lyrics-lines p span").first().waitFor({state:"detached"});
    console.log("Translation, caching and original-only passed");
  } finally {await b.close()}
})();
