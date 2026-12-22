// Render the vector directly at every target size, with pixel-aligned small bars.
const fs = require("node:fs");
const { chromium } = require("playwright");
const sizes = [16,20,24,28,32,36,40,44,48,56,60,64,72,80,96,128,180,192,256,512];
const svg = fs.readFileSync("public/aria-mark.svg","utf8");

async function render() {
  const browser = await chromium.launch({channel:"msedge"});
  try {
    const page = await browser.newPage();
    const frames = await page.evaluate(async ({sizes,svg})=>{
      const result=[];
      for (const size of sizes) {
        const source=new DOMParser().parseFromString(svg,"image/svg+xml").documentElement;
        source.setAttribute("width",size);
        source.setAttribute("height",size);
        if (size<=64) {
          const path=source.querySelector("#wave");
          const width=Math.min(Math.floor((size-6)/6),Math.max(1,Math.round(size*.086)));
          const unit=256/size;
          path.setAttribute("stroke-width",width*unit);
          const shape=[.14,.44,.26,.58,.36,.12].map((height,i)=>{
            const x=Math.round(size*(.5+(i-2.5)*.135)-width/2)+width/2;
            const y=Math.round((size*(1-height)-width)/2)+width/2;
            return "M"+x*unit+" "+y*unit+"V"+(size-y)*unit;
          });
          path.setAttribute("d",shape.join(" "));
        }
        const img=new Image();
        img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(source));
        await img.decode();
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=size;
        canvas.getContext("2d").drawImage(img,0,0);
        result.push(canvas.toDataURL().split(",")[1]);
      }
      return result;
    },{sizes,svg});
    const png=frames.map(data=>Buffer.from(data,"base64"));
    for(const size of [16,32,48,64,180,192,256,512])
      fs.writeFileSync("public/aria-"+size+".png",png[sizes.indexOf(size)]);
    fs.writeFileSync("public/aria.png",png.at(-1));
    const icons=png.slice(0,-1);
    const header=Buffer.alloc(6+icons.length*16);
    header.writeUInt16LE(1,2);
    header.writeUInt16LE(icons.length,4);
    let offset=header.length;
    icons.forEach((bytes,i)=>{
      const entry=6+i*16;
      header[entry]=header[entry+1]=sizes[i]%256;
      header.writeUInt16LE(1,entry+4);
      header.writeUInt16LE(32,entry+6);
      header.writeUInt32LE(bytes.length,entry+8);
      header.writeUInt32LE(offset,entry+12);
      offset+=bytes.length;
    });
    const ico=Buffer.concat([header,...icons]);
    fs.writeFileSync("ARIA.ico",ico);
    fs.writeFileSync("public/aria-mark.ico",ico);
  } finally {await browser.close()}
}
render().catch(error=>{console.error(error);process.exitCode=1});
