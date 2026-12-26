// Template digit reader (template matching proved more reliable
// than OCR on other players' screenshots). Every crop is resampled so that digits are about 30 px
// high; text lines come from the row profile of the ink mask, glyphs from a DP partition of the
// line into n pieces, each classified by NCC against per-digit mean templates (16 x 24, loaded
// from digits.json).
//
// Fonts / screens:
//   edit   team-edit stat panel: HP, 攻擊, COST under each icon (green / dark digits on a
//          light panel)
//   detail clear-team detail: white HP and 攻擊 digits on the dark red bar right of each icon
//   box    beige COST / 過關回合數 boxes (list and detail), dark digits
const GW = 16;
const GH = 24;

// Region of one number group relative to its icon box [x, y, s] (fractions of s) and the work scale
// k = S0 / s. lines: expected text lines (edit: HP, 攻擊, COST). counts: digit counts tried per line.
export const FIELDS = {
  edit: {
    font: 'edit',
    ink: 'dark',
    S0: 300,
    rect: [0.42, 1.5, 0.53, 0.58],
    keys: ['hp', 'atk', 'cost'],
    counts: [[4, 5], [4, 5], [2, 3]],
  },
  edit2: {
    font: 'edit',
    ink: 'dark',
    S0: 300,
    rect: [0.42, 1.5, 0.53, 0.42],
    keys: ['hp', 'atk'],
    counts: [[4, 5], [4, 5]],
  },
  detailHp: {
    font: 'detail',
    ink: 'light',
    S0: 140,
    rect: [1.72, 0.9, 1.9, 0.33],
    keys: ['hp'],
    counts: [[4, 5]],
  },
  detailAtk: {
    font: 'detail',
    ink: 'light',
    S0: 140,
    rect: [3.95, 0.9, 1.8, 0.33],
    keys: ['atk'],
    counts: [[4, 5]],
  },
};

const minch = (c) => {
  const g = new Float32Array(c.w * c.h);
  for (let i = 0; i < c.w * c.h; i++) {
    g[i] = Math.min(c.rgb[3 * i], c.rgb[3 * i + 1], c.rgb[3 * i + 2]);
  }
  return g;
};
function otsu(g) {
  const hist = new Array(256).fill(0);
  g.forEach((v) => hist[Math.max(0, Math.min(255, Math.round(v)))]++);
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0;
  let wB = 0;
  let best = 0;
  let th = 128;
  const n = g.length;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += t * hist[t];
    const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (v > best) {
      best = v;
      th = t;
    }
  }
  return th;
}
// Bilinear crop + scale of [x0, y0, cw, ch] by factor k from an RGBA image -> { w, h, rgb }
export function cropScale(img, [x0, y0, cw, ch], k) {
  const W = Math.max(1, Math.round(cw * k));
  const H = Math.max(1, Math.round(ch * k));
  const out = new Uint8Array(W * H * 3);
  const d = img.data;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const fx = Math.min(img.w - 1.001, Math.max(0, x0 + (i + 0.5) / k - 0.5));
      const fy = Math.min(img.h - 1.001, Math.max(0, y0 + (j + 0.5) / k - 0.5));
      const xi = Math.floor(fx);
      const yi = Math.floor(fy);
      const ax = fx - xi;
      const ay = fy - yi;
      for (let c = 0; c < 3; c++) {
        const p = (xx, yy) => d[(yy * img.w + xx) * 4 + c];
        const top = p(xi, yi) * (1 - ax) + p(xi + 1, yi) * ax;
        const bottom = p(xi, yi + 1) * (1 - ax) + p(xi + 1, yi + 1) * ax;
        out[(j * W + i) * 3 + c] = top * (1 - ay) + bottom * ay;
      }
    }
  }
  return { w: W, h: H, rgb: out };
}

