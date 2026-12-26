// node --test src/  (run in cardFinder-kit)
// Self-contained tests: synthetic images only, no local data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

import {
  helperId,
  slotIds, teamCode, teamUrl,
} from './lib/cardfinder.mjs';
import { dragFrame, hitTest, initialFrame } from './lib/cropframe.mjs';
import { glyphVectors, lines, readNumber } from './lib/digits.mjs';
import {
  iconFeatures, identifyBox, loadDB, packDB,
} from './lib/identify.mjs';
import { integral, prepare, sampleBox } from './lib/image.mjs';
import { findPanels, locate } from './lib/locate.mjs';
import { classify, regionBoxes } from './lib/team.mjs';
import { md5, wikiIconUrl } from './lib/wikiimage.mjs';

// ---------- helpers ----------
const blank = (w, h, v = 20) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    data.set([v, v, v + 5, 255], 4 * i);
  }
  return { w, h, data };
};
const fill = (img, x0, y0, w, h, f) => {
  for (let y = Math.max(0, y0); y < Math.min(img.h, y0 + h); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(img.w, x0 + w); x += 1) {
      const c = f((x - x0) / w, (y - y0) / h);
      img.data.set([c[0], c[1], c[2], 255], 4 * (y * img.w + x));
    }
  }
};
// smooth random "card art": a few colour blobs, defined on [0,1)^2 so it renders identically at any
// size
function art(seed) {
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const blobs = Array.from({ length: 6 }, () => ({
    x: rnd(), y: rnd(), r: 0.1 + 0.25 * rnd(), c: [rnd() * 255, rnd() * 255, rnd() * 255],
  }));
  const base = [60 + rnd() * 150, 60 + rnd() * 150, 60 + rnd() * 150];
  return (u, v) => {
    const c = [...base];
    for (const b of blobs) {
      const w = Math.exp(-((u - b.x) ** 2 + (v - b.y) ** 2) / (b.r * b.r));
      for (let k = 0; k < 3; k += 1) c[k] = c[k] * (1 - w) + b.c[k] * w;
    }
    return c.map((x) => Math.max(0, Math.min(255, Math.round(x))));
  };
}

test('sampleBox averages areas exactly, also across pixel borders', () => {
  const img = blank(4, 4, 0);
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) img.data.set([x * 10, y * 10, 100, 255], 4 * (y * 4 + x));
  }
  const v = sampleBox(integral(img), 0, 0, 4, [0, 0, 1, 1], 2, 2);
  assert.deepEqual(Array.from(v), [5, 5, 100, 25, 5, 100, 5, 25, 100, 25, 25, 100]);
  // half of pixel 0 and half of pixel 1
  const half = sampleBox(integral(img), 0.5, 0, 1, [0, 0, 1, 1], 1, 1);
  assert.equal(half[0], 5);
});

test('cardFinder link: sure slots by id, unsure or missing slots as T0 so later cards '
  + 'keep their place, mana always written', () => {
  const members = [
    { slot: 1, id: '13572', level: 'high' },
    { slot: 2, id: '13258', level: 'low' },
    { slot: 3, id: '802503', level: 'mid' },
    { slot: 5, id: '803244', level: 'manual' },
  ];
  assert.deepEqual(slotIds(members), ['13572', 0, '802503', 0, '803244']);
  assert.equal(teamCode(slotIds(members)), 'T13572M200T0M200T802503M200T0M200T803244M200');
  assert.equal(teamUrl(['13572']), 'https://nekowiztw.github.io/cardFinder/#/team/T13572M200');
  assert.deepEqual(slotIds([{ slot: 1, id: null, level: 'none' }]), [0]);
  assert.deepEqual(slotIds([]), []);
});

test('cardFinder link: a 6th card is the helper, written as H after the T slots '
  + 'only when sure', () => {
  const five = [1, 2, 3, 4, 5].map((slot) => ({ slot, id: String(100 + slot), level: 'high' }));
  const sure = [...five, { slot: 6, id: '802392', level: 'high' }];
  assert.equal(helperId(sure), '802392');
  assert.deepEqual(slotIds(sure), ['101', '102', '103', '104', '105']);
  const expected = 'T101M200T102M200T103M200T104M200T105M200H802392M200';
  assert.equal(teamCode(slotIds(sure), helperId(sure)), expected);
  const unsure = [...five, { slot: 6, id: '802392', level: 'low' }];
  assert.equal(helperId(unsure), null);
  assert.equal(teamCode(slotIds(unsure), helperId(unsure)).includes('H'), false);
  assert.equal(helperId(five), null);
});

