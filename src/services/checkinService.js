import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'
import { toNonNegNum, toPosInt } from '../lib/money'

const VALID_MODES = new Set(['threshold', 'monthly', 'daily', 'mixed'])

const normalizeDayList = list =>
  Array.isArray(list)
    ? [...new Set(list.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 31))].sort((a, b) => a - b)
    : []

const normalizeMealFee = m => ({
  amount: toNonNegNum(m?.amount, 0),
  billingType: m?.billingType === 'daily' ? 'daily' : 'monthly'
})

const normalizeClassTypes = list =>
  Array.isArray(list)
    ? list.map(ct => {
        const legacyMode = ct.billingType === 'daily' ? 'daily' : 'monthly'
        const billingMode = VALID_MODES.has(ct.billingMode) ? ct.billingMode : legacyMode
        const flat = toNonNegNum(ct.flat ?? ct.amount, 0)
        const daily = toNonNegNum(ct.daily ?? (billingMode === 'daily' ? ct.amount : 0), 0)
        return {
          id: String(ct.id),
          name: String(ct.name || ''),
          color: String(ct.color || 'primary'),
          billingMode,
          flat,
          flatMeal: toNonNegNum(ct.flatMeal, flat),
          daily,
          dailyMeal: toNonNegNum(ct.dailyMeal, daily),
          fullDaily: toNonNegNum(ct.fullDaily, 0),
          halfDaily: toNonNegNum(ct.halfDaily, 0)
        }
      })
    : []

const normalizeExtraServicesDef = list =>
  Array.isArray(list)
    ? list.map(es => ({
        id: String(es.id),
        name: String(es.name || ''),
        amount: toNonNegNum(es.amount, 0),
        multiPerson: Boolean(es.multiPerson)
      }))
    : []

const normalizeStudentExtraServices = list =>
  Array.isArray(list)
    ? list
        .filter(item => item != null && (typeof item === 'string' ? item !== '' : item.id != null && item.id !== ''))
        .map(item =>
          typeof item === 'string'
            ? { id: item, qty: 1 }
            : { id: String(item.id), qty: toPosInt(item.qty, 1) }
        )
    : []

const recordToApp = r => {
  const classSynced = Boolean(r.class_synced)
  const classType = r.class_type || ''
  const withMeal = Boolean(r.with_meal)
  const plannedClassType = r.planned_class_type !== undefined && r.planned_class_type !== null
    ? (r.planned_class_type || (classSynced ? '' : classType))
    : classType
  const plannedWithMeal = r.planned_with_meal !== undefined && r.planned_with_meal !== null
    ? Boolean(r.planned_with_meal)
    : withMeal
  return {
    plannedClassType,
    plannedWithMeal,
    classSynced,
    classType,
    withMeal,
    plannedExtraServices: normalizeStudentExtraServices(r.planned_extra_services),
    plannedRecords: r.planned_records || {},
    extraServices: normalizeStudentExtraServices(r.extra_services),
    extraServicesSynced: Boolean(r.extra_services_synced),
    records: r.records || {}
  }
}

const monthToApp = r => ({
  enableClass: Boolean(r?.enable_class),
  enableMeal: Boolean(r?.enable_meal),
  enableBilling: Boolean(r?.enable_billing),
  absentThreshold: toNonNegNum(r?.absent_threshold, 7),
  holidayDays: normalizeDayList(r?.holiday_days),
  workdayDays: normalizeDayList(r?.workday_days),
  classTypes: normalizeClassTypes(r?.class_types),
  mealFee: normalizeMealFee(r?.meal_fee),
  extraServices: normalizeExtraServicesDef(r?.extra_services)
})

const cleanEntry = entry => {
  const classSynced = Boolean(entry.classSynced)
  const classType = entry.classType || ''
  const withMeal = Boolean(entry.withMeal)
  const plannedClassType = entry.plannedClassType !== undefined
    ? (entry.plannedClassType || '')
    : classType
  const plannedWithMeal = entry.plannedWithMeal !== undefined
    ? Boolean(entry.plannedWithMeal)
    : withMeal
  return {
    plannedClassType,
    plannedWithMeal,
    classSynced,
    classType: classSynced ? classType : plannedClassType,
    withMeal: classSynced ? withMeal : plannedWithMeal,
    plannedExtraServices: normalizeStudentExtraServices(entry.plannedExtraServices),
    plannedRecords: entry.plannedRecords || {},
    extraServices: normalizeStudentExtraServices(entry.extraServices),
    extraServicesSynced: Boolean(entry.extraServicesSynced),
    records: entry.records || {}
  }
}

export const checkinService = {
  async getMonthConfig(monthKey) {
    if (isDemoMode) {
      const all = await api.get('checkinMonths')
      const cfg = all[monthKey]
      return {
        enableClass: Boolean(cfg?.enableClass),
        enableMeal: Boolean(cfg?.enableMeal),
        enableBilling: Boolean(cfg?.enableBilling),
        absentThreshold: toNonNegNum(cfg?.absentThreshold, 7),
        holidayDays: normalizeDayList(cfg?.holidayDays),
        workdayDays: normalizeDayList(cfg?.workdayDays),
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
      absentThreshold: toNonNegNum(cfg.absentThreshold, 7),
      holidayDays: normalizeDayList(cfg.holidayDays),
      workdayDays: normalizeDayList(cfg.workdayDays),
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
    const data = await fetchAllRows(() =>
      supabase
        .from('checkin_records')
        .select('*')
        .eq('month_key', monthKey)
        .order('student_id', { ascending: true })
    )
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
          planned_class_type: clean.plannedClassType,
          planned_with_meal: clean.plannedWithMeal,
          class_synced: clean.classSynced,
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
        planned_class_type: clean.plannedClassType,
        planned_with_meal: clean.plannedWithMeal,
        class_synced: clean.classSynced,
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
