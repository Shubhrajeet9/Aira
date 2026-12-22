import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import { fallbackFor } from "./audio";

// One WebGL context for all the fabric panels, including the album grid.
let renderer, scene, camera, mesh, frame;
const panels = new Set();
function setup() {
  if (renderer) return;
  renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  scene = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1.25, -1.25, 0.1, 10);
  camera.position.z = 4;
  const surface = new T.PlaneGeometry(2, 2.5, 120, 136);
  mesh = new T.Mesh(
    surface,
    new T.ShaderMaterial({
      transparent: true,
      uniforms: {
        art: { value: null },
        time: { value: 0 },
        fit: { value: new T.Vector2() },
      },
      vertexShader: `
 uniform float time;
 varying vec2 st;
 varying vec3 position3;
 void main(){
 st=uv;
 float x=uv.x,y=1.-uv.y;
 float breeze=sin(3.4*x-2.3*time+3.8*y);
 float wave=sin(16.*x+1.4*y+.8*y*breeze);
 float fold=sin(34.*x-.75*y+y*sin(time+4.*x));
 float depth=.047*wave+.014*fold+.11*y*breeze+.006*sin(76.*x+2.*y);
 vec3 p=position;
 p.z=depth;
 p.x=p.x*.94+.036*y*breeze+.018*y*wave;
 p.y=p.y*.938-.072*sin(3.14159*x)*(1.-y)+y*(.039*wave+.017*fold+.024*breeze);
 position3=p;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
      fragmentShader: `
 uniform sampler2D art;
 uniform vec2 fit;
 varying vec2 st;
 varying vec3 position3;
 void main(){
 vec3 normal=normalize(cross(dFdx(position3),dFdy(position3)));
 vec3 light=normalize(vec3(-.75,.6,1.));
 float lambert=max(dot(normal,light),0.);
 vec3 color=texture2D(art,(st-.5)*fit+.5).rgb;
 vec2 edge=min(st,1.-st)*vec2(1.,1.25);
 float hem=min(edge.x,edge.y);
 float thread=sin(st.x*2180.)*sin(st.y*2600.);
 color*=.52+.76*lambert+.026*thread;
 color+=.035*pow(lambert,8.);
 if(hem<.017)color*=.79;
 if(abs(hem-.013)<.0009&&fract((st.x+st.y)*180.)<.65)color+=.09;
 float eye=length(vec2(edge.x-.035,(1.-st.y)*1.25-.037));
 if(eye<.011)discard;
 if(eye<.021)color=vec3(.11+.65*pow(.5+.5*cos(eye*650.),2.));
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  scene.add(mesh);
}
function draw(ms) {
  for (const panel of panels) {
    if (!panel.visible || !panel.map || ms - panel.last < panel.interval)
      continue;
    panel.last = ms;
    const { canvas, map } = panel;
    const u = mesh.material.uniforms;
    u.time.value = ms / 1450;
    u.art.value = map;
    const ratio = map.image.width / map.image.height;
    u.fit.value.set(Math.min(1, 0.8 / ratio), Math.min(1, ratio / 0.8));
    if (renderer.domElement.width !== canvas.width)
      renderer.setSize(canvas.width, canvas.height, false);
    renderer.render(scene, camera);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(renderer.domElement, 0, 0);
    canvas.style.opacity = 1;
    canvas.previousElementSibling.style.visibility = "hidden";
  }
  if (panels.size) frame = requestAnimationFrame(draw);
}
export default function Flag({
  track,
  src = track.cover,
  large = false,
  active = true,
}) {
  const canvas = useRef();
  const [fallback, useFallback] = useState(false);
  useEffect(() => {
    if (!active || !canvas.current) return;
    try {
      setup();
    } catch {
      return;
    }
    const el = canvas.current;
    const panel = {
      canvas: el,
      visible: true,
      last: -1000,
      interval: large ? 32 : 95,
    };
    const observer = new IntersectionObserver(
      ([entry]) => (panel.visible = entry.isIntersecting),
    );
    observer.observe(el);
    const options = [
      ...new Set([
        src,
        track.cover,
        ...(track.covers || []),
        fallbackFor(track.id),
      ]),
    ]
      .filter(Boolean)
      .map((u) =>
        /^https:\/\/[^/]*(googleusercontent|ytimg|ggpht)\.com\//.test(u)
          ? "/api/img?u=" + encodeURIComponent(u)
          : u,
      );
    const loader = new T.TextureLoader();
    function load() {
      if (!options.length || !panels.has(panel)) return;
      loader.load(
        options.shift(),
        (map) => {
          if (!panels.has(panel)) {
            map.dispose();
            return;
          }
          map.colorSpace = T.SRGBColorSpace;
          map.anisotropy = 4;
          panel.map = map;
        },
        undefined,
        load,
      );
    }
    el.style.opacity = 0;
    el.previousElementSibling.style.visibility = "visible";
    panels.add(panel);
    load();
    if (panels.size === 1) frame = requestAnimationFrame(draw);
    return () => {
      observer.disconnect();
      panels.delete(panel);
      panel.map?.dispose();
      el.style.opacity = 0;
      el.previousElementSibling.style.visibility = "visible";
      if (!panels.size) cancelAnimationFrame(frame);
    };
  }, [src, active, large, track.id]);
  return (
    <span className="fabric">
      <img
        src={fallback ? fallbackFor(track.id) : src}
        onError={() => useFallback(true)}
        alt={track.title}
      />
      <canvas
        ref={canvas}
        width={large ? 1080 : 400}
        height={large ? 1350 : 500}
        aria-hidden="true"
      />
    </span>
  );
}
