let api;
function youtube(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!api)api=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    const timeout=setTimeout(failed,14000);
    function failed(){
      clearTimeout(timeout);
      script.remove();
      api=null;
      reject(new Error("YouTube could not load. Check your connection."));
    }
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);resolve(window.YT)};
    script.onerror=failed;
    script.src="https://www.youtube.com/iframe_api";
    document.head.append(script);
  });
  return api;
}

// Phones show media controls (notification, lock screen, headphones) for the
// page that holds the sound. YouTube's player is its own page, so Chrome showed
// YouTube's controls, without next and previous. While a YouTube song plays,
// ARIA plays a silent sound of its own, and Chrome shows ARIA's controls.
const chromium=/Chrome\//.test(navigator.userAgent) && "mediaSession" in navigator;
function silence(){
  const rate=8000,length=rate*10,view=new DataView(new ArrayBuffer(44+length)); // Chrome ignores sounds under 5 s
  const text=(at,s)=>[...s].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));
  text(0,"RIFF");view.setUint32(4,36+length,true);text(8,"WAVEfmt ");view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate,true);
  view.setUint16(32,1,true);view.setUint16(34,8,true);text(36,"data");view.setUint32(40,length,true);
  new Uint8Array(view.buffer,44).fill(128);
  const sound=document.createElement("audio");
  sound.loop=true;
  sound.src=URL.createObjectURL(new Blob([view],{type:"audio/wav"}));
  return sound;
}

