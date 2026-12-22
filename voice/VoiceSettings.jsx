import React, { useEffect, useRef, useState } from "react";
import { DEFAULTS, LANGUAGES, normalizeConfig, VOICES } from "./config.mjs";

export function VoiceSettings({ config, change }) {
  const cfg = normalizeConfig(config);
  const update = (key, value) => change((prev) => ({ ...normalizeConfig(prev), [key]: value }));
  const meter = useRef();
  const [devices, setDevices] = useState([]);

  useEffect(() => {
    const level = (e) => meter.current?.style.setProperty("--level", e.detail);
    window.addEventListener("aria-voice-level", level);
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((items) => setDevices(items.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default")))
      .catch(() => {});
    return () => window.removeEventListener("aria-voice-level", level);
  }, []);

  return (
    <section className="aria-settings">
      <label className="aria-toggle">
        <strong>Hands-free “Hey ARIA”</strong>
        <input type="checkbox" role="switch" checked={cfg.handsFree} onChange={(e) => update("handsFree", e.target.checked)} />
      </label>
      <p>
        Say “Hey ARIA” or “OK ARIA” while ARIA is open. The wake word is detected on this computer. Audio is sent for
        recognition only after you say it. Without hands-free, press the ARIA button or Alt+A.
      </p>
      <details>
        <summary>Voice & language</summary>
        <div className="voice-tuning">
          <label>
            Command language
            <select aria-label="Command language" value={cfg.language} onChange={(e) => update("language", e.target.value)}>
              {Object.entries(LANGUAGES).map(([id, l]) => (
                <option key={id} value={id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <p>Try: “{LANGUAGES[cfg.language].example}”</p>
          <label>
            <span>
              Mic sensitivity <output>{cfg.sensitivity}%</output>
            </span>
            <input type="range" min="50" max="200" step="5" aria-label="Mic sensitivity" aria-valuetext={cfg.sensitivity + " percent"}
              value={cfg.sensitivity} style={{ "--pos": (cfg.sensitivity - 50) / 1.5 + "%" }}
              onChange={(e) => update("sensitivity", e.target.valueAsNumber)} />
          </label>
          <div className="voice-scale">
            <small>Noisy room</small>
            <small>Quiet voice</small>
          </div>
          {cfg.handsFree && (
            <div className="voice-level">
              Mic level <i ref={meter} />
            </div>
          )}
          <label className="noise-control">
            <input type="checkbox" checked={cfg.noiseSuppression} onChange={(e) => update("noiseSuppression", e.target.checked)} />
            Reduce background noise
          </label>
          <label>
            <span>
              Music while listening <output>{cfg.listenVolume ? cfg.listenVolume + "%" : "Muted"}</output>
            </span>
            <input type="range" min="0" max="30" step="1" aria-label="Music while listening" value={cfg.listenVolume}
              style={{ "--pos": cfg.listenVolume / 0.3 + "%" }} onChange={(e) => update("listenVolume", e.target.valueAsNumber)} />
          </label>
          <p>Percentage of your current volume. Restored when ARIA finishes.</p>
          <label>
            Microphone
            <select aria-label="Microphone" value={cfg.mic} onChange={(e) => update("mic", e.target.value)}>
              <option value="">System default</option>
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Microphone " + (i + 1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            ARIA’s voice
            <select aria-label="Assistant voice" value={cfg.persona} onChange={(e) => update("persona", e.target.value)}>
              {Object.entries(VOICES).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="noise-control">
            <input type="checkbox" checked={cfg.speak} onChange={(e) => update("speak", e.target.checked)} />
            Spoken replies
          </label>
          <button type="button" onClick={() => change((prev) => ({ ...normalizeConfig(prev), ...DEFAULTS, handsFree: cfg.handsFree, mic: cfg.mic }))}>
            Reset voice settings
          </button>
        </div>
        <p>
          In Chrome and Edge, your request is recognised by the browser's online speech service. If that's unavailable,
          ARIA uses the Whisper model on this computer instead.
        </p>
      </details>
    </section>
  );
}
