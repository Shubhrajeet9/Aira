// One shared microphone for the wake word detector, Google recognition and
// the Whisper backup. Audio is resampled to 16 kHz mono and delivered in
// 64 ms frames (1024 samples) by the worklet in public/capture.js.

export const SAMPLE_RATE = 16000;
const FRAME_SECONDS = 1024 / SAMPLE_RATE;
const HISTORY_SECONDS = 2;

export class VoiceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function micError(error) {
  switch (error?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return new VoiceError("permission", "Allow microphone access in your browser to talk to ARIA.");
    case "NotFoundError":
    case "OverconstrainedError":
      return new VoiceError("no-mic", "No microphone found. Check the microphone in Settings.");
    case "NotReadableError":
      return new VoiceError("busy", "Your microphone is in use by another app.");
    default:
      return new VoiceError("mic", "Couldn't start the microphone.");
  }
}

export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / (samples.length || 1));
}

/**
 * @param {{deviceId?: string, noiseSuppression?: boolean, sensitivity?: number}} options
 * @returns {Promise<{track: MediaStreamTrack, subscribe(fn): () => void, recent(seconds): Float32Array[], close(): void}>}
 */
export async function openMicrophone({ deviceId = "", noiseSuppression = true, sensitivity = 100 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new VoiceError("insecure", "Voice needs a secure page. Open ARIA at http://localhost:5187 or over https.");
  const constraints = (exact) => ({
    audio: {
      deviceId: exact && deviceId ? { exact: deviceId } : undefined,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression,
      autoGainControl: true,
    },
  });
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(constraints(true));
  } catch (error) {
    // A saved microphone that was unplugged: fall back to the system default.
    if (deviceId && (error?.name === "OverconstrainedError" || error?.name === "NotFoundError")) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints(false));
      } catch (again) {
        throw micError(again);
      }
    } else throw micError(error);
  }

  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  const listeners = new Set();
  const history = [];
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    listeners.clear();
    stream.getTracks().forEach((t) => t.stop());
    output.stream.getTracks().forEach((t) => t.stop());
    context.close().catch(() => {});
  };

  // Clean speech path: remove rumble, apply the user's sensitivity, and
  // limit peaks so loud speech near the mic doesn't clip.
  const source = context.createMediaStreamSource(stream);
  const highpass = new BiquadFilterNode(context, { type: "highpass", frequency: 80 });
  const gain = new GainNode(context, { gain: sensitivity / 100 });
  const limiter = new DynamicsCompressorNode(context, { threshold: -12, knee: 8, ratio: 6 });
  const output = context.createMediaStreamDestination();
  source.connect(highpass).connect(gain).connect(limiter).connect(output);

  try {
    await context.resume();
    await context.audioWorklet.addModule("/capture.js");
  } catch {
    close();
    throw new VoiceError("audio", "Your browser couldn't process microphone audio.");
  }
  const tap = new AudioWorkletNode(context, "aria-capture");
  tap.port.onmessage = ({ data }) => {
    if (closed) return;
    history.push(data);
    if (history.length > HISTORY_SECONDS / FRAME_SECONDS) history.shift();
    for (const fn of listeners) {
      try {
        fn(data);
      } catch (error) {
        console.error("[voice] frame listener failed", error);
      }
    }
  };
  // The worklet writes no output; connecting it keeps it scheduled.
  limiter.connect(tap).connect(context.destination);

  return {
    /** Processed audio, for recognizers that accept a track (Chrome). */
    track: output.stream.getAudioTracks()[0],
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** The last `seconds` of audio, oldest first. */
    recent(seconds) {
      return history.slice(-Math.ceil(seconds / FRAME_SECONDS));
    },
    close,
    get closed() {
      return closed;
    },
  };
}

export function concat(frames) {
  const out = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) {
    out.set(f, at);
    at += f.length;
  }
  return out;
}
