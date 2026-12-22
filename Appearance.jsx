import React, {useRef} from "react";
import {get,set,del} from "idb-keyval";

// Retain the original IndexedDB key so existing custom images survive the update.
const wallpaperKey="frost-wallpaper";
export function useWallpaper(){
  const [url,show]=React.useState("");
  const [busy,loading]=React.useState(true);
  const [message,notify]=React.useState("");
  React.useEffect(()=>{
    let active=true;
    get(wallpaperKey).then(file=>{
      if(active && file) show(URL.createObjectURL(file));
    }).catch(()=>{if(active)notify("Couldn’t load your background.")})
      .finally(()=>{if(active)loading(false)});
    return ()=>{active=false};
  },[]);
  React.useEffect(()=>()=>{if(url) URL.revokeObjectURL(url)},[url]);
  async function save(file){
    if(busy)return;
    loading(true);
    notify("");
    let preview="";
    try{
      if(file){
        if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>15*1024*1024){
          notify("Choose a JPG, PNG or WebP up to 15 MB.");
          return;
        }
        preview=URL.createObjectURL(file);
        const image=new Image();
        image.src=preview;
        await image.decode();
        await set(wallpaperKey,file);
      }else await del(wallpaperKey);
      show(preview);
    }catch{
      if(preview)URL.revokeObjectURL(preview);
      notify("Couldn’t save the background. Try a different image or check browser storage.");
    }finally{loading(false)}
  }
  return {url,busy,message,save};
}

export function Background({url,busy,message,save}){
  const picker=useRef(null);
  return <div className="wallpaper-options">
    {url && <img src={url} alt="Custom background"/>}
    <div><strong>Custom background</strong>
      <small>{url?"Saved on this device":"Using album lighting"}</small>
    </div>
    <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp"
      onChange={e=>{const file=e.target.files[0];e.target.value="";if(file)save(file)}}/>
    <button disabled={busy} onClick={()=>picker.current.click()}>{url?"Change image":"Choose image"}</button>
    {url && <button disabled={busy} onClick={()=>save(null)}>Remove</button>}
    {message && <small role="alert">{message}</small>}
  </div>
}
