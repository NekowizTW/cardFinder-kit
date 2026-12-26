// Text for the effect tags, condition names and highlights, ported from
// cardFinderV2/web/index.html. Pure string helpers; the components only add markup.
import { CONDITION_LABELS } from './lib/filter.mjs';

export const LIMIT = 200;

const UNIT_LABEL = {
  rate: '倍率（%）', percent: '%', flat: '點', multiplier: '倍', count: '次', turns: '回合', seconds: '秒',
};
// Players name the two damage reductions apart: a value over 100 is 定值減傷.
const KIND_UNIT_LABEL = { 減輕傷害: { percent: '百分比減傷（%）', flat: '定值減傷（點）' } };
export const unitLabel = (kinds, u) => (
  (kinds.length === 1 && KIND_UNIT_LABEL[kinds[0]]?.[u]) || UNIT_LABEL[u] || u
);

// Main element, then the sub element as the card view writes it: 雷／闇.
export const elementsOf = (c) => c.prop + (c.prop2 ? `／${c.prop2}` : '');

export const kindLabel = (k) => (k.startsWith('other:') ? k.slice(6) : k);

export const HINT_LABEL = {
  neighbor: '相鄰',
  'neighbor-rate-down': '降低相鄰倍率',
  'not-stealable': '不可盜取',
  note: '補充',
  wiki: '含 wiki 補充',
};

// Short names for chips; the condition list keeps the full CONDITION_LABELS wording.
const CHIP_NAMES = {
  gauge: '計量表',
  teamElementCount: '隊伍屬性數',
  teamMainElementCount: '隊伍主屬性數',
  teamBreedCount: '隊伍種族數',
  teamComposition: '符合條件的隊友數',
};
// What a counter counts, short: "任務中累計承受傷害次數" → 承受傷害次數. Amounts (傷害量, 回復量) are 蓄積.
const whatOf = (w) => w.replace(/^任務中(?:的)?/, '').replace(/^(?:累計|累積)/, '');
const ANSWER_TIME = { answer: '回答時間（這一題）', average: '平均回答時間' };
const condName = (c) => {
  if (c.type === 'answerTime' && c.bs) return c.bs === 'total' ? `${c.q}題合計時間` : ANSWER_TIME[c.bs];
  if (c.type === 'stat' && c.st) return `${c.st}能力數值`;
  if (c.type === 'status' && c.ab) return '未處於指定狀態';
  if (c.w && c.type === 'accumulated') return `${/量$/.test(c.w) ? '蓄積' : '累計'}：${whatOf(c.w)}`;
  if (c.w && c.type === 'attackResult') return `這次攻擊的${c.w}`;
  return CHIP_NAMES[c.type] ?? CONDITION_LABELS[c.type];
};
// Large counts as the game writes them: 50000 → 5萬.
const numOf = (n) => (n >= 10000 && n % 1000 === 0 ? `${n / 10000}萬` : `${n}`);
const atOf = (c) => {
  if (c.eq !== undefined) return numOf(c.eq);
  if (c.min !== undefined) return `≥${numOf(c.min)}`;
  if (c.max !== undefined) return `≤${numOf(c.max)}`;
  return '';
};
const UNIT_SUFFIX = {
  percent: '%', multiplier: '倍', seconds: '秒', turns: '回合', flat: '點',
};
const ENEMY_SCOPE = { single: '單體', all: '全體', adjacent: '鄰近' };
const TEAM_SCOPE = { single: '一名隊友', adjacent: '鄰近隊友' };

