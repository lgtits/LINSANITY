-- ════════════════════════════════════════════════════════════════
--  餐費交易紀錄新增 notified_at 欄位（追蹤帳務通知狀態）
--  執行此檔會：
--    1. 在 meal_transactions 新增 notified_at timestamptz（NULL = 尚未通知）
--    2. 將既有歷史紀錄回填為已通知，避免上線後把過去舊帳全部視為未通知
--    3. 建立部分索引（where notified_at is null）加速未通知紀錄查詢
-- ════════════════════════════════════════════════════════════════

-- 1. 新增欄位
alter table meal_transactions
  add column if not exists notified_at timestamptz;

-- 2. 既有歷史資料回填為已通知
update meal_transactions
set notified_at = coalesce(datetime, created_at, now())
where notified_at is null;

-- 3. 針對未通知紀錄建立部分索引
create index if not exists meal_tx_unnotified_idx
  on meal_transactions (parent_id, date)
  where notified_at is null;
