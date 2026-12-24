"use client";

import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig as useReducedMotion, // also ARIA's own "Less motion"
  useTransform,
  type MotionStyle,
  type MotionValue,
} from "motion/react";

// --- coverflow.config.ts ---
/**
 * Every number that changes how the cover flow looks, moves or sounds lives in this file.
 * Nothing else in the component hardcodes a duration, distance, angle or volume, so you can
 * tune the whole feel from one place. Lengths written as plain decimals are measured in
 * "card widths" (1 = one card width), which keeps the layout responsive without measuring.
 */

/** One container-width band and how many covers sit fully visible inside it. */
export interface CoverFlowWidthBand {
  /** Smallest container width, in CSS pixels, that this band applies to. */
  readonly minWidth: number;
  /** How many covers stay fully visible at this width. */
  readonly visible: number;
}

/** The shape of the whole cover flow config. */
export interface CoverFlowConfig {
  /** Card width. A CSS length, so it can use `cqw` (a percentage of this component's width). */
  cardWidth: string;
  /** Card width divided by card height. 1 means square covers. */
  cardAspect: number;
  /** Corner radius as a fraction of card width (0.08 = 8% of the width). */
  cardRadiusRatio: number;
  /** Never round corners more than this, so large covers keep their shape. */
  cardRadiusMaxPx: number;
  /** Camera distance, in card widths. Larger = flatter, smaller = more dramatic. */
  perspectiveCards: number;
  /** How far side covers turn away from you, in degrees. */
  tiltDeg: number;
  /** Distance from center to the first side cover, in card widths. */
  centerGap: number;
  /** Extra distance between each further-off cover, in card widths. */
  sideSpacing: number;
  /** How far the center cover comes toward you, in card widths. */
  centerDepth: number;
  /** Extra push-back for each further-off cover, in card widths. */
  depthStep: number;
  /** How dark side covers get at their darkest. 0 = no dimming, 1 = black. */
  scrimMax: number;
  /** How many cards away the dimming reaches full strength. */
  scrimRange: number;
  /** Opacity starts falling this many covers before the last visible one. */
  fadeStartInset: number;
  /** Opacity reaches zero this far past the last visible cover. */
  fadeEndPad: number;
  /** The one shadow under a cover. Soft, low, never a hard drop shadow. */
  shadow: string;
  /** The mirrored floor reflection under each cover. */
  reflection: {
    /** Gap between the bottom of the cover and the top of the reflection, in pixels. */
    gapPx: number;
    /** Reflection height as a fraction of card height (0.4 = 40%). */
    heightRatio: number;
    /** Overall reflection strength. 0.3 is a quiet polish; 0 turns it off entirely. */
    opacity: number;
    /** Alpha at the very top of the reflection, before it fades out. */
    maskStartAlpha: number;
    /** Where the fade reaches fully transparent, as a fraction of the reflection height. */
    maskFadeStop: number;
    /** Softness of the mirrored copy, in pixels. 0 keeps a hard mirror edge. */
    blurPx: number;
  };
  /** The spring that settles every movement. */
  spring: {
    /** How hard it pulls toward the target. Higher = quicker. */
    stiffness: number;
    /** How quickly it stops vibrating. Higher = calmer. */
    damping: number;
    /** How heavy the moving covers feel. */
    mass: number;
    /** Motion below this distance counts as settled. */
    restDelta: number;
    /** Motion below this speed counts as settled. */
    restSpeed: number;
    /** Developer-only slow motion. 4 makes springs take roughly four times as long. */
    timeScale: number;
  };
  /** What happens when the visitor asks their system for less motion. */
  reducedMotion: {
    /** Snap length, in seconds. Short and calm, never a spring. */
    durationS: number;
    /** Snap easing curve. */
    ease: [number, number, number, number];
  };
  /** Pointer dragging. */
  drag: {
    /** Pixels of movement before a press becomes a drag. */
    thresholdPx: number;
    /** How much recent movement is used to work out fling speed. */
    velocityWindowMs: number;
    /** How far the fling projects, in seconds of current velocity. */
    flingSeconds: number;
    /** A single fling never commits more than this many covers. */
    maxFlingCards: number;
    /** One cover of movement per this fraction of the card width (0.5 = half a card per cover). */
    pxPerCardRatio: number;
    /** How much extra drag is allowed past the first/last cover (0.35 = light stretch). */
    edgeResistance: number;
  };
  /** Horizontal wheel and trackpad scrolling. */
  wheel: {
    /** How long after the last wheel event the position snaps to a cover, in milliseconds. */
    snapDelayMs: number;
    /** One cover of wheel movement per this fraction of the card width. */
    pxPerCardRatio: number;
  };
  /** The title block below the fan. */
  title: {
    /** Reserved height, in pixels, so the title never pushes the layout around. */
    rowHeightPx: number;
    /** Breathing room between the reflection and the title. */
    gapPx: number;
    /** Title crossfade, in milliseconds. */
    crossfadeMs: number;
    /** Title crossfade when reduced motion is on. */
    reducedCrossfadeMs: number;
  };
  /** Outer stage spacing. */
  stage: {
    /** Room under the title, in pixels. */
    bottomPaddingPx: number;
  };
  /** Optional fade at the left and right container edges. */
  edgeFade: {
    enabled: boolean;
    /** Width of the fade, in pixels. */
    fadePx: number;
  };
  /** Width bands, largest first or last — order does not matter. */
  visibleByWidth: readonly CoverFlowWidthBand[];
  /** Runtime value: how many covers are fully visible right now. The stage updates this. */
  visible: number;
  /** Auto-advance timer. Off unless enabled. */
  autoPlay: {
    enabledByDefault: boolean;
    /** Time between automatic steps, in milliseconds. */
    intervalMs: number;
  };
  /** Optional mechanical tick. Off unless the consumer turns it on. */
  sound: {
    enabledByDefault: boolean;
    /** Peak tick volume. 0.08 is a quiet detent, not a click sound. */
    volume: number;
    /** Never tick more often than this, in milliseconds. */
    minIntervalMs: number;
    /** Random pitch spread per tick (0.04 = ±4%), so ticks never sound machine-gunned. */
    pitchJitter: number;
    /** Ticks only play this soon after real user input, in milliseconds. */
    interactionWindowMs: number;
    /** Center frequency of the crisp click, in Hz. */
    clickFreqHz: number;
    /** Frequency of the small low "thock" under the click, in Hz. */
    bodyFreqHz: number;
    /** Length of one tick, in milliseconds. */
    durationMs: number;
  };
}

