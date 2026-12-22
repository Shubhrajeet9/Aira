const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER||'msedge',args:['--mute-audio']});
 try {
 const p=await b.newPage({viewport:{width:1440,height:950}});
 p.setDefaultTimeout(5500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await require('./fixture-audio.cjs')(p);
 await p.addInitScript(()=>{localStorage.queuePlayed="12";window.Audio=class extends Audio{constructor(...args){super(...args);if(!args.length)window.music=this}}});
 const songs=['Horizon','Blue Hour','Sundown'].map((title,i)=>({id:'wav'+i,title,artist:'Test artist',cover:'/'+[2,4,5][i]+'.jpg',src:'/'+(i+1)+'.wav',duration:60}));
 await p.route('**/api/home',r=>r.fulfill({json:[{title:'Music',tracks:songs}]}));
 await p.goto((process.env.ORIGIN||'http://localhost:5187'));
 const deck=p.locator('.hardware');
 const key=name=>deck.getByRole('button',{name,exact:true});
 const click=async name=>key(name).click();
 await p.locator('[aria-label=Walkman]').click();
 await click('Play');
 await p.waitForFunction(()=>music.currentTime>.3);
 const label=()=>deck.locator('.screen-label span').last().innerText();
 assert.equal(await label(),'01 / 03');
 await click('Like');await key('Unlike').waitFor();
 await click('Next');await p.waitForFunction(()=>music.currentTime>.2 && music.src.endsWith('2.wav'));
 assert.equal(await label(),'02 / 03');
 await key('Like').waitFor();
 await click('Previous');await key('Unlike').waitFor();
 await p.waitForFunction(()=>music.currentTime>.1 && music.src.endsWith('1.wav'));
 assert.equal(await label(),'01 / 03');
 await key('Pause').press('Space');
 await p.waitForFunction(()=>music.paused);
 await click('Repeat off');await click('Repeat one');await click('Repeat queue');
 const seek=deck.locator('input');
 const s=await seek.boundingBox();
 await p.mouse.move(s.x+10,s.y+10);await p.mouse.down();await p.mouse.move(s.x+s.width*.33,s.y+15);await p.mouse.up();
 await p.waitForFunction(()=>music.currentTime/music.duration>.3 && music.currentTime/music.duration<.35);
 const before=await p.evaluate(()=>music.currentTime);
 await seek.press('ArrowRight');await p.waitForFunction(n=>music.currentTime>n+4.8,before);
 const dial=deck.locator('.dial');await dial.press('Home');await dial.press('PageUp');
 assert.equal(await p.evaluate(()=>music.volume),.1);
 const d=await dial.boundingBox();await p.mouse.move(d.x+d.width/2,d.y+d.height/2);
 await p.mouse.down();await p.mouse.move(d.x+d.width/2,d.y+d.height/2-95,{steps:8});await p.mouse.up();
 assert.equal(await p.evaluate(()=>music.volume),.72);
 await click('Play');await p.mouse.move(0,0);
 for(const [width,height] of [[1440,950],[1030,780],[390,844]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(520);
   assert.equal(await deck.locator('.screen-song').count(),1);
   for(const layer of ['main','.hardware-stage']){
     assert.deepEqual(await p.locator(layer).evaluate(el=>{
       const style=getComputedStyle(el);
       return [style.backgroundImage,style.backgroundColor];
     }),['none','rgba(0, 0, 0, 0)']);
   }
   await p.locator('.hardware-stage').screenshot({path:'deck'+width+'.jpg'});
   if(width===390) await p.screenshot({path:'deck-phone.jpg'});
 }
 await p.locator('[aria-label=Signature]').click();
 await p.locator('[aria-label=Walkman]').click();await deck.waitFor();
 assert.deepEqual(errors,[]);console.log('Playback, queue counter, previous, next, heart, pause, repeat, seek, volume, Walkman passed');
 }finally{await b.close()}
})()
