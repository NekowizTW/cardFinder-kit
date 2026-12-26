// Card-icon locator (port of an earlier offline locator, with cell-centre placement).
// Icons are bright, saturated squares on a darker UI: binarise,
// close holes, take connected components, split strips of touching icons into square cells.
// Added for the browser demo:
//  - the work scale follows the screenshot width (original: half of a 1080 px phone screenshot), so
//    cropped or small screenshots from other players work without a multi-scale search;
//  - team-edit cards (icon + crystal panel + stat panel form one tall component): the icon is the
//    top square;
//  - the owned-card list (pages) has a fixed 5 x 3 grid.
import { resampleRect } from './image.mjs';

const THR = 70;
// working width for a 1080 px phone screenshot (original locate-binary: half resolution)
const WORK_W = 540;

// Binary mask + components at work scale. Returns { w, h, k, rgb, m, comps } with k = original px
// per work px.
export function components(img, workW = WORK_W) {
  const k = Math.max(1, img.w / workW);
  const w = Math.max(1, Math.round(img.w / k));
  const h = Math.max(1, Math.round(img.h / k));
  const rgb = resampleRect(img.ii, [0, 0, img.w, img.h], w, h);
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[3 * i];
    const g = rgb[3 * i + 1];
    const b = rgb[3 * i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    bin[i] = mx > THR + 60 || (mx > THR && mx - mn > 60) ? 1 : 0;
  }
  const morph = (s, dil) => {
    const o = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let v = dil ? 0 : 1;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const p = s[(y + dy) * w + x + dx];
            v = dil ? v | p : v & p;
          }
        }
        o[y * w + x] = v;
      }
    }
    return o;
  };
  const m = morph(morph(bin, true), false);
  const lab = new Int32Array(w * h).fill(-1);
  const comps = [];
  const st = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const id = comps.length;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    let n = 0;
    st.length = 0;
    st.push(s);
    lab[s] = id;
    while (st.length) {
      const p = st.pop();
      const x = p % w;
      const y = (p / w) | 0;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && m[p - 1] && lab[p - 1] < 0) {
        lab[p - 1] = id;
        st.push(p - 1);
      }
      if (x < w - 1 && m[p + 1] && lab[p + 1] < 0) {
        lab[p + 1] = id;
        st.push(p + 1);
      }
      if (y > 0 && m[p - w] && lab[p - w] < 0) {
        lab[p - w] = id;
        st.push(p - w);
      }
      if (y < h - 1 && m[p + w] && lab[p + w] < 0) {
        lab[p + w] = id;
        st.push(p + w);
      }
    }
    comps.push({
      x0, y0, x1, y1, n,
    });
  }
  return {
    w, h, k, rgb, m, comps,
  };
}

// Luminance standard deviation inside a work-scale box (icons have texture; buttons and panels are
// flat).
function boxSd({ w, rgb }, bx, by, bs) {
  let s = 0;
  let s2 = 0;
  let n = 0;
  const step = Math.max(1, Math.round(bs / 36));
  for (let y = by + 4; y < by + bs - 4; y += step) {
    for (let x = bx + 4; x < bx + bs - 4; x += step) {
      const p = 3 * (y * w + x);
      const l = 0.3 * rgb[p] + 0.59 * rgb[p + 1] + 0.11 * rgb[p + 2];
      s += l;
      s2 += l * l;
      n++;
    }
  }
  return n ? Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) : 0;
}

// Longest run of rows of component c whose mask covers >= 60 % of its width: { y0, h, outside } in
// work px, or null; outside = mean coverage of the component's other rows.
function mainBand(m, w, c) {
  const bw = c.x1 - c.x0 + 1;
  const fill = [];
  for (let y = c.y0; y <= c.y1; y++) {
    let s = 0;
    for (let x = c.x0; x <= c.x1; x++) s += m[y * w + x];
    fill.push(s / bw);
  }
  let best = null;
  let start = -1;
  for (let i = 0; i <= fill.length; i++) {
    if (i < fill.length && fill[i] >= 0.6) {
      if (start < 0) start = i;
      continue;
    }
    if (start >= 0 && (!best || i - start > best.h)) best = { i0: start, h: i - start };
    start = -1;
  }
  if (!best) return null;
  const rest = fill.filter((_, i) => i < best.i0 || i >= best.i0 + best.h);
  const outside = rest.length ? rest.reduce((a, b) => a + b, 0) / rest.length : 0;
  return { y0: c.y0 + best.i0, h: best.h, outside };
}

