// Card-icon identifier: port of an earlier offline identifier onto a compact database.
// Differences from the original (which reads 64 px RGB + 128 px grey caches, about 250 MB):
//  - coarse art feature 22x24 RGB stored as int8 (z-normalised x QSCALE);
//  - grey refine uses a T x T template of the art centre only (the only template pixels the
//    original NCC ever reads), compared with the same region of the screenshot area-sampled from
//    the integral image, so one sample serves every candidate and any screenshot scale;
//  - the RGB art evidence for look-alikes uses the coarse feature (same region, 22x24 instead of
//    26x28);
//  - families, twins, frameless flags and per-attribute mean orbs are precomputed in icons.json.
import {
  mad, mean,
  sampleBox, znorm,
} from './image.mjs';

// regions (fractions of the icon box)
// coarse art centre
export const ART = [18 / 128, 30 / 128, 84 / 128, 100 / 128];
// grey NCC region (original: art centre 15-65 % x 22-72 %)
export const TPL_REGION = [0.15, 0.22, 0.65, 0.72];
// brightness ratio (dimmed team cells / shine)
export const LUMR = [0.14, 0.23, 0.66, 0.78];
// attribute orb, top-left
export const ORB = [0.05, 0.05, 0.25, 0.25];
// frame colour: thin strips on the left, top, bottom and right edges, clear of overlays
export const STRIPS = [
  [0.005, 0.3, 0.045, 0.7],
  [0.3, 0.005, 0.62, 0.045],
  [0.3, 0.955, 0.55, 0.995],
  [0.955, 0.3, 0.995, 0.55],
];
export const QSCALE = 32; // int8 quantisation of z-normalised features (|z| <= 3.97)

const CLOSE = 0.05;
const TEAM_LUM = 0.6;
const SHINE_LUM = 1.15;
const NONE_NCC = 0.6;
const NONE_RGB = 0.5;
const J1 = [[1, 0, 0]];
const J6 = [
  [1, 0, 0], [1.05, 0, 0], [0.95, 0, 0], [1, 0.03, 0.03], [1, -0.03, -0.03], [1.05, 0, 0.03],
];
const JF = [[0.94, 0, 0], [0.88, 0, 0], [1, 0, 0], [0.94, 0.03, 0.03], [0.94, -0.03, -0.03]];

