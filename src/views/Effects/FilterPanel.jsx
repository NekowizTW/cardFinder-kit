import React from 'react';

import { kindLabel, unitLabel } from '../../effects/format';
import {
  CONDITION_LABELS,
  conditionTypesByGroup,
  COST_CATEGORIES,
  costKinds,
  dispelStates,
  GROUP_LABELS,
  kindsByCategory,
  PROPERTIES,
} from '../../effects/lib/filter.mjs';

const SLOTS = [
  ['as', 'AS'], ['as2', 'AS2（L 化後）'], ['ss', 'SS'], ['ss2', 'SS2（L 化後）'], ['exas', 'EXAS'],
];
const ELEMENTS = ['火', '水', '雷', '光', '闇'];
const CRYSTAL_HINT = [
  '結晶寫著「特殊技能「X」」或「答題技能「X」」、而 X 是這個技能的 wiki 類型時列出。',
  '結晶只對裝備它的卡有效，只有 L（含 LtoL）卡有結晶空位；SS 最終進化的卡也列出，但標「未確認」。',
  '★ 是這張卡的主屬性有額外加成的結晶。',
].join('');
const SCOPES = [['single', '單體'], ['all', '全體'], ['adjacent', '鄰近'], ['self', '自身']];
// 問題類型 groups what GameWith calls パネルSS: changing question types, linking them, and giving them an
// on-answer effect. The last is a property of the effect it grants, so its chip filters by that
// property.
const QUESTION_CATEGORY = '問題類型';
export const ON_ANSWER = '特殊問題類型';

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Chip({
  checked, onChange, children, count, zero = false, title,
}) {
  return (
    <label
      className={`kit-fx-chip${checked ? ' on' : ''}${zero && !checked ? ' zero' : ''}`}
      title={title}
    >
      <input checked={checked} onChange={onChange} type="checkbox" />
      {children}
      {count !== undefined && <span className="n">{count}</span>}
    </label>
  );
}

// A number box that keeps what is being typed ("1.", "") and reports a number or null.
function NumberField({
  value, onChange, placeholder, step,
}) {
  const [text, setText] = React.useState(value ?? '');
  // A new value from outside (reset, a link) replaces the text unless the text already means that
  // value.
  const [seen, setSeen] = React.useState(value);
  if (value !== seen) {
    setSeen(value);
    if (Number(text) !== value && !(text === '' && value === null)) setText(value ?? '');
  }
  return (
    <input
      min="0"
      placeholder={placeholder}
      step={step}
      type="number"
      value={text}
      onChange={(ev) => {
        setText(ev.target.value);
        const v = ev.target.value;
        onChange(v === '' || Number.isNaN(Number(v)) ? null : Number(v));
      }}
    />
  );
}

function Hint({ children }) {
  return <p className="kit-fx-hint">{children}</p>;
}