// Boxes [x, y, s] in image px with a kind: 'cell' (square icons) or 'tall' (team-edit card: top
// square).
export function locate(img, { workW = WORK_W } = {}) {
  const C = components(img, workW);
  const { m, w, k } = C;
  // size limits in work px, relative to the 540 px working width of the original (50-110 px icons)
  const rs = C.w / workW;
  const lo = 50 * rs;
  const hi = 110 * rs; // rs < 1 only when the image is narrower than workW
  const out = [];
  for (const c of C.comps) {
    const bw = c.x1 - c.x0 + 1;
    let bh = c.y1 - c.y0 + 1;
    if (Math.min(bw, bh) < lo * 0.8) continue;
    const fill = c.n / (bw * bh);
    // a row whose blob is taller than its icons (the selected card's glow above, the 幫手 label below
    // a helper): split by the main band, the longest run of rows filled across >= 60 % of the
    // width, when that band is one icon tall. Measured on a 6-card quest team row: blob 131 px
    // tall, band 85 px -> 6 cells, not 5. Only for strips of >= 2 icons whose rows outside the band
    // are sparse (glow, label): an icon with a dark stripe through its art also has a band, but
    // dense rows around it.
    const band = mainBand(m, w, c);
    const bandOK = band && band.h >= lo && band.h <= hi && band.h < bh * 0.9
      && bw >= band.h * 1.5 && band.outside < 0.35;
    const bandY0 = bandOK ? band.y0 : null;
    if (bandY0 != null) bh = band.h;
    let grid = null;
    if (bh >= lo && fill >= 0.6) {
      for (let r = 1; r <= 6; r++) {
        for (let q = 1; q <= 6; q++) {
          if (bandY0 != null && r > 1) continue;
          const cw = bw / q;
          const ch = bh / r;
          if (ch < lo || ch > hi) continue;
          const err = Math.abs(cw / ch - 1);
          if (err < 0.15 && (!grid || err < grid.err)) {
            grid = {
              q, r, cw, ch, err, ...(bandY0 != null ? { y0: bandY0 } : {}),
            };
          }
        }
      }
      // icons with a label stuck below/above (EX-AS tag): one row of q square cells, keep the
      // fuller end
      if (!grid) {
        for (let q = 1; q <= 6 && !grid; q++) {
          const cw = bw / q;
          if (cw >= lo && cw <= hi && bh > cw * 1.05 && bh < cw * 1.6) {
            const fillAt = (yy) => {
              let s = 0;
              for (let y = yy; y < yy + cw; y++) {
                for (let x = c.x0; x <= c.x1; x++) s += m[y * w + x];
              }
              return s;
            };
            const yb = Math.round(c.y1 + 1 - cw);
            grid = {
              q, r: 1, cw, ch: cw, err: 0, y0: fillAt(c.y0) >= fillAt(yb) ? c.y0 : yb,
            };
          }
        }
      }
    }
    if (grid) {
      for (let j = 0; j < grid.r; j++) {
        for (let i = 0; i < grid.q; i++) {
        // cell-centre placement: blobs include a ~5 px glow, so the icon is 0.93 x pitch in
        // multi-cell strips and 0.965 x side for a single icon (offset/NOTES.md)
          const multi = grid.q > 1 || grid.r > 1;
          const pitch = Math.min(grid.cw, grid.ch);
          const bs = Math.round(pitch * (multi ? 0.93 : 0.965));
          const cx = c.x0 + grid.cw * (i + 0.5);
          const cy = (grid.y0 ?? c.y0) + grid.ch * (j + 0.5);
          const bx = Math.round(cx - bs / 2);
          const by = Math.round(cy - bs / 2);
          if (boxSd(C, bx, by, bs) < 35) continue;
          out.push({ kind: 'cell', box: [bx * k, by * k, bs * k] });
        }
      }
      continue;
    }
    // team-edit card: icon on top of the crystal and stat panels -> tall component, about 2-2.8 x
    // its width
    if (bw >= lo && bw <= hi * 1.3 && bh > bw * 1.75 && bh < bw * 3.2 && fill >= 0.55) {
      const bs = Math.round(bw * 0.965);
      const bx = Math.round(c.x0 + (bw - bs) / 2);
      const by = Math.round(c.y0 + (bw - bs) / 2);
      if (boxSd(C, bx, by, bs) < 35) continue;
      out.push({
        kind: 'tall', box: [bx * k, by * k, bs * k], card: [c.x0 * k, c.y0 * k, bw * k, bh * k],
      });
    }
  }
  // one screen normally uses one icon size: keep the dominant size; tall cards win when there are
  // >= 3 of them
  const tall = out.filter((o) => o.kind === 'tall');
  const pool = tall.length >= 3 ? tall : out.filter((o) => o.kind === 'cell');
  const sizes = pool.map((o) => o.box[2]);
  const mode = sizes.reduce((best, s) => {
    const n = sizes.filter((t) => Math.abs(t - s) <= s * 0.15).length;
    return n > best[1] ? [s, n] : best;
  }, [0, 0])[0];
  return pool
    .filter((o) => Math.abs(o.box[2] - mode) <= mode * 0.15)
    .map((o) => ({ ...o, box: o.box.map((v) => Math.round(v)) }))
    .sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
}

