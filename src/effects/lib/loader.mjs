// Loads the split filter data as views need it (analysis/13-data-split.md) and keeps one data
// object. onStatus([label…]) tells the page what is still loading (empty when done), so it can show
// a hint. fetchInit goes to every fetch (the kit passes { cache: 'no-cache' }: its files keep their
// names across snapshots).
import {
  addDetails, addSlot,
  fromCore, SLOT_COLUMNS,
} from './data-format.mjs';

const SLOT_LABEL = {
  as: 'AS', as2: 'AS2', ss: 'SS', ss2: 'SS2', exas: 'EXAS',
};

export default function createLoader(urls, onStatus = () => {}, fetchInit = undefined) {
  let data;
  const pending = new Map();
  const active = new Set();
  const fetchJson = (url) => fetch(url, fetchInit).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  });
  // Each part loads once; concurrent callers share the same promise. onStatus gets every label
  // still loading.
  const once = (key, label, load) => {
    if (!pending.has(key)) {
      active.add(label);
      onStatus([...active]);
      pending.set(key, load().finally(() => {
        active.delete(label);
        onStatus([...active]);
      }));
    }
    return pending.get(key);
  };

  const core = () => once('core', '卡片清單', async () => {
    data = fromCore(await fetchJson(urls.core));
  });
  const slot = async (name) => {
    await core();
    const label = `${SLOT_LABEL[name]} 技能資料`;
    await once(name, label, async () => addSlot(data, name, await fetchJson(urls.slots[name])));
    return data;
  };
  // The card view shows every slot, plus skill names and cooldowns.
  const card = async () => {
    await Promise.all(Object.keys(SLOT_COLUMNS).map(slot));
    await once('details', '卡片細節', async () => addDetails(data, await fetchJson(urls.details)));
    return data;
  };
  return {
    core: async () => {
      await core();
      return data;
    },
    slot,
    card,
  };
}