/** Shared defaults for the cover flow. Change these to retune every instance. */
export const coverFlowConfig: CoverFlowConfig = {
  cardWidth: "clamp(150px, 28cqw, 300px)",
  cardAspect: 1,
  cardRadiusRatio: 0.08,
  cardRadiusMaxPx: 24,
  perspectiveCards: 2.75,
  tiltDeg: 42,
  centerGap: 0.66,
  sideSpacing: 0.24,
  centerDepth: 0.5,
  depthStep: 0.05,
  scrimMax: 0.26,
  scrimRange: 2,
  fadeStartInset: 1,
  fadeEndPad: 0.5,
  shadow:
    "0 18px 40px color-mix(in srgb, var(--color-foreground, #18181b) 10%, transparent), 0 2px 8px color-mix(in srgb, var(--color-foreground, #18181b) 6%, transparent)",
  reflection: {
    gapPx: 3,
    heightRatio: 0.38,
    opacity: 0.18,
    maskStartAlpha: 0.6,
    maskFadeStop: 0.5,
    blurPx: 2,
  },
  spring: {
    stiffness: 170,
    damping: 28,
    mass: 1,
    restDelta: 0.001,
    restSpeed: 0.01,
    timeScale: 1,
  },
  reducedMotion: {
    durationS: 0.12,
    ease: [0.23, 1, 0.32, 1],
  },
  drag: {
    thresholdPx: 6,
    velocityWindowMs: 100,
    flingSeconds: 0.15,
    maxFlingCards: 6,
    pxPerCardRatio: 0.5,
    edgeResistance: 0.35,
  },
  wheel: {
    snapDelayMs: 120,
    pxPerCardRatio: 0.5,
  },
  title: {
    rowHeightPx: 64,
    gapPx: 8,
    crossfadeMs: 180,
    reducedCrossfadeMs: 100,
  },
  stage: {
    bottomPaddingPx: 8,
  },
  edgeFade: {
    enabled: true,
    fadePx: 64,
  },
  visibleByWidth: [
    { minWidth: 0, visible: 2 },
    { minWidth: 600, visible: 3 },
    { minWidth: 900, visible: 5 },
  ],
  visible: 2,
  autoPlay: {
    enabledByDefault: false,
    intervalMs: 3200,
  },
  sound: {
    enabledByDefault: false,
    volume: 0.28,
    minIntervalMs: 36,
    pitchJitter: 0.03,
    interactionWindowMs: 1500,
    clickFreqHz: 1600,
    bodyFreqHz: 2400,
    durationMs: 22,
  },
};

// --- coverflow.types.ts ---
/**
 * Public types for the cover flow. Consumers only ever need this file; it has no
 * dependency on React internals, Tailwind or any stylesheet.
 */


/** One cover in the fan. */
export interface CoverFlowItem {
  /** Stable identity. Cards are keyed by this, so it must not change between renders. */
  id: string;
  /** Shown in the title row and read by screen readers. */
  title: string;
  /** Optional second line in the title row. */
  subtitle?: string;
  /** Full-bleed artwork URL. */
  imageSrc: string;
  /** Description of the artwork for screen readers. */
  imageAlt: string;
  /** When set, the centered cover becomes a real link. */
  href?: string;
}

/** What a custom image renderer receives. */
export interface CoverFlowRenderImageContext {
  /** Apply this to the image so it fills the cover and the reflection exactly. */
  style: React.CSSProperties;
  /** True for the covers nearest the center, so they can be loaded eagerly. */
  priority: boolean;
}

/** Optional image renderer, for example to plug in `next/image`. */
export type CoverFlowRenderImage = (
  item: CoverFlowItem,
  context: CoverFlowRenderImageContext
) => React.ReactNode;

/** Options for an imperative jump to a cover. */
export interface CoverFlowGoToOptions {
  /** Skip the spring and land on the cover in a single frame. */
  immediate?: boolean;
}

/** Imperative controls, available on the component ref. */
export interface CoverFlowHandle {
  /** Move one cover forward. */
  next(): void;
  /** Move one cover back. */
  prev(): void;
  /** Move to a specific item index, clamped to the list. */
  goTo(index: number, opts?: CoverFlowGoToOptions): void;
  /** Current continuous position, in cover units (2.4 means 40% of the way past cover 2). */
  getPosition(): number;
  /** @internal for demos and tests: set the float position directly. */
  setPosition(position: number): void;
}

/** Everything the cover flow accepts. */
export interface CoverFlowProps {
  /** The covers, in order. An empty array renders an empty, correctly sized stage. */
  items: CoverFlowItem[];
  /** Cover to center on first render. Clamped to the list. */
  initialIndex?: number;
  /** Controlled mode: the parent owns the centered index. */
  index?: number;
  /** Fires when a new target is committed by a release, click, key, wheel or fling. */
  onIndexChange?: (index: number, item: CoverFlowItem) => void;
  /** Fires when motion settles on an item different from the last one reported. */
  onChange?: (index: number, item: CoverFlowItem) => void;
  /** Fires each time the center crosses onto a new item. Useful for your own sound or haptics. */
  onTick?: (index: number, item: CoverFlowItem) => void;
  /** Fires when the centered (active) cover is clicked. */
  onItemClick?: (item: CoverFlowItem, index: number) => void;
  /** Wrap around from the last cover to the first. Disabled automatically for fewer than 3 items. */
  loop?: boolean;
  /** Automatically advance toward the right on a timer. Pauses while dragging or hovering. */
  autoPlay?: boolean;
  /** Interval between automatic steps in milliseconds. */
  autoPlayIntervalMs?: number;
  /** Show the title and optional subtitle below the fan. */
  showTitle?: boolean;
  /** Show the quiet interaction hint below the title. */
  showHint?: boolean;
  /** Replace the default hint sentence. */
  hintText?: string;
  /** Reflection strength, 0 to 1. 0 removes the reflection from the DOM entirely. */
  reflectionOpacity?: number;
  /** Card aspect ratio (width / height). Defaults to `1` (square). */
  cardAspect?: number;
  /** Turn on the small mechanical tick. Off by default and silent until the first real gesture. */
  enableSound?: boolean;
  /** Override the tick volume from the config (0 to 1). */
  soundVolume?: number;
  /** Optional short audio file to use instead of the synthesized tick. */
  soundSrc?: string;
  /** Handle horizontal trackpad and wheel scrolling. On by default. */
  enableWheel?: boolean;
  /** Custom image renderer, for example `next/image`. */
  renderImage?: CoverFlowRenderImage;
  /** Accessible name for the carousel region. */
  ariaLabel?: string;
  /** Class applied to the outer stage. Use it to override the CSS variables listed in the README. */
  className?: string;
  /** Inline styles for the outer stage. */
  style?: React.CSSProperties;
}

/** Pure description of one cover's look at a single position offset. */
export interface CoverFlowLayout {
  /** Turn, in degrees. Left covers get positive values, right covers negative. */
  rotateYDeg: number;
  /** Horizontal offset, in card widths. */
  translateX: number;
  /** Depth offset, in card widths. Negative values step back. */
  translateZ: number;
  /** Stacking order, higher in front. */
  zIndex: number;
  /** Dimming alpha, from 0 (untouched) to `scrimMax`. */
  scrim: number;
  /** Overall cover opacity, 0 to 1. */
  opacity: number;
}

// --- coverflow.math.ts ---
/**
 * Pure geometry and number helpers for the cover flow. Nothing here touches the DOM,
 * React or timers, so every function can be unit tested in isolation.
 */


/** Smooth 0 → 1 ramp with zero slope at both ends, so movement never visibly starts or stops abruptly. */
export function smoothstep(value: number): number {
  const t = value <= 0 ? 0 : value >= 1 ? 1 : value;
  return t * t * (3 - 2 * t);
}

/** Positive remainder, always in [0, modulus). Handles negative input such as -0.4. */
export function mod(value: number, modulus: number): number {
  if (!Number.isFinite(value) || modulus <= 0) return 0;
  const remainder = value % modulus;
  return remainder < 0 ? remainder + modulus : remainder;
}

/**
 * Offset of a cover from the current position, wrapped into [-count / 2, count / 2).
 * This is what makes looping cheap: the visual result is identical for every whole turn.
 */
export function wrapOffset(index: number, position: number, count: number): number {
  if (count <= 0) return 0;
  const raw = index - position;
  return raw - count * Math.round(raw / count);
}

/**
 * The whole look of one cover at one offset. Left covers turn in with a positive
 * rotateY, right covers negative, so both inner edges tuck away from the camera.
 */