// ---------- database ----------
// Features of one wiki icon: ii64 = integral image of the 64 px RGB icon, iiGrey = integral image
// of a grey version (any size, e.g. the 128 px grey cache; R = G = B) of side greySide.
export function iconFeatures(ii64, iiGrey, greySide, { gw, gh, T }) {
  const z = znorm(sampleBox(ii64, 0, 0, 64, ART, gw, gh));
  const coarse = new Int8Array(z.length);
  for (let t = 0; t < z.length; t++) {
    coarse[t] = Math.max(-127, Math.min(127, Math.round(z[t] * QSCALE)));
  }
  const g = sampleBox(iiGrey, 0, 0, greySide, TPL_REGION, T, T);
  const tpl = new Uint8Array(T * T);
  for (let i = 0; i < T * T; i++) tpl[i] = Math.round(g[3 * i]);
  const orb = Uint8Array.from(sampleBox(ii64, 0, 0, 64, ORB, 4, 4), Math.round);
  const frame = Uint8Array.from(
    STRIPS.flatMap((st) => [...sampleBox(ii64, 0, 0, 64, st, 1, 1)]),
    Math.round,
  );
  return {
    z, coarse, tpl, orb, frame, lum: Math.round(mean(sampleBox(ii64, 0, 0, 64, LUMR, 13, 14))),
  };
}
// Pack features into the icons.bin / icons.json pair read by loadDB.
// cards[j] = [[id, name, prop, rank, cost, hp, atk], ...]; extra = { built, source, frameless,
// family, twins, propOrb }
export function packDB(feats, files, cards, { gw, gh, T }, extra = {}) {
  const n = feats.length;
  const D = gw * gh * 3;
  const TT = T * T;
  const sec = {
    coarse: new Int8Array(n * D),
    tpl: new Uint8Array(n * TT),
    orb: new Uint8Array(n * 48),
    frame: new Uint8Array(n * 12),
    lum: new Uint8Array(n),
  };
  feats.forEach((f, j) => {
    sec.coarse.set(f.coarse, j * D);
    sec.tpl.set(f.tpl, j * TT);
    sec.orb.set(f.orb, j * 48);
    sec.frame.set(f.frame, j * 12);
    sec.lum[j] = f.lum;
  });
  let off = 0;
  const layout = Object.entries(sec).map(([name, a]) => {
    const s = { name, offset: off, bytes: a.byteLength };
    off += a.byteLength;
    return s;
  });
  const bin = new Uint8Array(off);
  Object.values(sec).forEach((a, i) => {
    bin.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), layout[i].offset);
  });
  const meta = {
    frameless: [],
    family: [],
    twins: [],
    propOrb: {},
    ...extra,
    n,
    coarse: { gw, gh, qscale: QSCALE },
    tpl: T,
    layout,
    icons: files,
    cards,
  };
  return { meta, bin };
}
// meta = icons.json, buf = ArrayBuffer of icons.bin
export function loadDB(meta, buf) {
  const sec = Object.fromEntries(meta.layout.map((s) => [s.name, s]));
  const view = (name, Type) => (
    new Type(buf, sec[name].offset, sec[name].bytes / Type.BYTES_PER_ELEMENT)
  );
  const { n } = meta;
  const D = meta.coarse.gw * meta.coarse.gh * 3;
  const T = meta.tpl;
  const TT = T * T;
  const q = meta.coarse.qscale;
  const M = view('coarse', Int8Array);
  const M2 = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let t = j * D; t < (j + 1) * D; t++) s += M[t] * M[t];
    M2[j] = s / (q * q);
  }
  // grey templates, z-normalised once
  const tplRaw = view('tpl', Uint8Array);
  const TZ = new Float32Array(n * TT);
  for (let j = 0; j < n; j++) {
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < TT; i++) {
      const v = tplRaw[j * TT + i];
      s += v;
      s2 += v * v;
    }
    const m = s / TT;
    const sd = Math.sqrt(Math.max(s2 / TT - m * m, 1e-6));
    for (let i = 0; i < TT; i++) TZ[j * TT + i] = (tplRaw[j * TT + i] - m) / sd;
  }
  const orb = view('orb', Uint8Array);
  const frame = view('frame', Uint8Array);
  const lum = view('lum', Uint8Array);
  const fam = new Map(meta.family.map(([j, f]) => [j, f]));
  const twin = new Map();
  for (const [a, b] of meta.twins) {
    (twin.get(a) ?? twin.set(a, []).get(a)).push(b);
    (twin.get(b) ?? twin.set(b, []).get(b)).push(a);
  }
  const icons = meta.icons.map((f, j) => ({
    f,
    cards: meta.cards[j].map(([id, name, prop, rank, cost, hp, atk]) => ({
      id, name, prop, rank, cost, hp, atk,
    })),
    orb: orb.subarray(j * 48, j * 48 + 48),
    frame: frame.subarray(j * 12, j * 12 + 12),
    lum: lum[j],
  }));
  for (const j of meta.frameless) icons[j].frameless = true;
  const byId = new Map();
  icons.forEach((ic, j) => ic.cards.forEach((c) => byId.set(c.id, { j, card: c })));
  return {
    n,
    D,
    gw: meta.coarse.gw,
    gh: meta.coarse.gh,
    q,
    T,
    TT,
    M,
    M2,
    TZ,
    icons,
    fam,
    twin,
    frameless: meta.frameless,
    propOrb: meta.propOrb,
    byId,
  };
}

// ---------- coarse ----------
const artFeat = (DB, img, x, y, s) => znorm(sampleBox(img.ii, x, y, s, ART, DB.gw, DB.gh));
function coarseDist(DB, qv, subset, out = new Float32Array(DB.M2.length).fill(Infinity)) {
  const {
    M, M2, D, q,
  } = DB;
  const n = M2.length;
  let q2 = 0;
  for (const t of qv) q2 += t * t;
  const one = (j) => {
    let dot = 0;
    const o = j * D;
    for (let t = 0; t < D; t++) dot += qv[t] * M[o + t];
    return (q2 + M2[j] - (2 * dot) / q) / D;
  };
  if (subset) for (const j of subset) out[j] = one(j);
  else for (let j = 0; j < n; j++) out[j] = one(j);
  return out;
}
function coarseMin(DB, img, [x, y, s], jit, subset) {
  const { n } = DB;
  const dmin = new Float32Array(n).fill(Infinity);
  const d = new Float32Array(n).fill(Infinity);
  for (const [k, dx, dy] of jit) {
    const ss = s * k;
    const xx = x + s * dx - (ss - s) / 2;
    const yy = y + s * dy - (ss - s) / 2;
    coarseDist(DB, artFeat(DB, img, xx, yy, ss), subset, d);
    if (subset) {
      for (const j of subset) if (d[j] < dmin[j]) dmin[j] = d[j];
    } else for (let j = 0; j < n; j++) if (d[j] < dmin[j]) dmin[j] = d[j];
  }
  return dmin;
}
function topK(arr, k, skip) {
  const idx = [];
  for (let j = 0; j < arr.length; j++) {
    if (skip?.has(j) || arr[j] === Infinity) continue;
    if (idx.length < k || arr[j] < arr[idx[idx.length - 1]]) {
      idx.push(j);
      idx.sort((a, b) => arr[a] - arr[b]);
      if (idx.length > k) idx.pop();
    }
  }
  return idx;
}
// RGB art correlation of the screenshot feature with icon j (1 = identical after z-normalisation)
function artCorr(DB, qv, j) {
  const { M, D, q } = DB;
  let d = 0;
  for (let t = 0; t < D; t++) {
    const e = qv[t] - M[j * D + t] / q;
    d += e * e;
  }
  return 1 - d / D / 2;
}

