import React from 'react';

import { elementsOf } from '../../effects/format';
import { cardView, hasUnconditionalSplit, segmentParams } from '../../effects/lib/filter.mjs';
import { CARDFINDER_CARD } from '../../screenshot/lib/cardfinder.mjs';
import {
  CardLink, CrystalList, EffChip, ReportLink,
} from './EffChip';

// cardFinder computes the first cooldown with the card's 潛能 (快速技能…) already applied; 0 means usable
// from the start.
const cdText = (c) => {
  if (c[0] === c[1]) return `CD ${c[1]}`;
  return `CD 初次 ${c[0] === 0 ? '開場可用' : c[0]}（含潛能）／之後 ${c[1]}`;
};

// One card's skills (?card=<id>, the entry cardFinder links to). It stays above the results while
// the filters change.
export default function CardView({
  data, id, folded, onFold, onClose, onFilter, onOpen,
}) {
  const view = cardView(data, id);
  if (!view) {
    return (
      <section className="kit-fx-card">
        <button
          className="pure-button button-xsmall kit-fx-close"
          onClick={onClose}
          type="button"
        >
          關閉
        </button>
        <p className="small">{`找不到卡片 ${id}。`}</p>
      </section>
    );
  }
  const { meta } = data;
  let slotsNote = '';
  if (view.crystalSlots === 'yes') slotsNote = '・有結晶空位';
  else if (view.crystalSlots === 'unconfirmed') slotsNote = '・結晶空位未確認';
  return (
    <section className="kit-fx-card">
      <button
        className="pure-button button-xsmall kit-fx-close"
        onClick={onClose}
        type="button"
      >
        關閉
      </button>
      <details onToggle={(ev) => onFold(!ev.currentTarget.open)} open={!folded}>
        <summary><h2>{view.name}</h2></summary>
        <div className="kit-fx-meta">
          {`${view.id}・${view.prop}${view.prop2 ? `／${view.prop2}` : ''}・${view.rank}${slotsNote}・`}
          <a
            href={`${CARDFINDER_CARD}${encodeURIComponent(view.id)}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            在卡片搜尋器開啟
          </a>
        </div>
        {view.slots.map((s) => {
          const full = segmentParams(s, view.prop);
          const where = { card: view.id, slot: s.slot, hash: s.hash };
          const named = s.name ? `「${s.name}」` : '';
          const mech = s.mechanic ? `・${s.mechanic}` : '';
          const cd = s.cd ? `・${cdText(s.cd)}` : '';
          return (
            <div key={s.slot} className="kit-fx-slot">
              <h3>{`${s.label}${named}${mech}${cd}`}</h3>
              {s.trigger !== undefined && (
              <div
                className="kit-fx-hint"
              >
                {`發動條件：${s.trigger || '（wiki 未填）'}`}
              </div>
              )}
              <div>{s.info}</div>
              <div>
                {s.effects ? s.effects.map((e, i) => (
                  // a fixed list from the data, never reordered
                  // eslint-disable-next-line react/no-array-index-key
                  <React.Fragment key={i}>
                    <EffChip e={e} />
                    <ReportLink
                      meta={meta}
                      title="回報這個效果解析錯了"
                      context={{
                        at: 'chip', ...where, eff: i, kind: e.k,
                      }}
                    />
                  </React.Fragment>
                )) : (
                  <span
                    className="kit-fx-unparsed"
                    title="這段敘述還沒拆成效果，篩選時不會用到它（只有文字搜尋找得到）"
                  >
                    尚未解析該技能
                  </span>
                )}
              </div>
              <div className="kit-fx-actions">
                {full.kinds.length > 0 && (
                  <button
                    className="pure-button button-xsmall"
                    onClick={() => onFilter(full)}
                    title="帶入這段的效果、條件、要拆的狀態、性質和卡片主屬性；取消不需要的勾選來放寬"
                    type="button"
                  >
                    用這段的效果篩選
                  </button>
                )}
                {hasUnconditionalSplit(s) && (
                  <button
                    className="pure-button button-xsmall"
                    onClick={() => onFilter(segmentParams(s, view.prop, { unconditional: true }))}
                    title="只帶入不需條件就會發動的效果：連鎖、HP 門檻等條件，以及只在條件下才有的效果都不帶"
                    type="button"
                  >
                    不含條件
                  </button>
                )}
                {s.effects ? (
                  <ReportLink
                    context={{ at: 'slot', ...where }}
                    label="回報漏了效果"
                    meta={meta}
                    title="這段敘述有效果沒解析出來"
                  />
                ) : null}
                {s.sameText.length > 0 && (
                  <details>
                    <summary>{`同一段${s.label}的其他卡 ${s.sameText.length} 張`}</summary>
                    {s.sameText.slice(0, 50).map((c, i) => (
                      <React.Fragment key={c.id}>
                        {i > 0 && '、'}
                        <CardLink id={c.id} name={c.name} onOpen={onOpen} />
                        {`（${c.id}・${elementsOf(c)}・${c.rank}）`}
                      </React.Fragment>
                    ))}
                  </details>
                )}
              </div>
              <CrystalList
                list={s.crystals}
                unconfirmed={view.crystalSlots === 'unconfirmed'}
                report={(
                  <ReportLink
                    context={{ at: 'crystal', ...where }}
                    label="回報結晶資訊"
                    meta={meta}
                    title="結晶資訊錯了"
                  />
)}
              />
            </div>
          );
        })}
      </details>
    </section>
  );
}
