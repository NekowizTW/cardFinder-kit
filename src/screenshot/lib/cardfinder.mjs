// cardFinder (V1) team page links. Share code per slot: T<id>M<mana>; slots fill in order (leader, 2..5).
// A missing M means mana 0 there, so every slot writes M explicitly. An empty slot would shift later cards forward,
// so an uncertain slot is written as T0, which cardFinder shows as a "?" card in place (the user swaps it via 編輯).
export const CARDFINDER_TEAM = 'https://nekowiztw.github.io/cardFinder/#/team/';
export const DEFAULT_MANA = 200;
const SURE = new Set(['high', 'mid', 'manual']);

// members: [{ slot, id, level }] -> card id per slot 1..max(slot) (at most 5); 0 = placeholder.
export function slotIds(members) {
  const bySlot = new Map(members.map((m) => [m.slot, m]));
  const n = Math.min(5, Math.max(0, ...members.map((m) => m.slot)));
  return Array.from({ length: n }, (_, i) => {
    const m = bySlot.get(i + 1);
    return m?.id != null && SURE.has(m.level) ? m.id : 0;
  });
}

export const teamCode = (ids, mana = DEFAULT_MANA) => ids.map((id) => `T${id || 0}M${mana}`).join('');
export const teamUrl = (ids, mana) => CARDFINDER_TEAM + teamCode(ids, mana);