// One effect as { label, conds }: label is kind, value, stacks, race and timing; conds the grey
// part after it.
export function effText(e) {
  // Stepped values are listed step by step in the value ("12%（累計次數≥20：21%）"). Other conditions get
  // one label per type.
  const byType = new Map();
  for (const c of e.c) {
    const name = condName(c);
    const t = byType.get(name) ?? byType.set(name, { scale: false, at: [] }).get(name);
    if (c.scale) t.scale = true;
    const at = atOf(c);
    if (at && !t.at.includes(at)) t.at.push(at);
  }
  const conds = [...byType].map(([name, t]) => {
    if (t.at.length === 1 && !t.scale) return name + t.at[0];
    return name + (t.scale ? '↑' : '') + (t.at.length ? `（${t.at.join('、')}）` : '');
  });
  if (e.team) conds.push('隊伍配置');
  const u = `${UNIT_SUFFIX[e.u] ?? ''}${e.pm ? '／人' : ''}`;
  const stepText = (t, i) => {
    const stepName = i === 0 || condName(e.tr[i - 1].w) !== condName(t.w) ? condName(t.w) : '';
    const times = t.h !== undefined ? `${t.h}次 ` : '';
    return `${stepName}${atOf(t.w)}：${times}${t.a}${u}`;
  };
  const steps = e.tr?.map(stepText).join('、');
  let value = '';
  if (steps) value = ` ${e.b !== undefined ? `${e.b}${u}` : ''}（${steps}）`;
  else if (e.v !== undefined) value = ` ${e.v}${u}`;
  else if (e.cp !== undefined) value = ` 上限${numOf(e.cp)}${u}`;
  const stacks = e.sk !== undefined ? `（最多${e.sk}階段）` : '';
  const hits = e.h !== undefined ? ` ${e.inc ? '+' : ''}${e.h}次` : '';
  let growth = '';
  if (e.g) {
    const stages = e.g.stacks ? `（${e.g.stacks}階段）` : '';
    growth = e.g.factor ? `每次×${e.g.factor}${stages}` : `${e.g.uses}次後${e.g.cap}倍`;
  }
  const timing = [
    e.dl !== undefined ? `${e.dl}回合後` : '',
    e.d !== undefined ? `${e.d}回合` : '',
    e.xt !== undefined ? `回合+${e.xt}` : '',
  ].filter(Boolean).join('・');
  if (e.rq) conds.push(`需付出${e.rq.k}${e.rq.n !== undefined ? ` ${e.rq.n}` : ''}`);
  if (e.p) conds.push(...e.p);
  if (growth) conds.push(growth);
  // Who it hits: enemy scope always, and 自身 for the caster only; a team effect is the default and
  // stays unlabelled.
  let who = '';
  if (e.side === 'enemy') who = ENEMY_SCOPE[e.scope] ?? '';
  else if (e.side === 'self') who = '自身';
  else who = TEAM_SCOPE[e.scope] ?? '';
  if (who) conds.unshift(who);
  let race = '';
  if (e.br) race = `・${e.br.join('、')}`;
  else if (e.nbr) race = `・${e.nbr.join('、')}以外`;
  const whose = [
    e.mel ? `主屬性${[e.mel].flat().join('、')}` : '',
    e.nmel ? `主屬性${[e.nmel].flat().join('、')}以外` : '',
    e.xs ? '不含自己' : '',
  ].filter(Boolean);
  if (whose.length) conds.unshift(whose.join('・'));
  if (e.mb) conds.unshift(e.mb);
  if (e.tbr) conds.push(`${e.tbr.join('、')}人數`);
  if (e.wn) conds.push('依 wiki 補充');
  const plus = e.inc ? '＋' : '';
  const lbText = e.lb ? `〔${e.lb}〕` : '';
  const stateText = e.s ? `［${e.s.join('、')}］` : '';
  const kind = `${plus}${kindLabel(e.k)}${lbText}${stateText}`;
  const tail = timing ? ` ${timing}` : '';
  const label = `${kind}${hits}${value}${stacks}${race}${tail}`;
  return { label, conds: conds.join('、') };
}

// A text cut into [plain, marked, plain, …] pieces: the first place each hit's source text appears,
// longest first.
function markPieces(text, needles) {
  const ranges = [];
  for (const t of needles) {
    const at = text.indexOf(t);
    const free = !ranges.some(([a, b]) => at < b && a < at + t.length);
    if (at >= 0 && free) ranges.push([at, at + t.length]);
  }
  ranges.sort((x, y) => x[0] - y[0]);
  const pieces = [];
  let pos = 0;
  for (const [a, b] of ranges) {
    pieces.push(text.slice(pos, a), text.slice(a, b));
    pos = b;
  }
  pieces.push(text.slice(pos));
  return pieces;
}

// The skill text with the matched effects' source marked. What follows "//" is the wiki editors'
// note, not the game text: { main, notes }, each a piece list for markPieces.
export function highlight(info, hits) {
  const needles = [...new Set(hits.map((e) => e.t))].sort((a, b) => b.length - a.length);
  const [main, ...notes] = info.split('//');
  return { main: markPieces(main, needles), notes: notes.map((n) => markPieces(n, needles)) };
}

// The filter as a query string, only what differs from the defaults: the page URL, and what a row
// report records.
export function filterQuery(p, defaults) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) {
    const differs = Array.isArray(v) ? v.length : v !== null && v !== '' && v !== defaults[k];
    if (differs) q.set(k, Array.isArray(v) ? v.join(',') : v);
  }
  return q;
}

// Back from the URL: each key takes the type of its default.
export function parseQuery(search, defaults) {
  const p = { ...defaults };
  for (const [k, d] of Object.entries(defaults).filter(([key]) => search.has(key))) {
    const v = search.get(k);
    if (Array.isArray(d)) p[k] = v.split(',').filter(Boolean);
    else if (typeof d === 'boolean') p[k] = v === 'true';
    else if (d === null) p[k] = v === '' || Number.isNaN(Number(v)) ? null : Number(v);
    else p[k] = v;
  }
  return p;
}
