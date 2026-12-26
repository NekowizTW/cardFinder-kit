// cardFinder (V1) team page links. Share code per slot: T<id>M<mana>; slots fill in order (leader,
// 2..5). A missing M means mana 0 there, so every slot writes M explicitly. An empty slot would
// shift later cards forward, so an uncertain slot is written as T0: cardFinder's empty-slot syntax
// (since gh-pages 468ef85, 2026-12-26), which keeps the slot in place.
export const CARDFINDER_TEAM = 'https://nekowiztw.github.io/cardFinder/#/team/';
export const CARDFINDER_CARD = 'https://nekowiztw.github.io/cardFinder/#/card/';
export const DEFAULT_MANA = 200;
const SURE = new Set(['high', 'mid', 'manual']);

// members: [{ slot, id, level }] -> card id per slot 1..max(slot) (at most 5); 0 = empty slot.
export function slotIds(members) {
  const bySlot = new Map(members.map((m) => [m.slot, m]));
  const n = Math.min(5, Math.max(0, ...members.map((m) => m.slot)));
  return Array.from({ length: n }, (_, i) => {
    const m = bySlot.get(i + 1);
    return m?.id != null && SURE.has(m.level) ? m.id : 0;
  });
}

// The quest screen shows a 6th card, the helper (幫手). cardFinder takes one helper as H<id>M<mana>
// after the T slots; it is not positional, so an unsure helper is simply left out (H0 would read as
// a "?" card, not an empty helper).
export function helperId(members) {
  const m = members.find((x) => x.slot === 6);
  return m?.id != null && SURE.has(m.level) ? m.id : null;
}

export const teamCode = (ids, helper = null) => (
  ids.map((id) => `T${id || 0}M${DEFAULT_MANA}`).join('')
  + (helper ? `H${helper}M${DEFAULT_MANA}` : '')
);
export const teamUrl = (ids, helper = null) => CARDFINDER_TEAM + teamCode(ids, helper);
