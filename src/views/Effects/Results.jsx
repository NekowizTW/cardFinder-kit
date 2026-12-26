import React from 'react';

import {
  ERA_BY, HINT_LABEL, LIMIT,
} from '../../effects/format';
import { crystalsFor } from '../../effects/lib/filter.mjs';
import {
  CardLink, CrystalList, EffChip, ReportLink, SkillText,
} from './EffChip';

// Spot-check line (時代, hash): local dev page only; players report problems instead.
const DEV = import.meta.env.DEV;
function EraLine({ row }) {
  if (!DEV || !row.era) return null;
  const by = (row.eraBy ?? '').split('+').map((b) => ERA_BY[b] ?? b).join('＋');
  return <div className="kit-fx-hint" title={`hash ${row.hash}`}>{`${row.era}・${by}・${row.hash}`}</div>;
}

function CardCell({ row, onOpen }) {
  return (
    <>
      <CardLink id={row.id} name={row.name} onOpen={onOpen} />
      <div className="kit-fx-meta">{`${row.id}・${row.prop}・${row.rank}`}</div>
    </>
  );
}

function SkillCell({ data, row, hits }) {
  let duration = '';
  if (row.timing) duration = `・持續：${row.timing === 'trigger' ? '達成條件期間' : `${row.timing} 回合`}`;
  return (
    <>
      {row.mechanic && <div className="kit-fx-hint">{`機制：${row.mechanic}`}</div>}
      {row.trigger !== undefined && <div className="kit-fx-hint">{`發動條件：${row.trigger || '（wiki 未填）'}${duration}`}</div>}
      <SkillText info={row.info} hits={hits} />
      <EraLine row={row} />
      <CrystalList list={crystalsFor(data, row)} unconfirmed={row.crystalSlots === 'unconfirmed'} />
    </>
  );
}

export default function Results({
  data, result, query, slot, onOpen,
}) {
  if (!result.matched.length) return <p className="kit-fx-hint">沒有符合的卡片。</p>;
  return (
    <>
      <table className="pure-table pure-table-horizontal kit-fx-table">
        <colgroup>
          <col className="card" />
          <col className="effs" />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>卡片</th>
            <th>效果（藍框是符合的效果）</th>
            <th>技能敘述</th>
          </tr>
        </thead>
        <tbody>
          {result.matched.slice(0, LIMIT).map((row) => {
            const hitSet = new Set(row.hits);
            return (
              <tr key={row.id}>
                <td data-label="卡片">
                  <CardCell row={row} onOpen={onOpen} />
                  <ReportLink
                    meta={data.meta}
                    context={{
                      at: 'row', card: row.id, slot, hash: row.hash, query,
                    }}
                    label="回報"
                    title="這張卡不該出現在這個篩選結果"
                  />
                </td>
                <td data-label="效果">
                  {row.effects.map((e, i) => (
                    <EffChip key={i} e={e} hit={hitSet.has(e)} />
                  ))}
                  {(row.hints ?? []).map((h) => <span key={h} className="kit-fx-badge">{HINT_LABEL[h] ?? h}</span>)}
                </td>
                <td data-label="敘述"><SkillCell data={data} row={row} hits={row.hits} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {result.matched.length > LIMIT && <p className="kit-fx-hint">{`只顯示前 ${LIMIT} 筆。`}</p>}
    </>
  );
}

export function Pending({ data, result, onOpen }) {
  return (
    <details className="kit-fx-pending">
      <summary>{`技能尚未解析的卡片 ${result.pending.length} 張（只套用文字搜尋，不套用效果篩選）`}</summary>
      <table className="pure-table pure-table-horizontal kit-fx-table">
        <colgroup>
          <col className="card" />
          <col />
        </colgroup>
        <tbody>
          {result.pending.slice(0, LIMIT).map((row) => (
            <tr key={row.id}>
              <td data-label="卡片"><CardCell row={row} onOpen={onOpen} /></td>
              <td data-label="敘述"><SkillCell data={data} row={row} hits={[]} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
