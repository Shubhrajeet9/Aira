const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"msedge",args:["--mute-audio"]});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    if(process.argv.includes("--live")) {
      page.setDefaultTimeout(30000);
      await page.goto("http://localhost:5187");
      await page.locator(".search input").fill("Perfect Ed Sheeran");
      await page.locator("main .row .track").first().click();
      await page.waitForFunction(()=>Number(document.querySelector(".seek input").value)>1);
      await page.keyboard.press("Escape");
      await page.getByRole("button",{name:"Guitar chords",exact:true}).click();
      await page.getByText("Untimed chords",{exact:true}).waitFor();
      assert.equal(await page.locator(".guitar-changes").count(),0);
      await page.locator(".chord-section").first().waitFor({state:"attached"});
      console.log("Live guide",await page.locator("footer .track").innerText(),await page.locator(".chord-section small").allTextContents());
      assert.equal(await page.locator(".chord-section small").filter({hasText:/^Chorus/}).count(),3);
      assert.equal(await page.locator(".chord-section small").filter({hasText:/^Verse/}).count(),2);
      assert.match(await page.locator(".chord-section").first().innerText(),/Ab · Fm · Db · Eb/);
      await page.getByText("Strumming · Suggested").click();
      assert.equal(await page.locator(".strum b").count(),12);
      assert.equal(await page.locator(".strum .accent").count(),4);
      await page.getByText("Chord diagrams").click();
      assert.match(await page.locator(".chord-grid svg").getAttribute("aria-label"),/^Ab · 4 6 6 5 4 4/);
      await page.getByLabel("Capo fret").selectOption("1");
      assert.match(await page.locator(".chord-grid svg").getAttribute("aria-label"),/^G · 3 2 0 0 0 3/);
      await page.locator(".chord-section").filter({hasText:"G · Em · C · D"}).first().waitFor({state:"attached"});
      await page.locator(".chord-section").filter({hasText:"Em · C · G · D"}).first().waitFor({state:"attached"});
      assert.deepEqual(errors,[]);
      console.log("Live untimed section chords and capo passed");
      return;
    }
    const track={title:"Chord timing test",artist:"Test",id:"test",src:"/2.wav",cover:"/1.jpg",duration:76};
    await page.route("**/api/home",r=>r.fulfill({json:[{title:"Test",tracks:[track]}]}));
    await page.route("**/api/lyrics?*",r=>r.fulfill({json:{synced:[
      {t:0,text:"First line"},{t:5,text:"Second line"},{t:10,text:"Third line"}
    ]}}));
    await page.route("https://**/*",r=>r.abort());
    await page.addInitScript(()=>{
      window.Audio=class extends Audio {
        constructor(...args){super(...args);if(!args.length) window.song=this;}
      };
    });
    const button=name=>page.getByRole("button",{name,exact:true});
    const expectChord=async chord=>page.waitForFunction(c=>
      document.querySelector('[data-testid="current-chord"]')?.textContent===c,chord);
    const upload=(text,name="test.lab")=>page.locator(".guitar-panel input").setInputFiles({
      name,mimeType:"text/plain",buffer:Buffer.from(text)
    });
    await page.goto("http://localhost:5187");
    await button("Trending").click();
    await page.locator(".shelf .ghost").first().click();
    await page.waitForFunction(()=>song.currentTime>0.2);
    await button("Guitar chords").click();
    await page.getByText("No verified chords available for this recording.").waitFor();
    await page.evaluate(()=>song.pause());
    await upload("0 4 Am\n2 10 C");
    await page.getByRole("alert").waitFor();
    assert.equal(await page.locator(".guitar-changes").count(),0);
    await upload("[Em]Unrelated words","test.cho");
    await page.getByText(/No matching lyric lines/).waitFor();
    await upload("[D]First [A]line","test.cho");
    await button("Use chart").click();
    await page.getByText("Untimed chords",{exact:true}).waitFor();
    await page.locator(".chord-section").filter({hasText:"D · A"}).waitFor();
    assert.equal(await page.locator(".chord-section").count(),1);
    await page.getByLabel("Capo fret").selectOption("2");
    await page.locator(".chord-section").filter({hasText:"C · G"}).waitFor();
    await page.getByLabel("Capo fret").selectOption("0");
    await upload("0 3 D\n5 10 C#m7/G#\n10 12 N\n12 18 Am");
    await button("Use chart").click();
    await expectChord("D");
    assert.equal(await page.locator(".chord-section").count(),0);
    await page.getByLabel("Capo fret").selectOption("2");
    await expectChord("C");
    assert.equal(await page.evaluate(()=>song.paused),true);
    await page.evaluate(()=>song.currentTime=4);
    await expectChord("—");
    await page.locator(".lyrics-lines p").nth(1).click();
    await expectChord("Bm7/F#");
    await page.getByText("Chord diagrams").click();
    await page.getByText("Diagram unavailable for Bm7/F#.").waitFor();
    await page.getByText("Chord diagrams").click();
    await page.locator(".lyrics-lines p.on").getByText("Second line").waitFor();
    await page.evaluate(()=>song.currentTime=10.2);
    await expectChord("Rest");
    await page.evaluate(()=>song.currentTime=0);
    await expectChord("C");
    await button("Lyrics").click();
    assert.equal(await page.locator(".guitar-panel").count(),0);
    await button("Guitar chords").click();
    await expectChord("C");
    for(const width of [375,768,1024,1440]) {
      await page.setViewportSize({width,height:780});
      const visible=await page.evaluate(()=>{
        const el=document.querySelector(".guitar-panel");
        const footer=document.querySelector("footer");
        const line=document.querySelector(".lyrics-lines");
        return el.scrollWidth<=el.clientWidth+1 && footer.scrollWidth<=innerWidth+1 &&
          line.clientHeight>80 && el.getBoundingClientRect().right<=innerWidth;
      });
      assert.ok(visible,"layout at "+width);
    }
    await button("Remove chord chart").click();
    await button("Play practice track").click();
    await expectChord("Fmaj7");
    await expectChord("Cmaj7");
    assert.ok(await page.evaluate(()=>song.currentTime>=2.85 && song.currentTime<5.72));
    await page.getByLabel("Capo fret").selectOption("1");
    await expectChord("Bmaj7");
    await page.locator(".lyrics-lines p.on").filter({hasText:"Bmaj7"}).waitFor();
    await page.locator(".lyrics-lines p").nth(3).click();
    await expectChord("Amaj7");
    await page.evaluate(()=>song.currentTime=0);
    await expectChord("Emaj7");
    await page.getByLabel("Capo fret").selectOption("0");
    await expectChord("Fmaj7");
    assert.deepEqual(errors,[]);
    console.log("Unavailable, import, persistence, capo, timed lyrics, rest, seek, layout and real practice playback passed");
  } finally {await browser.close();}
})();
