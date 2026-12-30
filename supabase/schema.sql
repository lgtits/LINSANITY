-- ════════════════════════════════════════════════════════════════
--  Linsanity 補習班系統 — Supabase Schema
--  在 Supabase SQL Editor 直接貼上執行（先 schema.sql 再 seed.sql）
--
--  設計原則：
--   - 主鍵沿用 mock 的文字 id（如 's1'、'p1'），方便直接帶入既有假資料。
--     正式上線若要改用 uuid，把各 PK 改成 uuid default gen_random_uuid() 即可。
--   - 金額一律用 numeric（菜單有 6.5 這種小數）。
--   - 餐費採「分類帳」設計：餘額 = SUM(meal_transactions.amount)，不存欄位。
--   - 學費的「月份×學生」資料用複合主鍵 (month_key, student_id)。
-- ════════════════════════════════════════════════════════════════

-- 乾淨重建（依賴順序反向 drop）
drop view  if exists parent_balances cascade;
drop table if exists order_items          cascade;
drop table if exists orders               cascade;
drop table if exists meal_transactions    cascade;
drop table if exists attendance_logs      cascade;
drop table if exists checkin_records      cascade;
drop table if exists checkin_months       cascade;
drop table if exists tuition_attendance   cascade;
drop table if exists tuition_enrollments  cascade;
drop table if exists tuition_rates        cascade;
drop table if exists menu_items           cascade;
drop table if exists restaurants          cascade;
drop table if exists broadcast_logs       cascade;
drop table if exists broadcast_templates  cascade;
drop table if exists promotion_logs       cascade;
drop table if exists staff                cascade;
drop table if exists students             cascade;
drop table if exists parents              cascade;

-- ─────────────────────── 家長 ───────────────────────
-- phone 是「自動配對家長」的鍵：新增學生時用電話找既有家長
create table parents (
  id           text primary key default gen_random_uuid()::text,
  name         text not null,
  phone        text,
  line_user_id text default '',          -- LINE 推播 ID（家長一個帳號，孩子共用）
  secondary_name         text default '', -- 次要家長姓名（僅供辨識/發送紀錄顯示）
  secondary_line_user_id text default '', -- 次要家長 LINE ID：發訊息時多送一份，不影響餘額
  archived     boolean not null default false,
  deleted      boolean not null default false,
  created_at   timestamptz default now()
);
create index parents_archived_idx on parents (archived, deleted);
-- 電話唯一，但允許多筆未填（NULL／空字串不納入限制）
create unique index parents_phone_key on parents (phone) where phone is not null and phone <> '';

-- ─────────────────────── 學生 ───────────────────────
-- 家長姓名/電話不存在 students，一律從 parents 帶出（join）。單一真相在 parents，
-- 改家長一處即全家反映，不會分裂或不同步。
create table students (
  id            text primary key default gen_random_uuid()::text,
  name          text not null,
  grade         int  not null,
  school        text default '',
  parent_id     text references parents(id) on delete set null,
  schedule_days int[] not null default '{}',     -- 上課星期，對應 JS getDay()：0=日 1=一 … 6=六
  notes         text default '',
  archived      boolean not null default false,
  deleted       boolean not null default false,
  created_at    timestamptz default now()
);
create index students_parent_idx on students (parent_id);
create index students_active_idx on students (archived, deleted);

-- ─────────────────────── 老師 / 員工 ───────────────────────
create table staff (
  id         text primary key default gen_random_uuid()::text,
  name       text not null,
  phone      text default '',
  notes      text default '',
  created_at timestamptz default now()
);

-- ─────────────────────── 餐廳 / 菜單 ───────────────────────
-- 餐廳與餐點被訂單引用，一律軟刪除（deleted 旗標），與 parents/students 同慣例。
-- 真刪除只發生在「永久刪除」，此時訂單靠快照欄位保留歷史（FK 為 set null）。
create table restaurants (
  id           text primary key default gen_random_uuid()::text,
  name         text not null,
  phone        text,
  address      text,
  line_user_id text default '',
  active       boolean not null default true,
  deleted      boolean not null default false,
  created_at   timestamptz default now()
);
create index restaurants_active_idx on restaurants (active, deleted);

