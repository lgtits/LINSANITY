# TODO

## 關閉 Supabase auth 的背景 token 刷新

**現象**：console 每 30 秒噴一次
`Uncaught (in promise) Error: Acquiring an exclusive Navigator LockManager lock "lock:sb-<ref>-auth-token" immediately failed`

**原因**：`createClient()` 一定會建 GoTrue client（每個請求要靠它決定 Authorization header），
而 `autoRefreshToken` 預設 true，會啟一個 30 秒的 `setInterval`（`GoTrueClient.js:4052`）。
tick 內用 `_acquireLock(0, ...)`（`GoTrueClient.js:4192`）搶跨分頁的鎖，搶不到就立刻 throw，
而且是先搶鎖才判斷有沒有 session，所以「沒登入」擋不住。開兩個分頁或 HMR 重載就會觸發。

**影響**：僅 console 噪音。資料查詢走 `_getAccessToken()` → `getSession()`，
用的是預設 5 秒 timeout 且逾時會搶鎖，不受影響。

**修法**：`src/lib/supabase.js`
```js
createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
```
本專案登入是 `LoginPage.vue:56` 的 localStorage 旗標，沒有用 Supabase Auth
（`src/` 內無任何 `supabase.auth` 呼叫），關掉無副作用。

**注意**：日後若改用 Supabase Auth，這個設定要拿掉，且屆時該錯誤會從噪音變成真 bug。

---

## 交易紀錄改為按需／依日期查詢（避免資料量大後進頁變慢）

**現象**：目前 `StudentsPage.vue`、`ParentsPage.vue`、`MealFeePage.vue`、`BroadcastPage.vue` 在頁面載入時都會呼叫 `mealService.getAllTransactions()` 抓回整張 `meal_transactions` 表（目前已超過 1,000 筆）。

**影響**：現階段僅需 2 次分頁請求尚不慢，但 1～2 年後累積到 5,000～10,000 筆以上時，每次切換頁面都會下載全部歷史交易，造成開啟變慢與多餘流量。

**修法**：
- `StudentsPage.vue` / `ParentsPage.vue`：移除進頁預載 `getAllTransactions()`，改在點開某位學生或家長的「消費記錄」彈窗時才呼叫 `mealService.getTransactions(parentId)`。
- `MealFeePage.vue` / `BroadcastPage.vue`：於 `mealService.js` 新增 `getTransactionsByDate(date)`，只查詢選定日期的交易（供當日儲值與異動篩選使用）。

---

## `getBalancesAsOfDate` 改由 PostgreSQL RPC 端加總

**現象**：`mealService.js` 的 `getBalancesAsOfDate(date)`（發送訊息頁使用）目前是分頁撈回截至 `date` 的所有 `meal_transactions` 到前端自行加總；不像 `parent_balances` View 是由資料庫端 `SUM`。

**影響**：資料量長期成長到數千～上萬筆後，進入發送訊息頁或切換日期時，仍需下載大量歷史明細才能算出各家長餘額。

**修法**：於 `supabase/schema.sql`（及 migration）新增 RPC：
```sql
create or replace function get_balances_as_of(p_date date)
returns table (parent_id text, balance numeric)
language sql stable as $$
  select parent_id, coalesce(sum(amount), 0)::numeric(10,2) as balance
  from meal_transactions
  where date <= p_date
  group by parent_id;
$$;
```
前端 `mealService.getBalancesAsOfDate(date)` 改呼叫 `supabase.rpc('get_balances_as_of', { p_date: date })`，只回傳每位家長一筆餘額。

---

## 點餐與扣款合併為資料庫 Transaction（避免中途斷線帳務不一致）

**現象**：`OrderingPage.vue` 的 `confirmOrder()` 目前由前端 `for` 迴圈逐筆依序呼叫 `orderService.saveOrder` 與 `mealService.deduct`。

**影響**：雖然已加上防連點鎖定，但若送出中途網路斷線或瀏覽器關閉，可能造成「訂單已寫入但未扣款」或「整批學生只點到一半」的不一致狀態。

**修法**：擴充 `save_order` 或新增 Postgres RPC（如 `confirm_order_batch(payload jsonb)`），在同一個資料庫 Transaction 內一次完成整批 `orders`、`order_items` 與 `meal_transactions` 扣款寫入，任一筆失敗即全部 rollback。

---

## 收緊 Supabase RLS 存取權限

**現象**：`supabase/schema.sql` 中所有資料表皆套用開發用 policy `demo_all`（`for all using (true) with check (true)`），前端 anon key 可直接對全表讀寫。

**影響**：目前僅供內部使用風險較低，但若網址與前端 bundle 對外暴露，任何人取得 anon key 即可直接讀寫資料庫（包含 `broadcast_logs`、帳務與個資）。

**修法**：
- 導入正式身份驗證（如 Supabase Auth）後，將各表 RLS 改為依登入角色限制。
- `broadcast_logs` 的寫入已由 `send-broadcast` Edge Function（service role）執行，可優先把前端 policy 收緊為僅允許 `select`。
