const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:['--mute-audio']});
 try{
 const p=await b.newPage({viewport:{width:1380,height:880},deviceScaleFactor:.65,permissions:[]});
 await require("./fixture-audio.cjs")(p);
 p.setDefaultTimeout(9000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const tracks=Array.from({length:14},(_,i)=>({id:'song'+i,audioId:'song'+i,src:'/api/audio/mock'+i,duration:215,quality:'Standard',title:['Softly','Tauba Tauba (From Bad Newz)','I Really Do…','52 Bars','At Peace','Bachke Bachke'][i%6],artist:'Karan Aujla',album:'Making Memories',cover:'/'+(1+i%8)+'.jpg'}));
 await p.route('**/api/home',r=>r.fulfill({json:[]}));
 await p.route('**/api/related/**',r=>r.fulfill({json:[]}));
 await p.route('**/api/everything?*',r=>r.fulfill({json:{songs:tracks,top:{id:'artist',kind:'artist',name:'Karan Aujla',photo:'/bad-photo.jpg'}}}));
 await p.route('**/api/artist/**',r=>r.fulfill({json:tracks}));
 await p.goto((process.env.ORIGIN||'http://localhost:5187'));
 await p.evaluate(t=>{
  localStorage.setItem('catalog',JSON.stringify(Object.fromEntries(t.map(a=>[a.id,a]))));
  localStorage.setItem('playing',JSON.stringify(t[0].id));
  localStorage.setItem('queue',JSON.stringify(t.slice(1).map(a=>a.id)));
 },tracks);
 await p.reload();
 const click=s=>p.locator(s).first().click();
 const shot=async(name,width)=>{
   await p.waitForTimeout(400);
   const overflow=await p.locator('main,.sheet-scroll,.actions button,.panel').evaluateAll(els=>els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className));
   assert.deepEqual(overflow,[]);
   await p.screenshot({path:name+width+'.jpg'});
 };
 await p.locator('.search input').fill('Karan Aujla');
 await p.keyboard.press('Enter');await click('.topcard');
 await p.locator('.collection .hero img').waitFor();
 for(const width of [1380,390]){
  await p.setViewportSize({width,height:850});
  await shot('artist',width);
  assert.equal(await p.locator('main>.tabs').count(),0);
  await click(width>740?'footer [title="Up next"]':'footer .track');
  await shot('queue',width);
  if(width>800){
   assert.ok((await p.locator('.record-art').boundingBox()).width>340);
   await click('.save-queue');
   await p.locator('[name=name]').fill('Evening');
   await click('.panel form button');
   await p.waitForFunction(()=>JSON.parse(localStorage.lists).Evening?.length===14);
   await p.locator('.listen-nav').getByText('Lyrics',{exact:true}).click();
   await p.locator('.listen-pane .lyrics-view').waitFor();
   await p.locator('.listen-nav').getByText('Related',{exact:true}).click();
   await p.locator('.queue-body h3').waitFor();
   await p.locator('.listen-nav').getByText('Up next',{exact:true}).click();
  }
  await p.locator('.queue-body .grip').first().press('Delete');
  await p.locator('.queue-body .grip').last().press('ArrowUp');
  await p.keyboard.press('Escape');
  await click('.settings');await shot('settings',width);
  await p.getByText('Local audio equalizer',{exact:true}).click();
  await p.getByLabel('EQ 0',{exact:true}).press('ArrowRight');
  await p.keyboard.press('Escape');
 }
 await p.setViewportSize({width:1380,height:860});
 await p.getByText('Back to results',{exact:true}).click();
 await p.locator('.result-filters').getByText('Library').click();
 await p.locator('main .row').first().waitFor();
 await p.locator('.result-filters').getByText('Artists').click();
 await p.locator('.topcard').waitFor();
 assert.equal(await p.locator('main .row').count(),0);
 await p.locator('.result-filters').getByText('Songs').click();
 await p.locator('main .row').first().waitFor();
 assert.equal(await p.locator('.topcard').count(),0);
 assert.deepEqual(errors,[]);console.log('Artist fallback, queue, settings and EQ passed');
 }finally{await b.close()}
})()
