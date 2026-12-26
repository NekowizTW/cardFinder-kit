// Effect-first filter: pick effect kinds (all required), refine their target and value,
// then narrow by which condition types are acceptable. Shared by the page and node tests.

export const TEAM_TARGET = 'teamTarget';

export const CONDITION_LABELS = {
  [TEAM_TARGET]: '隊伍配置：對象限定純屬性、複屬性或種族',
  teamComposition: '隊伍配置：依符合條件的隊友人數變化',
  teamElementCount: '隊伍配置：依隊伍持有的屬性種類數變化（主、複屬性都算，最多 5 種）',
  teamMainElementCount: '隊伍配置：依隊伍的主屬性種類數變化',
  teamBreedCount: '隊伍配置：依隊伍的種族數變化',
  chain: '連鎖',
  questionColors: '答題顏色數',
  equippedCrystals: '潛在結晶數',
  chainSpent: '消耗的連鎖數',
  nullifiedCrystals: '無效化的潛在結晶數',
  releasedCrystals: '解放的潛在結晶數',
  answerTime: '回答時間（這一題、平均，或詠唱的 N 題合計）',
  leader: '擔任隊長',
  questionGenre: '問題類型',
  gauge: '技能自帶的計量表（爆裂大魔術、屬性計量表等）',
  accumulated: '任務中的累計或蓄積（次數、造成／承受的傷害量、回復量）',
  hp: 'HP 門檻',
  status: '自身或敵方狀態',
  enemyHp: '敵方 HP',
  fallenAllies: '無法戰鬥的隊友數',
  fieldState: '場地狀態（法則反轉等）',
  enemySkill: '遭受敵方特定技能時（連鎖數封印等）',
  stat: '能力數值門檻（攻擊力或 HP 達到 N 以上，突破極限等）',
  attackResult: '這次攻擊的結果（連擊數、擊倒數、攻擊的敵方數）',
  other: '其他',
};

export const GROUP_LABELS = {
  team: '隊伍配置條件', player: '玩家可控條件', counter: '計量表與累計', battle: '戰鬥中的狀態', other: '其他',
};

export const defaultParams = () => ({
  slot: 'as',
  // The card's own element (主屬性); withSub also lets the sub element match. Not the effect target
  // (element).
  cardElements: [],
  withSub: false,
  kinds: [],
  element: '',
  scope: '',
  minValue: null,
  unit: '',
  era: '',
  breedBuff: '',
  breedSpecial: '',
  blockedConditions: [],
  chainMax: null,
  text: '',
  // Costs the player refuses (蓄力, 使用後封印…): a skill with any of them is left out.
  blockedCosts: [],
  // Properties some selected-or-any effect must have (無視技能反彈, 爆擊, 永續…).
  props: [],
  // Condition types some selected-or-any effect must have (任務中的累計或蓄積, 連鎖…): the skill leans on
  // them.
  needConditions: [],
  // Enemy states every one of which some usable 解除狀態 effect must remove (防禦, 阻隔傷害…).
  states: [],
  // 'fewer': some selected-or-any effect is stronger with fewer equipped crystals; 'more': with
  // more.
  crystalTrend: '',
  // Only skills some equipment crystal raises (特殊技能「X」/答題技能「X」 naming the skill's type).
  boostable: false,
});

export const PROPERTIES = ['無視技能反彈', '爆擊', '永續', '特殊問題類型', '發動成長', '領域', '隨機'];
export const DISPEL = '解除狀態';
// Compact effects carry cr: -1 when fewer equipped crystals make them stronger, 1 when more do.
export const CRYSTAL_TREND = { fewer: -1, more: 1 };

// Every state some dispel removes, most common first (computed by the build, so it holds before any
// slot loads).
export const dispelStates = (data) => data.present.states;
// Costs: what a skill spends for a payoff (消耗資源) and pure drawbacks (代價). Excluding either drops
// the skill.
export const COST_CATEGORIES = ['消耗資源', '代價'];
export const costKinds = (data) => Object.entries(data.vocab.kinds)
  .filter(([, c]) => COST_CATEGORIES.includes(c))
  .map(([k]) => k);

// cards: [id, name, prop, rank, asHash, as2Hash, exasHash, exasTriggerHash, ssHash, ss2Hash,
// finalEvolution, material] material: 1 a material card (素材), 2 maybe one, 0 not.
export const SLOT_INDEX = {
  as: 4, as2: 5, ss: 8, ss2: 9, exas: 6,
};

export const conditionTypesOf = (e) => [
  ...e.c.map((c) => c.type),
  ...(e.tr ?? []).map((t) => t.w.type),
  ...(e.team ? [TEAM_TARGET] : []),
];

