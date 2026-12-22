import React, { useEffect, useRef, useState } from "react";
import { GripVertical, Trash2 } from "lucide-react";

// Up next: drag a song up or down to reorder it, swipe it sideways to remove it.
// A mouse can drag any part of the row. On a touch screen the row scrolls the
// list, so reordering starts from the grip. The grip also takes arrow keys and Delete.
const START = 7; // px of movement before a press becomes a drag

export default function QueueList({ songs, renderSong, onMove, onRemove, onRestore }) {
  const list = useRef(), gesture = useRef(null), dragged = useRef(false);
  const [removed, setRemoved] = useState(null);
  const order = songs.map((a) => a.id);
  const latest = useRef();
  latest.current = { order, onMove, onRemove };

  const items = () => [...list.current.querySelectorAll(".queue-item")];
  function reset() {
    const g = gesture.current;
    if (!g) return;
    cancelAnimationFrame(g.frame);
    gesture.current = null;
    list.current?.classList.remove("sorting");
    for (const el of g.items || [g.el]) {
      el.classList.remove("lifted", "swiping", "will-remove");
      el.style.transform = "";
      el.style.removeProperty("--swipe");
      el.firstElementChild.style.width = "";
    }
  }
  useEffect(() => reset, []);
  // The song changed or the list reloaded during a drag: the positions are stale.
  useEffect(reset, [order.join("\n")]);
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 7000);
    return () => clearTimeout(timer);
  }, [removed]);

  function remove(id) {
    const { order, onRemove } = latest.current, index = order.indexOf(id);
    if (index < 0) return;
    const song = songs.find((a) => a.id === id);
    setRemoved({ song, undo: onRemove(id) });
  }
  function down(e, id) {
    if (e.button || !e.isPrimary || gesture.current) return;
    dragged.current = false;
    gesture.current = {
      id, el: e.currentTarget, pointer: e.pointerId, x: e.clientX, y: e.clientY, mode: "",
      grip: !!e.target.closest(".grip"), mouse: e.pointerType === "mouse", trail: [],
    };
  }
  function place() {
    const g = gesture.current, dy = g.lastY - g.y + g.scroller.scrollTop - g.scrolled;
    const at = g.tops[g.from] + dy + g.heights[g.from] / 2;
    let to = g.from;
    while (to < g.items.length - 1 && at > g.tops[to + 1] + g.heights[to + 1] / 2) to++;
    while (to > 0 && at < g.tops[to - 1] + g.heights[to - 1] / 2) to--;
    g.to = to;
    g.items.forEach((el, i) => {
      const shift = i === g.from ? dy : i > g.from && i <= to ? -g.heights[g.from] : i < g.from && i >= to ? g.heights[g.from] : 0;
      el.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  }
  // Holding a song at the top or bottom edge scrolls the list.
  function edgeScroll() {
    const g = gesture.current;
    if (g?.mode !== "sort") return;
    const box = g.scroller.getBoundingClientRect(), zone = Math.min(56, box.height * 0.08); // small on phones, where the list is short
    const over = g.lastY < box.top + zone ? g.lastY - box.top - zone : g.lastY > box.bottom - zone ? g.lastY - box.bottom + zone : 0;
    if (over * (g.lastY - g.y) > 0) { // only towards the edge it was dragged to
      g.scroller.scrollTop += Math.max(-14, Math.min(14, over / 4));
      place();
    }
    g.frame = requestAnimationFrame(edgeScroll);
  }
  function move(e) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    g.lastY = e.clientY;
    if (!g.mode) {
      if (Math.hypot(dx, dy) < START) return;
      const sideways = Math.abs(dx) > Math.abs(dy);
      if (!sideways && !g.grip && !g.mouse) return; // the finger is scrolling
      g.mode = sideways ? "swipe" : "sort";
      dragged.current = true;
      g.el.setPointerCapture(g.pointer);
      if (g.mode === "sort") {
        g.items = items();
        g.from = g.to = g.items.indexOf(g.el);
        g.tops = g.items.map((el) => el.offsetTop);
        g.heights = g.items.map((el) => el.offsetHeight);
        g.scroller = list.current.closest(".queue-body");
        g.scrolled = g.scroller.scrollTop;
        list.current.classList.add("sorting");
        g.el.classList.add("lifted");
        g.frame = requestAnimationFrame(edgeScroll);
      } else g.el.classList.add("swiping");
    }
    if (g.mode === "sort") return place();
    g.dx = dx;
    g.trail = [...g.trail, [e.timeStamp, dx]].slice(-5);
    g.el.style.setProperty("--swipe", dx + "px");
    const bin = g.el.firstElementChild;
    bin.style.width = Math.abs(dx) + "px";
    bin.dataset.side = dx > 0 ? "left" : "right";
    g.el.classList.toggle("will-remove", Math.abs(dx) > g.el.offsetWidth * 0.35);
  }
  function up(e) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    setTimeout(() => (dragged.current = false)); // after the click that ends a drag
    if (g.mode === "sort") {
      const { from, to, id } = g;
      reset();
      if (from !== to) latest.current.onMove(id, to);
    } else if (g.mode === "swipe") {
      const [t0, x0] = g.trail[0], [t1, x1] = g.trail.at(-1);
      const speed = e.timeStamp - t1 < 80 && t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
      const flick = Math.abs(g.dx) > 50 && Math.abs(speed) > 0.5 && speed * g.dx > 0;
      const gone = flick || Math.abs(g.dx) > g.el.offsetWidth * 0.35;
      reset();
      if (gone) remove(g.id);
    } else gesture.current = null;
  }
  // Capturing a touch takes it from the button it began on, which also reports a loss.
  const cancel = (e) => e.target === e.currentTarget && gesture.current?.pointer === e.pointerId && reset();
  function keys(e, id, i) {
    const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : -1;
    if (e.key === "Delete" || e.key === "Backspace") remove(id);
    else if (to >= 0 && to < order.length) onMove(id, to);
    else if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    e.stopPropagation(); // the arrow keys are also player shortcuts
  }
  return (
    <>
      {songs.length > 0 && <p className="queue-hint">Drag to reorder · swipe sideways to remove</p>}
      <div className="queue-list" ref={list} onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (!dragged.current) return;
          dragged.current = false; // the end of a drag isn't a click
          e.preventDefault();
          e.stopPropagation();
        }}>
        {songs.map((a, i) => (
          <div className="queue-item" key={a.id} onPointerDown={(e) => down(e, a.id)} onPointerMove={move}
            onPointerUp={up} onPointerCancel={reset} onLostPointerCapture={cancel}>
            <span className="queue-bin" aria-hidden="true"><Trash2 /></span>
            <div className="row">
              {renderSong(a)}
              <button className="grip" title="Drag to reorder" onKeyDown={(e) => keys(e, a.id, i)}
                aria-label={`Reorder ${a.title}. Arrow keys move it, Delete removes it.`}>
                <GripVertical />
              </button>
            </div>
          </div>
        ))}
      </div>
      {removed && (
        <div className="queue-undo" role="status">
          <span>Removed {removed.song.title}</span>
          <button onClick={() => { onRestore(removed.undo); setRemoved(null); }}>Undo</button>
        </div>
      )}
    </>
  );
}
