import {useEffect} from "react";
import {createPortal} from "react-dom";
import {Maximize2,X} from "lucide-react";

// A small Walkman that stays on top of the desktop while ARIA is minimized.
// Chrome and Edge on computers can do this. The window belongs to ARIA's page:
// it needs a click to open, and it closes when ARIA is closed.
// ARIA for Windows (desktop/) opens a bare window instead, which outlives ARIA's.
export const desktop=window.ariaDesktop;
if(desktop?.bar)document.documentElement.classList.add("desktop-bar"); // shell.css
export const canFloat=!!desktop||"documentPictureInPicture" in window;
let current=null;
export const miniOpen=()=>!!current && !current.closed;

export async function openMini(){
  const mini=desktop ? window.open("about:blank","aria-mini")
    : await window.documentPictureInPicture.requestWindow({width:460,height:300});
  if(!mini)throw new Error("No window");
  current=mini;
  const doc=mini.document;
  doc.title="ARIA";
  doc.documentElement.lang=document.documentElement.lang;
  // Copy the loaded styles, so the window never waits for the network.
  const base=doc.createElement("base"),style=doc.createElement("style");
  base.href=location.href;
  style.textContent=[...document.styleSheets].flatMap(sheet=>{
    try{return [...sheet.cssRules].map(rule=>rule.cssText)}catch{return []} // another site's, such as an extension
  }).join("\n");
  doc.head.append(base,style);
  doc.body.className="mini-walkman"+(desktop?" desktop":"");
  return mini;
}

// What a title bar would do, for the window without one.
function WindowKeys({close}){
  const pull=phase=>e=>{
    if(phase==="start")e.currentTarget.setPointerCapture(e.pointerId);
    else if(!e.currentTarget.hasPointerCapture(e.pointerId) && phase==="move")return;
    desktop.resize(phase);
  };
  return <>
    <div className="window-keys">
      <button title="Open ARIA" aria-label="Open ARIA" onClick={()=>desktop.open()}><Maximize2/></button>
      <button title="Close" aria-label="Close Walkman" onClick={close}><X/></button>
    </div>
    <div className="window-grip" title="Drag to resize" onPointerDown={pull("start")} onPointerMove={pull("move")}
      onPointerUp={pull("end")} onPointerCancel={pull("end")}/>
  </>;
}

export default function MiniWalkman({mini,closed,toggle,skip,children}){
  useEffect(()=>{
    mini.addEventListener("pagehide",closed);
    return ()=>mini.removeEventListener("pagehide",closed);
  },[mini]);
  useEffect(()=>()=>mini.close(),[mini]);
  useEffect(()=>{
    function key(e){
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.closest("input,[role=slider]"))return;
      if(e.code==="Space" && !e.target.closest("button"))toggle();
      else if(e.key==="ArrowRight")skip(5);
      else if(e.key==="ArrowLeft")skip(-5);
      else return;
      e.preventDefault();
    }
    mini.addEventListener("keydown",key);
    return ()=>mini.removeEventListener("keydown",key);
  });
  return createPortal(<>{children}{desktop && <WindowKeys close={()=>mini.close()}/>}</>,mini.document.body);
}
