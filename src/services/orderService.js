import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { localDate, fmtDT } from '../lib/datetime'
import { roundMoney, toPosInt } from '../lib/money'

function itemTotal(item) { return roundMoney(roundMoney(item.price) * toPosInt(item.qty, 1)) }
function today() { return localDate() }

async function getDemoMergedOrders() {
  const [hist, todayList] = await Promise.all([api.get('orders'), api.get('todayOrders')])
  const byId = new Map()
  for (const o of [...hist, ...todayList]) byId.set(o.id, normalizeDemo(o))
  return [...byId.values()]
}

const toApp = o => ({
  id: o.id,
  batchId: o.batch_id,
  date: o.date,
  datetime: fmtDT(o.datetime),
  restaurantId: o.restaurant_id,
  restaurantName: o.restaurant_name,
  studentId: o.student_id || null,
  studentName: o.student_name || '',
  staffId: o.staff_id || null,
  staffName: o.staff_name || '',
  isStaff: Boolean(o.staff_id || (!o.student_id && o.staff_name)),
  grade: o.grade,
  parentId: o.parent_id || null,
  total: Number(o.total),
  items: (o.order_items || []).map(i => ({
    itemId: i.id,
    menuItemId: i.menu_item_id,
    menuItemName: i.menu_item_name,
    price: Number(i.price),
    qty: i.qty
  }))
})

const normalizeDemo = o => ({
  ...o,
  studentId: o.studentId || null,
  studentName: o.studentName || '',
  staffId: o.staffId || null,
  staffName: o.staffName || '',
  isStaff: Boolean(o.staffId || (!o.studentId && o.staffName)),
  parentId: o.parentId || null
})

export const orderService = {
  async getAll() {
    if (isDemoMode) {
      return (await getDemoMergedOrders()).sort((a, b) =>
        (b.date || '').localeCompare(a.date || '') || String(a.id).localeCompare(String(b.id))
      )
    }
    const data = await fetchAllRows(() =>
      supabase.from('orders').select('*, order_items(*)')
        .order('date', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getByDate(date) {
    if (isDemoMode) {
      return (await getDemoMergedOrders()).filter(o => o.date === date)
    }
    const data = await fetchAllRows(() =>
      supabase.from('orders').select('*, order_items(*)')
        .eq('date', date)
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getByDates(dates) {
    const uniqueDates = [...new Set((dates || []).filter(Boolean))]
    if (!uniqueDates.length) return []
    if (isDemoMode) {
      const dateSet = new Set(uniqueDates)
      return (await getDemoMergedOrders()).filter(o => dateSet.has(o.date))
    }
    const data = await fetchAllRows(() =>
      supabase
        .from('orders')
        .select('*, order_items(*)')
        .in('date', uniqueDates)
        .order('date', { ascending: true })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getToday() {
    const todayDate = today()
    if (isDemoMode) {
      return (await getDemoMergedOrders()).filter(o => o.date === todayDate)
    }
    const data = await fetchAllRows(() =>
      supabase.from('orders').select('*, order_items(*)')
        .eq('date', todayDate)
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  // 點餐頁「已確認訂單」：讀 saveOrder 寫入的同一份，依日期過濾
  async getConfirmedByDate(date) {
    if (isDemoMode) {
      return (await getDemoMergedOrders()).filter(o => o.date === date)
    }
    const data = await fetchAllRows(() =>
      supabase.from('orders').select('*, order_items(*)')
        .eq('date', date)
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getByStaff(staffId) {
    if (isDemoMode) {
      return (await getDemoMergedOrders())
        .filter(o => o.staffId === staffId)
        .sort((a, b) => (b.datetime || b.date || '').localeCompare(a.datetime || a.date || ''))
    }
    const data = await fetchAllRows(() =>
      supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('staff_id', staffId)
        .order('date', { ascending: false })
        .order('datetime', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async saveOrder(data) {
    const cleanItems = (data.items || []).map(i => ({
      ...i,
      price: roundMoney(i.price),
      qty: toPosInt(i.qty, 1)
    }))
    if (isDemoMode) {
      return api.post('todayOrders', {
        ...data,
        items: cleanItems,
        total: roundMoney(cleanItems.reduce((s, i) => s + itemTotal(i), 0))
      })
    }
    // 對應 schema.sql 的 save_order(payload jsonb)，一次寫入 orders + order_items
    const { data: result, error } = await supabase.rpc('save_order', {
      payload: { ...data, items: cleanItems }
    })
    if (error) throw error
    return result
  },

  // 回傳實際被刪除的訂單快照（若已被刪除則回傳 null，呼叫端藉此避免重複退款）
  async deleteOrder(id) {
    if (isDemoMode) {
      const removedToday = await api.remove('todayOrders', id)
      if (removedToday) return normalizeDemo(removedToday)
      const removedHist = await api.remove('orders', id)
      return removedHist ? normalizeDemo(removedHist) : null
    }
    // order_items 設定 on delete cascade；select() 確認實際有刪到資料
    const { data, error } = await supabase.from('orders').delete().eq('id', id).select('id, total, parent_id, student_id')
    if (error) throw error
    return data && data.length ? data[0] : null
  },

  // 回傳實際被刪除的品項（若已被刪除則回傳 null，呼叫端藉此避免重複退款）
  async deleteOrderItem(orderId, itemId) {
    if (isDemoMode) {
      let deleted = null
      for (const storeName of ['todayOrders', 'orders']) {
        if (deleted) break
        await api.mutate(storeName, orders => {
          const order = orders.find(o => o.id === orderId)
          if (!order) return
          const found = order.items.find(i => i.itemId === itemId)
          if (!found) return
          deleted = { ...found }
          order.items = order.items.filter(i => i.itemId !== itemId)
          order.total = roundMoney(order.items.reduce((s, i) => s + itemTotal(i), 0))
          if (order.items.length === 0) orders.splice(orders.indexOf(order), 1)
        })
      }
      return deleted
    }
    // 原子刪除該品項並取回被刪資料，若回傳空陣列代表已被刪過
    const { data: deletedRows, error: delErr } = await supabase
      .from('order_items')
      .delete()
      .eq('id', itemId)
      .eq('order_id', orderId)
      .select('*')
    if (delErr) throw delErr
    const item = deletedRows && deletedRows.length ? deletedRows[0] : null
    if (!item) return null

    // 重算該訂單 total；若已無品項則刪整筆訂單
    const { data: rest, error: restErr } = await supabase.from('order_items')
      .select('price, qty').eq('order_id', orderId)
    if (restErr) throw restErr

    if (!rest.length) {
      const { error: delOrderErr } = await supabase.from('orders').delete().eq('id', orderId)
      if (delOrderErr) throw delOrderErr
    } else {
      const total = roundMoney(rest.reduce((s, i) => s + roundMoney(i.price) * toPosInt(i.qty, 1), 0))
      const { error: updErr } = await supabase.from('orders').update({ total }).eq('id', orderId)
      if (updErr) throw updErr
    }

    return {
      itemId: item.id,
      menuItemId: item.menu_item_id,
      menuItemName: item.menu_item_name,
      price: roundMoney(item.price),
      qty: toPosInt(item.qty, 1)
    }
  }
}
