import React from 'react';

import ExternalIcon from '../../components/ExternalIcon';
import {
  DEFAULT_MANA, helperId, slotIds, teamUrl,
} from '../../screenshot/lib/cardfinder.mjs';
import { candidates, iconAt } from '../../screenshot/teams.mjs';

const A = ({
  ids, helper, className, children,
}) => (
  <a
    className={className}
    href={teamUrl(ids, helper)}
    rel="noreferrer"
    target="_blank"
  >
    {children}
  </a>
);

// "Open in cardFinder" for one team: sure slots (high / mid / picked by hand) by id, others as T0
// (an empty slot in cardFinder that keeps the later cards in place); each empty slot lists the
// identifier's candidates as links with that slot filled in. A 6th card (quest screen) is the
// helper: added as H when sure, otherwise left out with its candidates listed.
export default function CardFinderLinks({ result, team }) {
  const ids = slotIds(team.members);
  if (!ids.length) return null;
  const hasHelper = team.members.some((m) => m.slot === 6);
  const helper = helperId(team.members);
  const cands = (slot) => {
    const o = iconAt(result, team.team, slot);
    return o ? candidates(o).filter((c) => c.ids.length) : [];
  };
  const list = (slot, linkIds) => cands(slot).map((c, k) => (
    <React.Fragment key={c.ids[0]}>
      {k > 0 && '、'}
      <A
        helper={slot === 6 ? c.ids[0] : helper}
        ids={linkIds(c.ids[0])}
      >
        {`${c.ids[0]} ${c.name ?? '（最像，但信心不足）'}`}
      </A>
    </React.Fragment>
  ));
  return (
    <div className="kit-cflink">
      <div className="kit-cf-open">
        <A className="pure-button pure-button-primary" helper={helper} ids={ids}>
          在 cardFinder 開啟
          {' '}
          <ExternalIcon />
        </A>
        <span
          className="small"
        >
          {`瑪娜一律 +${DEFAULT_MANA}；不確定的格子留空，可在 cardFinder 補上${hasHelper ? '；第 6 張當作幫手' : ''}`}
        </span>
      </div>
      {ids.map((id, i) => (id ? null : (
        <div key={`slot-${i + 1}`}>
          {`第 ${i + 1} 格不確定（先留空）`}
          {cands(i + 1).length > 0 && '，候選：'}
          {list(i + 1, (c) => ids.map((v, j) => (j === i ? c : v)))}
        </div>
      )))}
      {hasHelper && !helper ? (
        <div>
          幫手不確定（先不放）
          {cands(6).length > 0 && '，候選：'}
          {list(6, () => ids)}
        </div>
      ) : null}
    </div>
  );
}
