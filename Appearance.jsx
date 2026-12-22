import React, {useRef} from "react";
import {get,set,del} from "idb-keyval";
import {ChevronLeft,ChevronRight,Play,Pause,Headphones} from "lucide-react";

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

export function ClassicHome({songs,following,recent,play,artist,heart,status,gallery,discover,current,playing}) {
  const rail=useRef(null);
  const artists=[...new Map(songs.filter(s=>s.artist).map(s=>[(s.catalogArtist||s.artist).split(",")[0].trim(),s])).entries()];
  const scroll=dir=>rail.current?.scrollBy({left:dir*rail.current.clientWidth*.78,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  const art=s=><img src={s.cover || "0.jpg"} alt="" onError={e=>{if(!e.target.src.endsWith("/0.jpg"))e.target.src="0.jpg"}}/>;
  const artistRow=(title,items)=><div>
    <h2>{title}</h2>
    <div className="faces">{items.map(([name,s])=>
      <button key={s.id} title={name} onClick={()=>artist(name)}>{art(s)}<strong>{name}</strong><small><Headphones size={13}/> Artist</small></button>)}</div>
    {!items.length && <p>Artists appear here as you listen.</p>}
  </div>;
  return <div className="home-dashboard">
    <div className="between"><h2>Top Recommendation</h2>
      <button className="gallery-link" onClick={gallery}>Cards &amp; Flags</button>
      <button disabled={!songs.length} aria-label="Previous recommendations" onClick={()=>scroll(-1)}><ChevronLeft/></button>
      <button disabled={!songs.length} aria-label="Next recommendations" onClick={()=>scroll(1)}><ChevronRight/></button>
    </div>
    {songs.length ? <div className="recommend" ref={rail}>{songs.map((s,i)=>
      <button key={s.id} onClick={()=>play(s,songs.slice(i+1))}>{art(s)}<strong>{s.title}</strong><small>{s.catalogArtist||s.artist}</small></button>
    )}</div> : <div className="welcome"><p>{status || "Choose music to start your recommendations."}</p><button onClick={discover}>Browse trending</button></div>}
    <div className="home-dashboard-bottom">
      <div>
        {artistRow("Featured Artists",artists)}
        {!!following.length && artistRow("Following Artists",following.map(s=>[s.artist,s]))}
      </div>
      <div><h2>{recent.length?"Continue Playing":"Start Listening"}</h2>
        {(recent.length?recent:songs).slice(0,2).map(s=><div className="resume" key={s.id}>
          <button onClick={()=>play(s)}>{art(s)}<span><strong>{s.title}</strong><small>{s.catalogArtist||s.artist}</small></span>{playing&&current===s.id?<Pause/>:<Play/>}</button>{heart(s.id)}
        </div>)}
        {!recent.length&&!songs.length&&<p>Search for a song above.</p>}
      </div>
    </div>
  </div>
}
