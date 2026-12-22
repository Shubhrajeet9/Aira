const fs=require('node:fs');
module.exports=async page=>page.route(/\/(?:[1-8]\.wav|api\/audio\/mock\d+)$/,route=>{
 const req=route.request();
 const path=new URL(req.url()).pathname;
 const mock=path.match(/mock(\d+)$/);
 const data=fs.readFileSync('test-fixtures/'+(mock?(Number(mock[1])%8+1)+'.wav':path.slice(1)));
 const range=req.headers().range;
 const start=Number(range?.match(/bytes=(\d+)/)?.[1]||0);
 return route.fulfill({status:range?206:200,contentType:'audio/wav',
   headers:{'accept-ranges':'bytes',...(range?{'content-range':'bytes '+start+'-'+(data.length-1)+'/'+data.length}:{})},body:data.subarray(start)});
});
