# cardFinder-kit

[cardFinder](https://github.com/NekowizTW/cardFinder) 的增補工具。外觀沿用 cardFinder（Pure.css、側邊選單、「黑貓＿＿器」標題、hash router），方便兩邊連動。

目前的工具：

| 頁面 | 內容 |
|---|---|
| 隊伍辨識（`#/`） | 從遊戲截圖辨識隊伍成員，輸出 JSON 與 cardFinder 隊伍頁面連結 |
| 效果篩選（`#/effects`） | 依技能效果找卡（從 cardFinderV2 的 `web/` 搬來）；`?card=<卡號>` 顯示單張卡的技能 |

程式放在這個 repo；會隨 wiki 快照更新的資料（頭像資料庫、效果篩選資料）放在另一個 repo `../cardfinder-kit-data`，部署到 Cloudflare Workers，不進這個 repo，也不打包進 `dist/`（見「部署」）。範例截圖是使用者自己的截圖，只在本機開發時使用，不上傳。

## 執行

```sh
pnpm install
pnpm dev        # http://localhost:5173/
pnpm test       # node --test（只用合成資料，不需要其他資料夾）
pnpm lint       # ESLint：cardFinder 的設定，加上 kit 需要的幾條例外（見 eslint.config.mjs）
```

`pnpm install` 會把 git hook 指向 `.githooks/`：每次 commit 前對要 commit 的 JS 檔跑 ESLint，有錯誤就不會 commit（警告不擋）。

開發時，dev／preview 伺服器的 `/kit-data/` 提供 `../cardfinder-kit-data/dist/`，也就是資料 repo `pnpm build` 的產物，和 Cloudflare 上的內容相同（`KIT_DATA_DIR` 可以改路徑）。範例截圖不在裡面：要在 `.env.local`（git 忽略）設 `KIT_SAMPLES_DIR` 指向範例資料夾，才會出現範例按鈕。

- 重建頭像資料庫、數字範本，準確度評估，以及要讀本機資料和範例截圖的測試，都在另一個 repo `../cardfinder-kit-data`（見那邊的 README）。
- 效果篩選資料由 cardFinderV2 的 `node tools/build-effects-filter-data.mjs` 產生。

## 部署

1. **資料（每次快照更新後）：** 在 `../cardfinder-kit-data` 跑 `pnpm upload`，見那邊的 README。
   - 資料網址：`https://cardfinder-kit-data.s890081tonyhsu-game.workers.dev/`，底下是 `screenshot-team/`、`effects-filter/`。
   - 檔名每次相同，頁面抓資料時用 `cache: 'no-cache'` 向伺服器確認，資料沒變只回 304。
2. **網頁（程式改了才需要）：** 推到 `main` 後，GitHub Actions（`.github/workflows/pages.yml`）會建置並發佈到 `https://nekowiztw.github.io/cardFinder-kit/`；repo 的 Settings → Pages 要把 Source 設成 GitHub Actions。CI 先跑 `pnpm test` 再建置。本機建置一樣是 `pnpm build`。`.env.production` 把 `VITE_KIT_DATA` 設成上面的資料網址；`dist/` 約 360 KB，不含任何資料。
   - 資料站的 CORS 只允許 `https://nekowiztw.github.io`，所以在本機 `pnpm preview` 正式版時要用 `VITE_KIT_DATA= pnpm build`（清空），改讀本機的 `/kit-data/`；也可以在 `.env.production.local`（git 忽略）寫 `VITE_KIT_DATA=`。
3. 2026-12-26 用「資料和網頁在不同 port、只開 CORS」模擬過：效果篩選、頭像資料庫和截圖辨識都正常，範例按鈕在正式版自動隱藏（找不到範例清單）。

## 結構

| 路徑 | 內容 |
|---|---|
| `src/App.jsx` | 路由；每個工具一條，`title` 用在標題與選單 |
| `src/data.js` | 資料位置（`VITE_KIT_DATA` 或本機的 `/kit-data/`） |
| `src/components/Layout.jsx` | cardFinder 的側邊選單版面 |
| `src/screenshot/lib/` | 辨識核心（純 JS，瀏覽器與 Node 共用）：定位、辨識、數字、手動框、cardFinder 分享碼 |
| `src/screenshot/worker.js` | Web Worker：載入資料庫、解碼截圖、執行辨識 |
| `src/screenshot/teams.mjs` | 結果的檢視模型：候選卡、使用者選擇、輸出 JSON |
| `src/views/Screenshot/` | 隊伍辨識頁面（React） |
| `src/effects/lib/` | 效果篩選的邏輯（純 JS，從 cardFinderV2 `web/src/` 原樣搬來；對真實資料的測試在 `../cardfinder-kit-data`）：篩選、資料拆分格式、分段載入、回報表單連結 |
| `src/effects/format.js`、`useEffectsData.js` | 效果標籤文字、網址參數；依畫面需要載入資料 |
| `src/views/Effects/` | 效果篩選頁面（React） |

## 隊伍辨識

- 版面自動判斷：編組隊伍、通關隊伍一覽、通關隊伍詳情；持有卡列表要手動選。
- 戰鬥畫面（版面選單）：不自動找頭像，等使用者框選；固定張數預設 5，框選畫面從畫面中段的整列框開始（兩張戰鬥樣本的隊伍列約在高度 50–60%），只是起點，要自己拖到罩住頭像。框內一律等分切（不用定位器：戰鬥畫面上定位器會找出錯的格子，有時剛好 5 個）。框要不要含 HP 條目前看運氣：等分切會把頭像放在框的垂直中間，含 HP 條會往下偏半條，兩張樣本一張變好一張變差；之後的方向是找出 HP 條，用每條的左右端與上緣當每張卡的位置。
- 自動找不到或找錯時，點預覽圖開全螢幕框選：框外塗黑後再找頭像。固定張數和法則反轉都在框選畫面設定，卡片上只顯示目前的狀態。
- 法則反轉：戰鬥中人物圖上下顛倒、外框不變。在全螢幕框選畫面勾選。翻轉時先在原圖定位，再把每個框內上下翻轉後辨識。
- 屬性反轉（主副屬性對調）：戰鬥中每張卡的屬性球和框色會變，跟 wiki 頭像對不上。在全螢幕框選畫面勾選後，辨識只看頭像本身，不用屬性球和框色（跟格子變暗時一樣），備註會寫明。2026-12-26 的戰鬥截圖：勾選前中／中／中／低／低，勾選後中／高／中／中／低；剩下的差距來自戰鬥畫面頭像本身的相似度（較小、傳奇型態光效）。不勾選時其他畫面的評估結果完全不變。
- 大多數頭像認不出來時，卡片不猜是哪種畫面，只提示「可能不是工具認得的畫面」，請使用者框選要看的頭像，並自行注意是否為法則反轉。戰鬥畫面目前沒有自動定位：現有定位會把敵方卡片與背景當成頭像；整列滑動搜尋（5 格等寬）在兩張樣本上也選錯高度、每張超過 30 秒，所以交給使用者框選。
- 辨識中會鎖住所有會影響辨識的操作，只剩「取消」（和移除）。覺得會讀錯就取消，再重新框選；取消排隊中的工作直接丟掉，執行中的工作會重啟 worker（下一個工作重新載入資料庫）。
- 每隊有「在 cardFinder 開啟」連結：
  - 信心高／中或手動選過的格子寫卡號，其餘寫 `T0`（cardFinder 的空格語法，空格留在原位，後面的卡不會往前補）。
  - 每格寫 `M200`（分享碼缺 M 時瑪娜為 0）。
  - 一列 6 張（關卡畫面：5 名隊員＋幫手）時，第 6 張當作援助者，寫成 `H<卡號>M200` 接在 T 段後面；不確定就整段不寫（cardFinder 的 `H0` 會變成「?」卡，不是空的援助格），候選列在本頁。
  - 驗算數值時注意：cardFinder 預設檢視對應隊伍編輯畫面（不含援助者）；關卡畫面的數值是否含援助者潛能還沒用遊戲截圖驗證過。
  - 不確定的格子在本頁列出候選，每個候選是填好該格的完整連結。
  - 結晶與實際瑪娜目前不輸出。

辨識方法、實驗與準確度紀錄在 `../cardFinderV2/prototype/screenshot-team/README.md`（原型）與 `../cardFinderV2/analysis/24-in-game-card-display-spec.md`。

## 效果篩選

從 cardFinderV2 的效果篩選頁（`web/`）搬來，篩選邏輯沒改；用法和已知限制見 `../cardFinderV2/web/README.md`。和原頁不同的地方：

- 篩選條件放在右側欄（寬螢幕固定在結果右邊）；寬度不到 1024px 時收起，從右下角的浮動按鈕（speed dial）打開。浮動按鈕另有「清除篩選」「回到頂端」。
- 網址是 kit 的格式：`#/effects?slot=ss&kinds=回復`，卡片頁 `#/effects?card=<卡號>`。cardFinder 目前連到 skill-parser-dev 的 `?card=<卡號>`，改連 kit 要另外改 cardFinder。
- 卡片頁每段技能的「用這段的效果篩選」帶入這段的效果、條件、要拆的狀態、性質（無視技能反彈等）和卡片主屬性：結果從這張卡和相似的卡開始，取消勾選來放寬。同一段同時有無條件和帶條件的效果時，另有「不含條件」，只帶不需條件就會發動的效果。
- 狀態只放在網址參數，結果用 `useMemo` 從資料和條件算出來，不用 Redux／Zustand。資料（全部載入約 47 MB）留在 `useEffectsData.js` 的模組裡，不放進 React state。
- 切換技能種類時，等該段資料載入後才拿掉新技能用不到的條件（效果、性質、解除狀態、代價；EXAS 取消「只看有結晶可強化的技能」）。載入期間顯示上一次的結果（變淡）。
- 抽查工具（時代選單、每列的 hash）不搬進 kit，留在 cardFinderV2 的 `web/` 開發頁；網址帶 `era` 也不會套用。

## 隱私與網路請求

### 隊伍辨識

截圖只在瀏覽器裡處理（Web Worker），不會送出去。頁面會發出的請求只有兩種：

| 請求 | 對象 | 帶出去的資訊 |
|---|---|---|
| 頭像資料庫（icons.json、icons.bin、digits.json） | 資料位置（`VITE_KIT_DATA`，開發時是本機的 `/kit-data/`） | 只有「有人載入頁面」。整頁只下載一次，取消辨識重啟 worker 時直接把同一份資料交給新的 worker，所以載入後可以離線使用 |
| wiki 頭像（結果表右邊那張） | Fandom 的圖片 CDN | 辨識出的卡號（圖片檔名）；不帶頁面網址（no-referrer），不帶截圖 |

### 效果篩選

只下載自己的資料檔（資料位置的 `effects-filter/`，每個檔案整頁只下載一次），不帶使用者輸入。點「⚑」或「回報」時才在新分頁開 Google 表單，網址帶著資料版本、卡號、技能段、效果編號與目前的篩選條件（預先填好，送不送由使用者決定）。

樣式（Pure.css）跟著程式一起打包，不從 CDN 載入。

## 已知限制

辨識靠的是頭像的人物圖；屬性球和外框顏色只用來在「同一張圖、不同屬性」的卡之間做選擇，以及在屬性對不上時降低信心。戰鬥中改變屬性外觀的狀態會影響這一步：

| 狀態 | 畫面 | 目前的處理 |
|---|---|---|
| 無屬性 | 外框與屬性球變灰，人物圖不變 | 外框灰（四邊飽和度中位數 < 0.1）時不用屬性判斷，只看人物圖。同圖不同屬性的卡分不出來。實測一張：5 張從全部「低」變成 4 高 1 中 |
| 屬性反轉 | 外框與屬性球換成別的屬性的顏色 | 沒有偵測。屬性對不上會把信心降成「低」，卡本身可能是對的，請對照截圖 |
| 鐵壁化 | 卡片外觀被蓋住 | 沒有處理，辨識不出來 |

戰鬥畫面也沒有自動定位（見上方「戰鬥畫面」），要自己框選。
