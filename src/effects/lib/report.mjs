// Prefilled links to the error report form (analysis/14-report-form.md). Players only pick a
// problem type and optionally describe it; everything else goes into one debug field, key=value
// joined by "|".
// One URL, kept whole so it can be searched for.
// eslint-disable-next-line @stylistic/max-len
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSf5mEbvEaHzH_m3MywGXUQzKI3cQ9NMwET7f4AAbhhas8mUXA/viewform?usp=pp_url';
const ENTRY = { type: 'entry.791568', debug: 'entry.1462108350' };

// Option text must match the form exactly.
export const PROBLEM = {
  effect: '效果解析錯了（種類、對象、條件不對）',
  value: '數值錯了（原文數值正確，但工具顯示的不對）',
  missing: '漏了效果（敘述有寫，但沒解析出來）',
  shouldNotMatch: '不該出現在這個篩選結果',
  crystal: '結晶資訊錯了（不能裝、不該列、加成不對）',
};

// Where the report was opened decides the preselected type.
const TYPE_AT = {
  chip: PROBLEM.effect,
  slot: PROBLEM.missing,
  crystal: PROBLEM.crystal,
  row: PROBLEM.shouldNotMatch,
};
const QUERY_LIMIT = 600;

export function debugInfo(meta, {
  at, card, slot, hash, eff, kind, query,
}) {
  const q = query && query.length > QUERY_LIMIT ? `${query.slice(0, QUERY_LIMIT)}…` : query;
  const fields = {
    v: meta?.dataDate, sha: meta?.dataSha, b: meta?.builtAt, at, card, slot, hash, eff, k: kind, q,
  };
  return Object.entries(fields)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('|');
}

export function reportUrl(meta, context) {
  const type = encodeURIComponent(TYPE_AT[context.at]);
  const debug = encodeURIComponent(debugInfo(meta, context));
  return `${FORM}&${ENTRY.type}=${type}&${ENTRY.debug}=${debug}`;
}

export const REPORT_NOTE = '回報不會收到回覆；修正會在下次資料更新時反映。';
