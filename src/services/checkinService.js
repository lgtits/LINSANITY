import { api } from '../lib/api'
import { supabase, isDemoMode } from '../lib/supabase'

const VALID_MODES = new Set(['threshold', 'monthly', 'daily', 'mixed'])

const normalizeMealFee = m => ({
  amount: Number(m?.amount || 0),
  billingType: m?.billingType === 'daily' ? 'daily' : 'monthly'
})

const normalizeClassTypes = list =>
  Array.isArray(list)
    ? list.map(ct => {
        const legacyMode = ct.billingType === 'daily' ? 'daily' : 'monthly'
        const billingMode = VALID_MODES.has(ct.billingMode) ? ct.billingMode : legacyMode
        const flat = Number(ct.flat ?? ct.amount ?? 0)
        const daily = Number(ct.daily ?? (billingMode === 'daily' ? ct.amount : 0) ?? 0)
        return {
          id: String(ct.id),
          name: String(ct.name || ''),
          color: String(ct.color || 'primary'),
          billingMode,
          flat,
          flatMeal: Number(ct.flatMeal ?? flat),
          daily,
          dailyMeal: Number(ct.dailyMeal ?? daily),
          fullDaily: Number(ct.fullDaily || 0),
          halfDaily: Number(ct.halfDaily || 0)
        }
      })
    : []

const normalizeExtraServicesDef = list =>
  Array.isArray(list)
    ? list.map(es => ({
        id: String(es.id),
        name: String(es.name || ''),
        amount: Number(es.amount || 0),
        multiPerson: Boolean(es.multiPerson)
      }))
    : []

const normalizeStudentExtraServices = list =>
  Array.isArray(list)
    ? list
        .map(item =>
          typeof item === 'string'
            ? { id: item, qty: 1 }
            : { id: String(item.id), qty: Math.max(1, Number(item.qty || 1)) }
        )
        .filter(item => item.id)
    : []

const recordToApp = r => ({
  classType: r.class_type || '',
  withMeal: Boolean(r.with_meal),
  plannedExtraServices: normalizeStudentExtraServices(r.planned_extra_services),
  plannedRecords: r.planned_records || {},
  extraServices: normalizeStudentExtraServices(r.extra_services),
  extraServicesSynced: Boolean(r.extra_services_synced),
  records: r.records || {}
})

const monthToApp = r => ({
  enableClass: Boolean(r?.enable_class),
  enableMeal: Boolean(r?.enable_meal),
  enableBilling: Boolean(r?.enable_billing),
  absentThreshold: Number(r?.absent_threshold ?? 7),
  holidayDays: Array.isArray(r?.holiday_days) ? r.holiday_days : [],
  workdayDays: Array.isArray(r?.workday_days) ? r.workday_days : [],
  classTypes: normalizeClassTypes(r?.class_types),
  mealFee: normalizeMealFee(r?.meal_fee),
  extraServices: normalizeExtraServicesDef(r?.extra_services)
})

const cleanEntry = entry => ({
  classType: entry.classType || '',
  withMeal: Boolean(entry.withMeal),
  plannedExtraServices: normalizeStudentExtraServices(entry.plannedExtraServices),
  plannedRecords: entry.plannedRecords || {},
  extraServices: normalizeStudentExtraServices(entry.extraServices),
  extraServicesSynced: Boolean(entry.extraServicesSynced),
  records: entry.records || {}
})

