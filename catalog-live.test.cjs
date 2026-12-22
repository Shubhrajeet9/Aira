const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(30000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.addInitScript(()=>{window.events=[];window.Audio=class extends Audio{constructor(...args){super(...args);if(!args.length){window.music=this;this.addEventListener('ended',()=>events.push(this.currentSrc))}}}});
 await p.goto((process.env.ORIGIN||'http://localhost:5187'),{waitUntil:"domcontentloaded"});
 for(const [query,title,artist] of [["Softly Karan Aujla","Softly","Karan Aujla"],["Tum Hi Ho Arijit Singh","Tum Hi Ho","Arijit Singh"],["Perfect Ed Sheeran","Perfect","Ed Sheeran"],["52 Bars Karan Aujla","52 Bars","Karan Aujla"],["Millionaire Honey Singh","Millionaire","Honey Singh"],["केसरिया","Kesariya"],["Mitti Di Khooshboo","Mitti Di Khushboo"],["Zingaat","Zingaat"],["xyzqzy8294",""]]){
  try{
   const search=p.locator(".search input");
   await search.fill(query);const response=p.waitForResponse(r=>r.url().includes('/api/everything?'));
   await search.press('Enter');
   const data=await (await response).json();
   console.log(query,data.recordings?.[0]?.title,data.songs?.length,data.songs?.[0]?.title);
   if(!title){assert.equal(data.songs.length,0);continue}
   if(!artist){await p.locator('.catalog-info').waitFor();assert.ok(data.recordings.length);continue}
   const first=data.songs[0];
   assert.ok(first.title.toLowerCase().includes(title.toLowerCase()) && first.catalogArtist.includes(artist));
   const row=p.locator("main .row .track").filter({hasText:first.title}).first();
   await row.click();
   await p.waitForFunction(src=>music.currentSrc.endsWith(src)&&music.currentTime>.7&&!music.paused&&music.duration>100,first.src);
   console.log("Playing",await p.evaluate(()=>[music.currentTime,music.duration]));
   if(query.startsWith("Softly")){
    const next=p.locator(".queue-body .row .track").first();
    await next.waitFor();console.log("Next",await next.innerText());
    const wanted=await next.locator("span").first().evaluate(el=>el.firstChild.textContent);
    await p.evaluate(()=>music.currentTime=music.duration-2);
    await p.waitForFunction(src=>events.some(x=>x.endsWith(src))&&!music.currentSrc.endsWith(src)&&music.currentTime>.5&&!music.paused,first.src);
    assert.equal(await p.locator(".record-meta strong").first().innerText(),wanted);
    console.log("Natural transition passed",wanted);
   }
  }catch(e){console.log('FAIL',query,e.message.slice(0,250));errors.push(query)}
 }
 assert.equal(p.frames().length,1);assert.equal(p.context().pages().length,1);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
