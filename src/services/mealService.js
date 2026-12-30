import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { localDateTime, fmtDT } from '../lib/datetime'
import { roundMoney } from '../lib/money'

function now() {
  return localDateTime()
}

const toApp = r => ({
  id: r.id,
  parentId: r.parent_id,
  studentId: r.student_id ?? undefined,
  type: r.type,
  amount: Number(r.amount),
  note: r.note,
  date: r.date,
  datetime: r.datetime ? fmtDT(r.datetime) : r.date,
  notifiedAt: r.notified_at ? fmtDT(r.notified_at) : null
})

// Demo 舊假資料沒填 notifiedAt 欄位時視為已通知；新建立的交易明確為 null（未通知）
const normalizeDemoTx = t => ({
  ...t,
  notifiedAt: t.notifiedAt === undefined ? (t.datetime || t.date || null) : t.notifiedAt
})

export const mealService = {
  async getTransactions(parentId) {
    if (isDemoMode) {
      const txs = (await api.get('mealTransactions', { parentId })).map(normalizeDemoTx)
      return txs.sort((a, b) => (b.datetime || b.date).localeCompare(a.datetime || a.date))
    }
    const data = await fetchAllRows(() =>
      supabase.from('meal_transactions').select('*')
        .eq('parent_id', parentId)
        .order('datetime', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getAllTransactions() {
    if (isDemoMode) {
      const txs = (await api.get('mealTransactions')).map(normalizeDemoTx)
      return txs.sort((a, b) => (b.datetime || b.date).localeCompare(a.datetime || a.date))
    }
    const data = await fetchAllRows(() =>
      supabase.from('meal_transactions').select('*')
        .order('datetime', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getBalance(parentId) {
    if (isDemoMode) {
      const txs = await api.get('mealTransactions', { parentId })
      return roundMoney(txs.reduce((sum, t) => sum + Number(t.amount || 0), 0))
    }
    const { data, error } = await supabase.from('parent_balances').select('balance')
      .eq('parent_id', parentId).maybeSingle()
    if (error) throw error
    return data ? roundMoney(Number(data.balance)) : 0
  },

  // 回傳 { parentId: balance } map
  async getAllBalances() {
    if (isDemoMode) {
      const txs = await api.get('mealTransactions')
      const map = {}
      for (const t of txs) map[t.parentId] = roundMoney((map[t.parentId] || 0) + Number(t.amount || 0))
      return map
    }
    const data = await fetchAllRows(() =>
      supabase.from('parent_balances').select('*').order('parent_id', { ascending: true })
    )
    const map = {}
    for (const r of data) map[r.parent_id] = roundMoney(Number(r.balance))
    return map
  },

  // 截至指定日期的餘額 { parentId: balance }
  async getBalancesAsOfDate(date) {
    if (isDemoMode) {
      const txs = await api.get('mealTransactions')
      const map = {}
      for (const t of txs) {
        if ((t.date || t.datetime?.slice(0, 10)) <= date) {
          map[t.parentId] = roundMoney((map[t.parentId] || 0) + Number(t.amount || 0))
        }
      }
      return map
    }
    const data = await fetchAllRows(() =>
      supabase.from('meal_transactions')
        .select('parent_id, amount')
        .lte('date', date)
        .order('id', { ascending: true })
    )
    const map = {}
    for (const r of data) map[r.parent_id] = roundMoney((map[r.parent_id] || 0) + Number(r.amount))
    return map
  },

  async topup(parentId, amount, note) {
    const dt = now()
    const cleanAmt = roundMoney(Math.abs(Number(amount)))
    if (isDemoMode) {
      return api.post('mealTransactions', {
        parentId, type: 'topup',
        amount: cleanAmt, note,
        date: dt.slice(0, 10), datetime: dt,
        notifiedAt: null
      })
    }
    const { data, error } = await supabase.from('meal_transactions').insert({
      parent_id: parentId, type: 'topup',
      amount: cleanAmt, note,
      date: dt.slice(0, 10), datetime: dt
    }).select().single()
    if (error) throw error
    return toApp(data)
  },

  // 退費：把錢退回給家長（現金），金額記為負、不綁學生
  async refund(parentId, amount, note) {
    const dt = now()
    const row = {
      type: 'refund',
      amount: -roundMoney(Math.abs(Number(amount))), note,
      date: dt.slice(0, 10), datetime: dt
    }
    if (isDemoMode) {
      return api.post('mealTransactions', { parentId, ...row, notifiedAt: null })
    }
    const { data, error } = await supabase.from('meal_transactions')
      .insert({ parent_id: parentId, ...row }).select().single()
    if (error) throw error
    return toApp(data)
  },

  async deduct(parentId, studentId, amount, note, date) {
    const dt = now()
    const cleanAmt = -roundMoney(Math.abs(Number(amount)))
    if (isDemoMode) {
      return api.post('mealTransactions', {
        parentId, studentId, type: 'deduct',
        amount: cleanAmt, note,
        date: date || dt.slice(0, 10),
        datetime: date ? `${date} ${dt.slice(11)}` : dt,
        notifiedAt: null
      })
    }
    const { data, error } = await supabase.from('meal_transactions').insert({
      parent_id: parentId, student_id: studentId, type: 'deduct',
      amount: cleanAmt, note,
      date: date || dt.slice(0, 10),
      datetime: date ? `${date} ${dt.slice(11)}` : dt
    }).select().single()
    if (error) throw error
    return toApp(data)
  },

  // 將指定交易紀錄標記為已透過帳務通知送出（僅更新尚未標記者）
  async markNotified(ids) {
    const uniqueIds = [...new Set((ids || []).filter(Boolean))]
    if (!uniqueIds.length) return
    const ts = now()
    if (isDemoMode) {
      const idSet = new Set(uniqueIds)
      await api.mutate('mealTransactions', list => {
        for (const tx of list) {
          if (idSet.has(tx.id) && !tx.notifiedAt) tx.notifiedAt = ts
        }
      })
      return
    }
    const CHUNK_SIZE = 200
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + CHUNK_SIZE)
      const { error } = await supabase
        .from('meal_transactions')
        .update({ notified_at: ts })
        .in('id', chunk)
        .is('notified_at', null)
      if (error) throw error
    }
  },

  // 將指定家長在指定日期（不含當日）以前的未通知交易標記為已通知（首次綁定 LINE 時防呆用）
  async markNotifiedBefore(parentId, beforeDate) {
    if (!parentId || !beforeDate) return
    const ts = now()
    if (isDemoMode) {
      await api.mutate('mealTransactions', list => {
        for (const tx of list) {
          const txDate = (tx.date || tx.datetime || '').slice(0, 10)
          if (tx.parentId === parentId && !tx.notifiedAt && txDate && txDate < beforeDate) {
            tx.notifiedAt = ts
          }
        }
      })
      return
    }
    const { error } = await supabase
      .from('meal_transactions')
      .update({ notified_at: ts })
      .eq('parent_id', parentId)
      .lt('date', beforeDate)
      .is('notified_at', null)
    if (error) throw error
  }
}