export function layoutFor(offset: number, config: CoverFlowConfig): CoverFlowLayout {
  const distance = Math.abs(offset);
  const side = Math.sign(offset);
  // Complete the rotation and Z tuck-back by 0.6 cards so adjacent cards cleanly clear the center.
  const turn = smoothstep(Math.min(distance / 0.65, 1));

  const rotateYDeg = -side * config.tiltDeg * turn;
  const translateX = side * (config.sideSpacing * distance + (config.centerGap - config.sideSpacing) * smoothstep(Math.min(distance, 1)));
  const translateZ = -(config.depthStep * Math.max(0, distance - 0.65) + config.centerDepth * turn);
  const zIndex = Math.round(1000 - distance * 10);
  const scrim = config.scrimMax * smoothstep(Math.min(distance / config.scrimRange, 1));

  const fadeStart = config.visible - config.fadeStartInset;
  const fadeEnd = config.visible + config.fadeEndPad;
  const fadeSpan = Math.max(fadeEnd - fadeStart, 0.0001);
  const fade = smoothstep(Math.min(Math.max((distance - fadeStart) / fadeSpan, 0), 1));
  const opacity = distance <= fadeStart ? 1 : Math.max(0, 1 - fade);

  return { rotateYDeg, translateX, translateZ, zIndex, scrim, opacity };
}

/**
 * Light rubber-band stretch past the first or last cover. Returns the displayed position:
 * within range it is the input, outside range the overshoot is scaled down.
 */
export function applyEdgeResistance(position: number, min: number, max: number, resistance: number): number {
  if (position < min) return min + (position - min) * resistance;
  if (position > max) return max + (position - max) * resistance;
  return position;
}

/** Where a release should land: the nearest cover, plus a little of the fling's momentum. */
export function projectTarget(position: number, velocity: number, flingSeconds: number): number {
  if (!Number.isFinite(position) || !Number.isFinite(velocity)) return Math.round(position) || 0;
  return Math.round(position + velocity * flingSeconds);
}

/** Round and clamp an index into a list of `count` items. */
export function clampIndex(value: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(Math.round(value), 0), count - 1);
}

/** The centered item index for a position, wrapped in loop mode. */
export function indexFromPosition(position: number, count: number, loop: boolean): number {
  if (count <= 0) return 0;
  return loop ? mod(Math.round(position), count) : clampIndex(position, count);
}

/** The position nearest to `from` that centers `index`. Keeps loop travel short. */
export function positionForIndex(index: number, count: number, loop: boolean, from: number): number {
  if (!loop || count <= 0) return clampIndex(index, count);
  return index + count * Math.round((from - index) / count);
}

/** Smallest band wins on the server; the client upgrades after hydration. */
export function smallestVisible(bands: readonly CoverFlowWidthBand[]): number {
  let result = 1;
  for (const band of bands) {
    if (band.visible < result) result = band.visible;
  }
  return result;
}

/** How many covers fit fully visible at a given container width. */
export function pickVisible(width: number, bands: readonly CoverFlowWidthBand[]): number {
  let result = smallestVisible(bands);
  let bestMinWidth = -Infinity;
  for (const band of bands) {
    if (width >= band.minWidth && band.minWidth >= bestMinWidth) {
      bestMinWidth = band.minWidth;
      result = band.visible;
    }
  }
  return Math.max(1, result);
}

// --- coverflow.sound.ts ---
/**
 * Optional spatial mechanical audio for Cover Flow. Pure Web Audio synthesis, zero audio files.
 * The AudioContext is only ever created inside `unlock()` or on a real user gesture.
 */

export type TickDirection = "left" | "right";

/** Everything the tick player needs. Values come from `coverFlowConfig.sound`. */
export interface TickPlayerOptions {
  /** Peak volume, 0 to 1. */
  volume: number;
  /** Minimum gap between ticks, in milliseconds. */
  minIntervalMs: number;
  /** Random pitch spread per tick, e.g. 0.04 for ±4%. */
  pitchJitter: number;
  /** Center frequency of the resonant tick, in Hz. */
  clickFreqHz: number;
  /** High-pass cutoff for the crisp transient, in Hz. */
  bodyFreqHz: number;
  /** Length of one tick, in milliseconds. */
  durationMs: number;
  /** Optional short audio file to play instead of the synth. */
  soundSrc?: string;
}

/** The small surface the stage uses. Every method is safe to call at any time. */
export interface TickPlayer {
  /** Create or resume the audio context. Must be called from a user gesture. */
  unlock(): void;
  /** Play one spatial tick. `strength` (0 – 1) scales velocity; `direction` sweeps stereo pan. */
  tick(strength?: number, direction?: TickDirection): void;
  /** Play a subtle HQ confirm click when tapping the centered card. */
  click(): void;
  /** Stop everything and close the context. Safe to call twice. */
  dispose(): void;
}

/** The AudioContext constructor, including the old WebKit name. */
function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const legacy = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? legacy.webkitAudioContext ?? null;
}