test('md5 and the Fandom URL scheme match V1', () => {
  for (const s of ['', '15239.png', '測試.png', 'x'.repeat(57)]) {
    assert.equal(md5(s), createHash('md5').update(s).digest('hex'));
  }
  const url = 'https://static.wikia.nocookie.net/nekowiz/images/d/d4/15239.png'
    + '/revision/latest?path-prefix=zh';
  assert.equal(wikiIconUrl('15239.png'), url);
});

test('locate finds a row of touching icons and places boxes at the cell centres', () => {
  const img = blank(1080, 700);
  // card art has fine detail (luminance sd >= 35): smooth blobs plus a checker texture
  const checker = (u, v) => ((Math.floor(u * 12) + Math.floor(v * 12)) % 2 ? 60 : -60);
  const clamp = (c) => Math.max(0, Math.min(255, c));
  const textured = (f) => (u, v) => f(u, v).map((c) => clamp(c + checker(u, v)));
  const edge = (u, v) => u < 0.03 || v < 0.03 || u > 0.97 || v > 0.97;
  for (let i = 0; i < 5; i += 1) {
    const paint = (u, v) => (edge(u, v) ? [230, 190, 60] : textured(art(i + 1))(u, v));
    fill(img, 143 + 156 * i - 5, 200 - 5, 155, 155, paint);
  }
  const boxes = locate(prepare(img)).map((o) => o.box);
  assert.equal(boxes.length, 5);
  boxes.forEach(([x, y, s], i) => {
    assert.ok(Math.abs(x + s / 2 - (143 + 156 * i + 72.5)) < 4, `centre x of ${i}: ${x + s / 2}`);
    assert.ok(Math.abs(y + s / 2 - 272.5) < 4, `centre y of ${i}: ${y + s / 2}`);
    assert.ok(Math.abs(s - 145) < 8, `size ${s}`);
  });
});

test('team-edit stat panels give icon boxes; '
  + 'the beige COST boxes of clear-team screens do not', () => {
  const s = 170;
  const pitch = 1.128 * s;
  const edit = blank(1000, 500, 60);
  for (let i = 0; i < 5; i += 1) {
    const cx = 20 + s / 2 + pitch * i;
    const pw = Math.round(0.93 * s);
    const digitInk = (u, v) => u > 0.5 && u < 0.9 && (v * 3) % 1 > 0.3 && (v * 3) % 1 < 0.7
      && (u * 20) % 1 < 0.5;
    const panel = (u, v) => (digitInk(u, v) ? [40, 160, 40] : [225, 228, 230]);
    fill(edit, Math.round(cx - pw / 2), Math.round(20 + 1.5 * s), pw, Math.round(0.59 * s), panel);
  }
  const P = findPanels(prepare(edit));
  assert.equal(P.cards.length, 5);
  assert.equal(P.rows, 3);
  P.cards.forEach((c, i) => {
    assert.equal(c.slot, i + 1);
    assert.ok(Math.abs(c.box[0] + c.box[2] / 2 - (20 + s / 2 + pitch * i)) < 4);
    assert.ok(Math.abs(c.box[1] - 20) < 6, `top ${c.box[1]}`);
    assert.ok(Math.abs(c.box[2] - s) < 5, `side ${c.box[2]}`);
  });
  const list = blank(1080, 400, 20); // 問答 | COST | 過關回合數
  for (const [x, w] of [[375, 145], [530, 145], [688, 208]]) {
    fill(list, x, 200, w, 65, () => [250, 240, 215]);
  }
  assert.equal(findPanels(prepare(list)), null);
});

test('classify: one column is a detail screen, rows of five are a clear-team list', () => {
  const box = (x, y, s = 150) => ({ box: [x, y, s] });
  const detail = classify([452, 679, 911, 1139, 1374].map((y) => box(103, y)));
  assert.equal(detail.screen, 'detail');
  assert.equal(detail.teams[0].length, 5);
  const listRow = (y) => [0, 1, 2, 3, 4].map((i) => box(143 + 156 * i, y + (i % 2), 145));
  const list = classify([559, 984].flatMap(listRow));
  assert.equal(list.screen, 'list');
  assert.deepEqual(list.teams.map((t) => t.length), [5, 5]);
});