// Fires with no condition met: a stepped effect counts when it has a base below its first step.
const firesAlways = (e) => e.c.length === 0 && !(e.tr && e.b === undefined);
const uniq = (xs) => [...new Set(xs)];

// What 「用這段的效果篩選」 sets: the segment's kinds, the conditions they lean on, the states its
// dispels remove, its listed properties and the card's own element, so the results start at this
// card and its look-alikes and unticking a box widens them. unconditional keeps only the effects
// that fire with no condition and needs no condition.
export function segmentParams(segment, element, { unconditional = false } = {}) {
  const all = segment.effects ?? [];
  const effects = unconditional ? all.filter(firesAlways) : all;
  return {
    slot: segment.slot,
    kinds: uniq(effects.map((e) => e.k)),
    needConditions: unconditional ? [] : uniq(effects.flatMap(conditionTypesOf)),
    states: uniq(effects.flatMap((e) => (e.k === DISPEL ? e.s ?? [] : []))),
    props: uniq(effects.flatMap((e) => e.p ?? [])).filter((p) => PROPERTIES.includes(p)),
    cardElements: element ? [element] : [],
  };
}

// Whether the unconditional filter is worth its own button: it keeps some effect and differs from
// the full one.
export function hasUnconditionalSplit(segment) {
  const bare = segmentParams(segment, null, { unconditional: true });
  return bare.kinds.length > 0
    && JSON.stringify(bare) !== JSON.stringify(segmentParams(segment, null));
}

// A stepped value ("效果值：12，20次以上：21") gives the base below the first step and each step from its
// count on. A step counts only when its condition is allowed and, for chain, within the chain
// limit.
const stepReachable = (t, blocked, chainMax) => !blocked.has(t.w.type)
  && !(chainMax !== null && t.w.type === 'chain' && (t.w.min ?? t.w.eq ?? 0) > chainMax);

// The highest amount the effect can reach under the filters, or undefined when it has none.
export function reachValue(e, blocked = new Set(), chainMax = null) {
  if (!e.tr) return e.v;
  const reached = e.tr.filter((t) => stepReachable(t, blocked, chainMax)).map((t) => t.a);
  const amounts = [e.b, ...reached].filter((n) => typeof n === 'number');
  return amounts.length ? Math.max(...amounts) : undefined;
}

// Whether the effect has the condition type, counting a step only while it is reachable under the
// filters.
const hasCondition = (e, type, blocked, chainMax) => e.c.some((c) => c.type === type)
  || (type === TEAM_TARGET && Boolean(e.team))
  || Boolean(e.tr?.some((t) => t.w.type === type && stepReachable(t, blocked, chainMax)));

function conditionsPass(e, blocked, chainMax) {
  for (const c of e.c) if (blocked.has(c.type)) return false;
  if (e.team && blocked.has(TEAM_TARGET)) return false;
  // Steps only: excluding their condition leaves the base; with no base and no step left, nothing
  // is left.
  const anyStep = e.tr?.some((t) => stepReachable(t, blocked, chainMax));
  if (e.tr && e.b === undefined && !anyStep) return false;
  if (chainMax !== null) {
    for (const c of e.c) {
      if (c.type === 'chain' && !c.scale && (c.min ?? c.eq ?? 0) > chainMax) return false;
    }
    // A bonus paid by spending N chain needs at least N.
    if (e.rq?.k === '消耗連鎖' && (e.rq.n ?? 0) > chainMax) return false;
  }
  return true;
}

function detailPasses(e, p, blocked) {
  if (p.element) {
    if (e.el && !e.el.includes(p.element)) return false;
    if (e.nel?.includes(p.element)) return false;
  }
  if (p.scope) {
    const scope = e.side === 'self' ? 'self' : e.scope;
    if (scope !== p.scope) return false;
  }
  const reaches = () => e.u === p.unit && reachValue(e, blocked, p.chainMax) >= p.minValue;
  if (p.minValue !== null && p.kinds.includes(e.k) && !reaches()) return false;
  return true;
}

// Race options only keep effects that name the race; unrestricted buffs do not count.
export const isBreedBuff = (e, breed) => e.side !== 'enemy'
  && (e.br?.includes(breed) || e.tbr?.includes(breed));
export const isBreedSpecial = (e, breed) => e.side === 'enemy'
  && (e.br?.includes(breed) || (e.nbr !== undefined && !e.nbr.includes(breed)));