/** Create a tick player. Audio stays completely dormant until `unlock()` runs. */
export function createTickPlayer(options: TickPlayerOptions): TickPlayer {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let customBuffer: AudioBuffer | null = null;
  let customRequested = false;
  let disposed = false;
  let lastTickAt = -Infinity;

  const ensureContext = (): AudioContext | null => {
    if (disposed) return null;
    if (context) return context;
    const Ctor = audioContextCtor();
    if (!Ctor) return null;

    try {
      context = new Ctor();
    } catch {
      context = null;
      return null;
    }

    master = context.createGain();
    master.gain.value = 1;
    master.connect(context.destination);
    return context;
  };

  /** Load a custom tick file once, after the first gesture. Failure stays silent. */
  const loadCustomSample = (audio: AudioContext) => {
    if (customRequested || !options.soundSrc) return;
    customRequested = true;
    void fetch(options.soundSrc)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error("tick sample failed"))))
      .then((data) => audio.decodeAudioData(data))
      .then((decoded) => {
        if (!disposed) customBuffer = decoded;
      })
      .catch(() => {
        // Keep the synth tick; a missing file is never an error the user needs to see.
      });
  };

  const unlock = () => {
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
    loadCustomSample(audio);
  };

  const playTick = (audio: AudioContext, strength: number, direction: TickDirection) => {
    if (disposed || audio.state !== "running" || !master) return;

    const t = audio.currentTime;
    const vn = Math.min(Math.max(strength, 0), 1);
    const volScale = Math.min(1, Math.max(0.05, options.volume));
    const peakGain = volScale * (0.55 + vn * 0.45);
    const jitter = 1 + (Math.random() * 2 - 1) * options.pitchJitter;
    const freq = options.clickFreqHz * (0.88 + vn * 0.24) * jitter;
    const baseDur = Math.max(0.012, options.durationMs / 1000);
    const bodyDur = baseDur - vn * 0.008;
    const clickDur = Math.max(0.004, bodyDur * 0.3);

    // Sweep across the stereo field as the cover passes center.
    let destination: AudioNode = master;
    if (typeof audio.createStereoPanner === "function") {
      const panStart = direction === "left" ? 0.7 : -0.7;
      const panEnd = direction === "left" ? -0.7 : 0.7;
      const panner = audio.createStereoPanner();
      panner.pan.setValueAtTime(panStart, t);
      panner.pan.linearRampToValueAtTime(panEnd, t + bodyDur);
      panner.connect(master);
      destination = panner;
    }

    if (customBuffer) {
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = customBuffer;
      gain.gain.setValueAtTime(peakGain, t);
      source.connect(gain).connect(destination);
      source.start(t);
      source.stop(t + Math.max(bodyDur, customBuffer.duration));
      return;
    }

    // Resonant bandpass-filtered triangle sweep: crisp, woody iPod/iOS Cover Flow detent.
    const bodyGain = audio.createGain();
    bodyGain.gain.setValueAtTime(peakGain, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + bodyDur);
    bodyGain.connect(destination);

    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = 6;
    filter.connect(bodyGain);

    const osc = audio.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq * 1.25, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + bodyDur);
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + bodyDur);

    // Ultra-short high-passed exponential noise transient for tactile snap.
    const nSamples = Math.max(1, Math.ceil(audio.sampleRate * clickDur));
    const noiseBuf = audio.createBuffer(1, nSamples, audio.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < nSamples; i += 1) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (nSamples * 0.2));
    }

    const noiseGain = audio.createGain();
    noiseGain.gain.setValueAtTime(peakGain * 0.35, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + clickDur);
    noiseGain.connect(destination);

    const noiseHp = audio.createBiquadFilter();
    noiseHp.type = "highpass";
    noiseHp.frequency.value = 2400;
    noiseHp.connect(noiseGain);

    const noise = audio.createBufferSource();
    noise.buffer = noiseBuf;
    noise.connect(noiseHp);
    noise.start(t);
    noise.stop(t + clickDur);
  };

  const playCenterClick = (audio: AudioContext) => {
    if (disposed || audio.state !== "running" || !master) return;

    const t = audio.currentTime;
    const volScale = Math.min(1, Math.max(0.05, options.volume));
    const peakGain = volScale * 0.65;
    const dur = 0.014;

    // Clean, centered micro-click for selecting the showcased center card.
    const gain = audio.createGain();
    gain.gain.setValueAtTime(peakGain, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    gain.connect(master);

    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2200;
    filter.Q.value = 4.5;
    filter.connect(gain);

    const osc = audio.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2400, t);
    osc.frequency.exponentialRampToValueAtTime(1250, t + dur);
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur);

    // Subtle 4ms crisp attack transient.
    const nSamples = Math.max(1, Math.ceil(audio.sampleRate * 0.004));
    const noiseBuf = audio.createBuffer(1, nSamples, audio.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < nSamples; i += 1) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (nSamples * 0.25));
    }

    const noiseGain = audio.createGain();
    noiseGain.gain.setValueAtTime(peakGain * 0.28, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.004);
    noiseGain.connect(master);

    const hp = audio.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3000;
    hp.connect(noiseGain);

    const noise = audio.createBufferSource();
    noise.buffer = noiseBuf;
    noise.connect(hp);
    noise.start(t);
    noise.stop(t + 0.004);
  };

  const tick = (strength = 0.5, direction: TickDirection = "right") => {
    if (disposed) return;
    if (typeof document !== "undefined" && document.hidden) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - lastTickAt < options.minIntervalMs) return;

    const audio = ensureContext();
    if (!audio || !master) return;

    lastTickAt = now;
    if (audio.state === "running") {
      playTick(audio, strength, direction);
      return;
    }

    if (audio.state === "suspended") {
      void audio
        .resume()
        .then(() => {
          const elapsed = (typeof performance !== "undefined" ? performance.now() : Date.now()) - now;
          if (!disposed && elapsed < 120) playTick(audio, strength, direction);
        })
        .catch(() => undefined);
    }
  };

  const click = () => {
    if (disposed) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const audio = ensureContext();
    if (!audio || !master) return;

    if (audio.state === "running") {
      playCenterClick(audio);
      return;
    }

    if (audio.state === "suspended") {
      void audio
        .resume()
        .then(() => {
          if (!disposed) playCenterClick(audio);
        })
        .catch(() => undefined);
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    const audio = context;
    context = null;
    master = null;
    customBuffer = null;
    if (!audio) return;
    try {
      void audio.close().catch(() => undefined);
    } catch {
      // Closing an already-closed context is harmless.
    }
  };

  return { unlock, tick, click, dispose };
}

// --- CoverCard.tsx ---
/**
 * One cover in the fan, plus the mirrored reflection under it. Every visual property is
 * derived from the shared float position through `layoutFor`, so cards glide through
 * in-between frames instead of jumping between states.
 */


/** Props for a single cover. Not part of the public API. */
export interface CoverCardProps {
  item: CoverFlowItem;
  index: number;
  total: number;
  /** The shared continuous position, in cover units. */
  position: MotionValue<number>;
  /** Whether offsets should wrap, which keeps loop travel short. */
  loop: boolean;
  config: CoverFlowConfig;
  isActive: boolean;
  /** Load this cover eagerly; true within two covers of the center. */
  priority: boolean;
  reflectionOpacity: number;
  renderImage?: CoverFlowRenderImage;
  onCardClick: (event: React.MouseEvent<HTMLDivElement>, index: number) => void;
  /** Enter or Space on the centered cover. Keyboard parity for a click. */
  onActivate?: (index: number) => void;
}

/**
 * Theme tokens in the portable form 21st's publish pipeline enforces.
 *
 * `--color-*` holds a whole colour (hex, oklch, rgb…), so it works with any theme format.
 * 21st rejects a raw theme token wrapped in a colour function, because a project may store
 * the token in a different format and the result would then render the wrong colour. So the
 * component reads a colour or falls back to a literal; it never wraps a raw token.
 *
 * A classic-shadcn (Tailwind v3) app gets these names from one alias block in its own CSS,
 * mapping `--color-muted` and friends onto its channel triples.
 */
const MUTED = "var(--color-muted, #f4f4f5)";
const BORDER = "var(--color-border, #e4e4e7)";
const FOREGROUND = "var(--color-foreground, #18181b)";
const RING = "var(--color-ring, #a1a1aa)";

/** Surface behind artwork that failed to load: themed muted, so paper and charcoal both read. */
const PLACEHOLDER = `linear-gradient(135deg, ${MUTED} 0%, ${BORDER} 100%)`;

/** Hairline around every cover. Theme border, so it never reads as a white sticker. */
const HAIRLINE = `1px solid color-mix(in srgb, ${BORDER} 90%, transparent)`;

/** The soft film that dims covers away from the centre, in the page's own ink colour. */
const SCRIM_BG = `color-mix(in srgb, ${FOREGROUND} calc(var(--cf-scrim, 0) * 100%), transparent)`;

/** Keyboard focus ring, from the theme ring token. */
const FOCUS_RING = RING;

/** Press feel: fast out, no bounce. */
const PRESS_EASE = [0.23, 1, 0.32, 1] as const;

const IMAGE_STYLE: React.CSSProperties = {
  width: "100%",
  height: "100%",
  objectFit: "cover",
  display: "block",
  pointerEvents: "none",
  userSelect: "none",
};

const SCRIM_LAYER = (
  <div
    aria-hidden="true"
    style={{
      position: "absolute",
      inset: 0,
      background: SCRIM_BG,
      pointerEvents: "none",
    }}
  />
);

/**
 * The cover itself. The reflection is a child of the card, so it tilts with the artwork,
 * and it is faded with a mask instead of a coloured gradient, so it works on any page.
 */
