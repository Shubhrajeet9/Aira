import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff } from "lucide-react";
import { useVoiceAssistant } from "./useVoiceAssistant.js";
import { LABELS } from "./session.mjs";
import VoiceSearch from "./VoiceSearch.jsx";
import { normalizeReply } from "./understand.mjs";

// CSS classes in style.css predate the state machine's names.
const HUD_CLASS = { done: "done", standby: "standby", listening: "listening", thinking: "working", speaking: "speaking", starting: "starting" };

// A command spoken into the search mic: run it quietly, with a toast.
const performer = (command, notify) => async (cmd) => {
  try {
    const out = normalizeReply(await command(cmd));
    if (cmd.signal?.aborted) return; // closed while it was looking
    out.start?.();
    if (out.text) notify(out.text);
    out.after?.();
  } catch (error) {
    console.error("[voice] search-mic command failed", cmd, error);
    notify("Sorry, something went wrong.");
  }
};

/** ARIA for Windows: the same microphone button, without "Hey ARIA". `remote` listens (desktop/voice.cjs). */
export function DesktopMic({ remote, config, command, notify, duck, titles, search }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <div className="voice-tools">
        <button className={"voice" + (on ? " active" : "")} aria-label="Voice search" title="Voice search" onClick={() => setOn(true)}><Mic /></button>
      </div>
      {on && <VoiceSearch remote={remote} config={config} duck={duck} search={search} close={() => setOn(false)} perform={performer(command, notify)} titles={titles} />}
    </>
  );
}

/**
 * The header microphone, the floating status ring and voice search.
 * Props are passed straight to useVoiceAssistant, plus `search(term)` for dictation.
 */
export function VoiceAssistant({ config, change, command, notify, duck, titles, search }) {
  const voice = useVoiceAssistant({ config, change, command, notify, duck, titles });
  const { state } = voice;
  const [dictating, setDictating] = useState(false);
  const hud = useRef();
  const latest = useRef();
  latest.current = { voice, dictating };

  useEffect(() => {
    const level = (e) => hud.current?.style.setProperty("--energy", String(e.detail));
    const keys = (e) => {
      const { voice, dictating } = latest.current;
      if (dictating) return;
      if (e.altKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        voice.activate();
      } else if (e.key === "Escape" && ["listening", "thinking", "speaking"].includes(voice.state.status)) voice.cancel();
    };
    window.addEventListener("aria-voice-level", level);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("aria-voice-level", level);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  const openSearch = () => {
    voice.suspend();
    setDictating(true);
  };
  const closeSearch = () => {
    setDictating(false);
    voice.resume();
  };

  const active = ["listening", "thinking", "speaking"].includes(state.status);
  const handsFree = state.handsFree;

  // Keep the last reply visible for 4 s after a turn ends.
  const [lingering, setLingering] = useState(false);
  const resting = state.status === "off" || state.status === "standby";
  useEffect(() => {
    setLingering(resting && !!state.reply);
    if (!resting || !state.reply) return;
    const t = setTimeout(() => setLingering(false), 4000);
    return () => clearTimeout(t);
  }, [state.status, state.reply]);

  // "done": a finished request whose reply is still on screen.
  const showDone = lingering && resting; // `lingering` lags one render behind a new turn
  const status = showDone ? "done" : state.status === "off" ? "standby" : state.status;
  const detail =
    state.status === "listening"
      ? state.heard || state.reply || "Go ahead, I'm listening"
      : state.status === "thinking"
        ? state.heard
        : state.status === "speaking" || showDone
          ? state.reply
          : handsFree
            ? "Say “Hey ARIA” or tap the ring"
            : "";

  return (
    <>
      <div className="voice-tools">
        <button className={"voice" + (dictating ? " active" : "")} aria-label="Voice search" title="Voice search" onClick={openSearch}>
          <Mic />
        </button>
      </div>
      {dictating && <VoiceSearch config={config} duck={duck} search={search} close={closeSearch} perform={performer(command, notify)} titles={titles} />}
      {!dictating &&
        (state.status !== "off" || showDone) &&
        createPortal(
          <div ref={hud} className={"voice-hud " + HUD_CLASS[status]} role="status" aria-live="polite">
            <button className="orb" aria-label={active ? "Stop (Esc)" : "Talk now (Alt+A)"} title={active ? "Stop (Esc)" : "Talk now (Alt+A)"} onClick={voice.activate}>
              <span />
            </button>
            <div>
              <strong>{LABELS[status]}</strong>
              <i className="mic-level" aria-hidden="true" />
              <small>{detail}</small>
            </div>
            {handsFree && (
              <button aria-label="Turn off hands-free" title="Turn off hands-free" onClick={voice.turnOffHandsFree}>
                <MicOff />
              </button>
            )}
          </div>,
          document.querySelector(".app") || document.body,
        )}
    </>
  );
}
