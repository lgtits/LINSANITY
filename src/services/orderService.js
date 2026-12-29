import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { localDate, fmtDT } from '../lib/datetime'

function itemTotal(item) { return item.price * (item.qty || 1) }
function today() { return localDate() }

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
    if (isDemoMode) return (await api.get('orders')).map(normalizeDemo)
    const data = await fetchAllRows(() =>
      supabase.from('orders').select('*, order_items(*)')
        .order('date', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getByDate(date) {
    if (isDemoMode) return (await api.get('orders', { date })).map(normalizeDemo)
    const { data, error } = await supabase.from('orders').select('*, order_items(*)').eq('date', date)
    if (error) throw error
    return data.map(toApp)
  },

  async getByDates(dates) {
    const uniqueDates = [...new Set((dates || []).filter(Boolean))]
    if (!uniqueDates.length) return []
    if (isDemoMode) {
      const dateSet = new Set(uniqueDates)
      const [hist, todayList] = await Promise.all([api.get('orders'), api.get('todayOrders')])
      const byId = new Map()
      for (const o of [...hist, ...todayList]) {
        if (dateSet.has(o.date)) byId.set(o.id, normalizeDemo(o))
      }
      return [...byId.values()]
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
    if (isDemoMode) return (await api.get('todayOrders')).map(normalizeDemo)
    const { data, error } = await supabase.from('orders').select('*, order_items(*)').eq('date', today())
    if (error) throw error
    return data.map(toApp)
  },

  // 點餐頁「已確認訂單」：讀 saveOrder 寫入的同一份，依日期過濾
  // demo 寫入 todayOrders；supabase 直接以 orders.date 查（任何日期都正確）
  async getConfirmedByDate(date) {
    if (isDemoMode) {
      const all = await api.get('todayOrders')
      return all.filter(o => o.date === date).map(normalizeDemo)
    }
    const { data, error } = await supabase.from('orders').select('*, order_items(*)').eq('date', date)
    if (error) throw error
    return data.map(toApp)
  },

  async getByStaff(staffId) {
    if (isDemoMode) {
      const [hist, todayList] = await Promise.all([api.get('orders'), api.get('todayOrders')])
      const byId = new Map()
      for (const o of [...hist, ...todayList]) {
        if (o.staffId === staffId) byId.set(o.id, normalizeDemo(o))
      }
      return [...byId.values()].sort((a, b) =>
        (b.datetime || b.date || '').localeCompare(a.datetime || a.date || '')
      )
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
    if (isDemoMode) {
      return api.post('todayOrders', {
        ...data,
        total: data.items.reduce((s, i) => s + itemTotal(i), 0)
      })
    }
    // 對應 schema.sql 的 save_order(payload jsonb)，一次寫入 orders + order_items
    const { data: result, error } = await supabase.rpc('save_order', { payload: data })
    if (error) throw error
    return result
  },

  async deleteOrder(id) {
    if (isDemoMode) return api.remove('todayOrders', id)
    // order_items 設定 on delete cascade
    const { error } = await supabase.from('orders').delete().eq('id', id)
    if (error) throw error
  },

  async deleteOrderItem(orderId, itemId) {
    if (isDemoMode) {
      let deleted = null
      await api.mutate('todayOrders', orders => {
        const order = orders.find(o => o.id === orderId)
        if (!order) return
        deleted = order.items.find(i => i.itemId === itemId) || null
        order.items = order.items.filter(i => i.itemId !== itemId)
        order.total = order.items.reduce((s, i) => s + itemTotal(i), 0)
        if (order.items.length === 0) orders.splice(orders.indexOf(order), 1)
      })
      return deleted
    }
    // 取得被刪品項（供退費計算用）
    const { data: item, error: getErr } = await supabase.from('order_items')
      .select('*').eq('id', itemId).maybeSingle()
    if (getErr) throw getErr

    const { error: delErr } = await supabase.from('order_items').delete().eq('id', itemId)
    if (delErr) throw delErr

    // 重算該訂單 total；若已無品項則刪整筆訂單
    const { data: rest, error: restErr } = await supabase.from('order_items')
      .select('price, qty').eq('order_id', orderId)
    if (restErr) throw restErr

    if (!rest.length) {
      await supabase.from('orders').delete().eq('id', orderId)
    } else {
      const total = rest.reduce((s, i) => s + Number(i.price) * (i.qty || 1), 0)
      await supabase.from('orders').update({ total }).eq('id', orderId)
    }

    return item
      ? { itemId: item.id, menuItemId: item.menu_item_id, menuItemName: item.menu_item_name, price: Number(item.price), qty: item.qty }
      : null
  }
}