export const checkinService = {
  async getMonthConfig(monthKey) {
    if (isDemoMode) {
      const all = await api.get('checkinMonths')
      const cfg = all[monthKey]
      return {
        enableClass: Boolean(cfg?.enableClass),
        enableMeal: Boolean(cfg?.enableMeal),
        enableBilling: Boolean(cfg?.enableBilling),
        absentThreshold: Number(cfg?.absentThreshold ?? 7),
        holidayDays: Array.isArray(cfg?.holidayDays) ? cfg.holidayDays : [],
        workdayDays: Array.isArray(cfg?.workdayDays) ? cfg.workdayDays : [],
        classTypes: normalizeClassTypes(cfg?.classTypes),
        mealFee: normalizeMealFee(cfg?.mealFee),
        extraServices: normalizeExtraServicesDef(cfg?.extraServices)
      }
    }
    const { data, error } = await supabase
      .from('checkin_months')
      .select('*')
      .eq('month_key', monthKey)
      .maybeSingle()
    if (error) throw error
    return monthToApp(data)
  },

  async saveMonthConfig(monthKey, cfg) {
    const clean = {
      enableClass: Boolean(cfg.enableClass),
      enableMeal: Boolean(cfg.enableMeal),
      enableBilling: Boolean(cfg.enableBilling),
      absentThreshold: Math.max(0, Number(cfg.absentThreshold ?? 7)),
      holidayDays: Array.isArray(cfg.holidayDays) ? [...cfg.holidayDays] : [],
      workdayDays: Array.isArray(cfg.workdayDays) ? [...cfg.workdayDays] : [],
      classTypes: normalizeClassTypes(cfg.classTypes),
      mealFee: normalizeMealFee(cfg.mealFee),
      extraServices: normalizeExtraServicesDef(cfg.extraServices)
    }
    if (isDemoMode) {
      await api.mutate('checkinMonths', data => {
        data[monthKey] = clean
      })
      return
    }
    const { error } = await supabase
      .from('checkin_months')
      .upsert(
        {
          month_key: monthKey,
          enable_class: clean.enableClass,
          enable_meal: clean.enableMeal,
          enable_billing: clean.enableBilling,
          absent_threshold: clean.absentThreshold,
          holiday_days: clean.holidayDays,
          workday_days: clean.workdayDays,
          class_types: clean.classTypes,
          meal_fee: clean.mealFee,
          extra_services: clean.extraServices,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'month_key' }
      )
    if (error) throw error
  },

  async getRecords(monthKey) {
    if (isDemoMode) {
      const all = await api.get('checkinRecords')
      const raw = all[monthKey] || {}
      const map = {}
      for (const [sid, r] of Object.entries(raw)) {
        map[sid] = cleanEntry(r)
      }
      return map
    }
    const { data, error } = await supabase
      .from('checkin_records')
      .select('*')
      .eq('month_key', monthKey)
    if (error) throw error
    const map = {}
    for (const r of data) map[r.student_id] = recordToApp(r)
    return map
  },

  async upsertRecord(monthKey, studentId, entry) {
    const clean = cleanEntry(entry)
    if (isDemoMode) {
      await api.mutate('checkinRecords', data => {
        if (!data[monthKey]) data[monthKey] = {}
        data[monthKey][studentId] = clean
      })
      return
    }
    const { error } = await supabase
      .from('checkin_records')
      .upsert(
        {
          month_key: monthKey,
          student_id: studentId,
          class_type: clean.classType,
          with_meal: clean.withMeal,
          planned_extra_services: clean.plannedExtraServices,
          planned_records: clean.plannedRecords,
          extra_services: clean.extraServices,
          extra_services_synced: clean.extraServicesSynced,
          records: clean.records,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'month_key,student_id' }
      )
    if (error) throw error
  },

  async batchUpsertRecords(monthKey, entries) {
    // entries: [{ studentId, ...entry }]
    if (!entries.length) return
    if (isDemoMode) {
      await api.mutate('checkinRecords', data => {
        if (!data[monthKey]) data[monthKey] = {}
        for (const e of entries) {
          data[monthKey][e.studentId] = cleanEntry(e)
        }
      })
      return
    }
    const now = new Date().toISOString()
    const rows = entries.map(e => {
      const clean = cleanEntry(e)
      return {
        month_key: monthKey,
        student_id: e.studentId,
        class_type: clean.classType,
        with_meal: clean.withMeal,
        planned_extra_services: clean.plannedExtraServices,
        planned_records: clean.plannedRecords,
        extra_services: clean.extraServices,
        extra_services_synced: clean.extraServicesSynced,
        records: clean.records,
        updated_at: now
      }
    })
    const { error } = await supabase
      .from('checkin_records')
      .upsert(rows, { onConflict: 'month_key,student_id' })
    if (error) throw error
  }
}
