-- 餐廳綁定 LINE Bot 好友（與家長管理同樣機制）
alter table restaurants
  add column if not exists line_user_id text default '';

alter table line_contacts
  add column if not exists linked_restaurant_id text references restaurants(id) on delete set null;

create index if not exists line_contacts_restaurant_idx on line_contacts (linked_restaurant_id);
