import React, {useEffect,useMemo,useRef,useState} from "react";
import {Heart} from "lucide-react";
import "./tactile.css";

const clamp = n => Math.max(0,Math.min(100,Math.round(n)));
const digits = n => String(n).padStart(2,"0");

function Dial({volume,setVolume}){
  const drag=useRef(null);
  const level=clamp(volume*100);
  function adjust(n){setVolume(clamp(n)/100)}
  function move(e){
    const d=drag.current;
    if(!d || e.pointerId!==d.id)return;
    if(d.center) adjust(d.start+(d.y-e.clientY)*.65);
    else {
      const angle=Math.atan2(e.clientY-d.cy,e.clientX-d.cx);
      const delta=angle-d.angle;
      d.angle=angle;
      d.value=Math.min(100,Math.max(0,d.value+Math.atan2(Math.sin(delta),Math.cos(delta))*100/(Math.PI*1.5)));
      adjust(d.value);
    }
  }
  return <div className="dial-block">
    <svg className="graduations" aria-hidden="true" viewBox="0 0 140 140">
      {Array.from({length:41},(_,i)=><line key={i} transform={`rotate(${-135+i*6.75} 70 70)`}
        x1="70" x2="70" y1="2" y2={i%5?8:13} stroke="currentColor" strokeWidth="1.8"/>)}
    </svg>
    <div className="dial" role="slider" tabIndex={0} aria-label="Volume" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={level} aria-valuetext={level+" percent"} title="Volume · Turn the rim or drag up and down"
      onKeyDown={e=>{
        const values={ArrowRight:level+1,ArrowUp:level+1,ArrowDown:level-1,ArrowLeft:level-1,PageUp:level+10,PageDown:level-10,Home:0,End:100};
        if(Object.hasOwn(values,e.key)){e.preventDefault();adjust(values[e.key])}
      }}
      onPointerDown={e=>{
        if(!e.isPrimary || e.button!==0)return;
        const node=e.currentTarget,box=node.getBoundingClientRect();
        node.focus({preventScroll:true});
        node.setPointerCapture(e.pointerId);
        const cx=box.left+box.width/2,cy=box.top+box.height/2;
        drag.current={id:e.pointerId,cx,cy,start:level,value:level,y:e.clientY,
          center:Math.hypot(e.clientX-cx,e.clientY-cy)<box.width*.26,angle:Math.atan2(e.clientY-cy,e.clientX-cx)};
      }}
      onPointerMove={move} onLostPointerCapture={()=>{drag.current=null}}>
      <div className="dial-face" style={{transform:"rotate("+(-135+level*2.7)+"deg)"}}/>
    </div>
    <span>VOL {digits(level)}</span>
  </div>
}

const count=100;
function Bars({track,analyser,time,duration,playing}){
  // Graphic envelope for unplayed portions of remote tracks.
  const outline=useMemo(()=>{
    let seed=Array.from(String(track.id)).reduce((x,c)=>Math.imul(x,31)+c.charCodeAt(0),1);
    return Array.from({length:count},(_,i)=>{
      seed=Math.imul(1664525,seed)+1013904223|0;
      const peak=[33,41,59,67].reduce((n,c)=>n+Math.exp(-((i-c)**2)/14),0);
      return .13+(.2+peak*.54)*(.38+.62*(seed>>>0)/4294967296);
    });
  },[track.id]);
  const [decoded,update]=useState(null);
  const amplitudes=useRef([]);
  useEffect(()=>{
    if(!track.file || track.file.size>32000000 || duration>600)return;
    let active=true;
    (async()=>{
      const audio=new OfflineAudioContext(1,1,8000);
      const buffer=await audio.decodeAudioData(await track.file.arrayBuffer());
      if(!active)return;
      const pcm=buffer.getChannelData(0);
      const bins=Array.from({length:count},(_,i)=>{
        let total=0;
        const size=Math.floor(pcm.length/count);
        for(let j=i*size;j<(i+1)*size;j++)total+=pcm[j]*pcm[j];
        return Math.sqrt(total/(size||1));
      });
      const max=Math.max(.01,...bins);
      update(bins.map(n=>.06+.85*n/max));
    })().catch(()=>{});
    return ()=>{active=false};
  },[track.file]);
  useEffect(()=>{
    if(!analyser||!playing||decoded||!duration)return;
    const data=new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    const rms=Math.sqrt(data.reduce((a,x)=>a+x*x,0)/data.length);
    const i=Math.floor(time/duration*count);
    amplitudes.current[i]=Math.max(amplitudes.current[i]||0,Math.min(.95,.09+3*rms));
  },[analyser,time,duration,playing,decoded]);
  return <div className="sound-bars" aria-hidden="true">
    {outline.map((n,i)=><i key={i} style={{"--bar":i+"%",height:100*(decoded?.[i]??amplitudes.current[i]??n)+"%"}}/>)}
  </div>
}

export default function Tactile({track,cover,retry,playing,time,duration,analyser,controls,seekBar,volume,setVolume,like,liked,position,total,expand}){
  const [,prev,play,next,repeat]=React.Children.toArray(controls.props.children);
  function push(event){
    const button=event.target.closest(".transport-well button,.repeat-bed button");
    if(!button)return;
    button.classList.add("pushed");
    setTimeout(()=>button.classList.remove("pushed"),125);
  }
  return <div className="hardware-stage">
    <div className="hardware" onClickCapture={push} role="group" aria-label="ARIA stereo">
      <div className="hardware-head">
        <div className="stereo-brand"><span aria-hidden="true"><i/><i/><i/><i/><i/></span>ARIA</div>
        <div className="perforations"/>
        <div className="stereo-status" data-lit={playing}><i/>STEREO　/　01</div>
      </div>
      <div className="bezel"><div className="readout">
        <button className="sleeve" onClick={expand} aria-label="Expand cover">
          <img key={track.id} src={cover} alt={track.title} onError={e=>retry(e.currentTarget,track)} style={{animationPlayState:"running,"+(playing?"running":"paused")}}/>
        </button>
        <div className="screen-right">
          <div className="screen-label"><span>● NOW PLAYING</span><span>{digits(position)} / {digits(total)}</span></div>
          <div key={"song-"+track.id} aria-live="polite" className="screen-song">
            <strong title={track.title}>{track.title}</strong>
            <small title={track.artist}>{track.artist}</small>
          </div>
          <button className="stereo-heart" disabled={!track.id} aria-label={liked?"Unlike":"Like"} aria-pressed={liked} onClick={like}><Heart/></button>
          {React.cloneElement(seekBar,{wave:<Bars key={track.id} {...{track,analyser,time,duration,playing}}/>})}
        </div>
      </div></div>
      <div className="transport-well">{prev}{play}{next}</div>
      <div className="repeat-bed">{repeat}</div>
      <Dial volume={volume} setVolume={setVolume}/>
    </div>
  </div>
}