// The filter form. params is the current filter; set(patch) changes it. used is what the chosen
// slot actually uses, so only options that can match are offered. result (may be null while a part
// loads) gives the counts.
export default function FilterPanel({
  data, used, params: p, result, set, reset, onClose,
}) {
  const { vocab } = data;
  const categories = React.useMemo(
    () => [...kindsByCategory(data)].filter(([cat]) => cat !== '代價'),
    [data],
  );
  const condGroups = React.useMemo(() => [...conditionTypesByGroup(data)], [data]);
  const allConds = React.useMemo(() => condGroups.flatMap(([, types]) => types), [condGroups]);
  const costs = costKinds(data).filter((k) => used.kinds.has(k));
  const props = PROPERTIES.filter((prop) => prop !== ON_ANSWER && used.props.has(prop));
  const states = dispelStates(data).filter((st) => used.states.has(st));
  const needs = allConds.filter((t) => used.conditions.has(t));
  const showCosts = [...used.kinds].some((k) => COST_CATEGORIES.includes(vocab.kinds[k]));
  const exas = p.slot === 'exas';
  const blocked = new Set(p.blockedConditions);
  const showValue = p.kinds.length === 1 && result?.unit;

  return (
    <form className="pure-form kit-fx-form" onSubmit={(ev) => ev.preventDefault()}>
      <div className="kit-fx-row">
        <label>
          技能
          {' '}
          <select onChange={(ev) => set({ slot: ev.target.value })} value={p.slot}>
            {SLOTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button
          className="pure-button button-xsmall kit-fx-push"
          onClick={reset}
          type="button"
        >
          清除篩選
        </button>
        {onClose ? (
          <button
            className="pure-button button-xsmall kit-fx-panel-close"
            onClick={onClose}
            type="button"
          >
            收起
          </button>
        ) : null}
      </div>
      <div className="kit-fx-row">
        <span>卡片屬性</span>
        <span className="kit-fx-chips">
          {ELEMENTS.map((el) => (
            <Chip
              key={el}
              checked={p.cardElements.includes(el)}
              onChange={() => set({ cardElements: toggle(p.cardElements, el) })}
            >
              {el}
            </Chip>
          ))}
        </span>
        <label title="勾選後，副屬性符合也算">
          <input
            checked={p.withSub}
            onChange={(ev) => set({ withSub: ev.target.checked })}
            type="checkbox"
          />
          {' 含副屬性'}
        </label>
      </div>
      <input
        className="pure-input-1"
        onChange={(ev) => set({ text: ev.target.value })}
        placeholder="卡名、技能敘述或技能種類（例如：融合、爆裂連鎖；也會搜尋尚未解析的卡片）"
        type="search"
        value={p.text}
      />

      <h2>效果</h2>
      <Hint>勾選多個效果時，技能必須全部具備。數字是加選後會得到的張數。</Hint>
      {categories.map(([cat, kinds]) => {
        const shown = kinds.filter((k) => used.kinds.has(k));
        if (!shown.length) return null;
        return (
          <div key={cat}>
            <h3>{cat}</h3>
            <div className="kit-fx-chips">
              {shown.map((k) => {
                const n = result?.kindCounts.get(k) ?? 0;
                return (
                  <Chip
                    key={k}
                    checked={p.kinds.includes(k)}
                    count={result ? n : undefined}
                    onChange={() => set({ kinds: toggle(p.kinds, k) })}
                    zero={Boolean(result) && n === 0}
                  >
                    {kindLabel(k)}
                  </Chip>
                );
              })}
              {cat === QUESTION_CATEGORY && used.props.has(ON_ANSWER) && (
                <Chip
                  checked={p.props.includes(ON_ANSWER)}
                  onChange={() => set({ props: toggle(p.props, ON_ANSWER) })}
                  title="盤面技能：效果套在題目上，答對那題才有（和連結問題一起用可拿到多題）"
                >
                  套上答題效果
                </Chip>
              )}
            </div>
          </div>
        );
      })}

      {showCosts ? (
        <React.Fragment>
          <h2>排除代價</h2>
          <Hint>勾選的代價，技能只要有就排除（包括連鎖夠了才自動消耗的）。</Hint>
          <div className="kit-fx-chips">
            {costs.map((k) => (
              <Chip
                key={k}
                checked={p.blockedCosts.includes(k)}
                onChange={() => set({ blockedCosts: toggle(p.blockedCosts, k) })}
              >
                {k}
              </Chip>
            ))}
          </div>
        </React.Fragment>
      ) : null}

      <h2>效果細節</h2>
      <Hint>套用在符合的效果上。</Hint>
      <div className="kit-fx-row">
        <label>
          效果對象屬性
          {' '}
          <select onChange={(ev) => set({ element: ev.target.value })} value={p.element}>
            <option value="">不限</option>
            {ELEMENTS.map((el) => <option key={el}>{el}</option>)}
          </select>
        </label>
        <label>
          範圍
          {' '}
          <select onChange={(ev) => set({ scope: ev.target.value })} value={p.scope}>
            <option value="">不限</option>
            {SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="kit-fx-row">
        {[['breedBuff', '種族加成'], ['breedSpecial', '種族特效']].map(([key, label]) => (
          <label key={key}>
            {label}
            {' '}
            <select onChange={(ev) => set({ [key]: ev.target.value })} value={p[key]}>
              <option value="">不限</option>
              {vocab.breeds.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
        ))}
      </div>
      <Hint>種族選項只篩出有寫到該種族的效果。種族加成：對該種族隊友生效，或依隊伍中該種族人數增加。種族特效：對該種族敵人的特效，含「其他種族以外」。</Hint>
      {!exas && (
        <React.Fragment>
          <div className="kit-fx-row">
            <label>
              <input
                checked={p.boostable}
                onChange={(ev) => set({ boostable: ev.target.checked })}
                type="checkbox"
              />
              {' 只看有結晶可強化的技能'}
            </label>
          </div>
          <Hint>{CRYSTAL_HINT}</Hint>
        </React.Fragment>
      )}
      {props.length > 0 && (
        <React.Fragment>
          <h3>必須具備的性質</h3>
          <div className="kit-fx-chips">
            {props.map((prop) => (
              <Chip
                key={prop}
                checked={p.props.includes(prop)}
                onChange={() => set({ props: toggle(p.props, prop) })}
              >
                {prop}
              </Chip>
            ))}
          </div>
          <Hint>性質要出現在選取的效果上；沒選效果時，任一效果有即可。</Hint>
        </React.Fragment>
      )}
      {needs.length > 0 && (
        <React.Fragment>
          <h3>必須具備的條件</h3>
          <div className="kit-fx-chips">
            {needs.map((t) => (
              <Chip
                key={t}
                checked={p.needConditions.includes(t)}
                onChange={() => set(p.needConditions.includes(t)
                  ? { needConditions: p.needConditions.filter((x) => x !== t) }
                  : {
                    needConditions: [...p.needConditions, t],
                    blockedConditions: p.blockedConditions.filter((x) => x !== t),
                  })}
              >
                {CONDITION_LABELS[t] ?? t}
              </Chip>
            ))}
          </div>
          <Hint>條件要出現在選取的效果上；沒選效果時，任一效果有即可。勾選的條件在下方「條件」會保持允許。</Hint>
        </React.Fragment>
      )}
      {states.length > 0 && (
        <React.Fragment>
          <h3>必須解除的敵方狀態</h3>
          <div className="kit-fx-chips">
            {states.map((st) => (
              <Chip
                key={st}
                checked={p.states.includes(st)}
                onChange={() => set({ states: toggle(p.states, st) })}
              >
                {st}
              </Chip>
            ))}
          </div>
          <Hint>選了多個狀態時，技能要能全部解除。</Hint>
        </React.Fragment>
      )}
      {showValue ? (
        <div className="kit-fx-row">
          <label>
            單位
            {' '}
            <select onChange={(ev) => set({ unit: ev.target.value })} value={result.unit}>
              {[...result.unitCounts].sort((a, b) => b[1] - a[1]).map(([u, n]) => (
                <option
                  key={u}
                  value={u}
                >
                  {`${unitLabel(p.kinds, u)}（${n} 張）`}
                </option>
              ))}
            </select>
          </label>
          <label>
            數值至少
            {' '}
            <NumberField onChange={(minValue) => set({ minValue })} step="any" value={p.minValue} />
          </label>
        </div>
      ) : null}
      {result?.valueStats ? (
        <Hint>
          {`目前結果的${unitLabel(p.kinds, result.valueStats.unit)}數值：`}
          {`最小 ${result.valueStats.min}、中位 ${result.valueStats.median}、最大 ${result.valueStats.max}`}
          {`（${result.valueStats.n} 張）`}
        </Hint>
      ) : null}

      <h2>條件</h2>
      <Hint>取消勾選的條件會被排除。右側數字是目前結果中用到該條件的張數。</Hint>
      <div className="kit-fx-row">
        <button
          className="pure-button button-xsmall"
          onClick={() => set({ blockedConditions: [] })}
          type="button"
        >
          全部允許
        </button>
        <button
          className="pure-button button-xsmall"
          onClick={() => set({ blockedConditions: allConds, needConditions: [] })}
          type="button"
        >
          只要不需條件的
        </button>
      </div>
      <div className="kit-fx-row">
        <label>
          連鎖最多
          {' '}
          <NumberField
            onChange={(chainMax) => set({ chainMax })}
            placeholder="不限"
            value={p.chainMax}
          />
        </label>
      </div>
      <div className="kit-fx-row">
        <label>
          潛在結晶
          {' '}
          <select onChange={(ev) => set({ crystalTrend: ev.target.value })} value={p.crystalTrend}>
            <option value="">不限</option>
            <option value="fewer">結晶越少越強</option>
            <option value="more">結晶越多越強</option>
          </select>
        </label>
      </div>
      <Hint>「結晶越少越強」可以搭配效果「無效化結晶」或「解放結晶」：被無效化或解放的結晶不算裝備中。</Hint>
      {condGroups.map(([group, types]) => (
        <div key={group}>
          <h3>{GROUP_LABELS[group] ?? group}</h3>
          {types.map((t) => {
            const n = result?.conditionCounts.get(t);
            return (
              <label key={t} className="kit-fx-cond">
                <span>
                  <input
                    checked={!blocked.has(t)}
                    type="checkbox"
                    onChange={() => set(blocked.has(t)
                      ? { blockedConditions: p.blockedConditions.filter((x) => x !== t) }
                      : {
                        blockedConditions: [...p.blockedConditions, t],
                        needConditions: p.needConditions.filter((x) => x !== t),
                      })}
                  />
                  {` ${CONDITION_LABELS[t] ?? t}`}
                </span>
                <span className="n">{n ? `${n} 張` : ''}</span>
              </label>
            );
          })}
        </div>
      ))}
    </form>
  );
}