test('identify picks the rendered icon from a small DB at another scale and offset', () => {
  const N = 30;
  const opts = { gw: 11, gh: 12, T: 24 };
  const feats = [];
  const files = [];
  const cards = [];
  for (let j = 0; j < N; j += 1) {
    const icon = blank(64, 64);
    fill(icon, 0, 0, 64, 64, art(100 + j));
    const grey = blank(64, 64);
    for (let i = 0; i < 64 * 64; i += 1) {
      const px = icon.data;
      const g = Math.round(0.299 * px[4 * i] + 0.587 * px[4 * i + 1] + 0.114 * px[4 * i + 2]);
      grey.data.set([g, g, g, 255], 4 * i);
    }
    feats.push(iconFeatures(integral(icon), integral(grey), 64, opts));
    files.push(`${j}.png`);
    cards.push([[String(1000 + j), `card ${j}`, '火', 'SS', 30, 3000, 3000]]);
  }
  const { meta, bin } = packDB(feats, files, cards, opts);
  const DB = loadDB(JSON.parse(JSON.stringify(meta)), bin.buffer);
  const shot = blank(500, 400);
  fill(shot, 120, 90, 150, 150, art(100 + 7));
  const r = identifyBox(DB, prepare(shot), [124, 86, 146]); // box off by a few px and 3 % small
  assert.deepEqual(r.ids, ['1007']);
  assert.ok(r.ncc > 0.9, `ncc ${r.ncc}`);
  const [rx, ry, rs] = r.refined;
  assert.ok(
    Math.abs(rx - 120) <= 3 && Math.abs(ry - 90) <= 3 && Math.abs(rs - 150) <= 4,
    `refined ${r.refined}`,
  );
  // 屬性反轉: same pick, but the orb is left out and the note says why
  const swapped = identifyBox(DB, prepare(shot), [124, 86, 146], { propSwap: true });
  assert.deepEqual(swapped.ids, ['1007']);
  assert.equal(swapped.orb, null);
  assert.ok(swapped.note.includes('屬性反轉'), swapped.note);
});

test('digit reader: templates from one line read a different number, '
  + 'also with touching glyphs', () => {
  // seven-segment glyphs, 14 x 24 px, drawn into an ink crop
  const SEG = {
    0: 'abcdef',
    1: 'bc',
    2: 'abdeg',
    3: 'abcdg',
    4: 'bcfg',
    5: 'acdfg',
    6: 'acdefg',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcdfg',
  };
  const crop = (text, gap) => {
    const w = 10 + text.length * (14 + gap) + 10;
    const h = 40;
    const C = {
      w, h, dark: new Float32Array(w * h), mask: new Uint8Array(w * h),
    };
    const put = (x0, y0, ww, hh) => {
      for (let y = y0; y < y0 + hh; y += 1) {
        for (let x = x0; x < x0 + ww; x += 1) {
          C.dark[y * w + x] = 1;
          C.mask[y * w + x] = 1;
        }
      }
    };
    [...text].forEach((d, i) => {
      const x = 10 + i * (14 + gap);
      const y = 8;
      for (const s of SEG[d]) {
        ({
          a: () => put(x, y, 14, 3),
          b: () => put(x + 11, y, 3, 12),
          c: () => put(x + 11, y + 12, 3, 12),
          d: () => put(x, y + 21, 14, 3),
          e: () => put(x, y + 12, 3, 12),
          f: () => put(x, y, 3, 12),
          g: () => put(x, y + 11, 14, 3),
        })[s]();
      }
    });
    return C;
  };
  const train = crop('0123456789', 6);
  const band = lines(train)[0];
  const T = glyphVectors(train, band, '0123456789');
  assert.equal(T.length, 10);
  // (a seven-segment 1 is a plain bar, which z-normalises to nothing; real game digits have serifs)
  for (const [text, gap] of [['40723', 6], ['82596', 1]]) {
    const C = crop(text, gap);
    assert.equal(readNumber(T, C, lines(C)[0], [4, 5]).text, text);
  }
});

