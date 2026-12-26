import React from 'react';

import { effText, highlight } from '../../effects/format';
import { REPORT_NOTE, reportUrl } from '../../effects/lib/report.mjs';

export function EffChip({ e, hit }) {
  const { label, conds } = effText(e);
  return (
    <span className={`kit-fx-eff${hit ? ' hit' : ''}`} title={e.t}>
      {label}
      {conds ? <span className="c">{` ${conds}`}</span> : null}
    </span>
  );
}

// A link to the report form; context says where it was opened (cardFinderV2
// analysis/14-report-form.md).
export function ReportLink({
  meta, context, label = '⚑', title = '回報這裡的解析錯誤',
}) {
  return (
    <a
      className="kit-fx-report"
      href={reportUrl(meta, context)}
      rel="noopener noreferrer"
      target="_blank"
      title={`${title}（${REPORT_NOTE}）`}
    >
      {label}
    </a>
  );
}

// Odd pieces are the matches; the split never changes for a given text.
// eslint-disable-next-line react/no-array-index-key
const Pieces = ({ pieces }) => pieces.map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s));

// Skill text with the matched effects' source marked; the wiki editors' notes after "//" on their
// own lines.
export function SkillText({ info, hits = [] }) {
  const { main, notes } = highlight(info, hits);
  return (
    <React.Fragment>
      <Pieces pieces={main} />
      {notes.map((n, i) => (
        // a fixed list from the data, never reordered
        // eslint-disable-next-line react/no-array-index-key
        <div key={i} className="kit-fx-wiki-note">
          wiki 補充：
          <Pieces pieces={n} />
        </div>
      ))}
    </React.Fragment>
  );
}

export function CrystalList({ list, unconfirmed, report = null }) {
  if (!list.length) return null;
  const bonus = list.filter((c) => c.bonus).length;
  return (
    <details className="kit-fx-crystals">
      <summary>
        {`可強化的結晶 ${list.length} 個`}
        {bonus ? `（★ 主屬性加成 ${bonus} 個）` : ''}
        {unconfirmed ? '・SS 最終進化，能否裝結晶未確認' : ''}
      </summary>
      <ul>
        {list.map((c) => (
          <li key={`${c.group}:${c.n}`} className={c.bonus ? 'bonus' : undefined} title={c.t}>
            {`${c.bonus ? '★' : ''}${c.n}${c.ally ? '（強化隊友）' : ''}${c.t !== c.n ? `：${c.t}` : ''}`}
          </li>
        ))}
      </ul>
      {report}
    </details>
  );
}

// A card name that opens its card view in place; the href keeps open-in-new-tab working.
export function CardLink({ id, name, onOpen }) {
  return (
    <a
      className="kit-fx-cardlink"
      href={`#/effects?card=${encodeURIComponent(id)}`}
      onClick={(ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
        ev.preventDefault();
        onOpen(id);
      }}
    >
      {name}
    </a>
  );
}
