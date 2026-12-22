const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try {
    for(const [term,source] of [
      ["Yesterday The Beatles","Isophonics"],
      ["Wonderwall Oasis","USPop2002"],
      ["Angels Robbie Williams","Robbie Williams corpus"],
      ["Let It Be The Beatles","version"],
    ]) {
      const page=await browser.newPage();
      page.setDefaultTimeout(25000);
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.on("request",r=>{if(r.url().includes("ultimate-guitar.com")) errors.push("Unexpected external lookup")});
      await page.goto((process.env.ORIGIN||'http://localhost:5187'));
      await page.locator(".search input").fill(term);
      await page.locator("main .row .track").first().click();
      await page.waitForFunction(()=>Number(document.querySelector(".seek input").value)>1);
      await page.keyboard.press("Escape");
      await page.getByRole("button",{name:"Guitar chords",exact:true}).click();
      const panel=page.locator(".guitar-panel");
      await panel.getByText(source,{exact:false}).first().waitFor();
      assert.equal(await panel.locator(".guitar-changes").count(),0);
      if(source==="version"){
        assert.equal(await panel.locator(".chord-palette").count(),0);
      } else {
        await panel.getByText("Untimed chords",{exact:true}).waitFor();
        await page.locator(".lyrics-lines p:not(.lyrics-note)").first().waitFor({state:"attached"});
        const palette=panel.locator(".chord-palette");
        const before=await palette.innerText();
        await panel.getByLabel("Capo fret").selectOption("2");
        assert.notEqual(before,await palette.innerText());
        assert.ok((await panel.locator(".chord-order p").count())>0);
        assert.match(await panel.locator(".chord-credit a").first().getAttribute("href"),/smashub\/choco/);
        if (source==="USPop2002") {
          await panel.getByText("Strumming · Suggested").click();
          assert.equal(await panel.locator(".strum").count(),2);
          await panel.getByText("Chord diagrams").click();
          assert.match(await panel.locator(".chord-grid svg").getAttribute("aria-label"),/^Em7/);
        } else await panel.getByText(/No verified strumming pattern/).waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log(term,source,"passed");
      await page.close();
    }
  } finally {await browser.close()}
})();
