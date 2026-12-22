const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:.7});
 await require("./fixture-audio.cjs")(p);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(6500);
 await p.route('**/api/home',r=>r.fulfill({json:[]}));
 await p.route('**/api/related/**',r=>r.fulfill({json:[]}));
 const song={id:'test',title:'Midnight',artist:'Test',audioId:'test',src:'/api/audio/mock1',cover:'/3.jpg',duration:50};
 await p.route('**/api/everything?*',r=>r.fulfill({json:{songs:[song]}}));
 await p.goto((process.env.ORIGIN||'http://localhost:5187'));
 await p.locator('input[type=file]').setInputFiles('test-fixtures/1.wav');
 const click=s=>p.locator(s).first().click();
 async function check(){
   await p.locator('.listen-nav [aria-pressed=true]').waitFor();
   assert.equal(await p.locator('.listen-nav [aria-pressed=true]').textContent(),'Up next');
   assert.equal(await p.locator('.artwork-only').count(),0);
   await p.locator('footer').waitFor();
   await p.waitForFunction(()=>+document.querySelector('.seek input').value>.2);
 }
 await click('main .row .track');await check();
 await click('.listen-nav [title=Close]');
 await p.getByRole('button',{name:'Play all',exact:true}).click();await check();
 await p.locator('.search input').fill('Midnight');await p.keyboard.press('Enter');
 await click('main .row .track');await check();
 const before=+(await p.locator('.seek input').inputValue());
 await p.locator('.record-view').getByText('Flags',{exact:true}).click();
 await p.locator('.record-art canvas').waitFor();await p.waitForTimeout(750);
 assert.ok(+(await p.locator('.seek input').inputValue())>before);
 await p.screenshot({path:'upnext-flag.jpg'});
 await click('.record-art');
 await p.locator('.art-stage canvas').waitFor();
 await click('[aria-label="Exit fullscreen"]');await check();
 await p.setViewportSize({width:390,height:844});
 await p.waitForTimeout(600);await p.screenshot({path:'upnext-phone.jpg'});
 await p.locator('.record-view').getByText('Cards',{exact:true}).click();
 await p.locator('.record-art>img').waitFor();
 assert.equal(await p.locator('.record-art canvas').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Passed library track, Play all, search, uninterrupted flag, fullscreen roundtrip and mobile Cards');
 }finally{await browser.close()}
})()

