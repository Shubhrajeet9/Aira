const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({channel:'msedge',args:['--mute-audio']});try{
const p=await b.newPage();p.setDefaultTimeout(4000);await p.goto('http://localhost:5187')
const click=name=>p.getByRole('button',{name,exact:true}).click()
await click('Play');await click('Expand');await p.waitForTimeout(500)
console.log(await p.locator('body').innerText())
await p.screenshot({path:'fullscreen.png'})
await click('Flags');await p.waitForTimeout(500);console.log(await p.locator('body').innerText())
await p.screenshot({path:'fullscreen-flag.png'})
await click('Exit fullscreen');await p.locator('footer').waitFor(); console.log(await p.getByLabel('Seek').inputValue())
await click('Expand');await p.keyboard.press('Escape');await p.locator('footer').waitFor()
}finally{await b.close()}})()
