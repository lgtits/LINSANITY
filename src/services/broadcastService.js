import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { localDateTime, fmtDT } from '../lib/datetime'
import { mealService } from './mealService'

function nowStr() {
  return localDateTime()
}

const logToApp = r => ({
  id: r.id,
  type: r.type,
  sentAt: fmtDT(r.sent_at),
  recipientCount: r.recipient_count,
  successCount: r.success_count ?? r.recipient_count,
  failCount: r.fail_count ?? 0,
  records: r.records || []
})

export const broadcastService = {
  // ── Templates ──
  async getTemplates() {
    if (isDemoMode) return api.get('broadcastTemplates')
    const { data, error } = await supabase.from('broadcast_templates').select('*').order('name')
    if (error) throw error
    return data
  },

  async createTemplate(data) {
    if (isDemoMode) return api.post('broadcastTemplates', data)
    const { data: result, error } = await supabase.from('broadcast_templates')
      .insert(data).select().single()
    if (error) throw error
    return result
  },

  async updateTemplate(id, data) {
    if (isDemoMode) return api.put('broadcastTemplates', id, data)
    const { data: result, error } = await supabase.from('broadcast_templates')
      .update(data).eq('id', id).select().single()
    if (error) throw error
    return result
  },

  async deleteTemplate(id) {
    if (isDemoMode) return api.remove('broadcastTemplates', id)
    const { error } = await supabase.from('broadcast_templates').delete().eq('id', id)
    if (error) throw error
  },

  // ── Logs ──
  async getLogs() {
    if (isDemoMode) {
      const logs = await api.get('broadcastLogs')
      return logs.sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    }
    const data = await fetchAllRows(() =>
      supabase.from('broadcast_logs').select('*')
        .order('sent_at', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(logToApp)
  },

  async getRestaurantOrderLogs() {
    if (isDemoMode) {
      const logs = await api.get('broadcastLogs')
      return logs
        .filter(l => l.type === 'restaurant_order')
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    }
    const data = await fetchAllRows(() =>
      supabase.from('broadcast_logs').select('*')
        .eq('type', 'restaurant_order')
        .order('sent_at', { ascending: false })
        .order('id', { ascending: true })
    )
    return data.map(logToApp)
  },

  // records: [{ parentId, parentName, lineUserId, message, transactionIds? }]
  // 回傳 { successCount, failCount, log }
  async send({ type, records }) {
    if (isDemoMode) {
      // demo：無 Edge Function，模擬發送（有 LINE ID 視為成功，沒有則失敗）
      const notifiedIds = []
      const results = records.map(r => {
        const { transactionIds, ...logRecord } = r
        if (logRecord.lineUserId) {
          if (type === 'expense' && Array.isArray(transactionIds)) {
            notifiedIds.push(...transactionIds)
          }
          return { ...logRecord, status: 'simulated' }
        }
        return { ...logRecord, status: 'failed', error: '未填 LINE ID' }
      })
      const successCount = results.filter(r => r.status !== 'failed').length
      const failCount = results.length - successCount
      const log = await api.post('broadcastLogs', {
        type, sentAt: nowStr(),
        recipientCount: results.length,
        successCount, failCount,
        records: results
      })
      if (type === 'expense' && notifiedIds.length) {
        await mealService.markNotified(notifiedIds)
      }
      return { successCount, failCount, simulated: true, log }
    }
    // supabase：交給 Edge Function 實際打 LINE 並寫 log（service role）
    const { data, error } = await supabase.functions.invoke('send-broadcast', {
      body: { type, records }
    })
    if (error) throw error
    if (data?.error) throw new Error(data.error)

    // 備援：若 Edge Function 尚未重新部署或標記失敗，由前端補標已成功送出者的交易
    if (type === 'expense' && !data?.notifiedMarked) {
      const logRecords = data?.log?.records || []
      const fallbackIds = []
      records.forEach((rec, idx) => {
        const status = logRecords[idx]?.status
        if ((status === 'success' || status === 'simulated') && Array.isArray(rec.transactionIds)) {
          fallbackIds.push(...rec.transactionIds)
        }
      })
      if (fallbackIds.length) {
        await mealService.markNotified(fallbackIds)
      }
    }

    return data   // { successCount, failCount, simulated, log, notifiedMarked }
  }
}
