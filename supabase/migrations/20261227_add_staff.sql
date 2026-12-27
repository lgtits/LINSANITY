-- 老師／員工名冊
create table if not exists staff (
  id         text primary key default gen_random_uuid()::text,
  name       text not null,
  phone      text default '',
  notes      text default '',
  created_at timestamptz default now()
);

alter table staff enable row level security;
drop policy if exists demo_all on staff;
create policy demo_all on staff for all using (true) with check (true);
