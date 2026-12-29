-- ════════════════════════════════════════════════════════════════
--  全體升年級與紀錄 Migration
--  執行此檔會：
--    1. 確保 students.school 欄位存在
--    2. 建立 promotion_logs 升年級歷史紀錄資料表與 RLS 政策
--    3. 建立 promote_all_students(p_note) RPC 函式（單一交易：封存 9 年級、
--       1～8 年級升一級、6 升 7 清空就讀學校，並自動寫入明細紀錄）
-- ════════════════════════════════════════════════════════════════

-- 1. 確保 students.school 欄位存在
alter table students
  add column if not exists school text default '';

-- 2. 升年級紀錄資料表
create table if not exists promotion_logs (
  id              text primary key default gen_random_uuid()::text,
  note            text not null default '',
  promoted_count  int not null default 0,
  archived_count  int not null default 0,
  -- [{ studentId, name, fromGrade, toGrade, action: 'promoted'|'archived', clearedSchool }]
  details         jsonb not null default '[]',
  created_at      timestamptz not null default now()
);
create index if not exists promotion_logs_created_idx on promotion_logs (created_at desc);

alter table promotion_logs enable row level security;
drop policy if exists demo_all on promotion_logs;
create policy demo_all on promotion_logs for all using (true) with check (true);

-- 3. 全體升年級 RPC（單一交易，保證原子性）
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
  -- 鎖定目前所有在籍學生，避免多分頁同時觸發重複升年級
  perform 1
  from students
  where archived = false and deleted = false
  for update;

  -- 先快照所有即將異動的在籍學生明細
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

  -- 先把 9 年級（含以上）移至封存（維持原年級不變，避免 8 升 9 後也被誤封存）
  update students
  set archived = true
  where archived = false and deleted = false and grade >= 9;

  -- 再把 1～8 年級全部升一級；6 升 7 時自動清空就讀學校
  update students
  set
    grade = grade + 1,
    school = case when grade = 6 then '' else school end
  where archived = false and deleted = false and grade < 9;

  -- 寫入升年級紀錄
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
