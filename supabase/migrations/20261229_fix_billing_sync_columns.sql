-- ════════════════════════════════════════════════════════════════
--  簽到系統與寒暑假學費計費同步欄位 Migration
--  執行此檔會：
--    1. checkin_records 新增 planned_class_type、planned_with_meal、class_synced
--       （讓月中在「實際簽到」改班別／用餐時，不會覆寫「預先計算」的預收金額，
--        確保退補差額正確計算；既有紀錄自動回填目前班別與用餐）
--    2. attendance_logs 新增 extra_activities_synced
--       （區分「尚未編輯實際活動 → 跟隨預先報名」與「已手動取消全部活動」，
--        避免一建立簽到紀錄就把學生報名的附加活動清空導致誤退費）
--    3. order_items 加上 qty >= 1 與 price >= 0 檢查條件，並修正 save_order
--       單價先轉為 numeric(10,2) 再計算 total，確保訂單總額與明細一致
-- ════════════════════════════════════════════════════════════════

-- 1. checkin_records：分離預先計算與實際簽到的班別／用餐設定
alter table checkin_records
  add column if not exists planned_class_type text not null default '',
  add column if not exists planned_with_meal  boolean not null default false,
  add column if not exists class_synced       boolean not null default false;

-- 既有紀錄回填預先班別／用餐（僅補尚未填入者）
update checkin_records
set
  planned_class_type = class_type,
  planned_with_meal  = with_meal
where planned_class_type = '' and class_type <> '';

update checkin_records
set planned_with_meal = with_meal
where planned_with_meal = false and with_meal = true and class_synced = false;

-- 2. attendance_logs：補上實際附加活動是否已獨立編輯旗標
alter table attendance_logs
  add column if not exists extra_activities_synced boolean not null default false;

-- 既有紀錄若已寫入非空 extra_activities，視為已同步過
update attendance_logs
set extra_activities_synced = true
where extra_activities is not null and extra_activities <> '[]'::jsonb;

-- 3. save_order RPC：單價對齊 numeric(10,2) 且強制 qty >= 1
create or replace function save_order(payload jsonb)
returns text
language plpgsql
as $$
declare
  new_id         text := coalesce(payload->>'id', gen_random_uuid()::text);
  item           jsonb;
  v_price        numeric(10,2);
  v_qty          int;
  computed_total numeric(10,2) := 0;
begin
  insert into orders (id, batch_id, date, datetime, restaurant_id, restaurant_name,
                      student_id, student_name, grade, parent_id,
                      staff_id, staff_name, total)
  values (
    new_id,
    payload->>'batchId',
    (payload->>'date')::date,
    nullif(payload->>'datetime','')::timestamptz,
    payload->>'restaurantId',
    payload->>'restaurantName',
    nullif(payload->>'studentId',''),
    nullif(payload->>'studentName',''),
    nullif(payload->>'grade','')::int,
    nullif(payload->>'parentId',''),
    nullif(payload->>'staffId',''),
    nullif(payload->>'staffName',''),
    0
  );

  for item in select * from jsonb_array_elements(payload->'items')
  loop
    v_price := greatest(0, (item->>'price')::numeric(10,2));
    v_qty   := greatest(1, coalesce((item->>'qty')::int, 1));
    insert into order_items (id, order_id, menu_item_id, menu_item_name, price, qty)
    values (
      coalesce(item->>'itemId', gen_random_uuid()::text),
      new_id,
      item->>'menuItemId',
      item->>'menuItemName',
      v_price,
      v_qty
    );
    computed_total := computed_total + v_price * v_qty;
  end loop;

  update orders set total = computed_total where id = new_id;
  return new_id;
end;
$$;
