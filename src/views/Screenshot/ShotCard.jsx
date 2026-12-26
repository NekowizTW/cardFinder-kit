import React from 'react';

import Busy from '../../components/Busy';
import { drawPreview } from '../../screenshot/preview';
import { call } from '../../screenshot/recognizer';
import { pickedTeams, pickKey, teamJson } from '../../screenshot/teams.mjs';
import CardFinderLinks from './CardFinderLinks';
import FrameEditor from './FrameEditor';
import ResultTable from './ResultTable';

const SCREEN = {
  edit: '編組隊伍', detail: '通關隊伍詳情', list: '通關隊伍一覽', pages: '持有卡列表', other: '其他（依列分組）', manual: '手動框選',
};

// One screenshot: preview with the found icons, manual focus frames, result tables, cardFinder
// links and JSON. run = { regions, flip }: the options of the analysis on screen; changing it
// re-runs the worker. While a run is busy every control that changes the analysis is locked; only
// 取消 (and 移除) work. After 取消 the card unlocks so the screenshot can be framed again.
// cancelled or failed: the editor still opens, starting from a whole-image frame
const NO_RESULT = { icons: [] };

// 戰鬥畫面 has no automatic location (the locator takes enemy cards and background art for icons, see
// README): the card waits for a frame. The editor starts from a full-width band over the middle of
// the screen, where the party row sat on the two battle samples (about 50–60 % of the height); it
// is only a starting point to drag.
const battleStart = (W, H) => ({
  x: Math.round(W * 0.02),
  y: Math.round(H * 0.42),
  w: Math.round(W * 0.96),
  h: Math.round(H * 0.26),
});

const NEED_FRAME = { needFrame: true };

