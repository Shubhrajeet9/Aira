import {useEffect} from "react";
import {createPortal} from "react-dom";

// A small Walkman that stays on top of the desktop while ARIA is minimized.
// Chrome and Edge on computers can do this. The window belongs to ARIA's page:
// it needs a click to open, and it closes when ARIA is closed.
export const canFloat="documentPictureInPicture" in window;

export async function openMini(){
  const mini=await window.documentPictureInPicture.requestWindow({width:460,height:300});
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
  doc.body.className="mini-walkman";
  return mini;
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
  return createPortal(children,mini.document.body);
}
