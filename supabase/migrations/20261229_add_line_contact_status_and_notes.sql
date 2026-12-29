-- LINE 聯絡人增加好友狀態（封鎖追蹤）與管理備註
alter table line_contacts
  add column if not exists is_following  boolean not null default true,
  add column if not exists unfollowed_at timestamptz,
  add column if not exists notes         text not null default '';

create index if not exists line_contacts_following_idx on line_contacts (is_following);
