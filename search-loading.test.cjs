const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.route("**/api/home",r=>r.fulfill({json:[]}));
    const requests=[];
    await page.route("**/api/everything?*",r=>{requests.push(r)});
    await page.route("**/api/search?*",r=>r.fulfill({status:503,body:"offline"}));
    await page.goto((process.env.ORIGIN||'http://localhost:5187'));
    const search=page.locator(".search input");
    const spinner=page.getByRole("status",{name:"Searching songs"});
    async function enter(term){
      await search.fill(term);
      await search.press("Enter");
      await spinner.waitFor();
      await page.waitForTimeout(650);
      assert.ok(await spinner.isVisible());
    }
    const resolve=(index,title)=>requests[index].fulfill({json:{songs:[{title,artist:"Tester",id:title,src:"/1.wav",cover:"/1.jpg"}]}});
    await enter("delayed");
    assert.equal(requests.length,1);
    await resolve(0,"Delayed song");
    await spinner.waitFor({state:"hidden"});
    await page.locator("main .row").filter({hasText:"Delayed song"}).first().waitFor();
    await enter("older");
    await enter("newer");
    await resolve(1,"Old song");
    await page.waitForTimeout(100);
    assert.ok(await spinner.isVisible());
    await resolve(2,"New song");
    await spinner.waitFor({state:"hidden"});
    assert.equal(await page.getByText("Old song").count(),0);
    await enter("fail");
    await requests[3].fulfill({status:500,body:"failure"});
    await spinner.waitFor({state:"hidden"});
    await page.getByText(/Search unavailable/).waitFor();
    await enter("clear");
    await page.getByRole("button",{name:"Clear search"}).click();
    await spinner.waitFor({state:"hidden"});
    await resolve(4,"Discarded song");
    await search.fill("automatic");
    await spinner.waitFor();
    await page.waitForTimeout(150);
    await resolve(5,"Auto song");
    await spinner.waitFor({state:"hidden"});
    console.log("Delayed Enter, stale response, failure, clear and debounced search passed");
  } finally {await browser.close()}
})();
