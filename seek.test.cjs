const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const live = process.argv.includes("--live");
  const browser = await chromium.launch({ channel: live ? "chrome" : "msedge", args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({hasTouch:true});
 await require("./fixture-audio.cjs")(page);
    if (live) {
      await page.goto((process.env.ORIGIN||'http://localhost:5187'));
      await page.locator(".search input").fill(process.env.SEEK_SONG || "Mitti Di Khushboo Ayushmann");
      await page.locator("main .row .track").first().click();
      const bar=page.getByRole("slider",{name:"Seek"});
      await page.waitForFunction(()=>Number(document.querySelector(".seek input").value)>1.5);
      console.log(await page.locator("footer .track").innerText());
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      const {x,y,width,height}=await bar.boundingBox();
      const duration=Number(await bar.getAttribute("max"));
      async function drag(f) {
        await page.mouse.move(x+10,y+height/2);
        await page.mouse.down();
        await page.mouse.move(x+5+(width-10)*f,y+height/2,{steps:8});
        await page.mouse.up();
        await page.waitForTimeout(3200);
        const position=Number(await bar.inputValue());
        console.log("Target",duration*f,"observed",position);
        assert.ok(Math.abs(position-duration*f)<5);
        await page.waitForFunction(t=>Number(document.querySelector(".seek input").value)>t+.5,position,{timeout:16000});
      }
      await drag(.05);
      await drag(.02);
      const before=Number(await bar.inputValue());
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(3000);
      const delta=Number(await bar.inputValue())-before;
      assert.ok(delta>9 && delta<15,"double arrow delta "+delta);
      console.log("Repeated arrows passed");
      await drag(.65);
      await drag(.25);
      console.log("Live seek passed");
      return;
    }
    page.setDefaultTimeout(7000);
    const track = {title:"Test", id:"test", artist:"Test", src:"/1.wav", cover:"/1.jpg", duration:40};
    await page.route("**/api/home", r=>r.fulfill({json:[{title:"Test",tracks:[track]}]}));
    await page.route("https://**/*", r=>r.abort());
    await page.addInitScript(()=>{
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args);
          if (!args.length) window.music=this;
        }
      };
    });
    await page.goto((process.env.ORIGIN||'http://localhost:5187'));
    await page.getByRole("button",{name:"Trending",exact:true}).click();
    await page.locator(".shelf .ghost").first().click();
    await page.waitForFunction(()=>music.currentTime>0.3);
    const bar=page.getByRole("slider",{name:"Seek"});
    const {x,y,width,height}=await bar.boundingBox();
    const at=f=>x+5+(width-10)*f;
    const mid=y+height/2;
    const elapsed=()=>page.evaluate(()=>music.currentTime);
    const duration=await page.evaluate(()=>music.duration);
    const near=async target=>assert.ok(Math.abs(await elapsed()-target)<0.6,"expected "+target+" got "+await elapsed());
    await page.mouse.move(at(.1),mid);
    await page.mouse.down();
    await page.mouse.move(at(.7),mid+30,{steps:8});
    await page.waitForTimeout(600);
    assert.ok(Math.abs(Number(await bar.inputValue())-duration*.7)<.4);
    assert.ok(await elapsed()<duration*.3);
    await page.mouse.up();
    await near(duration*.7);
    await page.waitForTimeout(400);
    assert.ok(!await page.evaluate(()=>music.paused));
    await page.mouse.move(at(.7),mid);
    await page.mouse.down();
    await page.mouse.move(at(.3),mid,{steps:6});
    await page.mouse.up();
    await near(duration*.3);
    await page.evaluate(()=>music.pause());
    const start=await elapsed();
    await page.keyboard.press("ArrowRight");
    await near(start+5);
    await page.keyboard.press("Shift+ArrowLeft");
    await near(start-5);
    await page.locator(".search input").focus();
    await page.keyboard.press("ArrowRight");
    await near(start-5);
    await page.getByRole("slider",{name:"Volume"}).focus();
    await page.keyboard.press("ArrowLeft");
    await near(start-5);
    await page.evaluate(()=>document.activeElement.blur());
    await page.keyboard.press("ArrowRight");
    await near(start);
    await page.touchscreen.tap(at(.5),mid);
    await near(duration*.5);
    assert.ok(await page.evaluate(()=>music.paused));
    console.log("Forward/backward drag, preview, keyboard, focus safety and touch passed");
  } finally { await browser.close(); }
})();
