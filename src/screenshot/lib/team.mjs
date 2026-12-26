// Screenshot -> team(s): locate icons, decide the screen type, identify every icon, read the
// numbers. Screens:
//   edit    team-edit (編組隊伍): stat panels under the cards -> HP / 攻擊 / COST per card
//   detail  clear-team detail (通關隊伍詳情): one column of 5 icons -> HP / 攻擊 per card from the red bars
//   list    clear-team list (通關隊伍一覽): rows of 5 icons, one team per row; no per-card numbers
//   pages   owned-card list (fixed 5 x 3 grid; only when asked for, the auto locator also sees
//           other UI)
//   other   anything else: icons grouped by row
import { readField } from './digits.mjs';
import { identifyBox } from './identify.mjs';
import { prepare } from './image.mjs';
import { findPanels, locate, pageBoxes } from './locate.mjs';

const med = (a) => {
  const b = [...a].sort((x, y) => x - y);
  return b[b.length >> 1];
};

// group boxes into rows (same centre line within half an icon), each row sorted left to right
export function rows(cells) {
  const out = [];
  for (const c of [...cells].sort((a, b) => a.box[1] - b.box[1])) {
    const cy = c.box[1] + c.box[2] / 2;
    const r = out.find((g) => Math.abs(g.cy - cy) < g.s * 0.5);
    if (r) r.cells.push(c);
    else out.push({ cy, s: c.box[2], cells: [c] });
  }
  return out.map((r) => r.cells.sort((a, b) => a.box[0] - b.box[0]));
}

// Screen type and teams from located boxes (pure geometry; exported for tests).
export function classify(cells) {
  if (!cells.length) return { screen: 'other', teams: [] };
  const s = med(cells.map((c) => c.box[2]));
  const xs = cells.map((c) => c.box[0]);
  const ys = cells.map((c) => c.box[1]).sort((a, b) => a - b);
  const gaps = ys.slice(1).map((y, i) => (y - ys[i]) / s);
  const column = Math.max(...xs) - Math.min(...xs) < 0.25 * s;
  if (cells.length >= 3 && column && gaps.every((g) => g > 1.3 && g < 1.8)) {
    return { screen: 'detail', teams: [[...cells].sort((a, b) => a.box[1] - b.box[1])] };
  }
  const R = rows(cells);
  const pitchOK = (r) => r.length >= 2 && r.slice(1).every((c, i) => {
    const d = (c.box[0] - r[i].box[0]) / s;
    return d > 0.95 && d < 1.2;
  });
  const listLike = R.length && R.every((r) => r.length <= 5)
    && R.filter(pitchOK).length >= Math.max(1, R.length - 1);
  if (listLike) return { screen: 'list', teams: R };
  return { screen: 'other', teams: R };
}

// A user-drawn rectangle around a row (or column) of icons -> n square cells.
// region: { x, y, w, h, n? } in full-image px. n defaults to the aspect ratio (a 5-icon row is ~5x
// as wide as tall). The cell box is slightly smaller than the cell (users draw around the glow);
// identifyBox refines offset/scale.
export function regionBoxes({
  x, y, w, h, n,
}) {
  const vertical = h > w;
  const long = vertical ? h : w;
  const short = vertical ? w : h;
  const count = Math.max(1, Math.round(n || long / short));
  const pitch = long / count;
  const side = Math.min(pitch, short) * 0.97;
  return Array.from({ length: count }, (_, i) => {
    const cx = vertical ? x + w / 2 : x + pitch * (i + 0.5);
    const cy = vertical ? y + pitch * (i + 0.5) : y + h / 2;
    return [cx - side / 2, cy - side / 2, side].map(Math.round);
  });
}

