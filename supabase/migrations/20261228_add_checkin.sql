-- ════════════════════════════════════════════════════════════════
--  獨立簽到系統 Migration（含預先計算／實際簽到／月份功能開關／自訂班別與附加活動）
--  執行此檔會：
--    1. 建立（或升級補齊）checkin_months 與 checkin_records 兩張新表
--    2. 自動把舊寒暑假 2026-07、2026-08 的費率、預先計算與實際簽到資料
--       複製進新表，並自動開啟該兩月的班別／用餐／計費開關（可重複執行，採 upsert）
-- ════════════════════════════════════════════════════════════════

-- 1. 月份設定（功能開關、休假日、補課日、請假門檻、自訂班別與費用、用餐費、附加活動）
create table if not exists checkin_months (
  month_key         text primary key,              -- 'YYYY-MM'
  enable_class      boolean not null default false,-- 是否啟用班別欄位與管理
  enable_meal       boolean not null default false,-- 是否啟用用餐欄位與管理
  enable_billing    boolean not null default false,-- 是否啟用費用計算（預收／退補）
  absent_threshold  int not null default 7,        -- 請假超過此天數改按日計費（threshold 模式）
  holiday_days      int[] not null default '{}',   -- 平日手動設為休假的日期（如國定假日）
  workday_days      int[] not null default '{}',   -- 週末手動開放簽到的日期（如補課日）
  class_types       jsonb not null default '[]',   -- [{ id, name, color, billingMode, flat, flatMeal, daily, dailyMeal, fullDaily, halfDaily }]
  meal_fee          jsonb not null default '{}',   -- { amount: 0, billingType: "monthly"|"daily" }
  extra_services    jsonb not null default '[]',   -- [{ id, name, amount, multiPerson }]
  updated_at        timestamptz default now()
);

-- 若先前已建過舊版表，自動補齊新欄位
alter table checkin_months
  add column if not exists enable_class     boolean not null default false,
  add column if not exists enable_meal      boolean not null default false,
  add column if not exists enable_billing   boolean not null default false,
  add column if not exists absent_threshold int not null default 7,
  add column if not exists holiday_days     int[] not null default '{}',
  add column if not exists workday_days     int[] not null default '{}',
  add column if not exists class_types      jsonb not null default '[]',
  add column if not exists meal_fee         jsonb not null default '{}',
  add column if not exists extra_services   jsonb not null default '[]',
  add column if not exists updated_at       timestamptz default now();

-- 2. 學生每月簽到記錄（同時存放預先計算與實際簽到，方便計算退費／補收差額）
create table if not exists checkin_records (
  month_key              text not null,
  student_id             text not null references students(id) on delete cascade,
  class_type             text not null default '',      -- 對應 checkin_months.class_types[].id
  with_meal              boolean not null default false,
  planned_extra_services jsonb not null default '[]',   -- 預先報名的附加活動 [{ id, qty }]
  planned_records        jsonb not null default '{}',   -- 預先計算排程（未填平日預設出席；明確不來存 "none"）
  extra_services         jsonb not null default '[]',   -- 實際參加的附加活動 [{ id, qty }]
  extra_services_synced  boolean not null default false,-- false 表示尚未獨立覆寫，先跟隨預先報名
  records                jsonb not null default '{}',   -- 實際簽到（預設空白）
  updated_at             timestamptz default now(),
  primary key (month_key, student_id)
);

-- 若先前已建過舊版表，補齊新欄位並移除舊的 class_type 寫死約束
alter table checkin_records
  drop constraint if exists checkin_records_class_type_check,
  add column if not exists planned_extra_services jsonb not null default '[]',
  add column if not exists planned_records        jsonb not null default '{}',
  add column if not exists extra_services         jsonb not null default '[]',
  add column if not exists extra_services_synced  boolean not null default false,
  add column if not exists records                jsonb not null default '{}',
  add column if not exists updated_at             timestamptz default now();

create index if not exists checkin_records_month_idx on checkin_records (month_key);

alter table checkin_months  enable row level security;
drop policy if exists demo_all on checkin_months;
create policy demo_all on checkin_months for all using (true) with check (true);

alter table checkin_records enable row level security;
drop policy if exists demo_all on checkin_records;
create policy demo_all on checkin_records for all using (true) with check (true);

-- ════════════════════════════════════════════════════════════════
--  3. 帶入舊寒暑假 2026-07、2026-08 資料至新簽到系統（供比對測試）
--     只讀舊表、寫入新表，完全不會修改任何舊寒暑假資料。
-- ════════════════════════════════════════════════════════════════