// ---------- grey NCC on the art centre ----------
// Screenshot side: area-sampled T x T grey of the region, z-normalised; cached per image and box.
const zCaches = new WeakMap();
function sampleZ(DB, img, bx, by, sz) {
  const key = `${bx},${by},${sz}`;
  let cache = zCaches.get(img);
  if (!cache) {
    cache = new Map();
    zCaches.set(img, cache);
  }
  let z = cache.get(key);
  if (z !== undefined) return z;
  const [fx0, fy0, fx1, fy1] = TPL_REGION;
  const outside = bx + fx0 * sz < 0 || by + fy0 * sz < 0
    || bx + fx1 * sz > img.w || by + fy1 * sz > img.h;
  if (outside) z = null;
  else {
    const v = sampleBox(img.ii, bx, by, sz, TPL_REGION, DB.T, DB.T);
    const { TT } = DB;
    z = new Float32Array(TT);
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < TT; i++) {
      const g = 0.299 * v[3 * i] + 0.587 * v[3 * i + 1] + 0.114 * v[3 * i + 2];
      z[i] = g;
      s += g;
      s2 += g * g;
    }
    const m = s / TT;
    const sd = Math.sqrt(Math.max(s2 / TT - m * m, 1e-6));
    for (let i = 0; i < TT; i++) z[i] = (z[i] - m) / sd;
  }
  if (cache.size > 50000) cache.clear();
  cache.set(key, z);
  return z;
}
function ncc(DB, img, j, bx, by, sz) {
  const z = sampleZ(DB, img, bx, by, sz);
  if (!z) return -1;
  const { TZ, TT } = DB;
  let d = 0;
  for (let i = 0, o = j * TT; i < TT; i++) d += z[i] * TZ[o + i];
  return d / TT;
}
const MOVES = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [0, 0, 2], [0, 0, -2], [-1, -1, 2], [1, 1, -2], [-1, -1, 1], [1, 1, -1],
];
function climb(DB, img, j, [x, y, s], maxIt = 40) {
  let cur = [x, y, s];
  let r = ncc(DB, img, j, x, y, s);
  for (let it = 0; it < maxIt; it++) {
    let best = null;
    for (const [dx, dy, ds] of MOVES) {
      const b = [cur[0] + dx, cur[1] + dy, cur[2] + ds];
      const v = ncc(DB, img, j, ...b);
      if (v > r + 1e-6 && (!best || v > best.r)) best = { r: v, b };
    }
    if (!best) break;
    cur = best.b;
    r = best.r;
  }
  return { r, box: cur };
}
// grid search (step ~2.8 % of the box, as 4 px on the original 145 px icons) then 1 px hill-climb
function refine(DB, img, j, [x, y, s], {
  pad = 0.08, step = 0.0276, scales = [0.94, 1, 1.06],
} = {}) {
  const P = Math.round(s * pad);
  const st = Math.max(1, Math.round(s * step));
  let best = { r: -1, box: [x, y, s] };
  for (const k of scales) {
    const sz = Math.round(s * k);
    const c = (s - sz) / 2;
    for (let dy = -P; dy <= P; dy += st) {
      for (let dx = -P; dx <= P; dx += st) {
        const b = [Math.round(x + c + dx), Math.round(y + c + dy), sz];
        const r = ncc(DB, img, j, ...b);
        if (r > best.r) best = { r, box: b };
      }
    }
  }
  return climb(DB, img, j, best.box);
}