// Copy of the screenshot with everything outside the regions painted black (like a crop on a dark
// canvas): the locator's foreground is "bright or saturated", so a black surround leaves only the
// boxed icons.
export function maskOutside(image, regions) {
  const { w, h } = image;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  for (const r of regions) {
    const x0 = Math.max(0, Math.floor(r.x));
    const x1 = Math.min(w, Math.ceil(r.x + r.w));
    const y0 = Math.max(0, Math.floor(r.y));
    const y1 = Math.min(h, Math.ceil(r.y + r.h));
    for (let y = y0; y < y1; y++) {
      data.set(image.data.subarray((y * w + x0) * 4, (y * w + x1) * 4), (y * w + x0) * 4);
    }
  }
  return { w, h, data };
}

// Manual regions -> teams: locate inside each region on the masked copy. The equal split of
// regionBoxes is the fallback when nothing is found, or when 固定張數 (r.n) is set and the locator
// found a different count, and the only path when r.split is set (battle frames: the locator
// returns wrong cells there, sometimes exactly n of them). Boxes are returned in working px of
// `img`.
function regionTeams(img, image, regions) {
  // the mask keeps a margin around each frame, so icons the frame cuts into still reach the locator
  // whole; only cells centred inside the frame itself count
  const pad = (r) => {
    const m = Math.min(r.w, r.h) * 0.2;
    return {
      x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m,
    };
  };
  const cells = locate(prepare(maskOutside(image, regions.map(pad))))
    .filter((o) => o.kind === 'cell');
  const S = img.scale;
  const teams = [];
  for (const r of regions) {
    const inside = cells.filter(({ box: [x, y, s] }) => {
      const cx = (x + s / 2) * S;
      const cy = (y + s / 2) * S;
      return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
    });
    if (r.split || !inside.length || (r.n && inside.length !== r.n)) {
      teams.push(regionBoxes(r).map((b) => ({ box: b.map((v) => Math.round(v / S)) })));
      continue;
    }
    teams.push(...classify(inside).teams);
  }
  return teams;
}

// 法則反轉 (rule reversal) in battle flips each party icon's art upside down while the frame stays:
// copy of the image with the content of every located box flipped vertically. Measured on a battle
// screenshot (README): plain flip of the locator boxes 5/5 correct; also restoring the unflipped
// top-left orb corner made it worse (cuts the art), so no orb fix. boxes: [x, y, s] in full-image
// px; use the locator boxes (refined boxes were fitted to the unflipped image).
export function flipBoxes(image, boxes) {
  const { w, h } = image;
  const data = new Uint8ClampedArray(image.data);
  for (const [bx, by, bs] of boxes) {
    const x0 = Math.max(0, bx);
    const x1 = Math.min(w, bx + bs);
    for (let y = Math.max(0, by); y < Math.min(h, by + bs); y++) {
      const sy = 2 * by + bs - 1 - y;
      if (sy < 0 || sy >= h) continue;
      data.set(image.data.subarray((sy * w + x0) * 4, (sy * w + x1) * 4), (y * w + x0) * 4);
    }
  }
  return { w, h, data };
}