create table menu_items (
  id            text primary key default gen_random_uuid()::text,
  restaurant_id text not null references restaurants(id) on delete cascade,
  name          text not null,
  price         numeric(10,2) not null,
  category      text,
  available     boolean not null default true,
  default_qty   int not null default 1,
  deleted       boolean not null default false,
  created_at    timestamptz default now()
);
create index menu_items_restaurant_idx on menu_items (restaurant_id);
create index menu_items_deleted_idx    on menu_items (deleted);

-- ─────────────────────── 訂單 ───────────────────────
-- 注意：前端 demo 把「今日訂單」放在獨立的 todayOrders；在 Supabase 不需要，
-- 今日訂單 = orders where date = current_date。restaurant_name / student_name /
-- price 等為下單當下的快照（歷史正確性），不隨主檔變動。
create table orders (
  id              text primary key default gen_random_uuid()::text,
  batch_id        text,
  date            date not null,
  datetime        timestamptz,
  restaurant_id   text references restaurants(id) on delete set null,
  restaurant_name text,
  student_id      text references students(id) on delete set null,
  student_name    text,
  grade           int,
  parent_id       text references parents(id)  on delete set null,
  staff_id        text references staff(id)    on delete set null,
  staff_name      text,
  total           numeric(10,2) not null default 0,
  created_at      timestamptz default now()
);
create index orders_date_idx    on orders (date);
create index orders_student_idx on orders (student_id);
create index orders_parent_idx  on orders (parent_id);
create index orders_staff_idx   on orders (staff_id);

create table order_items (
  id             text primary key default gen_random_uuid()::text,
  order_id       text not null references orders(id) on delete cascade,
  menu_item_id   text references menu_items(id) on delete set null,
  menu_item_name text not null,
  price          numeric(10,2) not null,
  qty            int not null default 1
);
create index order_items_order_idx on order_items (order_id);

-- ─────────────────────── 餐費分類帳 ───────────────────────
-- topup：amount 正、student_id 為 null（儲值給家長）
-- deduct：amount 負、student_id 標記是哪個孩子吃的
-- refund：amount 負、student_id 為 null（退費給家長，現金退回）
create table meal_transactions (
  id          text primary key default gen_random_uuid()::text,
  parent_id   text not null references parents(id),                       -- NOT NULL：刪家長前需先刪交易（應用層處理）
  student_id  text references students(id) on delete set null,
  type        text not null check (type in ('topup','deduct','refund')),
  amount      numeric(10,2) not null,
  note        text,
  date        date not null,
  datetime    timestamptz,
  notified_at timestamptz,                                                -- 帳務通知實際送出時間（NULL = 尚未通知）
  created_at  timestamptz default now()
);
create index meal_tx_parent_idx     on meal_transactions (parent_id);
create index meal_tx_student_idx    on meal_transactions (student_id);
create index meal_tx_unnotified_idx on meal_transactions (parent_id, date) where notified_at is null;

-- 家長餘額（衍生視圖，前端 getAllBalances 可改查這裡）
create view parent_balances as
  select parent_id, coalesce(sum(amount), 0)::numeric(10,2) as balance
  from meal_transactions
  group by parent_id;

-- ─────────────────────── 寒暑假學費 ───────────────────────
create table tuition_rates (
  month_key        text primary key,            -- 'YYYY-MM'
  absent_threshold int not null default 7,      -- 請假超過此天數改按日計費
  full_flat        numeric(10,2),
  full_flat_meal   numeric(10,2),
  full_daily       numeric(10,2),
  full_meal_daily  numeric(10,2),
  half_flat        numeric(10,2),
  half_flat_meal   numeric(10,2),
  half_daily       numeric(10,2),
  half_meal_daily  numeric(10,2),
  mixed_full_daily numeric(10,2) default 0,     -- 混合班全天日費
  mixed_half_daily numeric(10,2) default 0,     -- 混合班半天日費
  extra_activities jsonb not null default '[]', -- [{ "id", "name", "amount" }]
  created_at       timestamptz default now()
);

create table tuition_enrollments (
  month_key        text not null,
  student_id       text not null references students(id) on delete cascade,
  class_type       text not null check (class_type in ('full','half','none','mixed')),
  with_meal        boolean not null default false,
  extra_activities jsonb not null default '[]', -- 報名的附加活動 ID 陣列 ["ea1","ea2"]
  primary key (month_key, student_id)
);

