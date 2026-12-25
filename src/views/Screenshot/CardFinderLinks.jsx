import React from 'react';

import ExternalIcon from '../../components/ExternalIcon';
import { DEFAULT_MANA, slotIds, teamUrl } from '../../screenshot/lib/cardfinder.mjs';
import { candidates, iconAt } from '../../screenshot/teams.mjs';

const A = ({ ids, className, children }) => <a href={teamUrl(ids)} className={className} target="_blank" rel="noreferrer">{children}</a>;

// "Open in cardFinder" for one team: sure slots (high / mid / picked by hand) by id, others as T0 (an empty slot in cardFinder
// that keeps the later cards in place); each empty slot lists the identifier's candidates as links with that slot filled in.
export default function CardFinderLinks({ result, team }) {
  const ids = slotIds(team.members);
  if (!ids.length) return null;
  return (
    <div className="kit-cflink">
      <div className="kit-cf-open">
        <A ids={ids} className="pure-button pure-button-primary">
          在 cardFinder 開啟
          {' '}
          <ExternalIcon />
        </A>
        <span className="small">{`瑪娜一律 +${DEFAULT_MANA}；不確定的格子留空，可在 cardFinder 補上`}</span>
      </div>
      {ids.map((id, i) => {
        if (id) return null;
        const o = iconAt(result, team.team, i + 1);
        const cands = o ? candidates(o).filter((c) => c.ids.length) : [];
        return (
          <div key={i}>
            {`第 ${i + 1} 格不確定（先留空）`}
            {cands.length > 0 && '，候選：'}
            {cands.map((c, k) => (
              <React.Fragment key={c.ids[0]}>
                {k > 0 && '、'}
                <A ids={ids.map((v, j) => (j === i ? c.ids[0] : v))}>{`${c.ids[0]} ${c.name ?? '（最像，但信心不足）'}`}</A>
              </React.Fragment>
            ))}
          </div>
        );
      })}
    </div>
  );
}
