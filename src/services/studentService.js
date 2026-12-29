import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { fmtDT } from '../lib/datetime'

// 家長姓名/電話為衍生欄位：supabase 用 join、demo 用 parents 拼接，單一真相在 parents
const SELECT = '*, parents(name, phone)'

const normalizeDays = days => [...new Set((days ?? []).map(Number))].sort((a, b) => a - b)

const toApp = row => ({
  id: row.id,
  name: row.name,
  grade: row.grade,
  school: row.school || '',
  parentId: row.parent_id ?? row.parentId ?? '',
  parentName: row.parents?.name ?? '',
  phone: row.parents?.phone ?? '',
  scheduleDays: normalizeDays(row.schedule_days ?? row.scheduleDays),
  notes: row.notes || '',
  archived: row.archived ?? false,
  deleted: row.deleted ?? false
})

const toDb = data => ({
  name: data.name,
  grade: data.grade,
  school: data.school ?? '',
  parent_id: data.parentId,
  schedule_days: normalizeDays(data.scheduleDays),
  notes: data.notes,
  archived: data.archived ?? false,
  deleted: data.deleted ?? false
})

// demo：用 parents 補上家長姓名/電話
async function stitchParents(students) {
  const parents = await api.get('parents')
  const map = Object.fromEntries(parents.map(p => [p.id, p]))
  return students.map(s => ({
    ...s,
    parentName: map[s.parentId]?.name ?? '',
    phone: map[s.parentId]?.phone ?? ''
  }))
}

export const studentService = {
  // 只回傳在籍學生（未封存、未刪除）
  async getAll() {
    if (isDemoMode) {
      const all = await api.get('students')
      return stitchParents(all.filter(s => !s.archived && !s.deleted))
    }
    const data = await fetchAllRows(() =>
      supabase.from('students').select(SELECT)
        .eq('archived', false).eq('deleted', false)
        .order('grade').order('name').order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getByDay(weekday) {
    if (isDemoMode) {
      const all = await api.get('students')
      return stitchParents(all.filter(s => !s.archived && !s.deleted && s.scheduleDays.includes(weekday)))
    }
    const data = await fetchAllRows(() =>
      supabase.from('students').select(SELECT)
        .eq('archived', false).eq('deleted', false)
        .filter('schedule_days', 'cs', `{${weekday}}`)
        .order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getArchived() {
    if (isDemoMode) {
      const all = await api.get('students')
      return stitchParents(all.filter(s => s.archived && !s.deleted))
    }
    const data = await fetchAllRows(() =>
      supabase.from('students').select(SELECT)
        .eq('archived', true).eq('deleted', false)
        .order('grade').order('name').order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async getDeleted() {
    if (isDemoMode) {
      const all = await api.get('students')
      return stitchParents(all.filter(s => s.deleted))
    }
    const data = await fetchAllRows(() =>
      supabase.from('students').select(SELECT)
        .eq('deleted', true)
        .order('grade').order('name').order('id', { ascending: true })
    )
    return data.map(toApp)
  },

  async create(data) {
    if (isDemoMode) {
      const created = await api.post('students', { ...toCleanDemo(data), archived: false, deleted: false })
      return (await stitchParents([created]))[0]
    }
    const { data: result, error } = await supabase.from('students')
      .insert(toDb(data)).select(SELECT).single()
    if (error) throw error
    return toApp(result)
  },

  async update(id, data) {
    if (isDemoMode) {
      const updated = await api.put('students', id, toCleanDemo(data))
      return (await stitchParents([updated]))[0]
    }
    const { data: result, error } = await supabase.from('students')
      .update(toDb(data)).eq('id', id).select(SELECT).single()
    if (error) throw error
    return toApp(result)
  },

  async archive(id) {
    if (isDemoMode) return api.put('students', id, { archived: true })
    const { error } = await supabase.from('students').update({ archived: true }).eq('id', id)
    if (error) throw error
  },

  async unarchive(id) {
    if (isDemoMode) return api.put('students', id, { archived: false })
    const { error } = await supabase.from('students').update({ archived: false }).eq('id', id)
    if (error) throw error
  },

  async softDelete(id) {
    if (isDemoMode) return api.put('students', id, { deleted: true, archived: false })
    const { error } = await supabase.from('students').update({ deleted: true }).eq('id', id)
    if (error) throw error
  },

  async restore(id) {
    if (isDemoMode) return api.put('students', id, { deleted: false, archived: false })
    const { error } = await supabase.from('students').update({ deleted: false }).eq('id', id)
    if (error) throw error
  },

  async permanentDelete(id) {
    if (isDemoMode) return api.remove('students', id)
    const { error } = await supabase.from('students').delete().eq('id', id)
    if (error) throw error
  },

  // 全體在籍學生升一級：9 年級移至封存、1～8 年級 +1、6 升 7 自動清空就讀學校，並記錄 Log
  async promoteAll(note = '') {
    const cleanNote = (note || '').trim()
    if (isDemoMode) {
      const details = []
      let promotedCount = 0
      let archivedCount = 0
      await api.mutate('students', list => {
        const active = list
          .filter(s => !s.archived && !s.deleted)
          .sort((a, b) =>
            a.grade !== b.grade
              ? a.grade - b.grade
              : a.name.localeCompare(b.name, 'zh-TW')
          )
        for (const s of active) {
          if (s.grade >= 9) {
            details.push({
              studentId: s.id,
              name: s.name,
              fromGrade: s.grade,
              toGrade: s.grade,
              action: 'archived',
              clearedSchool: ''
            })
            s.archived = true
            archivedCount++
          } else {
            const clearedSchool = s.grade === 6 && s.school ? s.school : ''
            details.push({
              studentId: s.id,
              name: s.name,
              fromGrade: s.grade,
              toGrade: s.grade + 1,
              action: 'promoted',
              clearedSchool
            })
            if (s.grade === 6) s.school = ''
            s.grade += 1
            promotedCount++
          }
        }
      })
      if (!promotedCount && !archivedCount) {
        return logToApp({ id: null, note: cleanNote, promotedCount: 0, archivedCount: 0, details: [], createdAt: new Date().toISOString() })
      }
      const created = await api.post('promotionLogs', {
        note: cleanNote,
        promotedCount,
        archivedCount,
        details,
        createdAt: new Date().toISOString()
      })
      return logToApp(created)
    }

    const { data, error } = await supabase.rpc('promote_all_students', { p_note: cleanNote })
    if (error) throw error
    return logToApp(data)
  },

  async getPromotionLogs() {
    if (isDemoMode) {
      const all = await api.get('promotionLogs')
      return all
        .slice()
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .map(logToApp)
    }
    const data = await fetchAllRows(() =>
      supabase.from('promotion_logs').select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
    )
    return data.map(logToApp)
  }
}

const logToApp = row => ({
  id: row.id,
  note: row.note ?? '',
  promotedCount: row.promoted_count ?? row.promotedCount ?? 0,
  archivedCount: row.archived_count ?? row.archivedCount ?? 0,
  details: Array.isArray(row.details) ? row.details : [],
  createdAt: fmtDT(row.created_at ?? row.createdAt)
})

// demo 寫入只保留正規化欄位，不存 parentName/phone（避免反正規化複本）
function toCleanDemo(data) {
  return {
    name: data.name,
    grade: data.grade,
    school: data.school ?? '',
    parentId: data.parentId,
    scheduleDays: normalizeDays(data.scheduleDays),
    notes: data.notes ?? '',
    ...(data.archived !== undefined ? { archived: data.archived } : {}),
    ...(data.deleted !== undefined ? { deleted: data.deleted } : {})
  }
}
