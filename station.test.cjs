const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
 try {
  const p=await b.newPage({viewport:{width:1440,height:900}});
  await require('./fixture-audio.cjs')(p);
  p.setDefaultTimeout(5500);
  const songs=["Seed","Manual","Radio match","Unrelated"].map((title,i)=>({
    id:"au:test"+i,audioId:"test"+i,title,artist:"Artist "+i,region:i===3?"Hindi":"Punjabi",
    src:"/api/audio/mock"+i,duration:60,cover:"/1.jpg",related:true
  }));
  await p.route("**/api/home",r=>r.fulfill({json:[]}));
  await p.route("**/api/charts/india",r=>r.fulfill({json:[]}));
  await p.route("**/api/related/**",r=>r.fulfill({json:songs.slice(2)}));
  await p.route("**/api/everything?*",r=>r.fulfill({json:{songs:songs.slice(0,2)}}));
  await p.goto((process.env.ORIGIN||'http://localhost:5187'));
  await p.locator(".search input").fill("Seed");await p.keyboard.press("Enter");
  await p.locator("main .row .track").first().click();
  const rows=p.locator(".queue-body .row .track");
  await rows.first().waitFor();
  assert.match(await rows.first().innerText(),/^Radio match/);
  assert.equal(await rows.count(),1);
  await p.locator(".listen-nav [title=Close]").click();
  await p.locator('[aria-label="Options for Manual"]').click();
  await p.getByText("Play next",{exact:true}).click();
  await p.locator('footer [title="Up next"]').click();
  assert.match(await rows.first().innerText(),/^Manual/);
  await p.locator(".auto-switch").click();
  assert.equal(await rows.count(),1);
  assert.match(await rows.first().innerText(),/^Manual/);
  await p.locator(".auto-switch").click();
  assert.equal(await rows.count(),2);
  await p.locator("footer [title=Next]").click();
  assert.equal(await p.locator(".record-meta strong").innerText(),"Manual");
  await p.locator(".queue-body .row").first().waitFor();
  await p.locator(".queue-body .grip").first().press("Delete");
  assert.equal(await rows.count(),0);
  console.log("Radio filters, manual priority, autoplay toggling, next and removal passed");
 }finally{await b.close()}
})();