// Ink crop of one field: { w, h, dark (0..1 ink strength), mask }
export function inkCrop(img, box, field) {
  const [x, y, s] = box;
  const f = FIELDS[field];
  const k = f.S0 / s;
  const [rx, ry, rw, rh] = f.rect;
  const c = cropScale(img, [x + rx * s, y + ry * s, rw * s, rh * s], k);
  const g = minch(c);
  const dark = new Float32Array(c.w * c.h);
  const mask = new Uint8Array(c.w * c.h);
  if (f.ink === 'dark') {
    const th = otsu(g);
    const bg = Array.from(g).filter((v) => v > th).sort((a, b) => a - b);
    const b = bg[bg.length >> 1] ?? 255;
    for (let i = 0; i < g.length; i++) {
      dark[i] = Math.max(0, Math.min(1, (b - g[i]) / Math.max(30, b - th) / 2));
      mask[i] = g[i] <= th ? 1 : 0;
    }
  } else {
    // white digits; the pink "HP" and gold "攻擊" labels stay below the threshold on the min channel
    for (let i = 0; i < g.length; i++) {
      dark[i] = Math.max(0, Math.min(1, (g[i] - 120) / 120));
      mask[i] = g[i] >= 185 ? 1 : 0;
    }
  }
  return {
    w: c.w, h: c.h, dark, mask, crop: c,
  };
}

