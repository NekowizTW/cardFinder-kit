import React from 'react';

import { useSearchParams } from 'react-router-dom';

import '../../assets/scss/effects.scss';
import Busy from '../../components/Busy';
import { filterQuery, parseQuery } from '../../effects/format';
import { defaultParams, query, slotVocab } from '../../effects/lib/filter.mjs';
import { REPORT_NOTE } from '../../effects/lib/report.mjs';
import useEffectsData from '../../effects/useEffectsData';
import CardView from './CardView';
import FilterPanel from './FilterPanel';
import Results, { Pending } from './Results';
import SpeedDial, { Icon } from './SpeedDial';

// The era filter is cardFinderV2's spot-check tool and stays there: not offered, not read from the
// URL.
const { era, ...DEFAULTS } = defaultParams();
const SLOT_NAME = {
  as: 'AS', as2: 'AS2', ss: 'SS', ss2: 'SS2', exas: 'EXAS',
};

// Options the new slot doesn't use would filter invisibly, so a slot change drops them.
function pruneForSlot(p, used) {
  return {
    ...p,
    kinds: p.kinds.filter((k) => used.kinds.has(k)),
    props: p.props.filter((x) => used.props.has(x)),
    states: p.states.filter((x) => used.states.has(x)),
    needConditions: p.needConditions.filter((t) => used.conditions.has(t)),
    blockedCosts: p.blockedCosts.filter((k) => used.kinds.has(k)),
    boostable: p.slot === 'exas' ? false : p.boostable,
  };
}

function DataNote({ meta }) {
  return (
    <div className="kit-fx-note">
      {`資料：wiki ${meta?.dataDate ?? '（時間未知）'}・規則自動解析，未經人工審核・`}
      <details>
        <summary>關於</summary>
        <ul>
          <li>
            卡片資料與技能敘述來自
            {' '}
            <a
              href="https://nekowiz.fandom.com/zh/"
              rel="noopener noreferrer"
              target="_blank"
            >
              魔法使與黑貓維茲 中文 Wiki
            </a>
            ，依 CC BY-SA 授權使用。
          </li>
          <li>效果由規則從技能敘述自動解析，可能有錯；沒解析的技能不會出現在效果篩選結果，只有文字搜尋找得到。</li>
          <li>
            {`資料時間是 wiki 資料快照的日期（${meta?.dataSha ?? '版本未知'}），`}
            {`資料建置於 ${meta?.builtAt ?? '（未知）'}。`}
          </li>
          <li>{`解析有誤時，可以點效果旁的 ⚑ 或「回報」開啟回報表單；${REPORT_NOTE}`}</li>
        </ul>
      </details>
    </div>
  );
}

