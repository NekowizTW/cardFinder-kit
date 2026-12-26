import React from 'react';

import coreUrl from '@effects-data/core.json?url';
import detailsUrl from '@effects-data/card-details.json?url';
import as2Url from '@effects-data/skills-as2.json?url';
import asUrl from '@effects-data/skills-as.json?url';
import exasUrl from '@effects-data/skills-exas.json?url';
import ss2Url from '@effects-data/skills-ss2.json?url';
import ssUrl from '@effects-data/skills-ss.json?url';

import { createLoader } from './lib/loader.mjs';

// One loader for the page's lifetime: each part downloads once, and the data object is filled in place.
let labels = [];
const listeners = new Set();
const loader = createLoader({
  core: coreUrl, slots: { as: asUrl, as2: as2Url, ss: ssUrl, ss2: ss2Url, exas: exasUrl }, details: detailsUrl,
}, (next) => {
  labels = next;
  listeners.forEach((l) => l());
});

// What the view needs: the skills of `slot`, plus every slot and the card details when a card is open.
// ready says whether that has arrived; data stays the same object, so `parts` changes when a part lands.
export default function useEffectsData(slot, withCard) {
  const [data, setData] = React.useState(null);
  const [parts, setParts] = React.useState(() => new Set());
  const [, rerender] = React.useReducer((n) => n + 1, 0);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    listeners.add(rerender);
    return () => { listeners.delete(rerender); };
  }, []);

  React.useEffect(() => {
    let live = true;
    const done = (key) => (d) => {
      if (!live) return;
      setData(d);
      setParts((s) => new Set(s).add(key));
    };
    loader.slot(slot).then(done(slot)).catch((e) => live && setError(e));
    if (withCard) loader.card().then(done('card')).catch((e) => live && setError(e));
    return () => { live = false; };
  }, [slot, withCard]);

  const ready = Boolean(data) && parts.has(slot) && (!withCard || parts.has('card'));
  return {
    data, ready, parts, loading: labels, error,
  };
}
