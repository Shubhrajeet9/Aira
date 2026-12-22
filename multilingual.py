from pathlib import Path
p=Path('extras.jsx')
s='import {parseSpeech} from "./speech.mjs"\n'+p.read_text()
s=s.replace('Voice({ command, notify })','Voice({ command, notify, duck })').replace('    [confirm, show]', '''    [language,languageSet]=useState(()=>localStorage.ariaLanguage||'mixed'),
    [sensitivity,sensitivitySet]=useState(()=>Number(localStorage.ariaGain)||1.5),
    [confirm, show]''')
s=s.replace('s.model?.terminate();','s.models.forEach(m=>m.terminate());clearTimeout(s.decision);clearTimeout(s.silence);duck(false);')
s=s.replace('    const s = {};','''    const s={models:[],until:0,choices:[]}
 localStorage.ariaLanguage=language;localStorage.ariaGain=sensitivity''')
s=s.replace('s.ctx = new AudioContext();','s.ctx = new AudioContext({sampleRate:16000});')
s=s.replace('          channelCount: 1,','          channelCount: 1, sampleRate:16000,')
i=s.index('      const model = await createModel')
j=s.index('      s.input =',i)
s=s[:i]+'''      const names=language==="mixed"?["english","hindi"]:language==="indian"?["india","hindi"]:[language]
 const recs=await Promise.all(names.map(async name=>{
 const model=await createModel(location.origin+"/"+name+".tar.gz?v=2")
 if(ref.current!==s){model.terminate();return}
 s.models.push(model)
 return new model.KaldiRecognizer(s.ctx.sampleRate)
 }))
 if(ref.current!==s)return
 clearTimeout(s.timeout)
 function idle(){
 if(ref.current!==s)return
 s.until=0;duck(false);set("Hey Aria");heardSet("")
 }
 const listen=()=>{
 if(ref.current!==s)return
 clearTimeout(s.timer);s.until=Date.now()+12000;duck(true)
 set("Listening…");heardSet("");s.timer=setTimeout(idle,12000)
 }
 s.listen=listen
 function decide(){
 if(ref.current!==s)return
 const choices=s.choices.splice(0)
 const best=choices.sort((a,b)=>b.score-a.score)[0]
 if(!best)return
 const {command:text,raw}=best
 clearTimeout(s.timer)
 s.until=0;duck(false)
 if(text==="stop listening"){stop();return}
 if(text===s.last&&Date.now()-s.when<3000){idle();return}
 s.last=text;s.when=Date.now();heardSet(raw);set("Heard")
 s.timer=setTimeout(idle,1800)
 latest.current(text)
 }
 recs.forEach((rec,index)=>{
 rec.setWords(true)
 rec.on("partialresult",({result})=>{
 if(ref.current!==s||!result.partial)return
 const parsed=parseSpeech(result.partial)
 if(parsed.awake&&Date.now()>s.until)listen()
 if(Date.now()<s.until&&(parsed.awake||parsed.command||names.length===1))heardSet(result.partial)
 })
 rec.on("result",({result})=>{
 if(ref.current!==s||!result.text)return
 const raw=result.text.trim()
 const {awake,command,text}=parseSpeech(raw)
 if(!awake&&Date.now()>s.until)return
 if(!text){listen();return}
 if(!command){if(!s.choices.length&&Date.now()<s.until)heardSet(raw+" · Try again");return}
 const words=result.result||[]
 const confidence=words.reduce((n,w)=>n+w.conf,0)/(words.length||1)
 const score=confidence+(awake?1:0)+(command.startsWith("play ")?0.4:0)
 s.choices.push({raw,command,score})
 clearTimeout(s.decision)
 s.decision=setTimeout(decide,names.length>1?380:50)
 })
 })
 function capture(samples){
 if(ref.current!==s)return
 let peak=0
 for(let i=0;i<samples.length;i++){
 samples[i]=Math.min(1,Math.max(-1,samples[i]*sensitivity))
 peak=Math.max(peak,Math.abs(samples[i]))
 }
 if(peak>.015)clearTimeout(s.silence)
 const energy=Math.min(1,peak*9)
 if(meter.current)meter.current.style.transform="scaleY("+Math.max(.1,energy)+")"
 ring.current?.style.setProperty("--energy",energy)
 for(const rec of recs)rec.acceptWaveformFloat(samples,s.ctx.sampleRate)
 }
 s.silence=setTimeout(()=>{if(ref.current===s)heardSet("No input detected. Check your microphone.")},6000)
 try{
 await s.ctx.audioWorklet.addModule("/capture.js")
 if(ref.current!==s)return
 s.node=new AudioWorkletNode(s.ctx,"aria-capture")
 s.node.port.onmessage=({data})=>capture(data)
 }catch{
 if(ref.current!==s)return
 s.node=s.ctx.createScriptProcessor(2048,1,1)
 s.node.onaudioprocess=e=>capture(e.inputBuffer.getChannelData(0))
 }
''' +s[j:]
s=s.replace('      }, 35000);','      }, 60000);')
s=s.replace('            {devices.length > 0 && (','''            <label>Voice language
 <select aria-label="Voice language" value={language} onChange={e=>languageSet(e.target.value)}>
 <option value="mixed">English + हिंदी + Hinglish</option>
 <option value="indian">Indian English + हिंदी + Hinglish</option>
 <option value="english">English only</option>
 <option value="hindi">हिंदी only</option>
 </select></label>
 <label>Mic sensitivity · {sensitivity.toFixed(1)}×
 <input aria-label="Mic sensitivity" type="range" min="0.5" max="3" step="0.25" value={sensitivity} onChange={e=>sensitivitySet(+e.target.value)}/></label>
 {devices.length > 0 && (''')
s=s.replace('Try pause, resume, next, volume up or stop listening. Tap the mic\n              again to turn it off.','“Hey Aria, Kesariya chalao” · “हे आरिया, अगला गाना बजाओ” · “Volume kam karo”')
p.write_text(s)
p=Path('main.jsx')
s=p.read_text().replace('    player.volume = vol;\n  }, [vol]);','''    player.volume = vol*(listening?.25:1)
 },[vol,listening]);''')
s=s.replace('  const [focusOnly,','  const [listening,duck]=state(false)\n  const [focusOnly,')
s=s.replace('<Voice command={voice}', '<Voice duck={duck} command={voice}')
p.write_text(s)
p=Path('speech.mjs')
s=p.read_text().replace('"वॉल्यूम":"volume","वॉल्यूम":"volume",','"वॉल्यूम":"volume",').replace('"वॉल्युम":"volume","वॉल्यूम":"volume",','"वॉल्युम":"volume",').replace('aarya|aariya|aaryaa|aariya|a riya|a ria','aarya|aariya|aaryaa|a riya')
s=s.replace('const title=text.replace(start,\'\').replace(end,\'\')','const title=text.replace(start,\'\').replace(end,\'\').replace(/bach ke/g,"bachke")')
p.write_text(s)
