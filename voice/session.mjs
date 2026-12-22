// The assistant's state machine. Pure: every UI state change goes through
// `reduce`, so impossible combinations (listening while speaking, a late
// result after Stop) are rejected in one place and covered by tests.
//
//   off ──start──▶ starting ──ready──▶ standby ◀──────────────┐
//    │                                   │ listen               │ done / fail
//    └───────────────listen──────────────▶ listening ──think──▶ thinking ──speak──▶ speaking
//                                          ▲   │ fail                                │
//                                          └───┴──────────── listen (retry) ─────────┘
//   any ──stop──▶ off

export const STATUS = ["off", "starting", "standby", "listening", "thinking", "speaking"];

export function initialState(handsFree = false) {
  return { status: "off", heard: "", reply: "", handsFree };
}

const allowed = {
  start: ["off"],
  ready: ["starting"],
  listen: ["off", "starting", "standby", "speaking", "thinking"],
  interim: ["listening"],
  think: ["listening"],
  reply: ["thinking", "speaking"],
  speak: ["thinking"],
  done: ["listening", "thinking", "speaking"],
  fail: ["starting", "standby", "listening", "thinking", "speaking"],
};

export function reduce(state, event) {
  if (event.type === "configure") return { ...state, handsFree: !!event.handsFree };
  if (event.type === "stop") return initialState(state.handsFree);
  if (!allowed[event.type]?.includes(state.status)) return state;
  const rest = state.handsFree ? "standby" : "off";
  switch (event.type) {
    case "start":
      return { ...state, status: "starting", heard: "", reply: "" };
    case "ready":
      return { ...state, status: "standby" };
    case "listen":
      return { ...state, status: "listening", heard: "", reply: event.prompt || "" };
    case "interim":
      return { ...state, heard: event.text || "" };
    case "think":
      return { ...state, status: "thinking", heard: event.text ?? state.heard, reply: "" };
    case "reply":
      return { ...state, reply: event.text || "" };
    case "speak":
      return { ...state, status: "speaking", reply: event.text ?? state.reply };
    case "done":
      return { ...state, status: rest, reply: event.text ?? state.reply };
    case "fail":
      return { ...state, status: state.status === "starting" ? "off" : rest, reply: event.message || "" };
  }
  return state;
}

export const LABELS = {
  starting: "Starting microphone…",
  standby: "Say “Hey ARIA”",
  listening: "Listening…",
  thinking: "On it…",
  speaking: "ARIA",
  done: "ARIA",
};
