const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try {
    const p=await browser.newPage();
    p.setDefaultTimeout(25000);
    await p.goto((process.env.ORIGIN||'http://localhost:5187'));
    const input=p.locator(".search input");
    await input.fill("Gloria Laura Branigan");
    await input.press("Enter");
    await p.locator("main .row .track").filter({hasText:"Laura Branigan"}).first().click();
    await p.waitForFunction(()=>Number(document.querySelector(".seek input").value)>0.4);
    await p.keyboard.press("Escape");
    await p.getByRole("button",{name:"Guitar chords",exact:true}).click();
    console.log("Before",await p.locator("footer .track").innerText(),await p.locator(".seek input").getAttribute("max"));
    await p.getByRole("button",{name:"Play timed version"}).click();
    await p.locator(".chord-credit").filter({hasText:"Guitar A1"}).waitFor();
    await p.waitForFunction(()=>Number(document.querySelector(".seek input").value)>1);
    const current=p.getByTestId("current-chord");
    await current.filter({hasText:/^A$/}).waitFor();
    await p.getByText("Chord diagrams").click();
    await p.locator(".chord-grid b").filter({hasText:/^E$/}).waitFor();
    await p.getByLabel("Capo fret").selectOption("2");
    assert.equal(await current.innerText(),"D");
    assert.equal(await p.locator(".chord-grid b").innerText(),"D");
    await p.getByText(/No verified strumming pattern/).waitFor();
    console.log("Live UI recording change to CASD, A → E and capo 2 → D passed");
  }finally{await browser.close()}
})();