export const CoverCard = React.memo(function CoverCard({
  item,
  index,
  total,
  position,
  loop,
  config,
  isActive,
  priority,
  reflectionOpacity,
  renderImage,
  onCardClick,
  onActivate,
}: CoverCardProps) {
  const [failed, setFailed] = React.useState(false);
  const [focusVisible, setFocusVisible] = React.useState(false);
  const prefersReducedMotion = useReducedMotion() ?? false;

  React.useEffect(() => {
    setFailed(false);
  }, [item.imageSrc]);

  const offset = useTransform(position, (value) => (loop ? wrapOffset(index, value, total) : index - value));
  const rotateY = useTransform(offset, (value) => `${layoutFor(value, config).rotateYDeg}deg`);
  const x = useTransform(offset, (value) => `calc(var(--cf-card-w) * ${layoutFor(value, config).translateX})`);
  const z = useTransform(offset, (value) => `calc(var(--cf-card-w) * ${layoutFor(value, config).translateZ})`);
  const opacity = useTransform(offset, (value) => layoutFor(value, config).opacity);
  const visibility = useTransform(offset, (value) => (layoutFor(value, config).opacity <= 0.001 ? "hidden" : "visible"));
  const zIndex = useTransform(offset, (value) => layoutFor(value, config).zIndex);
  const scrim = useTransform(offset, (value) => String(layoutFor(value, config).scrim));

  const radius = `min(${config.cardRadiusMaxPx}px, calc(var(--cf-card-w) * ${config.cardRadiusRatio}))`;

  const renderArtwork = (alt: string, eager: boolean): React.ReactNode => {
    if (failed) return null;
    if (renderImage) return renderImage(item, { style: IMAGE_STYLE, priority: eager });
    return (
      <img
        src={item.imageSrc}
        alt={alt}
        draggable={false}
        decoding="async"
        loading="eager"
        style={IMAGE_STYLE}
        onError={() => setFailed(true)}
      />
    );
  };

  // The mask lives on the unflipped wrapper. Masking the flipped child would invert the fade.
  const mask = `linear-gradient(to bottom, rgba(0, 0, 0, ${config.reflection.maskStartAlpha}) 0%, transparent ${
    config.reflection.maskFadeStop * 100
  }%)`;

  const artwork = renderArtwork(item.imageAlt, priority);

  const face = (
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        overflow: "hidden",
        background: 'transparent',
        border: 'none',
        // A host can deepen or soften the drop shadow without touching the component.
        boxShadow: `var(--cf-shadow, ${config.shadow})`,
      }}
    >
      {artwork}
      {SCRIM_LAYER}
    </div>
  );

  return (
    <motion.div
      data-cf-card=""
      role="group"
      aria-roledescription="slide"
      aria-label={`${index + 1} of ${total}: ${item.title}`}
      tabIndex={isActive ? 0 : -1}
      onClick={(event) => onCardClick(event, index)}
      onKeyDown={(event) => {
        if (!isActive || !onActivate) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onActivate(index);
      }}
      onFocus={(event) => {
        try {
          setFocusVisible(event.currentTarget.matches(":focus-visible"));
        } catch {
          setFocusVisible(true);
        }
      }}
      onBlur={() => setFocusVisible(false)}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.12, ease: PRESS_EASE }}
      style={
        {
          position: "absolute",
          top: 0,
          left: "50%",
          width: "var(--cf-card-w)",
          aspectRatio: "var(--cf-card-aspect)",
          marginLeft: "calc(var(--cf-card-w) / -2)",
          transformOrigin: "50% 50%",
          cursor: isActive ? (item.href ? "pointer" : "grab") : "pointer",
          outline: focusVisible ? `2px solid ${FOCUS_RING}` : "none",
          outlineOffset: 4,
          borderRadius: radius,
          x,
          z,
          rotateY,
          opacity,
          visibility,
          zIndex,
          "--cf-scrim": scrim,
        } as unknown as MotionStyle
      }
    >
      {/* One wrapper holds artwork and reflection, so a press and the centre lift move as one object. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "50% 50%",
          transform: `scale(${isActive ? 1.02 : 1})`,
          transition: prefersReducedMotion
            ? "none"
            : "transform 240ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))",
        }}
      >
        {reflectionOpacity > 0 ? (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: "100%",
              marginTop: `${config.reflection.gapPx}px`,
              height: `${config.reflection.heightRatio * 100}%`,
              overflow: "hidden",
              pointerEvents: "none",
              opacity: reflectionOpacity,
              maskImage: mask,
              WebkitMaskImage: mask,
              // Safari drops masks inside 3D-transformed ancestors without its own layer.
              transform: "translateZ(0)",
              isolation: "isolate",
              borderRadius: radius,
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                // Full card height inside a shorter window: the visible top slice is the
                // mirrored bottom of the artwork.
                height: `${100 / config.reflection.heightRatio}%`,
                transform: "scaleY(-1)",
                // A touch of blur turns a hard mirror edge into soft glass.
                filter: config.reflection.blurPx > 0 ? `blur(${config.reflection.blurPx}px)` : undefined,
                borderRadius: radius,
                overflow: "hidden",
                background: 'transparent',
              }}
            >
              {renderArtwork("", false)}
              {SCRIM_LAYER}
            </div>
          </div>
        ) : null}

        {isActive && item.href ? (
          <a
            href={item.href}
            draggable={false}
            tabIndex={-1}
            style={{ display: "block", width: "100%", height: "100%", color: "inherit", textDecoration: "none" }}
          >
            {face}
          </a>
        ) : (
          face
        )}
      </div>
    </motion.div>
  );
});

// --- CoverFlowStage.tsx ---
/**
 * The 3D cover flow stage. One continuous float position drives every cover through the
 * pure `layoutFor` math; drags, clicks, keys and the wheel only set a target and let a
 * spring settle it. Cards are windowed, so this stays fast even with hundreds of items.
 */


/** One animation we can cancel. Generated by `animate()` on a motion value. */
interface RunningAnimation {
  stop: () => void;
}

/** A short, monotonic clock. Millisecond precision is plenty for a fling estimate. */
function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** Screen-reader-only style, used for the polite announcement. */
const visuallyHidden: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

/**
 * Theme colours in the portable `--color-*` form 21st enforces: a whole colour, never a raw
 * token wrapped in `hsl()` / `oklch()`. See `CoverCard.tsx`.
 */
const MUTED_FOREGROUND = "var(--color-muted-foreground, #71717a)";
const STAGE_RING = "var(--color-ring, #a1a1aa)";

/**
 * Cover flow carousel. Drop it into any page; it is transparent, theme-neutral and
 * dependency-free apart from Motion.
 */
export const CoverFlowStage = React.forwardRef<CoverFlowHandle, CoverFlowProps>(function CoverFlowStage(
  {
    items,
    initialIndex = 0,
    index,
    onIndexChange,
    onChange,
    onTick,
    onItemClick,
    loop = false,
    autoPlay = false,
    autoPlayIntervalMs,
    showTitle = true,
    showHint = true,
    hintText = "Drag, swipe, or use ← →",
    reflectionOpacity,
    cardAspect,
    enableSound = false,
    soundVolume,
    soundSrc,
    enableWheel = true,
    renderImage,
    ariaLabel = "Cover flow",
    className,
    style,
  },
  ref
) {
  const config = coverFlowConfig;
  const count = items.length;
  const prefersReducedMotion = useReducedMotion() ?? false;
  const resolvedReflection = Math.min(1, Math.max(0, reflectionOpacity ?? config.reflection.opacity));
  const resolvedAspect = cardAspect && cardAspect > 0 ? cardAspect : config.cardAspect;

  const startIndex = React.useMemo(
    () => clampIndex(index !== undefined ? index : initialIndex, count),
    // The starting cover is read once; later changes come through props and effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const position = useMotionValue(startIndex);
  const [centerIndex, setCenterIndex] = React.useState(startIndex);
  const [visible, setVisible] = React.useState(() => smallestVisible(config.visibleByWidth));
  const [announcement, setAnnouncement] = React.useState("");
  const [isDragging, setIsDragging] = React.useState(false);
  const [isHovered, setIsHovered] = React.useState(false);
  const [focusVisible, setFocusVisible] = React.useState(false);

  const outerRef = React.useRef<HTMLDivElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const animationRef = React.useRef<RunningAnimation | null>(null);
  const playerRef = React.useRef<TickPlayer | null>(null);
  const targetRef = React.useRef(startIndex);
  const lastCommittedRef = React.useRef(startIndex);
  const lastReportedRef = React.useRef(startIndex);
  const tickIndexRef = React.useRef(startIndex);
  const suppressClickRef = React.useRef(0);
  const lastInputRef = React.useRef(-Infinity);
  const cardWidthRef = React.useRef(0);

  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  const countRef = React.useRef(count);
  countRef.current = count;
  const loopEnabled = loop && count >= 3;
  const loopRef = React.useRef(loopEnabled);
  loopRef.current = loopEnabled;
  const controlledRef = React.useRef(index !== undefined);
  controlledRef.current = index !== undefined;
  const controlledIndexRef = React.useRef<number | null>(index ?? null);
  controlledIndexRef.current = index ?? null;
  const reducedMotionRef = React.useRef(prefersReducedMotion);
  reducedMotionRef.current = prefersReducedMotion;

  const onIndexChangeRef = React.useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const onTickRef = React.useRef(onTick);
  onTickRef.current = onTick;
  const onItemClickRef = React.useRef(onItemClick);
  onItemClickRef.current = onItemClick;

  const visibleForCount = loopEnabled ? Math.max(1, Math.min(visible, Math.floor((count - 1) / 2))) : Math.max(1, visible);
  const layoutConfig = React.useMemo(
    () => ({ ...config, visible: visibleForCount }),
    [config, visibleForCount]
  );

  const stopAnimation = React.useCallback(() => {
    animationRef.current?.stop();
    animationRef.current = null;
  }, []);

  /** Called when any spring or snap finishes. Normalizes loop travel and reports the settle. */
  const handleSettled = React.useCallback(() => {
    animationRef.current = null;
    const n = countRef.current;
    if (n === 0) return;
    const isLooping = loopRef.current;

    if (isLooping) {
      const current = position.get();
      const normalized = mod(current, n);
      if (Math.abs(normalized - current) > 0.0001) position.set(normalized);
    }

    const rounded = indexFromPosition(position.get(), n, isLooping);
    if (rounded === lastReportedRef.current) return;
    lastReportedRef.current = rounded;
    const item = itemsRef.current[rounded];
    if (!item) return;
    setAnnouncement(`${item.title}, ${rounded + 1} of ${n}`);
    onChangeRef.current?.(rounded, item);
  }, [position]);

  /** Animate the float position to a target. Everything else in the component funnels here. */
  const springTo = React.useCallback(
    (target: number, velocity = 0, immediate = false) => {
      if (!Number.isFinite(target)) return;
      stopAnimation();

      if (immediate) {
        position.set(target);
        handleSettled();
        return;
      }

      if (reducedMotionRef.current) {
        animationRef.current = animate(position, target, {
          duration: config.reducedMotion.durationS,
          ease: config.reducedMotion.ease,
          onComplete: handleSettled,
        });
        return;
      }

      const spring = config.spring;
      const scale = Math.max(0.1, spring.timeScale);
      animationRef.current = animate(position, target, {
        type: "spring",
        stiffness: spring.stiffness / (scale * scale),
        damping: spring.damping / scale,
        mass: spring.mass,
        velocity,
        restDelta: spring.restDelta,
        restSpeed: spring.restSpeed,
        onComplete: handleSettled,
      });
    },
    [config, handleSettled, position, stopAnimation]
  );

  /** Commit a new target: report the index, then move (or let a controlled parent move us). */
  const commit = React.useCallback(
    (rawTarget: number, velocity = 0, immediate = false) => {
      const n = countRef.current;
      if (n === 0) return;
      const isLooping = loopRef.current;
      const bounded = isLooping ? rawTarget : Math.min(Math.max(rawTarget, 0), n - 1);
      const rounded = isLooping ? mod(Math.round(bounded), n) : clampIndex(bounded, n);
      const travelTarget = isLooping ? Math.round(bounded) : clampIndex(bounded, n);
      targetRef.current = travelTarget;

      const item = itemsRef.current[rounded];
      if (rounded !== lastCommittedRef.current) {
        lastCommittedRef.current = rounded;
        if (item) onIndexChangeRef.current?.(rounded, item);
      }

      if (controlledRef.current) {
        const wanted = controlledIndexRef.current;
        if (wanted !== null) {
          springTo(positionForIndex(wanted, n, isLooping, position.get()), velocity, immediate);
        }
        return;
      }

      springTo(travelTarget, velocity, immediate);
    },
    [position, springTo]
  );

  const step = React.useCallback(
    (direction: number) => {
      if (countRef.current < 2) return;
      lastInputRef.current = now();
      playerRef.current?.unlock();
      commit(targetRef.current + direction);
    },
    [commit]
  );

  const goTo = React.useCallback(
    (nextIndex: number, opts?: CoverFlowGoToOptions) => {
      const n = countRef.current;
      if (n === 0) return;
      lastInputRef.current = now();
      playerRef.current?.unlock();
      const target = loopRef.current ? positionForIndex(nextIndex, n, true, position.get()) : clampIndex(nextIndex, n);
      commit(target, 0, opts?.immediate === true);
    },
    [commit, position]
  );

  const selectIndex = React.useCallback(
    (nextIndex: number) => {
      const n = countRef.current;
      if (n === 0) return;
      const current = position.get();
      const target = loopRef.current ? current + wrapOffset(nextIndex, current, n) : nextIndex;
      commit(target);
    },
    [commit, position]
  );

  React.useImperativeHandle(
    ref,
    () => ({
      next: () => step(1),
      prev: () => step(-1),
      goTo,
      getPosition: () => position.get(),
      setPosition: (nextPosition: number) => {
        const n = countRef.current;
        if (n === 0) return;
        stopAnimation();
        const clamped = loopRef.current ? nextPosition : Math.min(Math.max(nextPosition, 0), n - 1);
        targetRef.current = Math.round(clamped);
        position.set(clamped);
      },
    }),
    [goTo, position, step, stopAnimation]
  );

  // Follow the float position: update the windowed center and fire center-crossing ticks.
  React.useEffect(() => {
    if (count === 0) return;

    const handleChange = (value: number) => {
      const next = indexFromPosition(value, count, loopEnabled);
      setCenterIndex((previous) => (previous === next ? previous : next));

      if (next === tickIndexRef.current) return;
      tickIndexRef.current = next;
      const item = itemsRef.current[next];
      if (!item) return;

      onTickRef.current?.(next, item);

      const player = playerRef.current;
      if (!player) return;
      if (now() - lastInputRef.current > config.sound.interactionWindowMs) return;
      const rawVelocity = position.getVelocity();
      const speed = Math.abs(rawVelocity);
      const strength = Math.min(1, speed / 8);
      const direction = rawVelocity < 0 ? "left" : "right";
      player.tick(strength, direction);
    };

    handleChange(position.get());
    return position.on("change", handleChange);
  }, [count, loopEnabled, position, config.sound.interactionWindowMs]);

  // Keep the same item centered when the list changes; otherwise clamp.
  const previousItemsRef = React.useRef(items);
  React.useEffect(() => {
    if (previousItemsRef.current === items) return;
    const previous = previousItemsRef.current;
    previousItemsRef.current = items;

    stopAnimation();
    const n = items.length;
    if (n === 0) {
      position.set(0);
      targetRef.current = 0;
      lastCommittedRef.current = 0;
      lastReportedRef.current = 0;
      tickIndexRef.current = 0;
      setCenterIndex(0);
      return;
    }

    const isLooping = loopRef.current;
    const previousIndex = indexFromPosition(position.get(), previous.length, isLooping);
    const activeId = previous[previousIndex]?.id;
    const matchingIndex = activeId ? items.findIndex((item) => item.id === activeId) : -1;
    const next = matchingIndex >= 0 ? matchingIndex : clampIndex(previousIndex, n);
    const nextPosition = isLooping ? positionForIndex(next, n, true, position.get()) : next;

    position.set(nextPosition);
    targetRef.current = next;
    lastCommittedRef.current = next;
    lastReportedRef.current = next;
    tickIndexRef.current = next;
    setCenterIndex(next);
  }, [items, position, stopAnimation]);

  // Controlled mode: the parent's index is the target.
  React.useEffect(() => {
    if (index === undefined) return;
    const n = countRef.current;
    if (n === 0) return;
    const wanted = clampIndex(index, n);
    const target = loopRef.current ? positionForIndex(wanted, n, true, position.get()) : wanted;
    targetRef.current = target;
    springTo(target);
    // `springTo` is stable enough; re-running on count keeps the target sane after list edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, count]);

  // Measure once in the observer and cache the real card width for drag/wheel math.
  React.useEffect(() => {
    const node = outerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let lastWidth = -1;

    const measureCard = () => {
      const card = trackRef.current?.querySelector<HTMLElement>("[data-cf-card]");
      if (!card) return;
      const width = card.getBoundingClientRect().width;
      if (width > 0) cardWidthRef.current = width;
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = entry.contentRect.width;
      if (width === lastWidth) return;
      lastWidth = width;
      const next = pickVisible(width, config.visibleByWidth);
      setVisible((previous) => (previous === next ? previous : next));
      measureCard();
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, [config.visibleByWidth, count]);

  // Pointer drag: 1:1 scrubbing, a velocity ring buffer and edge resistance.
  React.useEffect(() => {
    const node = outerRef.current;
    if (!node || count < 2) return;

    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let startPosition = 0;
    let latestPosition = 0;
    let pxPerCard = 0;
    let active = false;

    const samplePositions = new Float32Array(16);
    const sampleTimes = new Float64Array(16);
    let sampleCursor = 0;
    let sampleLength = 0;

    const pushSample = (value: number) => {
      samplePositions[sampleCursor] = value;
      sampleTimes[sampleCursor] = now();
      sampleCursor = (sampleCursor + 1) % samplePositions.length;
      if (sampleLength < samplePositions.length) sampleLength += 1;
    };

    const resetSamples = (value: number) => {
      sampleCursor = 0;
      sampleLength = 0;
      pushSample(value);
    };

    const readVelocity = () => {
      if (sampleLength < 2) return 0;
      const cutoff = now() - config.drag.velocityWindowMs;
      let oldest = -1;
      for (let offset = 0; offset < sampleLength; offset += 1) {
        const index = (sampleCursor - 1 - offset + samplePositions.length * 2) % samplePositions.length;
        if (sampleTimes[index] >= cutoff) oldest = index;
        else break;
      }
      if (oldest < 0) return 0;
      const newest = (sampleCursor - 1 + samplePositions.length) % samplePositions.length;
      const seconds = (sampleTimes[newest] - sampleTimes[oldest]) / 1000;
      if (seconds <= 0.001) return 0;
      return (samplePositions[newest] - samplePositions[oldest]) / seconds;
    };

    const detach = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;

      if (!active) {
        if (Math.abs(dx) < config.drag.thresholdPx || Math.abs(dx) <= Math.abs(dy)) return;
        active = true;
        setIsDragging(true);
        try {
          node.setPointerCapture(event.pointerId);
        } catch {
          // The pointer may already be gone; the window listeners still finish the drag.
        }
      }

      lastInputRef.current = now();
      const desired = startPosition - dx / pxPerCard;
      const displayed = loopEnabled
        ? desired
        : applyEdgeResistance(desired, 0, count - 1, config.drag.edgeResistance);
      latestPosition = displayed;
      position.set(displayed);
      pushSample(displayed);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const wasActive = active;
      detach();
      try {
        if (node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
      } catch {
        // Capture may already have been released by the browser.
      }
      pointerId = null;
      active = false;
      if (!wasActive) return;

      setIsDragging(false);
      suppressClickRef.current = now() + 320;

      const measuredVelocity = reducedMotionRef.current ? 0 : Math.max(-40, Math.min(40, readVelocity()));
      let target = projectTarget(latestPosition, measuredVelocity, config.drag.flingSeconds);
      const near = Math.round(latestPosition);
      target = Math.min(Math.max(target, near - config.drag.maxFlingCards), near + config.drag.maxFlingCards);
      if (!loopEnabled) target = Math.min(Math.max(target, 0), count - 1);
      commit(target, measuredVelocity);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (pointerId !== null) return;

      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      active = false;
      stopAnimation();
      lastInputRef.current = now();
      playerRef.current?.unlock();
      startPosition = position.get();
      latestPosition = startPosition;

      const card = trackRef.current?.querySelector<HTMLElement>("[data-cf-card]");
      const measured = cardWidthRef.current || (card ? card.getBoundingClientRect().width : 0);
      pxPerCard = measured > 0 ? measured * config.drag.pxPerCardRatio : 160;
      resetSamples(startPosition);

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
    };

    node.addEventListener("pointerdown", onPointerDown);
    return () => {
      node.removeEventListener("pointerdown", onPointerDown);
      detach();
    };
  }, [count, loopEnabled, commit, position, stopAnimation, config]);

  // Horizontal wheel and trackpad: move 1:1, then snap after a short idle.
  React.useEffect(() => {
    const node = outerRef.current;
    if (!node || !enableWheel || count < 2) return;

    let snapTimer: number | null = null;
    const clearTimer = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
        snapTimer = null;
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      lastInputRef.current = now();
      playerRef.current?.unlock();
      stopAnimation();
      clearTimer();

      const width = cardWidthRef.current > 0 ? cardWidthRef.current : 240;
      const desired = position.get() + event.deltaX / (width * config.wheel.pxPerCardRatio);
      const displayed = loopEnabled
        ? desired
        : applyEdgeResistance(desired, 0, count - 1, config.drag.edgeResistance);
      position.set(displayed);

      snapTimer = window.setTimeout(() => {
        snapTimer = null;
        const rounded = loopEnabled ? Math.round(position.get()) : clampIndex(position.get(), count);
        commit(rounded);
      }, config.wheel.snapDelayMs);
    };

    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimer();
      node.removeEventListener("wheel", onWheel);
    };
  }, [enableWheel, count, loopEnabled, commit, position, stopAnimation, config]);

  // Sound: no AudioContext is created unless sound is enabled and a gesture unlocks it.
  React.useEffect(() => {
    if (!enableSound) return;
    const player = createTickPlayer({
      volume: soundVolume ?? config.sound.volume,
      minIntervalMs: config.sound.minIntervalMs,
      pitchJitter: config.sound.pitchJitter,
      clickFreqHz: config.sound.clickFreqHz,
      bodyFreqHz: config.sound.bodyFreqHz,
      durationMs: config.sound.durationMs,
      soundSrc,
    });
    playerRef.current = player;
    return () => {
      player.dispose();
      if (playerRef.current === player) playerRef.current = null;
    };
  }, [enableSound, soundVolume, soundSrc, config]);

  React.useEffect(() => () => stopAnimation(), [stopAnimation]);

  // Auto-play: advance toward the right on a timer, pausing while dragging or hovering.
  React.useEffect(() => {
    if (!autoPlay || count < 2 || isDragging || isHovered) return;
    const delay = Math.max(800, autoPlayIntervalMs ?? config.autoPlay.intervalMs);
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      const n = countRef.current;
      if (n < 2) return;
      if (loopRef.current) {
        commit(targetRef.current + 1);
      } else {
        const next = targetRef.current + 1 >= n ? 0 : targetRef.current + 1;
        commit(next);
      }
    }, delay);
    return () => window.clearInterval(timer);
  }, [autoPlay, autoPlayIntervalMs, config.autoPlay.intervalMs, count, isDragging, isHovered, commit]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (count < 2) return;
    lastInputRef.current = now();
    playerRef.current?.unlock();

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(count - 1);
    }
  };

  const handleCardClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>, cardIndex: number) => {
      if (now() < suppressClickRef.current) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const active = indexFromPosition(position.get(), countRef.current, loopRef.current);
      lastInputRef.current = now();
      playerRef.current?.unlock();
      if (cardIndex === active) {
        playerRef.current?.click();
        const item = itemsRef.current[cardIndex];
        if (item) onItemClickRef.current?.(item, cardIndex);
        return;
      }
      event.preventDefault();
      selectIndex(cardIndex);
    },
    [position, selectIndex]
  );

  /** Enter or Space on the centered cover does the same thing as a click. */
  const handleActivate = React.useCallback((cardIndex: number) => {
    lastInputRef.current = now();
    playerRef.current?.unlock();
    playerRef.current?.click();
    const item = itemsRef.current[cardIndex];
    if (item) onItemClickRef.current?.(item, cardIndex);
  }, []);

  const windowIndices = React.useMemo(() => {
    const n = items.length;
    if (n === 0) return [] as number[];
    const span = Math.max(1, layoutConfig.visible + 2);

    if (loopEnabled) {
      if (n <= span * 2 + 1) return Array.from({ length: n }, (_, itemIndex) => itemIndex);
      const indices: number[] = [];
      for (let offset = -span; offset <= span; offset += 1) indices.push(mod(centerIndex + offset, n));
      return indices;
    }

    const from = Math.max(0, centerIndex - span);
    const to = Math.min(n - 1, centerIndex + span);
    const indices: number[] = [];
    for (let itemIndex = from; itemIndex <= to; itemIndex += 1) indices.push(itemIndex);
    return indices;
  }, [items.length, centerIndex, loopEnabled, layoutConfig.visible]);

  const activeItem = items[centerIndex];
  const reflectionSpace = `calc(var(--cf-card-h) * ${config.reflection.heightRatio} + ${config.reflection.gapPx}px)`;

  const edgeFade = config.edgeFade.enabled
    ? {
        maskImage: `linear-gradient(to right, transparent 0, #000 ${config.edgeFade.fadePx}px, #000 calc(100% - ${config.edgeFade.fadePx}px), transparent 100%)`,
        WebkitMaskImage: `linear-gradient(to right, transparent 0, #000 ${config.edgeFade.fadePx}px, #000 calc(100% - ${config.edgeFade.fadePx}px), transparent 100%)`,
        paddingBottom: reflectionSpace,
        marginBottom: `calc(${reflectionSpace} * -1)`,
      }
    : null;

  const track = (
    <div
      ref={trackRef}
      style={{
        position: "relative",
        height: "var(--cf-card-h)",
        perspective: `calc(var(--cf-card-w) * ${config.perspectiveCards})`,
        perspectiveOrigin: "50% 50%",
      }}
    >
      {windowIndices.map((itemIndex) => {
        const item = items[itemIndex];
        if (!item) return null;
        const distance = loopEnabled ? wrapOffset(itemIndex, centerIndex, count) : itemIndex - centerIndex;
        return (
          <CoverCard
            key={item.id}
            item={item}
            index={itemIndex}
            total={count}
            position={position}
            loop={loopEnabled}
            config={layoutConfig}
            isActive={itemIndex === centerIndex}
            priority={Math.abs(distance) <= 2}
            reflectionOpacity={resolvedReflection}
            renderImage={renderImage}
            onCardClick={handleCardClick}
            onActivate={handleActivate}
          />
        );
      })}
    </div>
  );

  return (
    <div
      ref={outerRef}
      className={className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return;
        let visibleRing = true;
        try {
          visibleRing = event.currentTarget.matches(":focus-visible");
        } catch {
          visibleRing = true;
        }
        setFocusVisible(visibleRing);
      }}
      onBlur={() => setFocusVisible(false)}
      style={{
        position: "relative",
        width: "100%",
        containerType: "inline-size",
        // `clip` (not `hidden`) so shadows and reflections can still spill vertically.
        overflowX: "clip",
        touchAction: "pan-y",
        userSelect: "none",
        WebkitUserSelect: "none",
        color: "inherit",
        cursor: count > 1 ? (isDragging ? "grabbing" : "grab") : "default",
        outline: focusVisible ? `2px solid ${STAGE_RING}` : "none",
        outlineOffset: 4,
        borderRadius: 8,
        ...style,
      }}
    >
      <div
        style={
          {
            position: "relative",
            paddingBottom: config.stage.bottomPaddingPx,
            // `--cf-card-size` is the host's escape hatch: set it on any ancestor to scale the
            // whole stage, perspective included, without touching the component.
            "--cf-card-w": `var(--cf-card-size, ${config.cardWidth})`,
            "--cf-card-aspect": String(resolvedAspect),
            "--cf-card-h": `calc(var(--cf-card-w) * ${1 / resolvedAspect})`,
            "--cf-reflection-opacity": String(resolvedReflection),
          } as unknown as React.CSSProperties
        }
      >
        {edgeFade ? <div style={edgeFade}>{track}</div> : track}

        {showTitle ? (
          <div
            style={{
              marginTop: resolvedReflection > 0 ? `calc(${reflectionSpace} + ${config.title.gapPx}px)` : `${config.title.gapPx}px`,
              height: config.title.rowHeightPx,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              color: "currentColor",
              overflow: "hidden",
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeItem?.id ?? "empty"}
                style={{ maxWidth: "100%", paddingInline: 16 }}
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={{
                  duration:
                    (prefersReducedMotion ? config.title.reducedCrossfadeMs : config.title.crossfadeMs) / 1000,
                  ease: "easeOut",
                }}
              >
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    letterSpacing: "-0.01em",
                    lineHeight: 1.25,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeItem?.title ?? ""}
                </div>
                {activeItem?.subtitle ? (
                  <div
                    style={{
                      marginTop: 2,
                      fontSize: 12,
                      color: MUTED_FOREGROUND,
                      lineHeight: 1.3,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {activeItem.subtitle}
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>
            {showHint && count > 1 ? (
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: 11,
                  color: MUTED_FOREGROUND,
                  lineHeight: 1.3,
                }}
              >
                {hintText}
              </p>
            ) : null}
          </div>
        ) : null}

        <span aria-live="polite" style={visuallyHidden}>
          {announcement}
        </span>
      </div>
    </div>
  );
});

/** Open-source alias for `CoverFlowStage`. */
export const CoverDeck = CoverFlowStage;