// image: { w, h, data } RGBA. Returns { screen, teams: [{ team, members: [...] }], icons, timing }.
// flip: art is upside down (法則反轉): locate on the screenshot as is, identify on flipBoxes(...).
// propSwap: main and sub attributes are swapped (屬性反轉): identify without the orb and frame colours.
// regions: optional user-drawn rectangles; the locator runs only inside them (see regionTeams); a
// fixed n forces the split.
export function analyze(DB, digits, image, {
  layout = 'auto', regions = null, flip = false, propSwap = false,
} = {}) {
  const t0 = performance.now();
  let img = prepare(image);
  const t1 = performance.now();
  let screen;
  let teams;
  let field = null;
  if (regions && regions.length) {
    screen = 'manual';
    teams = regionTeams(img, image, regions);
  } else if (layout === 'pages') {
    screen = 'pages';
    teams = [pageBoxes(img)];
  } else {
    const P = findPanels(img);
    if (P) {
      screen = 'edit';
      field = P.rows === 3 ? 'edit' : 'edit2';
      teams = [P.cards];
    } else {
      // one work scale (follows the width). Trying 380 / 760 as well and keeping the scale with the
      // most boxes was measured on other players' crops: many more false boxes, fewer correct cards
      // (see README)
      const c = classify(locate(img).filter((o) => o.kind === 'cell'));
      screen = c.screen;
      teams = c.teams;
    }
  }
  if (flip) {
    const boxes = teams.flat().map((c) => c.box.map((v) => Math.round(v * img.scale)));
    img = prepare(flipBoxes(image, boxes));
  }
  const t2 = performance.now();
  const S = img.scale;
  const up = (b) => b && b.map((v) => Math.round(v * S));
  const icons = [];
  // identify every box, then retry the weak ones at the geometry the confident ones agree on
  const identifyCell = (cell) => identifyBox(DB, img, cell.box, { propSwap });
  const ids = teams.map((cells) => cells.map(identifyCell));
  const strong = ids.flat().filter((r) => r.level === 'high');
  if (strong.length >= 2) {
    const offset = (r, a) => (r.refined[a] + r.refined[2] / 2 - r.box[a] - r.box[2] / 2) / r.box[2];
    const dx = med(strong.map((r) => offset(r, 0)));
    const dy = med(strong.map((r) => offset(r, 1)));
    const ks = med(strong.map((r) => r.refined[2] / r.box[2]));
    const rank = (r) => ['none', 'low', 'mid', 'high'].indexOf(r.level) + r.ncc / 10;
    ids.forEach((list) => list.forEach((r, i) => {
      if (r.level === 'high' || Math.max(Math.abs(dx), Math.abs(dy), Math.abs(ks - 1)) < 0.02) {
        return;
      }
      const [x, y, s] = r.box;
      const s2 = s * ks;
      const b = [x + s / 2 + dx * s - s2 / 2, y + s / 2 + dy * s - s2 / 2, s2].map(Math.round);
      const r2 = identifyBox(DB, img, b, { propSwap });
      if (rank(r2) > rank(r)) list[i] = { ...r2, box: r.box, retried: b };
    }));
  }
  let digitMs = 0;
  const out = teams.map((cells, ti) => ({
    team: ti + 1,
    members: cells.map((cell, i) => {
      const r = ids[ti][i];
      const slot = cell.slot ?? i + 1;
      const td = performance.now();
      let nums = {};
      if (screen === 'edit' && digits) nums = readField(digits, img, cell.box, field);
      if (screen === 'detail' && digits) {
        const a = readField(digits, img, r.refined, 'detailHp');
        const b = readField(digits, img, r.refined, 'detailAtk');
        nums = { hp: a.hp, atk: b.atk, conf: { hp: a.conf.hp, atk: b.conf.atk } };
      }
      digitMs += performance.now() - td;
      icons.push({
        team: ti + 1, slot, ...r, box: up(r.box), refined: up(r.refined), panel: up(cell.panel),
      });
      const card = r.cards[0];
      const m = {
        slot,
        id: card?.id ?? null,
        name: card?.name ?? null,
        prop: card?.prop ?? null,
        level: r.level,
      };
      if (r.cards.length > 1) m.ids = r.cards.map((c) => c.id);
      for (const k of ['hp', 'atk', 'cost']) if (k in nums) m[k] = nums[k];
      if (nums.conf) m.digitConf = nums.conf;
      return m;
    }),
  }));
  const t3 = performance.now();
  return {
    screen,
    size: [image.w, image.h],
    teams: out,
    icons,
    timing: {
      prepareMs: Math.round(t1 - t0),
      locateMs: Math.round(t2 - t1),
      identifyMs: Math.round(t3 - t2 - digitMs),
      digitsMs: Math.round(digitMs),
      totalMs: Math.round(t3 - t0),
    },
  };
}
