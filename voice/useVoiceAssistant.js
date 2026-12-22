// Connects microphone, wake word, recognition, the app's command handler and
// spoken replies. UI state lives in the reducer from session.mjs; audio
// resources live in a ref and are always released through stopAll().

import { useCallback, useEffect, useReducer, useRef } from "react";
import { mainLocale, normalizeConfig, replyVoice } from "./config.mjs";
import { initialState, reduce } from "./session.mjs";
import { normalizeReply, understand } from "./understand.mjs";
import { openMicrophone, rms, VoiceError } from "./mic.js";
import { createWakeDetector } from "./wake.js";
import { hear } from "./recognize.js";
import { chime, say } from "./speak.js";

const LEAD_SECONDS = 1.5; // audio kept from before a wake, for one-breath requests

export function emitLevel(level) {
  window.dispatchEvent(new CustomEvent("aria-voice-level", { detail: Math.min(1, level) }));
}

const message = (error) =>
  error instanceof VoiceError ? error.message : "Voice assistant error. Please try again.";

/**
 * @param {object} p
 * @param {object} p.config saved voice settings
 * @param {(fn: (c: object) => object) => void} p.change update saved settings
 * @param {(command: object) => Promise<string|object>} p.command the app's command handler
 * @param {(text: string) => void} p.notify show a toast
 * @param {(on: boolean) => void} p.duck lower music while listening
 * @param {string[]} p.titles library titles, to help match song names
 */