// The unit the value controls act on: the requested one, else the most common among the kind's
// effects.
function valueUnit(data, p, slotIndex) {
  if (!slotIndex) return { unit: null, unitCounts: new Map() };
  if (p.kinds.length !== 1) return { unit: null, unitCounts: new Map() };
  const unitCounts = new Map();
  for (const card of data.cards) {
    const skill = data.skills[card[slotIndex]];
    const units = (skill?.e ?? [])
      .filter((e) => e.k === p.kinds[0] && e.u && e.v !== undefined)
      .map((e) => e.u);
    for (const u of new Set(units)) {
      unitCounts.set(u, (unitCounts.get(u) ?? 0) + 1);
    }
  }
  const common = [...unitCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { unit: unitCounts.has(p.unit) ? p.unit : common, unitCounts };
}

// Which cards have crystal slots. Checked in game (player, 2026-11-28): L cards do (LtoL is an
// evolved L), material cards (素材: evolution materials, money tokens, EXP fodder) do not. The player
// remembers SS cards at their final evolution having them too, with no card to show it yet.
export function crystalSlots(card) {
  const [, , , rank, as, , , , ss, , finalEvolution, material] = card;
  if ((!as && !ss) || material === 1) return 'no';
  if (rank === 'L' || rank === 'LtoL') return 'yes';
  if (rank === 'SS' && finalEvolution) return 'unconfirmed';
  return 'no';
}

export function query(data, params) {
  const p = { ...defaultParams(), ...params };
  const slotIndex = SLOT_INDEX[p.slot] ?? 4;
  const { unit, unitCounts } = valueUnit(data, p, slotIndex);
  p.unit = unit;
  const blocked = new Set(p.blockedConditions);
  const needle = p.text.trim();
  const kindCounts = new Map();
  const conditionCounts = new Map();
  const values = [];
  const matched = [];
  const pending = [];
  let withSlot = 0;

  // One card with this slot: every guard returns as soon as the card is out.
  const consider = (card, hash) => {
    const skill = data.skills[hash];
    // Players know skills by type ("融合", "爆裂連鎖", "提昇"), which only the wiki skill type names.
    const subMatches = p.withSub && p.cardElements.includes(card[12]?.p2);
    if (p.cardElements.length && !p.cardElements.includes(card[2]) && !subMatches) return;
    const textMiss = needle && !skill.i.includes(needle) && !card[1].includes(needle)
      && !skill.w?.includes(needle);
    if (textMiss) return;
    if (p.era && skill.era !== p.era) return;
    const slots = crystalSlots(card);
    if (p.boostable && (!skill.b || slots === 'no')) return;
    const row = {
      id: card[0],
      name: card[1],
      prop: card[2],
      ...(card[12]?.p2 ? { prop2: card[12].p2 } : {}),
      rank: card[3],
      info: skill.i,
      hash,
      era: skill.era,
      eraBy: skill.eraBy,
      ...(p.slot === 'exas' ? { trigger: data.triggers?.[card[7]]?.c, timing: skill.tm } : {}),
      ...(skill.w ? { mechanic: skill.w } : {}),
      ...(skill.b ? { crystalGroups: skill.b } : {}),
      crystalSlots: slots,
    };
    if (!skill.e) {
      pending.push(row);
      return;
    }
    if (p.blockedCosts.length && skill.e.some((e) => p.blockedCosts.includes(e.k))) return;
    const usable = skill.e
      .filter((e) => conditionsPass(e, blocked, p.chainMax) && detailPasses(e, p, blocked));
    // A chosen spend (解放結晶, 消耗連鎖…) also counts the effects it pays for (requires).
    const chosen = (e) => p.kinds.includes(e.k) || p.kinds.includes(e.rq?.k);
    const propHolders = p.kinds.length ? usable.filter(chosen) : usable;
    if (!p.props.every((prop) => propHolders.some((e) => e.p?.includes(prop)))) return;
    const hasNeeded = (type) => propHolders.some((e) => hasCondition(e, type, blocked, p.chainMax));
    if (!p.needConditions.every(hasNeeded)) return;
    if (p.crystalTrend && !propHolders.some((e) => e.cr === CRYSTAL_TREND[p.crystalTrend])) return;
    const dispels = usable
      .filter((e) => e.k === DISPEL && p.states.some((st) => e.s?.includes(st)));
    if (!p.states.every((st) => dispels.some((e) => e.s.includes(st)))) return;
    const usableKinds = new Set(usable.map((e) => e.k));
    if (!p.kinds.every((k) => usableKinds.has(k))) return;
    if (!usable.length) return;
    if (p.breedBuff && !usable.some((e) => isBreedBuff(e, p.breedBuff))) return;
    if (p.breedSpecial && !usable.some((e) => isBreedSpecial(e, p.breedSpecial))) return;

    const hits = [...new Set([
      ...(p.kinds.length ? usable.filter(chosen) : usable),
      ...(p.breedBuff ? usable.filter((e) => isBreedBuff(e, p.breedBuff)) : []),
      ...dispels,
      ...(p.breedSpecial ? usable.filter((e) => isBreedSpecial(e, p.breedSpecial)) : []),
    ])].filter((e) => (!p.breedBuff || isBreedBuff(e, p.breedBuff) || chosen(e))
      && (!p.breedSpecial || isBreedSpecial(e, p.breedSpecial) || chosen(e)));
    matched.push({
      ...row, effects: skill.e, hits, hints: skill.h,
    });
    for (const k of usableKinds) kindCounts.set(k, (kindCounts.get(k) ?? 0) + 1);
    for (const type of new Set(hits.flatMap(conditionTypesOf))) {
      conditionCounts.set(type, (conditionCounts.get(type) ?? 0) + 1);
    }
    if (unit) {
      const reach = (e) => reachValue(e, blocked, p.chainMax) ?? -Infinity;
      const best = Math.max(...hits.filter((e) => e.u === unit).map(reach));
      if (Number.isFinite(best)) values.push(best);
    }
  };
  for (const card of data.cards) {
    const hash = card[slotIndex];
    if (hash) {
      withSlot += 1;
      consider(card, hash);
    }
  }

  values.sort((a, b) => a - b);
  return {
    matched,
    pending,
    withSlot,
    kindCounts,
    conditionCounts,
    unit,
    unitCounts,
    valueStats: values.length ? {
      unit,
      n: values.length,
      min: values[0],
      median: values[Math.floor(values.length / 2)],
      max: values.at(-1),
    } : null,
  };
}

// The crystals that raise a result row's skill. bonus: the card's main element gets the crystal's
// extra value ("裝備此結晶之精靈的主屬性若為火屬性，則效果值上升600點").
export function crystalsFor(data, row) {
  if (row.crystalSlots === 'no') return [];
  return (row.crystalGroups ?? []).flatMap((group) => (data.crystals?.[group] ?? []).map((c) => ({
    ...c, group: group.slice(group.indexOf(':') + 1), bonus: !!c.el?.includes(row.prop),
  })));
}

export function kindsByCategory(data) {
  const groups = new Map();
  for (const k of data.present.kinds) {
    const category = data.vocab.kinds[k] ?? '其他';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(k);
  }
  return groups;
}

export function conditionTypesByGroup(data) {
  const groups = new Map([['team', [TEAM_TARGET]]]);
  for (const [type, group] of Object.entries(data.vocab.conditions)) {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(type);
  }
  return groups;
}

// What the chosen skill slot actually uses, so the page only offers options that can match.
export function slotVocab(data, slot) {
  const index = SLOT_INDEX[slot] ?? 4;
  const used = {
    kinds: new Set(), props: new Set(), states: new Set(), conditions: new Set(),
  };
  for (const hash of new Set(data.cards.map((c) => c[index]).filter(Boolean))) {
    for (const e of data.skills[hash]?.e ?? []) {
      used.kinds.add(e.k);
      for (const p of e.p ?? []) used.props.add(p);
      for (const st of e.s ?? []) used.states.add(st);
      for (const type of conditionTypesOf(e)) used.conditions.add(type);
    }
  }
  return used;
}

// One card's skills for the card view (linked from V1 as ?card=<id>): each slot's name, text,
// parsed effects, SS mechanic and cooldown, EXAS trigger, the crystals that fit, and other cards
// with the same text.
const VIEW_SLOTS = [
  ['as', 'AS', 4], ['ss', 'SS', 8], ['as2', 'AS2', 5], ['ss2', 'SS2', 9], ['exas', 'EXAS', 6],
];
export function cardView(data, id) {
  const card = data.cards.find((c) => c[0] === id);
  if (!card) return null;
  const details = card[12] ?? {};
  const slots = crystalSlots(card);
  return {
    id: card[0],
    name: card[1],
    prop: card[2],
    prop2: details.p2,
    rank: card[3],
    crystalSlots: slots,
    slots: VIEW_SLOTS.filter(([, , i]) => card[i]).map(([slot, label, i]) => {
      const skill = data.skills[card[i]];
      return {
        slot,
        label,
        hash: card[i],
        name: details.n?.[slot],
        info: skill.i,
        mechanic: skill.w,
        effects: skill.e ?? null,
        hints: skill.h ?? [],
        cd: details.cd?.[slot],
        ...(slot === 'exas' ? { trigger: data.triggers?.[card[7]]?.c } : {}),
        crystals: crystalsFor(data, { prop: card[2], crystalGroups: skill.b, crystalSlots: slots }),
        sameText: data.cards.filter((c) => c !== card && c[i] === card[i]).map((c) => ({
          id: c[0], name: c[1], prop: c[2], ...(c[12]?.p2 ? { prop2: c[12].p2 } : {}), rank: c[3],
        })),
      };
    }),
  };
}
