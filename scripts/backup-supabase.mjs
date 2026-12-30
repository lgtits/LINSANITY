// 備份：把 Supabase 所有表 dump 成 JSON，預設覆寫 backups/latest/（由 Git 歷史保留各版本）
// 用法：
//   node scripts/backup-supabase.mjs                    → 寫入 backups/latest/
//   node scripts/backup-supabase.mjs --out backups/foo  → 寫入指定資料夾
//   node scripts/backup-supabase.mjs --stamped          → 寫入 backups/backup-<時間>/
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

let supabaseUrl = process.env.VITE_SUPABASE_URL
let supabaseKey = process.env.VITE_SUPABASE_ANON_KEY
if (!supabaseUrl) {
  const env = {}
  for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim()
  }
  supabaseUrl = env.VITE_SUPABASE_URL
  supabaseKey = env.VITE_SUPABASE_ANON_KEY
}
const sb = createClient(supabaseUrl, supabaseKey)

// [tableName, orderByColumns[]]：固定依主鍵排序，確保分頁不漏筆且 Git diff 穩定
const TABLES = [
  ['parents', ['id']],
  ['students', ['id']],
  ['staff', ['id']],
  ['restaurants', ['id']],
  ['menu_items', ['id']],
  ['orders', ['id']],
  ['order_items', ['id']],
  ['meal_transactions', ['id']],
  ['tuition_rates', ['month_key']],
  ['tuition_enrollments', ['month_key', 'student_id']],
  ['tuition_attendance', ['month_key', 'student_id']],
  ['attendance_logs', ['month_key', 'student_id']],
  ['checkin_months', ['month_key']],
  ['checkin_records', ['month_key', 'student_id']],
  ['broadcast_templates', ['id']],
  ['broadcast_logs', ['id']],
  ['line_contacts', ['user_id']],
  ['promotion_logs', ['id']],
]

// 分頁抓全部（PostgREST 單次上限 1000，搭配主鍵排序避免跨頁漏筆／重複）
async function fetchAll(table, orderCols) {
  const out = []
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select('*')
    for (const col of orderCols) q = q.order(col, { ascending: true })
    const { data, error } = await q.range(from, from + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    if (!data || !data.length) break
    out.push(...data)
    if (data.length < 1000) break
  }
  return out
}

const args = process.argv.slice(2)
const outIdx = args.indexOf('--out')
let targetRel = 'backups/latest'
if (outIdx !== -1 && args[outIdx + 1]) {
  targetRel = args[outIdx + 1]
} else if (args.includes('--stamped')) {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
  targetRel = `backups/backup-${stamp}`
}

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const targetDir = resolve(rootDir, targetRel)

// 先完整抓取到記憶體，全部成功後才覆寫目錄，避免中途失敗留下殘檔
const dump = []
let total = 0
for (const [t, orderCols] of TABLES) {
  const rows = await fetchAll(t, orderCols)
  dump.push([t, rows])
  total += rows.length
  console.log(`  ${t}: ${rows.length} 筆`)
}

rmSync(targetDir, { recursive: true, force: true })
mkdirSync(targetDir, { recursive: true })
for (const [t, rows] of dump) {
  writeFileSync(resolve(targetDir, `${t}.json`), JSON.stringify(rows, null, 2) + '\n', 'utf8')
}
console.log(`\n✅ 備份完成，共 ${total} 筆 → ${targetRel}/`)
