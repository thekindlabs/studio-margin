// Drag-and-drop editing of note.chart on an <svg> element.
// FlowCanvas.create({ svg, input, onChange(note), say(message) })
(function (root) {
  const snap = (v) => Math.round(v / 10) * 10;

  function create({ svg, input, onChange, say }) {
    const views = new Map();     // note id -> {x, y, z}
    const histories = new Map(); // note id -> {past, future}
    let note = null;
    let V = { x: 0, y: 0, z: 1 };
    let sel = null;
    let drag = null;
    let editing = null;
    let needsFit = false;
    let last = { key: null, at: 0 };

    const C = () => note.chart;
    const node = (id) => C().nodes.find((n) => n.id === id);
    const edge = (id) => C().edges.find((e) => e.id === id);
    const history = () => {
      if (!histories.has(note.id)) histories.set(note.id, { past: [], future: [] });
      return histories.get(note.id);
    };
    const copy = () => JSON.stringify(C());
    function push(snapshot) {
      const h = history();
      h.past.push(snapshot || copy());
      if (h.past.length > 100) h.past.shift();
      h.future = [];
    }
    function changed() {
      onChange(note);
      draw();
    }

    function draw() {
      if (!note || !note.chart) return;
      let s = `<defs><pattern id="dg" width="${20 * V.z}" height="${20 * V.z}" patternUnits="userSpaceOnUse" x="${V.x}" y="${V.y}"><circle cx="1" cy="1" r="1" style="fill:var(--bd)"/></pattern></defs>`;
      s += '<rect width="100%" height="100%" fill="url(#dg)"/>';
      s += `<g transform="translate(${V.x},${V.y}) scale(${V.z})">${Flow.draw(C(), { sel })}`;
      if (drag && drag.kind === "link" && node(drag.id)) {
        const p = Flow.border(node(drag.id), drag.px, drag.py);
        s += `<path d="M${p.x} ${p.y}L${drag.px} ${drag.py}" style="stroke:var(--ac)" stroke-width="2" stroke-dasharray="5 4" fill="none"/>`;
      }
      s += "</g>";
      if (!C().nodes.length) {
        s += '<text x="50%" y="50%" text-anchor="middle" font-size="13" style="fill:var(--mut)">Drag a shape here, or double-click</text>';
      }
      svg.innerHTML = s;
    }

    function fit() {
      const W = svg.clientWidth, H = svg.clientHeight;
      if (!W || !H) { needsFit = true; return; }
      needsFit = false;
      if (!C().nodes.length) {
        Object.assign(V, { x: 0, y: 0, z: 1 });
      } else {
        const b = Flow.bounds(C());
        V.z = Math.max(0.3, Math.min(1.1, (W - 32) / (b.x2 - b.x1), (H - 56) / (b.y2 - b.y1)));
        V.x = (W - (b.x1 + b.x2) * V.z) / 2;
        V.y = (H - 24 - (b.y1 + b.y2) * V.z) / 2;
      }
      draw();
    }

    function zoom(factor, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) {
      const z = Math.max(0.3, Math.min(2.5, V.z * factor));
      V.x = cx - ((cx - V.x) * z) / V.z;
      V.y = cy - ((cy - V.y) * z) / V.z;
      V.z = z;
      draw();
    }

    const point = (e) => {
      const r = svg.getBoundingClientRect();
      return { x: (e.clientX - r.left - V.x) / V.z, y: (e.clientY - r.top - V.y) / V.z };
    };
    const hit = (p) =>
      [...C().nodes].reverse().find((n) => {
        const z = Flow.size(n);
        return Math.abs(p.x - n.x) <= z.w / 2 + 8 && Math.abs(p.y - n.y) <= z.h / 2 + 8;
      });

    function addNode(shape, x, y) {
      const n = {
        id: Flow.freeId(C(), "N"), s: shape, x: snap(x), y: snap(y), c: note.color,
        t: shape === "diamond" ? "Question?" : shape === "round" ? "Start" : "Step",
      };
      C().nodes.push(n);
      sel = n.id;
      return n;
    }
    function connect(a, b) {
      const e = { id: Flow.freeId(C(), "e"), a, b, t: "" };
      C().edges.push(e);
      return e;
    }

    function edit(id) {
      const n = node(id), e = edge(id);
      let x, y;
      if (n) { x = n.x; y = n.y; }
      else if (e && Flow.ends(C(), e)) { const g = Flow.ends(C(), e); x = g.mx; y = g.my; }
      else return;
      editing = id;
      input.hidden = false;
      input.style.left = Math.max(4, Math.min(svg.clientWidth - 124, x * V.z + V.x - 60)) + "px";
      input.style.top = Math.max(4, Math.min(svg.clientHeight - 30, y * V.z + V.y - 13)) + "px";
      input.value = (n || e).t;
      input.placeholder = e ? "Yes / No" : "Label";
      setTimeout(() => { input.focus(); input.select(); }, 0);
    }
    function endEdit(keep) {
      if (!editing) return;
      const target = node(editing) || edge(editing);
      const value = input.value.trim();
      editing = null;
      input.hidden = true;
      // An empty label is allowed on arrows only.
      if (keep && target && value !== target.t && (value || target.a)) {
        push();
        target.t = value;
        changed();
      } else {
        draw();
      }
    }

    function load(next) {
      if (note && note !== next) {
        // Same id means the note was reloaded from storage: drop stale input.
        endEdit(note.id !== next.id);
        drag = null;
        if (note.id !== next.id) sel = null;
      }
      note = next;
      if (views.has(note.id)) {
        V = views.get(note.id);
        draw();
      } else {
        V = { x: 0, y: 0, z: 1 };
        views.set(note.id, V);
        draw();
        fit();
      }
    }

    function remove() {
      if (!sel) { say("Select a shape or arrow first"); return; }
      push();
      C().nodes = C().nodes.filter((n) => n.id !== sel);
      C().edges = C().edges.filter((e) => e.id !== sel && e.a !== sel && e.b !== sel);
      sel = null;
      changed();
    }
    function step(from, to, message) {
      const h = history();
      if (!h[from].length) { say(message); return; }
      endEdit(false);
      h[to].push(copy());
      note.chart = JSON.parse(h[from].pop());
      sel = null;
      changed();
    }
    const undo = () => step("past", "future", "Nothing to undo");
    const redo = () => step("future", "past", "Nothing to redo");

    function addInView(shape) {
      endEdit(true);
      push();
      const x = (svg.clientWidth / 2 - V.x) / V.z;
      let y = (svg.clientHeight / 2 - V.y) / V.z;
      while (hit({ x, y })) y += 70;
      addNode(shape, x, y);
      changed();
    }
    function dropAt(shape, e) {
      const r = svg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      endEdit(true);
      push();
      const p = point(e);
      addNode(shape, p.x, p.y);
      changed();
    }

    svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      endEdit(true);
      const p = point(e);
      const h = e.target.closest("[data-h]");
      const n = e.target.closest("[data-n]");
      const arrow = e.target.closest("[data-e]");
      svg.setPointerCapture(e.pointerId);

      const key = h ? "h:" + h.dataset.h : n ? n.dataset.n : arrow ? arrow.dataset.e : "background";
      const now = Date.now();
      const double = last.key === key && now - last.at < 350;
      last = { key, at: double ? 0 : now };

      if (double && !h) {
        if (n || arrow) { sel = key; draw(); edit(key); }
        else { push(); const m = addNode("box", p.x, p.y); changed(); edit(m.id); }
        return;
      }
      if (h) {
        drag = { kind: "link", id: h.dataset.h, px: p.x, py: p.y };
      } else if (n) {
        const o = node(n.dataset.n);
        sel = o.id;
        drag = { kind: "node", id: o.id, dx: p.x - o.x, dy: p.y - o.y, before: copy(), moved: false };
      } else if (arrow) {
        sel = arrow.dataset.e;
        say("Arrow selected. Double-click to label it");
      } else {
        sel = null;
        drag = { kind: "pan", sx: e.clientX - V.x, sy: e.clientY - V.y };
      }
      draw();
    });

    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const p = point(e);
      if (drag.kind === "node") {
        const o = node(drag.id);
        if (!o) return;
        const x = snap(p.x - drag.dx), y = snap(p.y - drag.dy);
        if (x !== o.x || y !== o.y) { o.x = x; o.y = y; drag.moved = true; draw(); }
      } else if (drag.kind === "link") {
        drag.px = p.x; drag.py = p.y; draw();
      } else {
        V.x = e.clientX - drag.sx; V.y = e.clientY - drag.sy; draw();
      }
    });

    function release(e) {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.kind === "node" && d.moved) { push(d.before); changed(); return; }
      const from = d.kind === "link" && e.type === "pointerup" ? node(d.id) : null;
      if (from) {
        const p = point(e), target = hit(p);
        if (target && target.id !== d.id) {
          if (!C().edges.some((x) => x.a === d.id && x.b === target.id)) {
            push();
            const made = connect(d.id, target.id);
            sel = made.id;
            changed();
            if (from.s === "diamond") edit(made.id);
            return;
          }
        } else if (!target && Math.hypot(p.x - from.x, p.y - from.y) > 70) {
          push();
          const made = addNode("box", p.x, p.y);
          connect(d.id, made.id);
          changed();
          edit(made.id);
          return;
        }
      }
      draw();
    }
    svg.addEventListener("pointerup", release);
    svg.addEventListener("pointercancel", release);

    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      endEdit(true);
      const r = svg.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") endEdit(true);
      if (e.key === "Escape") endEdit(false);
    });
    input.addEventListener("blur", () => endEdit(true));

    new ResizeObserver(() => {
      if (!note || !svg.clientWidth) return;
      if (needsFit) fit(); else draw();
    }).observe(svg);

    return {
      load, endEdit, fit, zoom, remove, undo, redo, addInView, dropAt,
      tidy() {
        if (!C().nodes.length) return;
        endEdit(true);
        push();
        Flow.layout(C());
        changed();
        fit();
      },
      clear() {
        if (!C().nodes.length) return;
        endEdit(false);
        push();
        note.chart = { nodes: [], edges: [] };
        sel = null;
        changed();
        say("Canvas cleared. Use the undo arrow to bring it back");
      },
      setColor(color) {
        const n = sel && node(sel);
        if (!n) { say("Select a shape first"); return; }
        push();
        n.c = color;
        changed();
      },
      // Returns true when the key was used.
      key(e) {
        if (editing || !note) return false;
        const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
        if ((k === "delete" || k === "backspace") && sel) remove();
        else if (mod && k === "z") e.shiftKey ? redo() : undo();
        else if (mod && k === "y") redo();
        else return false;
        return true;
      },
    };
  }

  root.FlowCanvas = { create };
})(window);
