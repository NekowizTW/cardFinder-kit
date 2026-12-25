# cardFinder-kit

[cardFinder](https://github.com/NekowizTW/cardFinder) 的增補工具。外觀沿用 cardFinder（Pure.css、側邊選單、「黑貓＿＿器」標題、hash router），方便兩邊連動。

目前的工具：

| 頁面 | 內容 |
|---|---|
| 隊伍辨識（`#/`） | 從遊戲截圖辨識隊伍成員，輸出 JSON 與 cardFinder 隊伍頁面連結 |

**只在本機使用。** 圖示資料庫衍生自黑貓 wikia（Fandom）的圖片，放在 repo 外，只由開發伺服器提供，不會打包進 `dist/`，也不會發佈。

## 執行

```sh
pnpm install
pnpm dev        # http://localhost:5173/
pnpm test       # node --test src/
```

需要的本機資料（資料夾由 `WEBDEMO_DATA_DIR` 指定）：

- `screenshot-team/`：`icons.bin`、`icons.json`、`digits.json`、`samples/`

資料庫改放遠端時（例如 Cloudflare dev），建置前設定 `VITE_KIT_DATA=<資料夾網址>/`。該位置要提供 `icons.json`、`icons.bin`、`digits.json`，並允許本頁來源的 CORS。範例截圖是使用者自己的截圖，一律只從本機讀，不放遠端。

## 結構

| 路徑 | 內容 |
|---|---|
| `src/App.jsx` | 路由；每個工具一條，`title` 用在標題與選單 |
| `src/components/Layout.jsx` | cardFinder 的側邊選單版面 |
| `src/screenshot/lib/` | 辨識核心（純 JS，瀏覽器與 Node 共用）：定位、辨識、數字、手動框、cardFinder 分享碼 |
| `src/screenshot/worker.js` | Web Worker：載入資料庫、解碼截圖、執行辨識 |
| `src/screenshot/teams.mjs` | 結果的檢視模型：候選卡、使用者選擇、輸出 JSON |
| `src/views/Screenshot/` | 隊伍辨識頁面（React） |

## 隊伍辨識

- 版面自動判斷：編組隊伍、通關隊伍一覽、通關隊伍詳情；持有卡列表要手動選。
- 戰鬥畫面（版面選單）：不自動找頭像，等使用者框選；固定張數預設 5，框選畫面從畫面中段的整列框開始（兩張戰鬥樣本的隊伍列約在高度 50–60%），只是起點，要自己拖到罩住頭像。
- 自動找不到或找錯時，點預覽圖開全螢幕框選：框外塗黑後再找頭像；可指定固定張數。
- 法則反轉：戰鬥中人物圖上下顛倒、外框不變。在全螢幕框選畫面勾選。翻轉時先在原圖定位，再把每個框內上下翻轉後辨識。
- 大多數頭像認不出來時，卡片不猜是哪種畫面，只提示「可能不是工具認得的畫面」，請使用者框選要看的頭像，並自行注意是否為法則反轉。戰鬥畫面目前沒有自動定位：現有定位會把敵方卡片與背景當成頭像；整列滑動搜尋（5 格等寬）在兩張樣本上也選錯高度、每張超過 30 秒，所以交給使用者框選。
- 辨識中會鎖住所有會影響辨識的操作，只剩「取消」（和移除）。覺得會讀錯就取消，再重新框選；取消排隊中的工作直接丟掉，執行中的工作會重啟 worker（下一個工作重新載入資料庫）。
- 每隊有「在 cardFinder 開啟」連結：
  - 信心高／中或手動選過的格子寫卡號，其餘寫 `T0`（cardFinder 的空格語法，空格留在原位，後面的卡不會往前補）。
  - 每格寫 `M200`（分享碼缺 M 時瑪娜為 0）。
  - 不確定的格子在本頁列出候選，每個候選是填好該格的完整連結。
  - 結晶與實際瑪娜目前不輸出。

辨識方法、實驗與準確度紀錄在 `../cardFinderV2/prototype/screenshot-team/README.md`（原型）與 `../cardFinderV2/analysis/24-in-game-card-display-spec.md`。
