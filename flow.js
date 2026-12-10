// Flowchart model: Mermaid-style text <-> chart, layout and SVG drawing.
// A chart is { nodes: [{id, s, x, y, t, c}], edges: [{id, a, b, t}] }
// where s is "box" | "round" | "diamond" and x/y are shape centres.
(function (root) {
  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const NODE = /^\s*([A-Za-z0-9_]+)(?:\s*(?:\[\s*(?:"([^"]*)"|([^\]]*?))\s*\]|\{\s*(?:"([^"]*)"|([^}]*?))\s*\}|\(\s*(?:"([^"]*)"|([^)]*?))\s*\)))?/;
  const ARROW = /^\s*(?:--\s+([^|>]+?)\s+-->|-->(?:\s*\|\s*(?:"([^"]*)"|([^|]*?))\s*\|)?)/;

  function parse(text) {
    const nodes = new Map(), edges = [];
    let skipped = 0;
    const take = (m) => {
      const id = m[1];
      const box = m[2] ?? m[3], dia = m[4] ?? m[5], round = m[6] ?? m[7];
      const label = box ?? dia ?? round;
      if (!nodes.has(id)) nodes.set(id, { id, s: "box", t: id });
      if (label !== undefined) {
        const n = nodes.get(id);
        n.t = label;
        n.s = dia !== undefined ? "diamond" : round !== undefined ? "round" : "box";
      }
      return id;
    };
    String(text || "").split("\n").forEach((line) => {
      let rest = line.trim().replace(/;$/, "");
      if (!rest || /^(%%|flowchart\b|graph\b)/.test(rest)) return;
      let m = rest.match(NODE);
      if (!m) { skipped++; return; }
      let prev = take(m);
      rest = rest.slice(m[0].length);
      let a;
      while ((a = rest.match(ARROW))) {
        const after = rest.slice(a[0].length);
        m = after.match(NODE);
        if (!m) break;
        const id = take(m);
        edges.push({ a: prev, b: id, t: (a[1] ?? a[2] ?? a[3] ?? "").trim() });
        prev = id;
        rest = after.slice(m[0].length);
      }
      if (rest.trim()) skipped++;
    });
    return { nodes: [...nodes.values()], edges, skipped };
  }

  function toMermaid(chart) {
    if (!chart) return "";
    const clean = (t) => String(t).replace(/"/g, "'").replace(/\s*\n\s*/g, " ");
    const out = chart.nodes.map((n) => {
      const l = `"${clean(n.t)}"`;
      return n.id + (n.s === "diamond" ? `{${l}}` : n.s === "round" ? `(${l})` : `[${l}]`);
    });
    chart.edges.forEach((e) => {
      out.push(`${e.a} -->${e.t ? `|${clean(e.t).replace(/\|/g, "/")}|` : ""} ${e.b}`);
    });
    return out.join("\n");
  }

  const size = (n) => (n.s === "diamond" ? { w: 128, h: 66 } : { w: 112, h: 40 });

  function freeId(chart, prefix) {
    const used = new Set([...chart.nodes, ...chart.edges].map((x) => x.id));
    let i = 1;
    while (used.has(prefix + i)) i++;
    return prefix + i;
  }

  // Top-to-bottom layered layout. Arrows that loop back are ignored for ranking.
  function layout(chart) {
    const seen = {}, back = new Set(), level = {};
    const walk = (id) => {
      seen[id] = 1;
      chart.edges.forEach((e) => {
        if (e.a !== id) return;
        if (seen[e.b] === 1) back.add(e);
        else if (!seen[e.b]) walk(e.b);
      });
      seen[id] = 2;
    };
    chart.nodes.forEach((n) => { if (!seen[n.id] && !chart.edges.some((e) => e.b === n.id)) walk(n.id); });
    chart.nodes.forEach((n) => { if (!seen[n.id]) walk(n.id); });
    chart.nodes.forEach((n) => (level[n.id] = 0));
    for (let i = 0; i < chart.nodes.length; i++) {
      chart.edges.forEach((e) => {
        if (!back.has(e) && e.a !== e.b && level[e.b] < level[e.a] + 1) level[e.b] = level[e.a] + 1;
      });
    }
    const rows = {};
    chart.nodes.forEach((n) => (rows[level[n.id]] = rows[level[n.id]] || []).push(n));
    Object.keys(rows).forEach((r) => {
      rows[r].forEach((n, j) => {
        n.x = Math.round((200 + (j - (rows[r].length - 1) / 2) * 150) / 10) * 10;
        n.y = 40 + r * 110;
      });
    });
    return chart;
  }

  // Build a chart from text, keeping positions and colours of shapes that
  // already existed (matched by id).
  function fromText(text, old, color) {
    const p = parse(text);
    const before = new Map(((old && old.nodes) || []).map((n) => [n.id, n]));
    const chart = {
      nodes: p.nodes.map((n) => {
        const o = before.get(n.id);
        return { id: n.id, s: n.s, t: n.t, x: o ? o.x : null, y: o ? o.y : null, c: o ? o.c : color };
      }),
      edges: [],
    };
    p.edges.forEach((e) => chart.edges.push({ id: freeId(chart, "e"), a: e.a, b: e.b, t: e.t }));

    const placed = chart.nodes.filter((n) => n.x != null);
    if (!placed.length) return layout(chart);
    chart.nodes.filter((n) => n.x == null).forEach((n) => {
      const parent = chart.edges
        .filter((e) => e.b === n.id)
        .map((e) => chart.nodes.find((x) => x.id === e.a))
        .find((x) => x && x.x != null);
      const set = chart.nodes.filter((x) => x.x != null);
      let x = parent ? parent.x : set[0].x;
      const y = parent ? parent.y + 110 : Math.max(...set.map((s) => s.y)) + 110;
      while (set.some((s) => Math.abs(s.x - x) < 130 && Math.abs(s.y - y) < 60)) x += 140;
      n.x = x;
      n.y = y;
    });
    return chart;
  }

  // Point where the line from the shape's centre towards (tx,ty) leaves it.
  function border(n, tx, ty) {
    const s = size(n), dx = tx - n.x, dy = ty - n.y;
    if (!dx && !dy) return { x: n.x, y: n.y };
    const k = n.s === "diamond"
      ? 1 / (Math.abs(dx) / (s.w / 2) + Math.abs(dy) / (s.h / 2))
      : Math.min(dx ? s.w / 2 / Math.abs(dx) : Infinity, dy ? s.h / 2 / Math.abs(dy) : Infinity);
    return { x: n.x + dx * k, y: n.y + dy * k };
  }

  function ends(chart, e) {
    const a = chart.nodes.find((n) => n.id === e.a), b = chart.nodes.find((n) => n.id === e.b);
    if (!a || !b) return null;
    const p = border(a, b.x, b.y), q = border(b, a.x, a.y);
    return { p, q, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
  }

  function wrap(text) {
    const out = [""];
    String(text).split(/\s+/).forEach((word) => {
      const i = out.length - 1;
      if (!out[i] || (out[i] + " " + word).length <= 15) out[i] = (out[i] + " " + word).trim();
      else out.push(word);
    });
    if (out.length > 2) {
      out.length = 2;
      out[1] = out[1].slice(0, 13) + "…";
    }
    return out.map((l) => (l.length > 17 ? l.slice(0, 16) + "…" : l));
  }

  // SVG markup for all arrows and shapes. opts: { standalone, sel }
  function draw(chart, opts = {}) {
    const fixed = !!opts.standalone;
    const fg = fixed ? "#2b2118" : "var(--fg)";
    const bg = fixed ? "#fffaf3" : "var(--bg)";
    const ac = fixed ? "#B5532B" : "var(--ac)";
    let s = `<defs><marker id="fa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" style="stroke:${fg}" stroke-width="1.5"/></marker></defs>`;

    chart.edges.forEach((e) => {
      const g = ends(chart, e);
      if (!g) return;
      const on = opts.sel === e.id;
      const d = `M${g.p.x} ${g.p.y}L${g.q.x} ${g.q.y}`;
      s += `<g class="e" data-e="${esc(e.id)}">`;
      if (!fixed) s += `<path d="${d}" stroke="transparent" stroke-width="14" fill="none"/>`;
      s += `<path d="${d}" style="stroke:${on ? ac : fg}" stroke-width="${on ? 2.5 : 1.2}" fill="none" marker-end="url(#fa)"/>`;
      if (e.t) {
        const w = e.t.length * 7 + 14;
        s += `<rect x="${g.mx - w / 2}" y="${g.my - 10}" width="${w}" height="20" rx="10" style="fill:${bg};stroke:${on ? ac : fg};stroke-opacity:.35"/>`;
        s += `<text x="${g.mx}" y="${g.my + 4}" text-anchor="middle" font-size="11" style="fill:${fg}">${esc(e.t)}</text>`;
      }
      s += "</g>";
    });

    chart.nodes.forEach((n) => {
      const z = size(n), on = opts.sel === n.id;
      const x = n.x - z.w / 2, y = n.y - z.h / 2;
      const base = `style="fill:${bg}"`;
      const tint = `fill="${esc(n.c)}" fill-opacity=".28" style="stroke:${on ? ac : esc(n.c)}" stroke-width="${on ? 2.5 : 1.3}"`;
      s += `<g class="n${on ? " sel" : ""}" data-n="${esc(n.id)}">`;
      if (n.s === "diamond") {
        const pts = `${n.x},${y} ${x + z.w},${n.y} ${n.x},${y + z.h} ${x},${n.y}`;
        s += `<polygon points="${pts}" ${base}/><polygon points="${pts}" ${tint}/>`;
      } else {
        const at = `x="${x}" y="${y}" width="${z.w}" height="${z.h}" rx="${n.s === "round" ? 20 : 7}"`;
        s += `<rect ${at} ${base}/><rect ${at} ${tint}/>`;
      }
      const lines = wrap(n.t);
      lines.forEach((line, i) => {
        s += `<text x="${n.x}" y="${n.y + 4 + (i - (lines.length - 1) / 2) * 14}" text-anchor="middle" font-size="12" style="fill:${fg}">${esc(line)}</text>`;
      });
      if (!fixed) {
        [[n.x, y], [x + z.w, n.y], [n.x, y + z.h], [x, n.y]].forEach(([hx, hy]) => {
          s += `<g class="h" data-h="${esc(n.id)}"><circle cx="${hx}" cy="${hy}" r="10" fill="transparent"/><circle cx="${hx}" cy="${hy}" r="4.5" style="fill:${ac};stroke:${bg}" stroke-width="1.5"/></g>`;
        });
      }
      s += "</g>";
    });
    return s;
  }

  function bounds(chart) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    chart.nodes.forEach((n) => {
      const z = size(n);
      x1 = Math.min(x1, n.x - z.w / 2); y1 = Math.min(y1, n.y - z.h / 2);
      x2 = Math.max(x2, n.x + z.w / 2); y2 = Math.max(y2, n.y + z.h / 2);
    });
    return { x1, y1, x2, y2 };
  }

  // Standalone SVG file, or null when there is nothing to draw.
  function toSvg(chart) {
    if (!chart || !chart.nodes.length) return null;
    const b = bounds(chart), pad = 24;
    const x = b.x1 - pad, y = b.y1 - pad, w = b.x2 - b.x1 + pad * 2, h = b.y2 - b.y1 + pad * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="system-ui,sans-serif">` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fffaf3"/>${draw(chart, { standalone: true })}</svg>`;
  }

  root.Flow = { parse, toMermaid, fromText, layout, size, freeId, border, ends, bounds, draw, toSvg };
  if (typeof module !== "undefined") module.exports = root.Flow;
})(typeof window !== "undefined" ? window : globalThis);