// The effects filter from cardFinderV2/web. The filter lives in the URL (?slot=…&kinds=…), so links
// share it; ?card=<id> opens a card above the results.
export default function Effects() {
  const [search, setSearch] = useSearchParams();
  const params = React.useMemo(() => parseQuery(search, DEFAULTS), [search]);
  const cardId = search.get('card');
  const {
    data, ready, parts, loading, error,
  } = useEffectsData(params.slot, Boolean(cardId));
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [folded, setFolded] = React.useState(false);
  const slotChanged = React.useRef(false);
  const panel = React.useRef(null);

  const write = React.useCallback((p, card) => {
    const q = filterQuery(p, DEFAULTS);
    if (card) q.set('card', card);
    setSearch(q, { replace: true });
  }, [setSearch]);
  const set = (patch) => {
    if (patch.slot && patch.slot !== params.slot) slotChanged.current = true;
    write({ ...params, ...patch }, cardId);
  };

  // Results while the needed part loads stay those of the last ready state, dimmed.
  const view = React.useMemo(() => {
    if (!ready) return null;
    // The timing is only displayed (「篩選 N ms」), so a second render measuring again does no harm.
    // eslint-disable-next-line react-hooks/purity
    const t0 = performance.now();
    const result = query(data, params);
    // eslint-disable-next-line react-hooks/purity
    const ms = (performance.now() - t0).toFixed(1);
    return {
      result, ms, used: slotVocab(data, params.slot), params,
    };
  }, [ready, data, params]);
  const [lastView, setLastView] = React.useState(null);
  if (view && view !== lastView) setLastView(view);
  const shown = view ?? lastView;
  const hasShown = Boolean(shown);

  // The sticky panel starts below the header until the page scrolls; fit it to the window from
  // where it is.
  React.useEffect(() => {
    const el = panel.current;
    if (!el) return undefined;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const top = Math.max(el.getBoundingClientRect().top, 8);
      // Near the end of the page the results stop and the footer comes up: end with the results so
      // the sticky panel isn't pushed up out of view.
      const parentBottom = el.parentElement.getBoundingClientRect().bottom;
      const bottom = Math.min(window.innerHeight, parentBottom) - 8;
      el.style.setProperty('--fx-panel-max', `${Math.max(bottom - top, 200)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };
    fit();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [hasShown]);

  React.useEffect(() => {
    if (!view || !slotChanged.current) return;
    slotChanged.current = false;
    const pruned = pruneForSlot(params, view.used);
    const qs = (p) => filterQuery(p, DEFAULTS).toString();
    if (qs(pruned) !== qs(params)) write(pruned, cardId);
  }, [view, params, cardId, write]);

  const openCard = (id) => {
    write(params, id);
    setFolded(false);
    window.scrollTo(0, 0);
  };
  const reset = () => write({ ...DEFAULTS, slot: params.slot }, cardId);
  const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  // A segment's filter (segmentParams) replaces the effect, state, property and element picks; the
  // conditions it needs stay allowed.
  const filterBy = (segment) => {
    set({
      ...segment,
      blockedConditions: params.blockedConditions
        .filter((t) => !segment.needConditions.includes(t)),
    });
    setFolded(true);
  };

  if (error) return <p className="kit-fx-hint">{`資料載入失敗：${error.message}`}</p>;
  if (!data || !shown) {
    return <Busy>{loading.length ? `載入中：${loading.join('、')}…` : '載入中…'}</Busy>;
  }

  const { result } = shown;
  const needle = params.text.trim();
  const pendingNote = result.pending.length
    ? `；另有 ${result.pending.length} 張${needle ? `含「${needle}」但` : ''}技能尚未解析，無法依效果篩選（列在下方）`
    : '';
  const rowQuery = filterQuery({ ...shown.params, unit: result.unit ?? '' }, DEFAULTS).toString();

  return (
    <div className={`kit-fx${view ? '' : ' busy'}`}>
      <div className="kit-fx-main">
        {loading.length > 0 && (
          <div className="kit-fx-loading"><Busy>{`載入中：${loading.join('、')}…`}</Busy></div>
        )}
        {cardId && parts.has('card') ? (
          <CardView
            data={data}
            folded={folded}
            id={cardId}
            onClose={() => write(params, null)}
            onFilter={filterBy}
            onFold={setFolded}
            onOpen={openCard}
          />
        ) : null}
        <p aria-live="polite" className="kit-fx-summary">
          {`符合 ${result.matched.length} 張${pendingNote}。`}
          {`搜尋範圍：有 ${SLOT_NAME[shown.params.slot]} 的卡片 ${result.withSlot} 張（篩選 ${shown.ms} ms）`}
        </p>
        <DataNote meta={data.meta} />
        <div className="kit-fx-results">
          <Results
            data={data}
            onOpen={openCard}
            query={rowQuery}
            result={result}
            slot={shown.params.slot}
          />
          {result.pending.length > 0 && <Pending data={data} onOpen={openCard} result={result} />}
        </div>
        <div className="kit-fx-top">
          <button
            aria-label="回到頂端"
            onClick={toTop}
            title="回到頂端"
            type="button"
          >
            <Icon name="top" />
          </button>
        </div>
      </div>
      <aside ref={panel} aria-label="篩選條件" className={`kit-fx-panel${panelOpen ? ' open' : ''}`}>
        <FilterPanel
          data={data}
          onClose={() => setPanelOpen(false)}
          params={params}
          reset={reset}
          result={view?.result ?? null}
          set={set}
          used={shown.used}
        />
      </aside>
      {panelOpen ? (
        <div
          aria-hidden="true"
          className="kit-fx-backdrop"
          onClick={() => setPanelOpen(false)}
        />
      ) : null}
      <SpeedDial
        onFilters={() => setPanelOpen(true)}
        onReset={reset}
        onTop={toTop}
      />
    </div>
  );
}