// Owned-card list page (1080 x 2160 layout): fixed 5 x 3 grid, empty cells (flat) dropped; slots
// stay 1..15.
export function pageBoxes(img) {
  const k = img.w / 1080;
  const out = [];
  for (let i = 0; i < 15; i++) {
    const b = [99.3 + 180.75 * (i % 5), 914.4 + 180.85 * Math.floor(i / 5), 158]
      .map((v) => Math.round(v * k));
    let s = 0;
    let s2 = 0;
    let n = 0;
    for (let y = b[1] + 16; y < b[1] + b[2] - 16; y += 2) {
      for (let x = b[0] + 16; x < b[0] + b[2] - 16; x += 2) {
        const l = img.gray[y * img.w + x];
        s += l;
        s2 += l * l;
        n++;
      }
    }
    if (Math.sqrt(s2 / n - (s / n) ** 2) >= 12) out.push({ kind: 'page', slot: i + 1, box: b });
  }
  return out;
}

// Team-edit stat panels: light grey rectangles (HP / 攻擊 / COST) below each card, side by side.
// Returns the largest row of similar panels as icon boxes: the icon is centred above the panel, its
// side is card pitch / 1.128 and its top 1.5 sides above the panel (measured on 28 team-edit
// screenshots).
export function findPanels(img, workW = WORK_W) {
  const k = Math.max(1, img.w / workW);
  const w = Math.max(1, Math.round(img.w / k));
  const h = Math.max(1, Math.round(img.h / k));
  const rgb = resampleRect(img.ii, [0, 0, img.w, img.h], w, h);
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[3 * i];
    const g = rgb[3 * i + 1];
    const b = rgb[3 * i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    bin[i] = mn > 170 && mx - mn < 45 ? 1 : 0;
  }
  // closing with radius 3 (text inside the panel becomes part of it), separable max / min filters
  const filt = (s, dil, R) => {
    const t = new Uint8Array(w * h);
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = dil ? 0 : 1;
        for (let d = -R; d <= R; d++) {
          const xx = x + d;
          const p = xx < 0 || xx >= w ? 0 : s[y * w + xx];
          v = dil ? v | p : v & p;
        }
        t[y * w + x] = v;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = dil ? 0 : 1;
        for (let d = -R; d <= R; d++) {
          const yy = y + d;
          const p = yy < 0 || yy >= h ? 0 : t[yy * w + x];
          v = dil ? v | p : v & p;
        }
        o[y * w + x] = v;
      }
    }
    return o;
  };
  const m = filt(filt(bin, true, 3), false, 3);
  const lab = new Int32Array(w * h).fill(-1);
  const panels = [];
  const st = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    let n = 0;
    st.length = 0;
    st.push(s);
    lab[s] = 1;
    while (st.length) {
      const p = st.pop();
      const x = p % w;
      const y = (p / w) | 0;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && m[q] && lab[q] < 0) {
          lab[q] = 1;
          st.push(q);
        }
      }
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (bw > 20 && bh > 12 && bw / bh > 1.1 && bw / bh < 3 && n / (bw * bh) > 0.75) {
      panels.push([x0 * k, y0 * k, bw * k, bh * k]);
    }
  }
  // rows: same top (within 10 % of the width) and width (within 12 %); the biggest row with >= 3
  // panels whose width is 0.76-0.9 x the pitch (team-edit: 0.82-0.84) wins. The beige 問答 / COST
  // boxes of the clear-team screens also form light rows, but only 2 alike and almost touching
  // (0.94 x pitch).
  const med = (a) => {
    const b = [...a].sort((x, y) => x - y);
    return b[b.length >> 1];
  };
  let best = [];
  for (const p of panels) {
    const row = panels
      .filter((q) => Math.abs(q[1] - p[1]) < 0.1 * p[2] && Math.abs(q[2] - p[2]) < 0.12 * p[2])
      .sort((a, b) => a[0] - b[0]);
    if (row.length < 3 || row.length <= best.length) continue;
    const pitch = Math.min(...row.slice(1).map((q, i) => q[0] - row[i][0]));
    const ratio = med(row.map((q) => q[2])) / pitch;
    if (ratio >= 0.76 && ratio <= 0.9) best = row;
  }
  if (!best.length) return null;
  const width = med(best.map((p) => p[2]));
  const top = med(best.map((p) => p[1]));
  const ph = med(best.map((p) => p[3]));
  const pitch = Math.min(...best.slice(1).map((p, i) => p[0] - best[i][0]));
  // side from the card pitch (1.118-1.134 x side) when two cards are adjacent; the panel width
  // (0.92-0.94 x side) is less stable (a panel can merge with a light frame)
  const s = pitch < 1.5 * width ? pitch / 1.128 : width / 0.93;
  const x0 = best[0][0] + best[0][2] / 2;
  return {
    s,
    pitch,
    rows: ph / s > 0.48 ? 3 : 2,
    cards: best.map((p) => ({
      slot: Math.round((p[0] + p[2] / 2 - x0) / pitch) + 1,
      panel: p.map(Math.round),
      box: [Math.round(p[0] + p[2] / 2 - s / 2), Math.round(top - 1.5 * s), Math.round(s)],
    })),
  };
}
