// Self-contained tests: synthetic segments only, no local data.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hasUnconditionalSplit, segmentParams } from './filter.mjs';

const chain = [{ type: 'chain' }];

// A dispel that removes one state outright and another at 40 chain, with a chained damage bonus.
const mixed = {
  slot: 'ss2',
  effects: [
    {
      k: '解除狀態', c: [], s: ['屬性吸收'], p: ['無視技能反彈'],
    },
    { k: '攻擊', c: [], p: ['無視技能反彈', '防禦'] },
    { k: '攻擊', c: chain },
    { k: '解除狀態', c: chain, s: ['防護牆'] },
  ],
};

// Every effect needs the team's element count.
const allConditional = {
  slot: 'ss',
  effects: [
    { k: '提升攻擊力數值', c: [{ type: 'teamElementCount' }] },
    { k: '提升HP數值', c: [{ type: 'teamElementCount' }] },
  ],
};

test('the full filter carries kinds, conditions, states, properties and the element', () => {
  assert.deepEqual(segmentParams(mixed, '水'), {
    slot: 'ss2',
    kinds: ['解除狀態', '攻擊'],
    needConditions: ['chain'],
    states: ['屬性吸收', '防護牆'],
    props: ['無視技能反彈'],
    cardElements: ['水'],
  });
});

test('the unconditional filter drops the conditions and the effects that need them', () => {
  assert.deepEqual(segmentParams(mixed, '水', { unconditional: true }), {
    slot: 'ss2',
    kinds: ['解除狀態', '攻擊'],
    needConditions: [],
    states: ['屬性吸收'],
    props: ['無視技能反彈'],
    cardElements: ['水'],
  });
});

test('the unconditional button shows only when it keeps something and differs', () => {
  assert.equal(hasUnconditionalSplit(mixed), true);
  assert.equal(hasUnconditionalSplit(allConditional), false);
  assert.equal(hasUnconditionalSplit({ slot: 'as', effects: [{ k: '強化攻擊', c: [] }] }), false);
  assert.equal(hasUnconditionalSplit({ slot: 'as' }), false);
});

test('a stepped effect with a base fires always; its step condition is the difference', () => {
  const stepped = {
    slot: 'as',
    effects: [{
      k: '攻擊', c: [], b: 12, tr: [{ w: { type: 'chain', min: 20 }, a: 21 }],
    }],
  };
  assert.deepEqual(segmentParams(stepped, '火').needConditions, ['chain']);
  assert.deepEqual(segmentParams(stepped, '火', { unconditional: true }).kinds, ['攻擊']);
  assert.equal(hasUnconditionalSplit(stepped), true);
  const stepsOnly = {
    slot: 'as',
    effects: [{ k: '攻擊', c: [], tr: [{ w: { type: 'chain', min: 20 }, a: 21 }] }],
  };
  assert.equal(hasUnconditionalSplit(stepsOnly), false);
});