// One native audio element and one opt-in visible YouTube player share ARIA's transport.
export class Engine {
  constructor() {
    this.used=false; // has anything been played since ARIA opened?
    this.listening=false;
    this.dim=1; // fades between songs: 0 is silent
    const audio=this.audio=new Audio();
    audio.preload="none";
    audio.crossOrigin="anonymous";
    for(const name of ["timeupdate","playing","pause","ended","error","waiting","seeking","seeked","canplay"]) {
      audio.addEventListener(name,event=>{
        if(this.video)return;
        if(name==="waiting" || name==="seeking") this.onbuffering?.(true);
        if(["playing","canplay","seeked","pause","ended","error"].includes(name)) this.onbuffering?.(false);
        if(name==="pause" && !audio.ended)this.stopped();
        if(name==="error" || name==="ended")this.wanted=false;
        if(name==="playing") this.onplay?.();
        else this["on"+name]?.(event);
      });
    }
  }
  // Does the listener want music now? Stays true when the phone pauses it because
  // ARIA left the screen, so it can carry on when ARIA is opened again.
  get wanted(){return this.listening}
  set wanted(value){if(this.listening!==value){this.listening=value;this.onwanted?.(value)}}
  stopped(){if(!document.hidden)this.wanted=false}
  controls(on){
    if(!chromium)return;
    if(on)(this.silent??=silence()).play().catch(()=>{});
    else this.silent?.pause();
  }
  get src(){return this.video ? "embed:"+this.video : this.audio.getAttribute("src") || ""}
  set src(value){
    this.onbuffering?.(false);
    const video=/^embed:([\w-]{11})$/.exec(value)?.[1];
    // Chrome won't start a new player while ARIA is minimized, so the next song
    // goes into the player that's already there.
    if(video && this.ready)this.reuse();
    else this.destroyVideo();
    this.audio.pause();
    this.video=video;
    this.dim=0;this.fade=1; // the player may still be turned down from the last song's fade
    this.offset=0;
    if(!value)this.wanted=false;
    if(!this.video)this.controls(false);
    if(value && !this.video && !value.startsWith("yt:"))this.audio.src=value;
    else {this.audio.removeAttribute("src");this.audio.load()}
  }
  // Chrome lets a page's first video sound only if it loads right after a click,
  // with the page on screen. Start the waiting song silently and pause it again,
  // so Play works later from the mini Walkman. Settles when that's done.
  warm(){
    if(!this.video||this.frame||document.hidden)return Promise.resolve();
    return new Promise(done=>{
      this.warming=this.muted=true;
      this.onwarm=done;
      setTimeout(done,4000); // a click counts for 5 seconds, and the window needs it
      this.load().catch(done);
    });
  }
  warmed(){
    this.warming=false;
    this.onwarm?.();
    if(this.muted){this.muted=false;this.frame?.unMute?.()}
  }
  reuse(){
    clearTimeout(this.startTimer);
    this.warmed();
    this.queued=true;   // load the new song on play()
    this.fresh=false;   // the player still reports the old song's time and length
    this.settling=true; // and may still report that it ended
    this.active=false;
    this.place=0;this.lost=false;
  }
  destroyVideo(){
    clearInterval(this.timer);
    clearTimeout(this.loadTimer);
    clearTimeout(this.startTimer);
    this.token={};
    this.warming=this.muted=false;
    this.frame?.destroy?.();
    this.frame=null;
    this.video=null;
    this.active=this.ready=this.queued=this.fresh=this.settling=false;
    this.place=0;this.lost=false;
    this.host?.replaceChildren();
  }
  async play(){
    this.wanted=this.used=true;
    if(!this.video)return this.audio.play();
    this.warmed();
    if(this.queued){
      this.queued=false;
      this.onbuffering?.(true);
      this.frame.loadVideoById({videoId:this.video,startSeconds:this.offset});
      this.watch(this.frame);
      this.expectStart();
      return;
    }
    if(this.frame?.playVideo){this.frame.playVideo();this.expectStart();return}
    if(document.hidden)this.onoffscreen?.();
    this.onbuffering?.(true);
    return this.load();
  }
  async load(){
    const token=this.token,video=this.video;
    const YT=await youtube();
    if(token!==this.token||this.frame)return;
    const node=document.createElement("div");
    this.host.replaceChildren(node);
    const fail=message=>{
      if(token!==this.token)return;
      clearTimeout(this.loadTimer);
      clearInterval(this.timer);
      this.active=false;
      this.wanted=false;
      this.controls(false);
      this.onbuffering?.(false);
      this.onpause?.();
      this.onVideoError?.(message);
    };
    this.loadTimer=setTimeout(()=>fail("Player timed out. Try again."),18000);
    this.frame=new YT.Player(node,{videoId:video,width:"100%",height:"100%",
      playerVars:{origin:location.origin,playsinline:1,controls:1},
      events:{
        onReady:({target})=>{
          if(token!==this.token)return;
          clearTimeout(this.loadTimer);
          this.ready=true;
          target.setVolume(this.volume*this.dim*100);
          if(this.offset)target.seekTo(this.offset,true);
          if(this.warming)target.mute();
          target.playVideo();
          if(!this.warming)this.expectStart();
          this.watch(target);
        },
        onStateChange:({data})=>{
          if(token!==this.token||this.queued)return;
          if(this.warming){
            if(data===1){this.frame.pauseVideo();this.frame.seekTo(this.offset,true);this.warmed()}
            return;
          }
          if(this.settling){
            if(data===0||data===2)return; // about the previous song
            this.settling=false;
          }
          if(data===1)this.fresh=true;
          this.onbuffering?.(data===3);
          // On phones YouTube's player shuts down when ARIA leaves the screen and
          // forgets where it was. Remember for it, and go back there on return.
          const at=this.frame?.getCurrentTime?.()||0;
          if(data===2 && at<1 && this.place>2)this.lost=true;
          if(data===1 && this.lost){this.lost=false;if(at<this.place-2)this.frame.seekTo(this.place,true)}
          if(data===1){clearTimeout(this.startTimer);this.active=true;this.quiet=false;this.controls(true);this.onplay?.()}
          if(data===2||data===0){
            this.active=false;this.onpause?.();this.ontimeupdate?.();
            if(data===2){this.stopped();this.controls(false)}
            else {
              this.wanted=false;
              this.onended?.();
              if(!this.wanted)this.controls(false); // otherwise the next song takes over
            }
          }
        },
        onAutoplayBlocked:()=>{if(token===this.token)this.warming?this.warmed():this.needTap()},
        onError:({data})=>fail([101,150].includes(data)?"The owner has disabled embedding. Choose another version.":"YouTube playback unavailable ("+data+"). Try another version.")
      }});
  }
  watch(frame){
    clearInterval(this.timer);
    this.timer=setInterval(()=>{
      if(frame!==this.frame||!this.active)return;
      this.place=frame.getCurrentTime?.()||this.place;
      this.ontimeupdate?.();
    },400);
  }
  // Phones may refuse to start sound without a tap inside YouTube's player.
  // Some report it (onAutoplayBlocked); others just never start.
  expectStart(){
    clearTimeout(this.startTimer);
    const token=this.token;
    this.startTimer=setTimeout(()=>{
      if(token===this.token && !this.active && [-1,2,5].includes(this.frame?.getPlayerState?.()))this.needTap();
    },5000);
  }
  needTap(){
    clearTimeout(this.startTimer);
    this.onbuffering?.(false);
    if(this.quiet){ // carrying on after a restart was refused: wait at the same place
      const place=this.currentTime,src=this.src;
      this.src="";this.src=src;this.offset=place;
      this.wanted=this.quiet=false;
      return;
    }
    this.onNeedTap?.();
  }
  pause(){
    this.onstop?.();
    this.wanted=false;
    clearTimeout(this.startTimer);
    if(!this.video)return this.audio.pause();
    this.frame?.pauseVideo?.();
    // While it's loading, YouTube doesn't report the pause.
    if(this.active){this.active=false;this.controls(false);this.onpause?.()}
  }
  get paused(){return this.video?!this.active:this.audio.paused}
  get currentTime(){return this.video?(this.lost?this.place:this.fresh&&this.frame.getCurrentTime()||this.offset):this.audio.currentTime}
  set currentTime(value){
    if(this.video){this.offset=this.place=value;if(!this.queued)this.frame?.seekTo?.(value,true);this.ontimeupdate?.()}
    else this.audio.currentTime=value;
  }
  get duration(){return this.video?(this.fresh?this.frame.getDuration():NaN):this.audio.duration}
  get volume(){return this.audio.volume}
  set volume(value){this.audio.volume=value;this.frame?.setVolume?.(value*this.dim*100)}
  // YouTube's player takes only a volume, so this is how its songs fade.
  get fade(){return this.dim}
  set fade(value){if(value!==this.dim){this.dim=value;this.frame?.setVolume?.(this.volume*value*100)}}
}