export default function ShotCard({
  file, layout, onRemove,
}) {
  const [bmp, setBmp] = React.useState(null);
  const battle = layout === 'battle';
  // n: 固定張數 per frame (0 = let the locator count); set in the frame editor, a battle party is 5
  // cards
  const [run, setRun] = React.useState({
    regions: [], flip: false, propSwap: false, n: battle ? 5 : 0,
  });
  // { busy: start ms, cancel } | { needFrame } | { cancelled } | { error } | { result }
  const [jobState, setJobState] = React.useState(() => (
    battle ? NEED_FRAME : { busy: Date.now(), cancel: null }
  ));
  // a battle shot waits for a frame; no job runs until one is drawn
  const out = battle && !run.regions.length ? NEED_FRAME : jobState;
  const [picks, setPicks] = React.useState({});
  const [editing, setEditing] = React.useState(false);
  const preview = React.useRef(null);

  React.useEffect(() => {
    let live = true;
    let bitmap = null;
    createImageBitmap(file).then((b) => {
      bitmap = b;
      if (live) setBmp(b);
      else b.close();
    });
    return () => {
      live = false;
      bitmap?.close();
    };
  }, [file]);

  React.useEffect(() => {
    if (battle && !run.regions.length) return undefined;
    let live = true;
    // battle frames skip the locator (it finds wrong cells on battle screens, see README) and use
    // the equal split
    const regions = run.regions.map((r) => ({
      ...r, ...(run.n > 0 ? { n: run.n } : {}), ...(battle ? { split: true } : {}),
    }));
    const msg = regions.length ? { layout: 'auto', regions } : { layout };
    const job = call({
      type: 'analyze', blob: file, flip: run.flip, propSwap: run.propSwap, ...msg,
    });
    // The job starts here; its busy state and cancel handle belong to it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setJobState({ busy: Date.now(), cancel: job.cancel });
    job.promise.then((res) => {
      if (!live) return;
      if (res.cancelled) setJobState({ cancelled: true });
      else setJobState(res.error ? { error: res.error } : { result: res.result });
      setPicks({});
    });
    return () => {
      live = false;
      job.cancel();
    }; // removed card or replaced run: stop its job
  }, [file, layout, battle, run]);

  const { result } = out;
  const teams = React.useMemo(() => (result ? pickedTeams(result, picks) : []), [result, picks]);
  const json = React.useMemo(
    () => (result ? JSON.stringify(teamJson(result, teams), null, 1) : ''),
    [result, teams],
  );

  React.useEffect(() => {
    // the screenshot shows as soon as it is decoded; the icon boxes follow with the result
    if (bmp && preview.current) {
      drawPreview(preview.current, bmp, result ?? { icons: [] }, run.regions);
    }
  }, [bmp, result, run.regions]);

  const locked = Boolean(out.busy) || !bmp;
  const rerun = () => setRun((r) => ({ ...r }));
  // most icons unconfident: the screen is probably not one the locator knows (a battle screen, a
  // cropped or edited image…). Do not guess which: ask the user to frame the icons and to check
  // 法則反轉 themselves.
  const weak = (o) => o.level === 'low' || o.level === 'none';
  const doubtful = result && result.icons.length > 0
    && result.icons.filter(weak).length * 2 >= result.icons.length;
  const pick = (team, slot, i) => setPicks((p) => ({ ...p, [pickKey(team, slot)]: i }));
  const t = result?.timing;
  const hasNum = (k) => teams.some((tm) => tm.members.some((m) => k in m));
  const cols = ['hp', 'atk', 'cost'].filter(hasNum);

  return (
    <div className="kit-shot">
      <div className="kit-shot-head">
        <span className="kit-shot-name">{file.name || '貼上的圖片'}</span>
        <button
          className="pure-button button-error button-small"
          onClick={onRemove}
          type="button"
        >
          ✕ 移除
        </button>
      </div>
      <div className="kit-shot-side">
        <div className={`kit-preview-wrap${out.busy ? ' busy' : ''}`}>
          <canvas
            ref={preview}
            className="kit-preview"
            onClick={() => !locked && setEditing(true)}
          />
        </div>
        <div className="small kit-manual">
          沒抓到或抓錯時：點圖或按「框選」，在全螢幕畫面把框縮到罩住頭像。
          <div className="kit-btns">
            <button
              className="pure-button button-small"
              disabled={locked}
              onClick={() => setEditing(true)}
              type="button"
            >
              框選
            </button>
            <button
              className="pure-button button-small"
              disabled={locked || !run.regions.length}
              onClick={() => setRun((r) => ({ ...r, regions: [] }))}
              type="button"
            >
              清除框
            </button>
          </div>
          <div className="kit-flip-note">
            {run.regions.length > 0 && (
            <span
              className="kit-tag"
            >
              {`已框 ${run.regions.length} 個`}
            </span>
            )}
            {run.n > 0 && <span className="kit-tag">{`固定 ${run.n} 張`}</span>}
            {run.flip ? <span className="kit-flip-on">法則反轉：開</span> : null}
            {run.propSwap ? <span className="kit-flip-on">屬性反轉：開</span> : null}
            固定張數、「法則反轉」（戰鬥中人物圖上下顛倒、外框不變）和「屬性反轉」（主副屬性對調）都在框選畫面設定。
          </div>
        </div>
      </div>
      <div className="kit-result">
        {out.busy ? (
          <React.Fragment>
            <div className="kit-busy-row">
              <Busy since={out.busy}>{run.regions.length ? '依框選重新辨識中…' : '辨識中…'}</Busy>
              <button
                className="pure-button button-xsmall"
                onClick={out.cancel}
                type="button"
              >
                取消
              </button>
            </div>
            <p className="small">多張截圖會依序處理。辨識中不能改設定；覺得會讀錯就先取消，再框選。</p>
          </React.Fragment>
        ) : null}
        {out.needFrame ? (
          <p className="kit-need-frame">
            戰鬥畫面不會自動找頭像：請按「框選」框住隊伍的頭像（預設 5 張）；人物圖上下顛倒時，在框選畫面勾選「法則反轉」。
            {' '}
            <button
              className="pure-button pure-button-primary button-small"
              disabled={!bmp}
              onClick={() => setEditing(true)}
              type="button"
            >
              框選
            </button>
          </p>
        ) : null}
        {(out.cancelled || out.error) ? (
          <p>
            {out.cancelled ? '已取消。可以用「框選」重新框，或直接重新辨識。' : `失敗：${out.error}`}
            {' '}
            <button className="pure-button button-small" onClick={rerun} type="button">重新辨識</button>
          </p>
        ) : null}
        {result && bmp ? (
          <React.Fragment>
            <div className="kit-meta">
              {`${result.size.join('×')} · 判定版面：`}
              <b>{SCREEN[result.screen]}</b>
              {` · ${result.icons.length} 個頭像 · 解碼 ${t.decodeMs} ms、定位 ${t.locateMs} ms、`}
              {`辨識 ${t.identifyMs} ms、數字 ${t.digitsMs} ms（合計 ${t.decodeMs + t.totalMs} ms）`}
            </div>
            {doubtful ? (
              <div className="kit-flip-hint">
                大多數頭像認不出來，這張可能不是工具認得的畫面。請按「框選」框住要辨識的頭像；
                如果人物圖上下顛倒（戰鬥中的「法則反轉」），記得在框選畫面勾選「法則反轉」。
                {' '}
                <button
                  className="pure-button button-warning button-small"
                  onClick={() => setEditing(true)}
                  type="button"
                >
                  框選
                </button>
              </div>
            ) : null}
            <p className="small">認錯的卡可在「卡片」的下拉選單改選其他候選卡。</p>
            {teams.map((tm) => (
              <React.Fragment key={tm.team}>
                <ResultTable
                  bmp={bmp}
                  cols={cols}
                  many={teams.length > 1}
                  onPick={pick}
                  picks={picks}
                  result={result}
                  team={tm}
                />
                <CardFinderLinks result={result} team={tm} />
              </React.Fragment>
            ))}
            <p>
              <button
                className="pure-button button-small"
                onClick={() => navigator.clipboard.writeText(json)}
                type="button"
              >
                複製 JSON
              </button>
            </p>
            <textarea readOnly className="kit-json" value={json} />
          </React.Fragment>
        ) : null}
      </div>
      {editing ? (
        <FrameEditor
          bmp={bmp}
          flip={run.flip}
          n={run.n}
          onCancel={() => setEditing(false)}
          propSwap={run.propSwap}
          regions={run.regions}
          result={result ?? NO_RESULT}
          start={battle ? battleStart(bmp.width, bmp.height) : null}
          onDone={(regions, flip, n, propSwap) => {
            setEditing(false);
            setRun({
              regions, flip, n, propSwap,
            });
          }}
        />
      ) : null}
    </div>
  );
}