test('regionBoxes: a drawn row splits into square cells by its aspect ratio; '
  + 'n overrides; tall boxes become a column', () => {
  const row = regionBoxes({
    x: 52, y: 884, w: 724, h: 142,
  });
  assert.equal(row.length, 5);
  assert.deepEqual(row[0], [56, 886, 138]);
  const spaced = (i) => i === 0 || row[i][0] - row[i - 1][0] > 140;
  assert.ok(row.every(([, y, s], i) => y === 886 && s === 138 && spaced(i)));
  assert.equal(regionBoxes({
    x: 0, y: 0, w: 724, h: 142, n: 4,
  }).length, 4);
  const col = regionBoxes({
    x: 100, y: 450, w: 160, h: 1080,
  });
  assert.equal(col.length, 7);
  assert.ok(col.every(([x]) => x === col[0][0]));
});

test('crop frame: corners beat edges beat inside; '
  + 'edges shrink inward and stay inside the image; move is clamped', () => {
  const r = {
    x: 100, y: 100, w: 400, h: 200,
  };
  assert.equal(hitTest(r, [102, 98], 20), 'nw');
  assert.equal(hitTest(r, [300, 105], 20), 'n');
  assert.equal(hitTest(r, [495, 300], 20), 'se');
  assert.equal(hitTest(r, [300, 200], 20), 'move');
  assert.equal(hitTest(r, [50, 50], 20), null);
  assert.deepEqual(dragFrame(r, 'w', 50, 0, 1000, 1000), {
    x: 150, y: 100, w: 350, h: 200,
  });
  assert.deepEqual(dragFrame(r, 'se', -1000, -1000, 1000, 1000, 24), {
    x: 100, y: 100, w: 24, h: 24,
  });
  assert.deepEqual(dragFrame(r, 'nw', -500, -500, 1000, 1000), {
    x: 0, y: 0, w: 500, h: 300,
  });
  assert.deepEqual(dragFrame(r, 'move', 900, 0, 1000, 1000), {
    x: 600, y: 100, w: 400, h: 200,
  });
  const icons = [
    { level: 'high', refined: [100, 900, 140] },
    { level: 'high', refined: [640, 900, 140] },
    { level: 'low', refined: [0, 0, 140] },
  ];
  const f = initialFrame(icons, 828, 1792);
  assert.deepEqual(f, {
    x: 30, y: 830, w: 798, h: 280,
  }); // right edge clamped to the image width
  assert.deepEqual(initialFrame([], 1000, 2000), {
    x: 30, y: 60, w: 940, h: 1880,
  });
});

// ---------- result view model ----------
test('picks: index 0 keeps the identifier answer; '
  + 'a runner-up replaces the card and becomes manual', async () => {
  const { pickedTeams, teamJson, candidates } = await import('./teams.mjs');
  const icon = (slot, level, ids, alt = []) => ({
    team: 1,
    slot,
    level,
    ids: level === 'none' ? [] : ids,
    guess: level === 'none' ? ids : null,
    cards: level === 'none' ? [] : ids.map((id) => ({ id, name: `n${id}` })),
    icon: `${ids[0]}.png`,
    ncc: 0.9,
    alt,
  });
  const result = {
    screen: 'list',
    icons: [icon(1, 'high', ['10']), icon(2, 'none', ['20'], [{
      ids: ['21', '22'], name: 'n21', icon: '21.png', ncc: 0.7,
    }])],
    teams: [{
      team: 1,
      members: [{
        slot: 1, id: '10', name: 'n10', level: 'high', prop: '火',
      }, {
        slot: 2, id: null, name: null, level: 'none',
      }],
    }],
  };
  assert.deepEqual(candidates(result.icons[1]).map((c) => c.ids), [['20'], ['21', '22']]);
  assert.deepEqual(pickedTeams(result, {}), result.teams);
  const [t] = pickedTeams(result, { '1-2': 1 });
  assert.deepEqual(t.members[1], {
    slot: 2, id: '21', name: 'n21', ids: ['21', '22'], level: 'manual',
  });
  assert.equal(t.members[0], result.teams[0].members[0]);
  assert.deepEqual(teamJson(result, [t]).teams[0].members[0], {
    slot: 1, id: '10', name: 'n10', level: 'high',
  });
});
