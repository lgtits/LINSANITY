-- 訂單支援老師／員工點餐（共用 orders / order_items，方便同批次品項彙總）
alter table orders
  add column if not exists staff_id   text references staff(id) on delete set null,
  add column if not exists staff_name text;

create index if not exists orders_staff_idx on orders (staff_id);

-- 更新 save_order RPC：補寫入 staff_id 與 staff_name
create or replace function save_order(payload jsonb)
returns text
language plpgsql
as $$
declare
  new_id         text := coalesce(payload->>'id', gen_random_uuid()::text);
  item           jsonb;
  computed_total numeric := 0;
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
    insert into order_items (id, order_id, menu_item_id, menu_item_name, price, qty)
    values (
      coalesce(item->>'itemId', gen_random_uuid()::text),
      new_id,
      item->>'menuItemId',
      item->>'menuItemName',
      (item->>'price')::numeric,
      coalesce((item->>'qty')::int, 1)
    );
    computed_total := computed_total + (item->>'price')::numeric * coalesce((item->>'qty')::int, 1);
  end loop;

  update orders set total = computed_total where id = new_id;
  return new_id;
end;
$$;
