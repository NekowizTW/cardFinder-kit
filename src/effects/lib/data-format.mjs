// Split filter data, keyed by skill (analysis/13-data-split.md). The build writes the parts; the
// page loads them as each view needs and puts them back into the one-object shape filter.mjs reads:
//   { vocab, crystals, triggers, present, skills: { hash: skill }, cards: [row…] }
//   card row: [id, name, prop, rank, as, as2, exas, exasTrigger, ss, ss2, finalEvolution, material,
//   details]
// Parts:
//   core          { vocab, crystals, triggers, present,
//                   cards: [[id, name, prop, rank, finalEvolution, material, prop2?]…] }
//                 prop2 (sub element) is also in card-details; core carries it so the card element
//                 filter works before the details load.
//   skills-<slot> { hash: { …skill, c: [cardId…] } }   EXAS lists [cardId, triggerHash] pairs
//   card-details  { cardId: details }                   sub element, skill names, SS cooldowns
export const SLOT_COLUMNS = {
  as: 4, as2: 5, exas: 6, ss: 8, ss2: 9,
};
const EXAS_TRIGGER = 7;
const DETAILS = 12;

export function splitData(data) {
  const { cards, skills, ...shared } = data;
  const coreRow = (c) => [
    c[0], c[1], c[2], c[3], c[10], c[11], ...(c[DETAILS]?.p2 ? [c[DETAILS].p2] : []),
  ];
  const core = { ...shared, cards: cards.map(coreRow) };
  const slots = {};
  for (const [slot, col] of Object.entries(SLOT_COLUMNS)) {
    const part = {};
    for (const c of cards.filter((row) => row[col])) {
      part[c[col]] ??= { ...skills[c[col]], c: [] };
      part[c[col]].c.push(col === SLOT_COLUMNS.exas ? [c[0], c[EXAS_TRIGGER]] : c[0]);
    }
    slots[slot] = part;
  }
  const withDetails = cards.filter((c) => c[DETAILS] && Object.keys(c[DETAILS]).length);
  const details = Object.fromEntries(withDetails.map((c) => [c[0], c[DETAILS]]));
  return { core, slots, details };
}

// A data object with no skills yet; addSlot and addDetails fill it in place. Until the details
// load, a card's details hold only its sub element.
export function fromCore(core) {
  const { cards, ...shared } = core;
  return {
    ...shared,
    skills: {},
    cards: cards.map(([id, name, prop, rank, final, material, prop2]) => [
      id, name, prop, rank, null, null, null, null, null, null,
      final, material, prop2 ? { p2: prop2 } : null,
    ]),
  };
}

const rowsById = new WeakMap();
const rowOf = (data, id) => {
  if (!rowsById.has(data)) rowsById.set(data, new Map(data.cards.map((c) => [c[0], c])));
  return rowsById.get(data).get(id);
};

export function addSlot(data, slot, part) {
  const col = SLOT_COLUMNS[slot];
  for (const [hash, { c: users, ...skill }] of Object.entries(part)) {
    // addSlot fills the loader's one data object in place (see fromCore).
    // eslint-disable-next-line no-param-reassign
    data.skills[hash] = skill;
    for (const user of users) {
      const [id, trigger] = Array.isArray(user) ? user : [user];
      const row = rowOf(data, id);
      row[col] = hash;
      if (trigger !== undefined) row[EXAS_TRIGGER] = trigger;
    }
  }
}

export function addDetails(data, details) {
  for (const [id, d] of Object.entries(details)) rowOf(data, id)[DETAILS] = d;
}