// ---------- identify one box ----------
const orbOf = (img, [x, y, s]) => sampleBox(img.ii, x, y, s, ORB, 4, 4);
// 無屬性 in battle turns frames and orbs grey while the art keeps its colour. Saturation (max-min)/max
// of each frame side, median of the 4 (a corner ornament can colour one side): coloured frames on
// real clear-team screenshots measured >= 0.17 (水 lowest), the grey 無屬性 frames <= 0.04.
const satOf = (r, g, b) => (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 1);
const greyFrame = (f) => {
  const s = [0, 1, 2, 3]
    .map((k) => satOf(f[k * 3], f[k * 3 + 1], f[k * 3 + 2]))
    .sort((a, b) => a - b);
  return (s[1] + s[2]) / 2 < 0.1;
};
const frameOf = (img, [x, y, s]) => Float32Array.from(
  STRIPS.flatMap((st) => [...sampleBox(img.ii, x, y, s, st, 1, 1)]),
);

// propSwap: 屬性反轉 swaps every card's main and sub attribute, so the orb and frame colours no longer
// match the wiki icon; they are left out, as on dimmed or grey cells.
export function identifyBox(DB, img, box, { propSwap = false } = {}) {
  const t0 = performance.now();
  const { icons } = DB;
  const R = new Map();
  const add = (j, res) => {
    const o = R.get(j);
    if (!o || res.r > o.r) R.set(j, { j, r: res.r, box: res.box });
  };
  const famOf = (j) => DB.fam.get(j) ?? [];
  // 1. fast path: coarse without jitter, refine the top 4
  let dmin = coarseMin(DB, img, box, J1);
  for (const j of topK(dmin, 4)) add(j, refine(DB, img, j, box));
  const ranked = () => [...R.values()].sort((a, b) => b.r - a.r);
  let top = ranked()[0];
  let fam = new Set(famOf(top.j));
  const first = ranked().find((c) => c.j !== top.j && !fam.has(c.j));
  let stage = 'fast';
  if (!(top.r >= 0.85 && (!first || top.r - first.r >= 0.1))) {
    // 2. fallback: jittered coarse + wider refine of the top 8, and the frameless sweep at reduced
    //    scales
    stage = 'fallback';
    dmin = coarseMin(DB, img, box, J6);
    const wideRefine = { pad: 0.12, step: 0.0138, scales: [0.9, 0.94, 0.97, 1, 1.03] };
    for (const j of topK(dmin, 8)) add(j, refine(DB, img, j, box, wideRefine));
    const df = coarseMin(DB, img, box, JF, DB.frameless);
    const framelessRefine = { pad: 0.1, step: 0.0138, scales: [0.86, 0.9, 0.94, 0.98, 1.02] };
    for (const j of topK(df, 4)) add(j, refine(DB, img, j, box, framelessRefine));
    [top] = ranked();
    fam = new Set(famOf(top.j));
  }
  // 3. look-alikes: same-art family (attribute variants) plus different art within CLOSE grey NCC
  for (const j of fam) {
    if (!R.has(j) || R.get(j).r < top.r - 0.02) add(j, climb(DB, img, j, top.box));
  }
  const inGroup = (c) => c.j === top.j
    || (top.r - c.r < 0.1 && (fam.has(c.j) || top.r - c.r < CLOSE));
  if (!ranked().some((c) => !inGroup(c))) {
    for (const j of topK(dmin, 3, new Set(R.keys()))) add(j, refine(DB, img, j, box));
  }
  const members = ranked().filter(inGroup);
  const rival = ranked().find((c) => !inGroup(c));
  const ev = new Map();
  const evAt = (b) => {
    const k = b.join();
    if (!ev.has(k)) {
      ev.set(k, {
        art: artFeat(DB, img, ...b),
        orb: orbOf(img, b),
        frame: frameOf(img, b),
        lum: mean(sampleBox(img.ii, ...b, LUMR, 13, 14)),
      });
    }
    return ev.get(k);
  };
  for (const c of members) {
    c.evBox = c.j === top.j || fam.has(c.j) ? top.box : c.box;
    const e = evAt(c.evBox);
    c.rgb = artCorr(DB, e.art, c.j);
    c.orb = mad(e.orb, icons[c.j].orb);
    c.frame = mad(e.frame, icons[c.j].frame);
    c.lum = e.lum / Math.max(icons[c.j].lum, 1);
  }
  const gOrb = evAt(top.box).orb;
  const { lum } = members[0];
  const dimmed = lum < TEAM_LUM;
  const grey = greyFrame(evAt(top.box).frame);
  const orbAttr = Object.entries(DB.propOrb)
    .map(([k, m]) => [k, mad(gOrb, m)])
    .sort((a, b) => a[1] - b[1])[0]?.[0] ?? '';
  const orbOK = !!orbAttr && !dimmed && !grey && !icons[top.j].frameless && !propSwap;
  const orbSet = orbAttr.split('/');
  const attrFits = (c) => orbSet.includes(icons[c.j].cards[0].prop.split('/')[0]);
  const attrPenalty = (c) => {
    if (icons[c.j].cards[0].prop === orbAttr) return 0;
    return attrFits(c) ? 0.03 : 0.1;
  };
  const score = (c) => c.rgb - (orbOK ? (c.orb + c.frame) / 150 + attrPenalty(c) : 0);
  const pick = members.slice().sort((a, b) => score(b) - score(a))[0];
  const twinSet = new Set(DB.twin.get(pick.j) ?? []);
  const twins = members.filter((c) => c !== pick && twinSet.has(c.j));
  const others = members.filter((c) => c !== pick && !twins.includes(c));
  const famMargin = others.length ? score(pick) - Math.max(...others.map(score)) : null;
  const gap = rival ? pick.r - rival.r : 1;
  const cards = [];
  for (const c of [pick, ...twins]) {
    for (const k of icons[c.j].cards) if (!cards.some((x) => x.id === k.id)) cards.push(k);
  }
  // 4. level
  const notes = [];
  const frameless = !!icons[pick.j].frameless;
  const famOK = (m) => famMargin == null || famMargin >= m;
  const framelessMid = (pick.r >= 0.8 && gap >= 0.1) || (pick.r >= 0.65 && gap >= 0.04);
  const highOK = pick.r >= 0.85 && gap >= 0.1
    && (!orbOK || pick.orb < 40) && famOK(orbOK ? 0.05 : 0.1);
  let level;
  if ((pick.r < NONE_NCC || pick.rgb < NONE_RGB) && !frameless) level = 'none';
  else if (frameless) level = framelessMid ? 'mid' : 'low';
  else if (highOK) level = 'high';
  else if (pick.r >= 0.75 && gap >= 0.05 && famOK(0.02)) level = 'mid';
  else level = 'low';
  const attrMismatch = orbOK && !attrFits(pick);
  if (attrMismatch && (level === 'high' || level === 'mid')) level = 'low';
  if (level === 'none') notes.push('沒有相符的最終型態頭像（素材卡？）');
  if (frameless) notes.push('wiki 頭像是無框放大圖，屬性球和框色不能用');
  if (grey && !frameless) notes.push('外框和屬性球是灰色（無屬性狀態？），不用屬性判斷');
  if (dimmed) notes.push('格子變暗（已在隊伍中），屬性球和框色不能用');
  if (propSwap) notes.push('屬性反轉（主副屬性對調），屬性球和框色不能用');
  if (lum >= SHINE_LUM) notes.push(`光效洗白（亮度 ×${lum.toFixed(2)}）`);
  if (attrMismatch) notes.push(`屬性不符：屬性球像 ${orbAttr}，卡片是 ${icons[pick.j].cards[0].prop}`);
  else if (orbOK && pick.orb >= 40) notes.push(`屬性球差異 ${pick.orb.toFixed(1)}`);
  if (twins.length) notes.push(`像素相同的頭像：${cards.map((c) => c.id).join(' / ')}`);
  else if (cards.length > 1) notes.push(`共用頭像：${cards.map((c) => c.id).join(' / ')}`);
  if (others.length) {
    const ids = others.map((c) => icons[c.j].cards[0].id).join('/');
    const by = orbOK ? '顏色＋屬性球＋框色' : '顏色';
    notes.push(`同圖不同屬性 ${ids}，以${by}決定，差距 ${famMargin.toFixed(3)}`);
  }
  const fx = (v, d = 3) => (v == null ? null : +v.toFixed(d));
  return {
    box,
    refined: pick.evBox,
    icon: icons[pick.j].f,
    j: pick.j,
    ids: level === 'none' ? [] : cards.map((c) => c.id),
    cards: level === 'none' ? [] : cards,
    guess: level === 'none' ? cards.map((c) => c.id) : null,
    level,
    ncc: fx(pick.r),
    gap: fx(gap),
    rgb: fx(pick.rgb),
    orb: orbOK ? fx(pick.orb, 1) : null,
    lum: fx(lum, 2),
    orbAttr,
    famMargin: fx(famMargin),
    alt: ranked().filter((c) => c.j !== pick.j && !twins.includes(c)).slice(0, 3).map((c) => ({
      ids: icons[c.j].cards.map((k) => k.id),
      name: icons[c.j].cards[0].name,
      icon: icons[c.j].f,
      ncc: fx(c.r),
    })),
    note: notes.join('；'),
    stage,
    ms: +(performance.now() - t0).toFixed(1),
  };
}
