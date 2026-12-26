import React from 'react';

import { DATA_FETCH, dataUrl } from '../data';
import createLoader from './lib/loader.mjs';

// effects-filter/ under the data root (src/data.js).
const file = (name) => dataUrl(`effects-filter/${name}.json`);
const SLOTS = ['as', 'as2', 'ss', 'ss2', 'exas'];

// One loader for the page's lifetime: each part downloads once, and the data object is filled in
// place.
let labels = [];
const listeners = new Set();
const loader = createLoader({
  core: file('core'),
  slots: Object.fromEntries(SLOTS.map((s) => [s, file(`skills-${s}`)])),
  details: file('card-details'),
}, (next) => {
  labels = next;
  listeners.forEach((l) => l());
}, DATA_FETCH);

// What the view needs: the skills of `slot`, plus every slot and the card details when a card is
// open. ready says whether that has arrived. The loader fills one object in place; each landed part
// hands the view a new shallow copy, so memos keyed on `data` recompute.
export default function useEffectsData(slot, withCard) {
  const [data, setData] = React.useState(null);
  const [parts, setParts] = React.useState(() => new Set());
  const [, rerender] = React.useReducer((n) => n + 1, 0);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  React.useEffect(() => {
    let live = true;
    const done = (key) => (d) => {
      if (!live) return;
      setData({ ...d });
      setParts((s) => new Set(s).add(key));
    };
    loader.slot(slot).then(done(slot)).catch((e) => live && setError(e));
    if (withCard) loader.card().then(done('card')).catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [slot, withCard]);

  const ready = Boolean(data) && parts.has(slot) && (!withCard || parts.has('card'));
  return {
    data, ready, parts, loading: labels, error,
  };
}
