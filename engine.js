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

// One native audio element and one opt-in visible YouTube player share ARIA's transport.
export class Engine {
  constructor() {
    const audio=this.audio=new Audio();
    audio.preload="none";
    audio.crossOrigin="anonymous";
    for(const name of ["timeupdate","playing","pause","ended","error","waiting","seeking","seeked","canplay"]) {
      audio.addEventListener(name,event=>{
        if(this.video)return;
        if(name==="waiting" || name==="seeking") this.onbuffering?.(true);
        if(["playing","canplay","seeked","pause","ended","error"].includes(name)) this.onbuffering?.(false);
        if(name==="playing") this.onplay?.();
        else this["on"+name]?.(event);
      });
    }
  }
  get src(){return this.video ? "embed:"+this.video : this.audio.getAttribute("src") || ""}
  set src(value){
    this.onbuffering?.(false);
    this.destroyVideo();
    this.audio.pause();
    this.video=/^embed:([\w-]{11})$/.exec(value)?.[1];
    this.offset=0;
    if(value && !this.video && !value.startsWith("yt:"))this.audio.src=value;
    else {this.audio.removeAttribute("src");this.audio.load()}
  }
  destroyVideo(){
    clearInterval(this.timer);
    clearTimeout(this.loadTimer);
    clearTimeout(this.startTimer);
    this.token={};
    this.frame?.destroy?.();
    this.frame=null;
    this.video=null;
    this.active=false;
    this.host?.replaceChildren();
  }
  async play(){
    if(!this.video)return this.audio.play();
    if(this.frame?.playVideo){this.frame.playVideo();this.expectStart();return}
    const token=this.token,video=this.video;
    this.onbuffering?.(true);
    const YT=await youtube();
    if(token!==this.token||this.frame)return;
    const node=document.createElement("div");
    this.host.replaceChildren(node);
    const fail=message=>{
      if(token!==this.token)return;
      clearTimeout(this.loadTimer);
      clearInterval(this.timer);
      this.active=false;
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
          target.setVolume(this.volume*100);
          if(this.offset)target.seekTo(this.offset,true);
          target.playVideo();
          this.expectStart();
          this.timer=setInterval(()=>{
            if(token!==this.token||!this.active)return;
            this.ontimeupdate?.();
          },400);
        },
        onStateChange:({data})=>{
          if(token!==this.token)return;
          this.onbuffering?.(data===3);
          if(data===1){clearTimeout(this.startTimer);this.active=true;this.onplay?.()}
          if(data===2||data===0){
            this.active=false;this.onpause?.();this.ontimeupdate?.();
            if(data===0)this.onended?.();
          }
        },
        onAutoplayBlocked:()=>{if(token===this.token)this.needTap()},
        onError:({data})=>fail([101,150].includes(data)?"The owner has disabled embedding. Choose another version.":"YouTube playback unavailable ("+data+"). Try another version.")
      }});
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
    this.onNeedTap?.();
  }
  pause(){clearTimeout(this.startTimer);if(this.video)this.frame?.pauseVideo?.();else this.audio.pause()}
  get paused(){return this.video?!this.active:this.audio.paused}
  get currentTime(){return this.video?(this.frame?.getCurrentTime?.()||this.offset):this.audio.currentTime}
  set currentTime(value){
    if(this.video){this.offset=value;this.frame?.seekTo?.(value,true);this.ontimeupdate?.()}
    else this.audio.currentTime=value;
  }
  get duration(){return this.video?this.frame?.getDuration?.():this.audio.duration}
  get volume(){return this.audio.volume}
  set volume(value){this.audio.volume=value;this.frame?.setVolume?.(value*100)}
}
