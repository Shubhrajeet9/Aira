import {spokenWords,normalizeTitle,hindiHint,titleHint} from "./speech.mjs";

export function searchTerm(q) {
  const raw=normalizeTitle(hindiHint(q)||spokenWords(q)).trim();
  const hint=titleHint(raw);
  return (hint && hint.score<1 ? hint.title : raw).replace(/\s+by\s+/i," ");
}

const clean=s=>(s||"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
export const performer=a=>(a?.catalogArtist||a?.radioArtist||a?.artist||"").split(/, | & /)[0];
export const identity=a=>clean(a?.catalogTitle||a?.title).replace(/\b(official|lyrics|video|audio|hd)\b/g,"").trim();
export function blocked(a,hidden){
  return !!(hidden.includes(a.id)||hidden.includes("@"+clean(performer(a))));
}
export const artistKey=a=>"@"+clean(performer(a));

export function stationFor(seed,songs,{past,likes,find,dial,score,hidden,recentQueries=[]}){
  const names=new Map();
  for(const id of new Set([...likes,...past.slice(0,30)])){
    const a=find(id);
    if(!a)continue;
    const key=artistKey(a);
    names.set(key,(names.get(key)||0)+Math.max(-2,Math.min(3,score(id))));
  }
  const recent=[seed,...past.slice(0,16).map(find)].filter(Boolean);
  const seen=new Set(recent.map(identity));
  const choices=[];
  const seedArtist=artistKey(seed);
  for(const a of songs){
    if(!a?.src||/\b(reaction|tutorial|review|interview|podcast)\b/i.test(a.title)||a.id===seed.id||blocked(a,hidden)||seen.has(identity(a)))continue;
    const same=artistKey(a)===seedArtist && seedArtist!=="@unknown artist";
    const scene=seed.region && seed.region===a.region;
    const genre=seed.genre && seed.genre===a.genre;
    if(seed.region && !scene && !same)continue;
    if(!same&&!scene&&!genre&&!a.related&&!a.radioArtist)continue;
    const familiarity=Math.min(5,names.get(artistKey(a))||0);
    const reason=a.radioMatch?"From song radio":same?"More from "+performer(seed):scene?"Similar "+a.region+" music":genre?"More "+a.genre:"Related to "+seed.title;
    const searched=recentQueries.some(q=>clean(q).includes(clean(performer(a))) && performer(a).length>3);
    const weight=Number(searched)+(a.radioMatch?10:0)+Number(!!same)*(8-dial*.065)+Number(!!scene)*4+Number(!!genre)*2+
       (seed.mood&&seed.mood===a.mood?1:0)+(a.related?1:0)+score(a.id)+
       familiarity*(1-dial/100)+(past.includes(a.id)?0:dial/30)-(a.variant?3:0);
    choices.push({a,weight,reason});
  }
  const result=[];
  while(choices.length&&result.length<20){
    const previous=result.at(-1)?.a||seed;
    const value=x=>x.weight-(artistKey(previous)===artistKey(x.a)?4:0);
    choices.sort((a,b)=>value(b)-value(a));
    const item=choices.shift(), key=identity(item.a);
    if(!key||seen.has(key))continue;
    result.push(item);
    seen.add(key);
  }
  return result;
}
export function mixes({history,station,trending,seed,score,hidden,now=new Date()}){
  const list=[],day=Math.floor((now.getTime()-now.getTimezoneOffset()*60000)/86400000);
  const add=(title,items)=>{
    const tracks=[...new Map(items.filter(a=>a?.src&&!blocked(a,hidden)).map(a=>[a.id,a])).values()].slice(0,14);
    if(tracks.length>=2)list.push({title,tracks});
  };
  const cycle=(items,n)=>items.length?items.slice(n%items.length).concat(items.slice(0,n%items.length)):[];
  const favorites=history.filter(a=>score(a.id)>0).sort((a,b)=>score(b.id)-score(a.id));
  const fresh=station.filter(a=>!history.some(h=>h.id===a.id));
  if(seed?.id)add("Because you played "+(seed.catalogTitle||seed.title),station);
  if(history.length>=3){
    add("Your daily mix",cycle([...favorites.slice(0,5),...fresh.slice(0,6)],day));
    add("On repeat",favorites.filter(a=>score(a.id)>=2));
    add("Discover weekly",cycle(fresh,Math.floor(day/7)));
    add("Forgotten favorites",favorites.filter(a=>history.indexOf(a)>=12));
    if(now.getHours()>=21||now.getHours()<5)add("Late night",station.concat(history).filter(a=>/peaceful|easygoing|melancholy|chill/i.test(a.mood)));
  }
  for(const region of ["Hindi","Punjabi","Marathi","Tamil","Telugu"]){
    add(region+" mix",station.concat(history).filter(a=>a.region===region));
  }
  add("Recently released on Audius",trending.concat(station).filter(a=>Date.parse(a.release)<=now && now-Date.parse(a.release)<30*86400000));
  return list;
}
