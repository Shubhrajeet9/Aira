const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:['--mute-audio']});
 try{
 const p=await b.newPage({viewport:{width:1440,height:960},deviceScaleFactor:.6,permissions:[]});
 await require("./fixture-audio.cjs")(p);
 p.setDefaultTimeout(9000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const songs=Array.from({length:8},(_,i)=>({audioId:'s'+i,id:'s'+i,title:['After Hours','Perfect','Kesariya','Starboy','Ophelia','Raat Bhar','Mitti Di Khushboo','Yesterday'][i],artist:['The Weeknd','Ed Sheeran','Arijit Singh','The Weeknd','The Lumineers','Shreya Ghoshal','Ayushmann Khurrana','The Beatles'][i],src:'/api/audio/mock'+i,cover:'/'+(i+1)+'.jpg',duration:120}));
 await p.route('**/api/artist/*',r=>r.fulfill({json:songs}));
 await p.route('**/api/related/**',r=>r.fulfill({json:[]}));
 await p.route('**/api/home',r=>r.fulfill({json:[]}));
 await p.route('**/api/everything?*',r=>r.fulfill({json:{songs,top:{id:'artist1',kind:'artist',name:'Ed Sheeran',photo:'/2.jpg'}}}));
 await p.goto((process.env.ORIGIN||'http://localhost:5187'));
 await p.evaluate(s=>{localStorage.setItem('catalog',JSON.stringify(Object.fromEntries(s.map(x=>[x.id,x]))));localStorage.setItem('playing','"s0"');localStorage.setItem('history','["s1"]');localStorage.setItem('queue',JSON.stringify(s.slice(1).map(x=>x.id)))},songs);
 await p.reload();
 const click=sel=>p.locator(sel).first().click();
 {
  await p.locator('.stage').waitFor();
  await p.getByText('Continue playing',{exact:true}).waitFor();
  assert.equal(await p.locator('.mini').count(),1);
  await click('[aria-label="Next recommendations"]');
  const pick=()=>p.locator('.stage h1').innerText(),second=await pick();
  await click('[aria-label="Previous recommendations"]');assert.notEqual(await pick(),second);
  for(const [width,height] of [[1440,960],[1040,820],[390,844]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(520);
   console.log(width,await p.evaluate(()=>[...document.querySelectorAll('header,main,footer')].map(x=>x.scrollWidth-x.clientWidth)));
   if(process.env.ARIA_PREVIEW)await p.screenshot({path:"classic"+width+'.jpg'});
  }
  await p.setViewportSize({width:1440,height:960});
  for(const page of ['Trending','Radio','Liked Songs','Recently Played','Albums','Local Files','Home']){
   const inLibrary=!['Trending','Radio','Home'].includes(page);
   await p.locator('.main-nav').getByText(inLibrary?'Library':page,{exact:true}).click();
   if(inLibrary)await p.locator('.library').getByText(page,{exact:true}).click();
   if(page!=='Home')assert.equal(await p.locator('main h1').first().textContent(),page);
  }
  for(const title of ['Lyrics','Guitar chords']){
   await click('footer [title="'+title+'"]');await p.locator('.lyrics-view').waitFor();
   await p.keyboard.press('Control+k');await p.waitForSelector('.search input:focus');await p.keyboard.type('Perfect');await p.keyboard.press('Enter');
   await p.locator('main .row').filter({hasText:'Perfect'}).first().waitFor().catch(async e=>{console.log(await p.locator('main').innerText(),errors);throw e});
   assert.equal(await p.locator('.lyrics-view').count(),0);
   await click('[title="Clear search"]');
  }
  await click('footer [title="Lyrics"]');
  await click('[title="Up next"]');
  await p.getByText('Find other versions',{exact:true}).click();
  await p.locator('.topcard').waitFor();
  assert.equal(await p.locator('.lyrics-view,.panel').count(),0);
  await click('.topcard');await click('.follow');
  await click('[title="Clear search"]');
  {
    await p.getByText('Artists you follow and trending').waitFor();
    await click('[aria-label="Cards & Flags"]');await p.locator('.gallery').waitFor();await p.keyboard.press('Escape');
    await p.locator('.stage').waitFor();
  }
  await click('[aria-label="Walkman"]');await p.locator('.hardware').waitFor();
  await click('[aria-label="Signature"]');
 }
 await p.addInitScript(()=>{
   window.actions={};
   if(navigator.mediaSession)navigator.mediaSession.setActionHandler=(name,fn)=>window.actions[name]=fn;
 });
 await p.unroute('**/api/home');
 await p.route('**/api/home',r=>r.fulfill({json:[{title:'Music',tracks:[{id:'wav',title:'Music',artist:'Test',src:'/1.wav',cover:'/1.jpg',duration:40},
   {id:'wav2',title:'Second',artist:'Test',src:'/2.wav',cover:'/2.jpg',duration:40},
   {id:'wav3',title:'Third',artist:'Test',src:'/3.wav',cover:'/3.jpg',duration:40}]}]}));
 await p.evaluate(()=>localStorage.clear());
 await p.reload();
 await click('.stage-play');
 await p.waitForFunction(()=>Number(document.querySelector('.seek input').value)>.2,null,{timeout:6000});
 await click('footer .play');
 await p.locator('footer [title="Play"]').waitFor();
 await click('footer .play');
 await p.locator('footer [title="Pause"]').waitFor();
 {
  const position=Number(await p.locator('.seek input').inputValue());
  await click('footer [title="Lyrics"]');
  await p.locator('.search input').fill('Perfect');
  await p.keyboard.press('Enter');
  await p.locator('.topcard').waitFor();
  await p.waitForTimeout(500);
  assert.ok(Number(await p.locator('.seek input').inputValue())>position);
  await click('[title="Clear search"]');
 }
 const cover=async n=>p.waitForFunction(i=>{
   const a=document.querySelector('.aura');
   return a?.currentSrc.endsWith('/'+i+'.jpg') && a.naturalWidth>0 && getComputedStyle(a).display!=='none';
 },n);
 await p.locator('.main-nav').getByText('Radio',{exact:true}).click(); // Home shows its featured song instead
 await cover(1);
 await click('footer [title="Next"]');await cover(2);
 await click('.settings');
 await p.evaluate(()=>window.actions.nexttrack());await cover(3);
 assert.equal(await p.locator('.appearance button').count(),0);
 const picker=p.locator('.wallpaper-options input');
 await picker.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('bad')});
 await p.locator('.wallpaper-options [role=alert]').waitFor();
 await picker.setInputFiles('public/2.jpg');
 await p.locator('.custom-wallpaper').waitFor();
 await p.reload();
 await p.waitForFunction(()=>document.querySelector('.custom-wallpaper')?.naturalWidth>0);
 assert.equal(await p.locator('.aura').isVisible(),false);
 await click('.settings');
 await p.getByRole('button',{name:'Remove',exact:true}).first().click();
 await p.locator('.aura').waitFor();
 await p.reload();await p.locator('.wallpaper-options').waitFor({state:'hidden'});
 await click('.settings');await p.getByText('Choose image',{exact:true}).waitFor();
 assert.equal(await p.locator('.custom-wallpaper').count(),0);
 console.log('Wallpaper validation, persistence, removal and cover changes passed');
 console.log('Audio kept playing during search and navigation');
 assert.deepEqual(errors,[]);console.log('Classic Home checks passed');
 }finally{await b.close()}
})()