export function useVoiceAssistant({ config, change, command, notify, duck, titles }) {
  const cfg = normalizeConfig(config);
  const [state, dispatch] = useReducer(reduce, cfg.handsFree, initialState);
  const props = useRef();
  props.current = { cfg, change, command, notify, duck, titles };
  const res = useRef({ mic: null, wake: null, session: null, turn: null, unlevel: null });

  const releaseAudio = () => {
    const r = res.current;
    r.unlevel?.();
    r.wake?.close();
    r.mic?.close();
    Object.assign(r, { mic: null, wake: null, unlevel: null });
    emitLevel(0);
  };

  const stopAll = useCallback(() => {
    const r = res.current;
    r.session?.abort();
    r.turn?.abort();
    r.session = r.turn = null;
    releaseAudio();
    props.current.duck(false);
    dispatch({ type: "stop" });
  }, []);

  async function openMic() {
    const { cfg } = props.current;
    const mic = await openMicrophone({
      deviceId: cfg.mic,
      noiseSuppression: cfg.noiseSuppression,
      sensitivity: cfg.sensitivity,
    });
    res.current.mic = mic;
    res.current.unlevel = mic.subscribe((frame) => emitLevel(rms(frame) * 12));
    return mic;
  }

  const turnOffHandsFree = () => props.current.change((c) => ({ ...c, handsFree: false }));

  async function startHandsFree() {
    stopAll();
    const session = new AbortController();
    res.current.session = session;
    dispatch({ type: "start" });
    try {
      const mic = await openMic();
      if (session.signal.aborted) return;
      const wake = await createWakeDetector(mic, () => runTurn({ fromWake: true }));
      if (session.signal.aborted) return wake.close();
      res.current.wake = wake;
      dispatch({ type: "ready" });
    } catch (error) {
      if (session.signal.aborted) return;
      console.error("[voice] hands-free start failed", error);
      releaseAudio();
      dispatch({ type: "fail", message: message(error) });
      props.current.notify(message(error));
      turnOffHandsFree();
    }
  }

  // One request: listen → understand → act → reply. A reply that asks for
  // more (retry) listens once more without the wake word.
  async function runTurn({ fromWake = false, attempt = 0, prompt = "" } = {}) {
    res.current.turn?.abort();
    const turn = new AbortController();
    res.current.turn = turn;
    const { signal } = turn;
    const current = () => res.current.turn === turn;
    const p = props.current;
    let ownMic = false;
    let after = null;
    try {
      let mic = res.current.mic;
      if (!mic) {
        mic = await openMic();
        ownMic = true;
        if (signal.aborted) return;
      }
      res.current.wake?.pause();
      const lead = fromWake ? mic.recent(LEAD_SECONDS) : [];
      dispatch({ type: "listen", prompt });
      p.duck(true);
      chime(true);

      const titles = p.titles || [];
      const heard = await hear({
        mic,
        language: p.cfg.language,
        signal,
        lead,
        onInterim: (text) => dispatch({ type: "interim", text }),
        accept: (alternatives) => !!understand(alternatives, titles),
      });
      if (signal.aborted) return;
      const understood = understand(heard.alternatives, titles);
      if (!understood) {
        const text = heard.alternatives.length ? "Sorry, I didn't understand that." : "I didn't hear anything.";
        chime(false);
        dispatch({ type: "done", text });
        return;
      }
      const { command: cmd, text } = understood;
      dispatch({ type: "think", text });

      if (cmd.type === "cancel") {
        chime(false);
        dispatch({ type: "done", text: "Cancelled" });
        return;
      }
      if (cmd.type === "sleep") {
        dispatch({ type: "speak", text: "Okay, I'll stop listening." });
        if (p.cfg.speak) await say("Okay, I'll stop listening.", { voice: replyVoice(p.cfg), lang: mainLocale(p.cfg.language), signal });
        if (current()) {
          turnOffHandsFree();
          stopAll();
        }
        return;
      }

      let out;
      try {
        out = normalizeReply(await p.command(cmd));
      } catch (error) {
        console.error("[voice] command failed", cmd, error);
        out = { text: "Sorry, something went wrong.", speak: true };
      }
      if (signal.aborted) return;
      out.start?.();
      if (out.speak && p.cfg.speak && out.text) {
        dispatch({ type: "speak", text: out.text });
        await say(out.text, { voice: replyVoice(p.cfg), lang: mainLocale(p.cfg.language), signal });
        if (signal.aborted) return;
      } else dispatch({ type: "reply", text: out.text });

      if (out.retry && attempt < 1) {
        res.current.turn = null; // hand over to the follow-up turn without aborting it
        return await runTurn({ attempt: attempt + 1, prompt: out.text });
      }
      if (out.retry) p.notify(out.text);
      after = out.after;
      dispatch({ type: "done", text: out.text });
    } catch (error) {
      if (signal.aborted) return;
      console.error("[voice] turn failed", error);
      dispatch({ type: "fail", message: message(error) });
      p.notify(message(error));
    } finally {
      if (current()) {
        res.current.turn = null;
        props.current.duck(false);
        res.current.wake?.resume();
      }
      if (ownMic && !res.current.wake) releaseAudio();
      try {
        after?.(); // e.g. start playback after announcing it
      } catch (error) {
        console.error("[voice] after-reply action failed", error);
      }
    }
  }

  /** Talk now (button, Alt+A). Pressing while listening cancels. */
  const activate = () => {
    if (state.status === "listening" || state.status === "thinking" || state.status === "speaking") return cancelTurn();
    if (state.status === "starting") return;
    runTurn();
  };

  function cancelTurn() {
    const r = res.current;
    if (!r.turn) return;
    r.turn.abort();
    r.turn = null;
    props.current.duck(false);
    r.wake?.resume();
    if (!r.wake) releaseAudio();
    dispatch({ type: "done", text: "" });
  }

  // Restart listening when hands-free or the audio settings change.
  const audioKey = [cfg.handsFree, cfg.mic, cfg.noiseSuppression, cfg.sensitivity].join("|");
  useEffect(() => {
    dispatch({ type: "configure", handsFree: cfg.handsFree });
    if (cfg.handsFree) startHandsFree();
    else stopAll();
    return stopAll;
  }, [audioKey]);

  // Release the microphone when the page is hidden in the back/forward cache.
  useEffect(() => {
    const hide = () => stopAll();
    const show = (e) => e.persisted && props.current.cfg.handsFree && startHandsFree();
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    };
  }, []);

  // Pause while another feature (voice search) needs the microphone.
  const suspend = () => stopAll();
  const resume = () => props.current.cfg.handsFree && startHandsFree();

  return { state, activate, cancel: cancelTurn, stop: stopAll, suspend, resume, turnOffHandsFree };
}
