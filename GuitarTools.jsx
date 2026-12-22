import React,{useState} from "react";
import {shape} from "./chords.mjs";
import {fingerings,rhythmFor} from "./guitar-shapes.mjs";

function Diagram({name,capo}) {
  const frets=fingerings[name];
  if (!frets) return <small role="status">Diagram unavailable for {name}.</small>;
  const start=Math.max(1,Math.max(...[...frets].map(n=>Number(n)||0))-3);
  const label=name+" · "+[...frets].join(" ")+" · low E to high E";
  return <div className="chord-grid">
    <svg viewBox="0 0 136 114" role="img" aria-label={label}>
      {[0,1,2,3,4].map(i=><path key={i} d={`M32 ${21+i*21}h90`}
        stroke="#ffffff73" strokeWidth={!i && start===1 ? 4:1}/>)}
      <text x="2" y="35">{start}fr</text>
      {[...frets].map((f,i)=><g key={i} transform={`translate(${32+18*i} 0)`}>
        <path d="M0 21V105" stroke="#ffffff75" strokeWidth={1.5-i*.14}/>
        {f==="x" || f==="0" ? <text y="13" textAnchor="middle">{f==="x"?"×":"○"}</text> :
          <circle cy={21+(Number(f)-start+.5)*21} r="6.2" fill="var(--a)"/>}
      </g>)}
    </svg>
    <div><b>{name}</b><code>{[...frets].join(" ")}</code>
      <small>Low E → high E<br/>× mute · ○ open<br/>{capo ? "Frets from capo "+capo : "Frets from nut"}</small>
    </div>
  </div>;
}

export function GuitarTools(props) {
  const {chart,current,guide,sheet,custom,capo}=props;
  const [selected,setSelected]=useState("");
  const symbols=chart ? chart.rows.map(r=>r.chord) : custom ? [...custom.lines.values()].flatMap(s=>s.chords)
    : guide ? guide.sections.flatMap(s=>s.chords) : sheet ? sheet.groups.flatMap(([,seq])=>seq) : [];
  const choices=[...new Set(symbols.filter(c=>c && c!=="N"))];
  const choice=choices.includes(selected) ? selected : chart ? current : choices[0];
  const rhythm=rhythmFor(props);
  return <>
    {choices.length>0 && <details className="guitar-detail">
      <summary>Chord diagrams</summary>
      <select aria-label="Diagram shape" value={choices.includes(selected)?selected:chart?"":choices[0]}
        onChange={e=>setSelected(e.target.value)}>
        {chart && <option value="">Follow current chord</option>}
        {choices.map(c=><option key={c} value={c}>{shape(c,capo)}</option>)}
      </select>
      {choice && choice!=="N" ? <Diagram name={shape(choice,capo)} capo={capo}/> :
        <small>{choice==="N" ? "Rest" : "No current shape."}</small>}
    </details>}
    {rhythm ? <details className="guitar-detail">
      <summary>Strumming · Suggested</summary>
      <small>{rhythm.label}</small>
      {rhythm.bars.map(bar=><div className="strum" key={bar} aria-label={bar}>
        {bar.split(" ").map((group,i)=><span key={i}>{[...group].map((s,j)=>
          <b className={rhythm.accents && !j?"accent":""} key={j}>{s==="D"?"↓":"↑"}</b>)}</span>)}
      </div>)}
      <small>↓ Down · ↑ Up. {rhythm.note} Suggested arrangement, unverified for this recording.</small>
      <a href={rhythm.url} target="_blank" rel="noopener noreferrer">{rhythm.source} ↗</a>
    </details> : <small className="no-strum">No verified strumming pattern for this arrangement.</small>}
  </>;
}