// Remove mask components touching the left/right edge, specks and tall shapes (panel frame,
// neighbouring art)
function dropEdge(C) {
  const { w, h, mask } = C;
  const lab = new Int32Array(w * h).fill(-1);
  const bad = [];
  let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    const st = [i];
    lab[i] = id;
    let edge = false;
    let n = 0;
    let y0 = h;
    let y1 = 0;
    while (st.length) {
      const p = st.pop();
      const px = p % w;
      const py = (p / w) | 0;
      n++;
      if (px === 0 || px === w - 1) edge = true;
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const qx = px + dx;
        const qy = py + dy;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
        const q = qy * w + qx;
        if (mask[q] && lab[q] < 0) {
          lab[q] = id;
          st.push(q);
        }
      }
    }
    bad[id] = edge || n < 12 || y1 - y0 > 60;
    id++;
  }
  for (let i = 0; i < w * h; i++) {
    if (lab[i] >= 0 && bad[lab[i]]) {
      mask[i] = 0;
      C.dark[i] = 0;
    }
  }
}
// Text lines: bands of rows with enough ink
export function lines(C) {
  dropEdge(C);
  const { w, h, mask } = C;
  const prof = new Array(h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) prof[y] += mask[y * w + x];
  const out = [];
  let st = -1;
  for (let y = 0; y <= h; y++) {
    const on = y < h && prof[y] >= 2;
    if (on && st < 0) st = y;
    if (!on && st >= 0) {
      if (y - st >= 10) out.push([st, y - 1]);
      st = -1;
    }
  }
  return out;
}
const resize = (C, x0, y0, x1, y1) => { // ink sub-image -> GW x GH (3x3 supersampled nearest)
  const o = new Float32Array(GW * GH);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      let s = 0;
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          const fx = x0 + ((i + (sx + 0.5) / 3) / GW) * bw - 0.5;
          const fy = y0 + ((j + (sy + 0.5) / 3) / GH) * bh - 0.5;
          const xi = Math.max(0, Math.min(C.w - 1, Math.round(fx)));
          const yi = Math.max(0, Math.min(C.h - 1, Math.round(fy)));
          s += C.dark[yi * C.w + xi];
        }
      }
      o[j * GW + i] = s / 9;
    }
  }
  return o;
};
const zn = (v) => {
  const n = v.length;
  let m = 0;
  for (const a of v) m += a;
  m /= n;
  let ss = 0;
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    o[i] = v[i] - m;
    ss += o[i] ** 2;
  }
  ss = Math.sqrt(ss) || 1;
  for (let i = 0; i < n; i++) o[i] /= ss;
  return o;
};
function runs(C, [ly0, ly1]) {
  const { w, mask } = C;
  const col = new Array(w).fill(0);
  for (let x = 0; x < w; x++) for (let y = ly0; y <= ly1; y++) col[x] += mask[y * w + x];
  const r = [];
  let st = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && col[x] > 0;
    if (on && st < 0) st = x;
    if (!on && st >= 0) {
      r.push([st, x - 1]);
      st = -1;
    }
  }
  return { col, r };
}
function classify(T, C, g, lineH) {
  const v = zn(resize(C, g.x0, g.y0, g.x1, g.y1));
  const ar = (g.x1 - g.x0 + 1) / lineH;
  let best = null;
  for (const t of T) {
    let s = 0;
    for (let i = 0; i < v.length; i++) s += v[i] * t.v[i];
    const sc = s - 1.5 * Math.abs(ar - t.ar);
    if (!best || sc > best.sc) best = { d: t.d, ncc: s, sc };
  }
  return best;
}
// Read one line as exactly n glyphs for each n in counts: DP partition of the ink extent into n
// pieces (0.25..1.25 line heights wide), each trimmed to its ink and classified; cuts through ink
// are penalised.
export function readNumber(T, C, band, counts) {
  const { col } = runs(C, band);
  const lineH = band[1] - band[0] + 1;
  const xa = col.findIndex((v) => v > 0);
  const xb = col.length - 1 - [...col].reverse().findIndex((v) => v > 0);
  const empty = {
    text: '', glyphs: [], minNcc: 0, mean: -9, alt: [],
  };
  if (xa < 0) return empty;
  const minW = Math.round(0.25 * lineH);
  const maxW = Math.round(1.25 * lineH);
  const cache = new Map();
  // first ink column at or after x / at or before x, so a piece is trimmed in O(1); pieces are
  // cached by their trimmed ink extent (many cut pairs trim to the same glyph)
  const nextInk = new Int32Array(col.length + 1).fill(col.length);
  const prevInk = new Int32Array(col.length).fill(-1);
  for (let x = col.length - 1; x >= 0; x--) nextInk[x] = col[x] ? x : nextInk[x + 1];
  for (let x = 0; x < col.length; x++) {
    if (col[x]) prevInk[x] = x;
    else prevInk[x] = x > 0 ? prevInk[x - 1] : -1;
  }
  const piece = (a, b) => {
    const x0 = nextInk[a];
    const x1 = prevInk[b];
    const key = x0 * 10000 + x1;
    if (cache.has(key)) return cache.get(key);
    let r = null;
    if (x1 - x0 + 1 >= Math.max(2, 0.15 * lineH)) {
      let y0 = band[1];
      let y1 = band[0];
      for (let x = x0; x <= x1; x++) {
        for (let y = band[0]; y <= band[1]; y++) {
          if (C.mask[y * C.w + x]) {
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
      if (y1 - y0 >= 0.5 * lineH) {
        r = classify(T, C, {
          x0, x1, y0, y1,
        }, lineH);
      }
    }
    cache.set(key, r);
    return r;
  };
  const cutPen = (c) => (0.6 * (col[c - 1] || 0)) / lineH;
  const W = xb - xa + 2;
  const dp = (allowed) => {
    const res = [];
    for (const n of counts) {
      const f = Array.from({ length: n + 1 }, () => new Float64Array(W).fill(-Infinity));
      const bk = Array.from({ length: n + 1 }, () => new Int32Array(W).fill(-1));
      const pc = Array.from({ length: n + 1 }, () => new Array(W));
      f[0][0] = 0;
      for (let k = 1; k <= n; k++) {
        for (let e = 1; e < W; e++) {
          for (let w = minW; w <= maxW && w <= e; w++) {
            const s = e - w;
            if (!allowed[e] || !allowed[s] || f[k - 1][s] === -Infinity) continue;
            const p = piece(xa + s, xa + e - 1);
            if (!p) continue;
            const v = f[k - 1][s] + p.sc - (e < W - 1 ? cutPen(xa + e) : 0);
            if (v > f[k][e]) {
              f[k][e] = v;
              bk[k][e] = s;
              pc[k][e] = p;
            }
          }
        }
      }
      if (f[n][W - 1] === -Infinity) continue;
      const gl = [];
      for (let k = n, e = W - 1; k > 0; k--) {
        gl.unshift(pc[k][e]);
        e = bk[k][e];
      }
      res.push({
        n,
        text: gl.map((g) => g.d).join(''),
        glyphs: gl.map((g) => ({ d: g.d, ncc: +g.ncc.toFixed(3) })),
        minNcc: Math.min(...gl.map((g) => g.ncc)),
        mean: f[n][W - 1] / n,
      });
    }
    res.sort((a, b) => b.mean - a.mean);
    if (!res.length) return empty;
    const alt = res.slice(1).map((r) => ({ n: r.n, text: r.text, mean: +r.mean.toFixed(3) }));
    return { ...res[0], alt };
  };
  // cuts only where the column has little ink or a local ink minimum (touching glyphs in blurry
  // screenshots); a cut through the dense middle of a glyph rarely wins and skipping those makes
  // the DP several times faster. If no partition exists with these cuts, every column is allowed
  // (the original search).
  const cutOK = new Uint8Array(W).fill(1);
  const c = (e) => col[xa + e - 1] ?? 0;
  for (let e = 1; e < W - 1; e++) {
    cutOK[e] = c(e) <= 0.45 * lineH || (c(e) <= c(e - 1) && c(e) <= c(e + 1)) ? 1 : 0;
  }
  const r1 = dp(cutOK);
  return r1.text ? r1 : dp(new Uint8Array(W).fill(1));
}

// Read one field group (e.g. the team-edit panel or the detail HP bar) next to an icon box.
// Returns { hp?, atk?, cost?, conf: { key: min glyph NCC } } with numbers or null.
export function readField(templates, img, box, field) {
  const f = FIELDS[field];
  const T = templates[f.font];
  const C = inkCrop(img, box, field);
  let L = lines(C);
  // keep the expected number of lines: the tallest bands (labels and specks are thinner)
  if (L.length > f.keys.length) {
    const height = (band) => band[1] - band[0];
    L = L.map((b, i) => [b, i])
      .sort((a, b) => height(b[0]) - height(a[0]))
      .slice(0, f.keys.length)
      .sort((a, b) => a[1] - b[1])
      .map(([b]) => b);
  }
  const out = { conf: {} };
  f.keys.forEach((key, i) => {
    const band = L.length === f.keys.length ? L[i] : null;
    if (!band) {
      out[key] = null;
      out.conf[key] = 0;
      return;
    }
    const r = readNumber(T, C, band, f.counts[i]);
    out[key] = r.text ? +r.text : null;
    out.conf[key] = +r.minNcc.toFixed(3);
  });
  return out;
}

// For template building: glyph vectors of a line when it splits into the expected digit count
export function glyphVectors(C, band, text) {
  const { r, col } = runs(C, band);
  const lineH = band[1] - band[0] + 1;
  const gs = r.filter(([a, b]) => {
    let y0 = band[1];
    let y1 = band[0];
    for (let x = a; x <= b; x++) {
      for (let y = band[0]; y <= band[1]; y++) {
        if (C.mask[y * C.w + x]) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    }
    return !(b - a + 1 < 0.18 * lineH && y1 - y0 < 0.5 * lineH);
  });
  while (gs.length < text.length) { // split the widest run at its weakest column (middle 25-75 %)
    let wi = 0;
    gs.forEach((g, i) => {
      if (g[1] - g[0] > gs[wi][1] - gs[wi][0]) wi = i;
    });
    const [a, b] = gs[wi];
    let cut = -1;
    let cv = 1e9;
    for (let x = Math.round(a + 0.25 * (b - a)); x <= Math.round(a + 0.75 * (b - a)); x++) {
      if (col[x] < cv) {
        cv = col[x];
        cut = x;
      }
    }
    if (cut <= a || cut >= b) break;
    gs.splice(wi, 1, [a, cut - 1], [cut + 1, b]);
  }
  if (gs.length !== text.length) return null;
  return gs.map(([x0, x1], i) => {
    let y0 = band[1];
    let y1 = band[0];
    for (let x = x0; x <= x1; x++) {
      for (let y = band[0]; y <= band[1]; y++) {
        if (C.mask[y * C.w + x]) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    }
    return { d: text[i], v: Array.from(zn(resize(C, x0, y0, x1, y1))), ar: (x1 - x0 + 1) / lineH };
  });
}