-- 預計上課安排（月初預收用）。calendar 為 null 時前端會用 total/absent 還原。
create table tuition_attendance (
  month_key   text not null,
  student_id  text not null references students(id) on delete cascade,
  total_days  int not null default 0,
  absent_days int not null default 0,
  calendar    jsonb,                            -- 一般班: { "<day>": "present|absent|none" }；混合班: "full|half|leave|none"
  primary key (month_key, student_id)
);

-- 實際簽到記錄（月底結算用）。
create table attendance_logs (
  month_key               text not null,
  student_id              text not null references students(id) on delete cascade,
  total_days              int not null default 0,
  absent_days             int not null default 0,
  calendar                jsonb,
  extra_activities        jsonb not null default '[]', -- 實際參加的附加活動 ID 陣列
  extra_activities_synced boolean not null default false, -- false 表示先跟隨預先報名
  primary key (month_key, student_id)
);

-- ─────────────────────── 獨立簽到系統 ───────────────────────
create table checkin_months (
  month_key         text primary key,              -- 'YYYY-MM'
  enable_class      boolean not null default false,-- 是否啟用班別欄位與管理
  enable_meal       boolean not null default false,-- 是否啟用用餐欄位與管理
  enable_billing    boolean not null default false,-- 是否啟用費用計算（預收／退補）
  absent_threshold  int not null default 7,        -- 請假超過此天數改按日計費（threshold 模式）
  holiday_days      int[] not null default '{}',   -- 平日手動設為休假的日期
  workday_days      int[] not null default '{}',   -- 週末手動開放簽到的日期
  class_types       jsonb not null default '[]',   -- [{ id, name, color, billingMode, flat, flatMeal, daily, dailyMeal, fullDaily, halfDaily }]
  meal_fee          jsonb not null default '{}',   -- { amount: 0, billingType: "monthly"|"daily" }
  extra_services    jsonb not null default '[]',   -- [{ id, name, amount, multiPerson }]
  updated_at        timestamptz default now()
);

create table checkin_records (
  month_key              text not null,
  student_id             text not null references students(id) on delete cascade,
  planned_class_type     text not null default '',      -- 預先計算班別
  planned_with_meal      boolean not null default false,-- 預先計算是否含用餐
  class_synced           boolean not null default false,-- false 表示實際班別／用餐跟隨預先計算
  class_type             text not null default '',      -- 對應 checkin_months.class_types[].id（實際）
  with_meal              boolean not null default false,-- 實際是否含用餐
  planned_extra_services jsonb not null default '[]',   -- 預先報名的附加活動 [{ id, qty }]
  planned_records        jsonb not null default '{}',   -- 預先計算排程
  extra_services         jsonb not null default '[]',   -- 實際參加的附加活動 [{ id, qty }]
  extra_services_synced  boolean not null default false,-- false 表示先跟隨預先報名
  records                jsonb not null default '{}',   -- 實際簽到
  updated_at             timestamptz default now(),
  primary key (month_key, student_id)
);
create index checkin_records_month_idx on checkin_records (month_key);

-- ─────────────────────── 訊息系統 ───────────────────────
create table broadcast_templates (
  id         text primary key default gen_random_uuid()::text,
  name       text not null,
  content    text not null,
  created_at timestamptz default now()
);

create table broadcast_logs (
  id              text primary key default gen_random_uuid()::text,
  type            text not null,                -- 'expense' | 'general'
  sent_at         timestamptz not null default now(),
  recipient_count int not null default 0,
  success_count   int not null default 0,
  fail_count      int not null default 0,
  -- [{ parentId, parentName, lineUserId, message, status: success|failed|simulated, error? }]
  records         jsonb not null default '[]',
  created_at      timestamptz default now()
);

-- ─────────────────────── LINE 聯絡人 ───────────────────────
-- webhook 收到「加好友／傳訊」時記下對方 userId + 暱稱；後台再綁定到家長。
-- 綁定 = 設 linked_parent_id 並把該 userId 寫進 parents.line_user_id（發送用）。
create table line_contacts (
  user_id              text primary key,          -- LINE userId（U + 32 hex）
  display_name         text default '',
  picture_url          text default '',
  last_message         text,
  linked_parent_id     text references parents(id) on delete set null,
  linked_restaurant_id text references restaurants(id) on delete set null,
  is_following         boolean not null default true, -- false 表示對方已封鎖／取消好友
  unfollowed_at        timestamptz,                   -- 最後一次取消好友的時間
  notes                text not null default '',      -- 管理備註（人工註記用）
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);
create index line_contacts_linked_idx     on line_contacts (linked_parent_id);
create index line_contacts_restaurant_idx on line_contacts (linked_restaurant_id);
create index line_contacts_following_idx  on line_contacts (is_following);

