import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'

// calendar 為 null 時不帶入，讓前端用 total/absent 還原
// extraActivitiesSynced 為 false 表示尚未在簽到頁手動修改活動，應跟隨預先報名
const toApp = r => {
  const synced = r.extra_activities_synced !== undefined
    ? Boolean(r.extra_activities_synced)
    : Boolean(Array.isArray(r.extra_activities) && r.extra_activities.length > 0)
  const o = {
    totalDays: Number(r.total_days || 0),
    absentDays: Number(r.absent_days || 0),
    extraActivitiesSynced: synced
  }
  if (synced) o.extraActivities = r.extra_activities || []
  if (r.calendar) o.calendar = r.calendar
  return o
}

const normalizeDemo = r => {
  const synced = r.extraActivitiesSynced !== undefined
    ? Boolean(r.extraActivitiesSynced)
    : r.extraActivities !== undefined
  const o = {
    totalDays: Number(r.totalDays || 0),
    absentDays: Number(r.absentDays || 0),
    extraActivitiesSynced: synced
  }
  if (synced) o.extraActivities = r.extraActivities || []
  if (r.calendar) o.calendar = r.calendar
  return o
}

const keyToCol = {
  totalDays: 'total_days',
  absentDays: 'absent_days',
  calendar: 'calendar',
  extraActivities: 'extra_activities',
  extraActivitiesSynced: 'extra_activities_synced'
}

export const attendanceService = {
  async getLogs(monthKey) {
    if (isDemoMode) {
      const all = await api.get('attendanceLogs')
      const raw = all[monthKey] || {}
      const map = {}
      for (const [sid, r] of Object.entries(raw)) map[sid] = normalizeDemo(r)
      return map
    }
    const data = await fetchAllRows(() =>
      supabase.from('attendance_logs').select('*')
        .eq('month_key', monthKey)
        .order('student_id', { ascending: true })
    )
    const map = {}
    for (const r of data) map[r.student_id] = toApp(r)
    return map
  },

  async saveLog(monthKey, studentId, fields) {
    if (isDemoMode) {
      await api.mutate('attendanceLogs', data => {
        if (!data[monthKey]) data[monthKey] = {}
        const cur = data[monthKey][studentId] || { totalDays: 0, absentDays: 0 }
        data[monthKey][studentId] = { ...cur, ...fields }
      })
      return
    }
    const row = { month_key: monthKey, student_id: studentId }
    for (const [k, v] of Object.entries(fields)) {
      if (keyToCol[k]) row[keyToCol[k]] = v
    }
    const { error } = await supabase.from('attendance_logs')
      .upsert(row, { onConflict: 'month_key,student_id' })
    if (error) throw error
  },

  async updateLog(monthKey, studentId, key, value) {
    const fields = { [key]: value }
    if (key === 'extraActivities') fields.extraActivitiesSynced = true
    return this.saveLog(monthKey, studentId, fields)
  }
}
