import React from 'react';

import { wikiIconUrl } from '../../screenshot/lib/wikiimage.mjs';
import { cropCanvas } from '../../screenshot/preview';
import { candidates, iconAt, pickKey } from '../../screenshot/teams.mjs';

export const DIGIT_CHECK = 0.8; // glyph NCC below this: highlight the number for a manual check
const LEVEL = {
  high: '高', mid: '中', low: '低', none: '無',
};
const COL = { hp: 'HP', atk: '攻擊', cost: 'COST' };

function Crop({ bmp, box }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    cropCanvas(ref.current, bmp, box);
  }, [bmp, box]);
  return <canvas ref={ref} />;
}

// One team: screenshot crop | chosen wiki icon, candidate picker, confidence, read numbers, notes.
const numClass = (conf) => `kit-c-num kit-num${conf < DIGIT_CHECK ? ' kit-check' : ''}`;

export default function ResultTable({
  bmp, result, team, cols, many, picks, onPick,
}) {
  const doubtful = team.members.some((m) => cols.some((k) => m.digitConf?.[k] < DIGIT_CHECK));
  return (
    <div className="kit-table-wrap">
      <table className="pure-table pure-table-horizontal kit-table">
        <thead>
          <tr>
            <th>{many ? `隊 ${team.team}` : ''}</th>
            <th>截圖｜wiki</th>
            <th>卡片</th>
            <th>信心</th>
            {cols.map((k) => <th key={k}>{COL[k]}</th>)}
            <th>備註</th>
          </tr>
        </thead>
        <tbody>
          {team.members.map((m) => {
            const o = iconAt(result, team.team, m.slot);
            const cands = candidates(o);
            const i = picks[pickKey(team.team, m.slot)] ?? 0;
            return (
              <tr key={m.slot}>
                <td className="kit-c-slot">{m.slot}</td>
                <td className="kit-c-icons">
                  <div className="kit-pair">
                    <Crop bmp={bmp} box={o.refined} />
                    <img
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      src={wikiIconUrl(cands[i].icon)}
                    />
                  </div>
                </td>
                <td className="kit-c-card">
                  <select
                    className="kit-pick"
                    onChange={(e) => onPick(team.team, m.slot, +e.target.value)}
                    value={i}
                  >
                    {cands.map((c, k) => (
                      <option key={c.icon ?? 'none'} value={k}>
                        {`${c.ids.join('/')} ${c.name ?? '（無）'}${k ? `（NCC ${c.ncc}）` : ''}`}
                      </option>
                    ))}
                  </select>
                  <div className="small">{m.prop ?? ''}</div>
                </td>
                <td className="kit-c-lv">
                  <span className={`kit-lv kit-lv-${o.level}`}>{LEVEL[o.level]}</span>
                  <div className="small">{`NCC ${o.ncc}`}</div>
                </td>
                {cols.map((k) => (
                  <td
                    key={k}
                    className={numClass(m.digitConf?.[k])}
                    data-label={COL[k]}
                    title={`字形相似度 ${m.digitConf?.[k] ?? ''}`}
                  >
                    {m[k] ?? '–'}
                  </td>
                ))}
                <td className="kit-c-note kit-note">{o.note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {doubtful ? (
        <p className="kit-legend">
          <span className="kit-num kit-check">123</span>
          {` 橘框的數字可能讀錯（字形相似度低於 ${DIGIT_CHECK}），請對照截圖確認。`}
        </p>
      ) : null}
    </div>
  );
}