-- ─────────────────────── 升年級紀錄 ───────────────────────
create table promotion_logs (
  id              text primary key default gen_random_uuid()::text,
  note            text not null default '',
  promoted_count  int not null default 0,
  archived_count  int not null default 0,
  -- [{ studentId, name, fromGrade, toGrade, action: 'promoted'|'archived', clearedSchool }]
  details         jsonb not null default '[]',
  created_at      timestamptz not null default now()
);
create index promotion_logs_created_idx on promotion_logs (created_at desc);

-- ════════════════════════════════════════════════════════════════
--  save_order RPC：一次寫入 orders + order_items 並算 total
--  前端 orderService.saveOrder 改呼叫：
--      supabase.rpc('save_order', { payload: orderData })
--  payload 形如：
--    { batchId, date, datetime, restaurantId, restaurantName,
--      studentId, studentName, grade, parentId,
--      items: [{ menuItemId, menuItemName, price, qty }] }
-- ════════════════════════════════════════════════════════════════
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

-- ════════════════════════════════════════════════════════════════
--  promote_all_students RPC：全體在籍學生升一級、9 年級封存、6 升 7 清空學校並記錄
-- ════════════════════════════════════════════════════════════════
create or replace function promote_all_students(p_note text default '')
returns jsonb
language plpgsql
as $$
declare
  v_log_id         text := gen_random_uuid()::text;
  v_note           text := coalesce(trim(p_note), '');
  v_details        jsonb;
  v_promoted_count int := 0;
  v_archived_count int := 0;
  v_created_at     timestamptz;
begin
  perform 1
  from students
  where archived = false and deleted = false
  for update;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'studentId', s.id,
          'name', s.name,
          'fromGrade', s.grade,
          'toGrade', case when s.grade >= 9 then s.grade else s.grade + 1 end,
          'action', case when s.grade >= 9 then 'archived' else 'promoted' end,
          'clearedSchool', case when s.grade = 6 and coalesce(s.school, '') <> '' then s.school else '' end
        )
        order by s.grade asc, s.name asc, s.id asc
      ),
      '[]'::jsonb
    ),
    count(*) filter (where s.grade < 9),
    count(*) filter (where s.grade >= 9)
  into v_details, v_promoted_count, v_archived_count
  from students s
  where s.archived = false and s.deleted = false;

  if v_promoted_count = 0 and v_archived_count = 0 then
    return jsonb_build_object(
      'id', null,
      'note', v_note,
      'promotedCount', 0,
      'archivedCount', 0,
      'details', '[]'::jsonb,
      'createdAt', now()
    );
  end if;

  update students
  set archived = true
  where archived = false and deleted = false and grade >= 9;

  update students
  set
    grade = grade + 1,
    school = case when grade = 6 then '' else school end
  where archived = false and deleted = false and grade < 9;

  insert into promotion_logs (id, note, promoted_count, archived_count, details)
  values (v_log_id, v_note, v_promoted_count, v_archived_count, v_details)
  returning created_at into v_created_at;

  return jsonb_build_object(
    'id', v_log_id,
    'note', v_note,
    'promotedCount', v_promoted_count,
    'archivedCount', v_archived_count,
    'details', v_details,
    'createdAt', v_created_at
  );
end;
$$;

-- ════════════════════════════════════════════════════════════════
--  Row Level Security
--  ⚠️ 目前前端用 anon key 且尚無登入機制，以下開放全表讀寫以利 demo。
--     正式上線務必改成依 auth.uid() / 角色限制（見 README）。
-- ════════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array[
    'parents','students','staff','restaurants','menu_items','orders','order_items',
    'meal_transactions','tuition_rates','tuition_enrollments','tuition_attendance',
    'attendance_logs','checkin_months','checkin_records',
    'broadcast_templates','broadcast_logs','line_contacts','promotion_logs'
  ]
  loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists demo_all on %I;', t);
    execute format('create policy demo_all on %I for all using (true) with check (true);', t);
  end loop;
end $$;