-- 3-1. 匯入月份設定（自動開啟班別／用餐／計費模式）
insert into checkin_months (
  month_key,
  enable_class,
  enable_meal,
  enable_billing,
  absent_threshold,
  holiday_days,
  workday_days,
  class_types,
  meal_fee,
  extra_services,
  updated_at
)
select
  tr.month_key,
  true,
  true,
  true,
  coalesce(tr.absent_threshold, 7),
  '{}'::int[],
  '{}'::int[],
  jsonb_build_array(
    jsonb_build_object(
      'id', 'full',
      'name', '全天班',
      'color', 'deep-purple',
      'billingMode', 'threshold',
      'flat', coalesce(tr.full_flat, 0)::numeric,
      'flatMeal', coalesce(tr.full_flat_meal, 0)::numeric,
      'daily', coalesce(tr.full_daily, 0)::numeric,
      'dailyMeal', coalesce(tr.full_meal_daily, 0)::numeric,
      'fullDaily', 0,
      'halfDaily', 0
    ),
    jsonb_build_object(
      'id', 'half',
      'name', '半天班',
      'color', 'teal',
      'billingMode', 'threshold',
      'flat', coalesce(tr.half_flat, 0)::numeric,
      'flatMeal', coalesce(tr.half_flat_meal, 0)::numeric,
      'daily', coalesce(tr.half_daily, 0)::numeric,
      'dailyMeal', coalesce(tr.half_meal_daily, 0)::numeric,
      'fullDaily', 0,
      'halfDaily', 0
    ),
    jsonb_build_object(
      'id', 'mixed',
      'name', '混合班',
      'color', 'orange-8',
      'billingMode', 'mixed',
      'flat', 0,
      'flatMeal', 0,
      'daily', 0,
      'dailyMeal', 0,
      'fullDaily', coalesce(tr.mixed_full_daily, 0)::numeric,
      'halfDaily', coalesce(tr.mixed_half_daily, 0)::numeric
    ),
    jsonb_build_object(
      'id', 'none',
      'name', '不上課',
      'color', 'grey-6',
      'billingMode', 'monthly',
      'flat', 0,
      'flatMeal', 0,
      'daily', 0,
      'dailyMeal', 0,
      'fullDaily', 0,
      'halfDaily', 0
    )
  ),
  jsonb_build_object('amount', 0, 'billingType', 'monthly'),
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', elem->>'id',
          'name', coalesce(elem->>'name', ''),
          'amount', coalesce((elem->>'amount')::numeric, 0),
          'multiPerson', coalesce((elem->>'multiPerson')::boolean, false)
        )
      )
      from jsonb_array_elements(coalesce(tr.extra_activities, '[]'::jsonb)) as elem
    ),
    '[]'::jsonb
  ),
  now()
from tuition_rates tr
where tr.month_key in ('2026-07', '2026-08')
on conflict (month_key) do update set
  enable_class     = excluded.enable_class,
  enable_meal      = excluded.enable_meal,
  enable_billing   = excluded.enable_billing,
  absent_threshold = excluded.absent_threshold,
  class_types      = excluded.class_types,
  meal_fee         = excluded.meal_fee,
  extra_services   = excluded.extra_services,
  updated_at       = now();

-- 3-2. 匯入學生每月預先計算 + 實際簽到記錄
insert into checkin_records (
  month_key,
  student_id,
  class_type,
  with_meal,
  planned_extra_services,
  planned_records,
  extra_services,
  extra_services_synced,
  records,
  updated_at
)
select
  te.month_key,
  te.student_id,
  te.class_type,
  coalesce(te.with_meal, false),
  coalesce(te.extra_activities, '[]'::jsonb),
  -- 預先排程：
  --   1) 有 tuition_attendance.calendar 時保留所有平日鍵（包含明確標為 'none' 的非上課日，避免被預設出席蓋掉）
  --   2) 無 calendar 的全天/半天班：若有 absent_days 則標記請假，其餘平日由前端自動預設出席
  case
    when ta.calendar is not null then
      coalesce(
        (
          select jsonb_object_agg(kv.key, kv.value)
          from jsonb_each_text(ta.calendar) as kv
          where kv.value <> 'none'
             or extract(
                  dow from make_date(
                    split_part(te.month_key, '-', 1)::int,
                    split_part(te.month_key, '-', 2)::int,
                    kv.key::int
                  )
                ) between 1 and 5
        ),
        '{}'::jsonb
      )
    when te.class_type in ('full', 'half') and coalesce(ta.absent_days, 0) > 0 then
      coalesce(
        (
          select jsonb_object_agg(extract(day from wd.d)::int::text, 'absent')
          from (
            select
              d::date as d,
              row_number() over (order by d) as rn
            from generate_series(
              to_date(te.month_key || '-01', 'YYYY-MM-DD'),
              (to_date(te.month_key || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date,
              interval '1 day'
            ) as d
            where extract(dow from d) between 1 and 5
          ) wd
          where wd.rn <= coalesce(ta.absent_days, 0)
        ),
        '{}'::jsonb
      )
    else '{}'::jsonb
  end,
  -- 實際附加活動：有 attendance_logs 時取實際記錄，否則跟隨預先報名
  coalesce(al.extra_activities, te.extra_activities, '[]'::jsonb),
  (al.student_id is not null),
  -- 實際簽到：濾掉 'none'（實際簽到預設空白）
  case
    when al.calendar is not null then
      coalesce(
        (
          select jsonb_object_agg(kv.key, kv.value)
          from jsonb_each_text(al.calendar) as kv
          where kv.value <> 'none'
        ),
        '{}'::jsonb
      )
    else '{}'::jsonb
  end,
  now()
from tuition_enrollments te
left join tuition_attendance ta
  on ta.month_key = te.month_key and ta.student_id = te.student_id
left join attendance_logs al
  on al.month_key = te.month_key and al.student_id = te.student_id
where te.month_key in ('2026-07', '2026-08')
on conflict (month_key, student_id) do update set
  class_type             = excluded.class_type,
  with_meal              = excluded.with_meal,
  planned_extra_services = excluded.planned_extra_services,
  planned_records        = excluded.planned_records,
  extra_services         = excluded.extra_services,
  extra_services_synced  = excluded.extra_services_synced,
  records                = excluded.records,
  updated_at             = now();
