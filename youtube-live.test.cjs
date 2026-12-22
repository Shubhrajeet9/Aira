const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:["--mute-audio"]});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:.65});
 p.setDefaultTimeout(26000);
 const errors=[];p.on("pageerror",e=>{console.log(e.message);errors.push(e.message)});
 await p.goto((process.env.ORIGIN||'http://localhost:5187'),{waitUntil:'domcontentloaded'});
 const search=p.locator('.search input');
 await search.fill('Kesariya Arijit Singh');await search.press('Enter');
 await p.getByRole('button',{name:'YouTube Music',exact:true}).click();
 const row=p.locator(".video-results .row .track").first();
 await row.waitFor();console.log(await row.innerText());assert.equal(p.frames().length,1);
 await row.click();
 const seek=p.getByLabel('Seek',{exact:true});
 const playing=async()=>p.waitForFunction(()=>Number(document.querySelector('[aria-label=Seek]')?.value)>1 && document.querySelector('footer [title=Pause]'));
 await p.locator('.video-surface iframe').waitFor();
 await p.locator('.queue-body .row').first().waitFor();
 await p.screenshot({path:"youtube-desktop.jpg"});
 await playing();console.log("Playing",await seek.inputValue());
 await p.locator('footer [title=Pause]').click();
 await p.locator('footer [title=Play]').waitFor();
 await seek.press('ArrowRight');
 await p.locator('footer [title=Play]').click();await playing();
 await p.waitForFunction(()=>Number(document.querySelector('[aria-label=Seek]').value)>5);
 for(const [width,height] of [[390,844],[1440,900]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(700);
  const box=await p.locator('.video-surface iframe').boundingBox();console.log(box);assert.ok(box.width>=200&&box.height>=200&&box.y>=0&&box.y+box.height<=height);
  if(width===390)await p.screenshot({path:"youtube-mobile.jpg"});
 }
 const first=await p.locator('.queue-body .row .track span').first().evaluate(el=>el.firstChild.textContent);
 console.log("Expected next",first);
 await seek.press('End');
 await p.waitForFunction(title=>document.querySelector(".video-label strong")?.textContent===title,first);
 await playing();console.log('Autoplay',first,await seek.inputValue());
 await p.locator('[title="Stop and close video"]').click();
 assert.equal(await p.locator('iframe').count(),0);
 assert.equal(p.context().pages().length,1);assert.deepEqual(errors,[]);
 console.log("Embedded radio passed");
 }finally{await b.close()}
})()
