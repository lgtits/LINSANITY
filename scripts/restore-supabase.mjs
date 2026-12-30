// 還原：把某個備份資料夾的 JSON 寫回 Supabase（依外鍵安全順序分批 upsert）
// 用法：node scripts/restore-supabase.mjs [backups/latest]
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const env = {}
for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim()
}
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)

const folder = process.argv[2] || 'backups/latest'
const rootDir = fileURLToPath(new URL('..', import.meta.url))
const folderDir = resolve(rootDir, folder)

// 依外鍵相依：父表先、子表後。複合主鍵的表用 onConflict 指定。
const TABLES = [
  ['parents', 'id'],
  ['students', 'id'],
  ['staff', 'id'],
  ['restaurants', 'id'],
  ['menu_items', 'id'],
  ['orders', 'id'],
  ['order_items', 'id'],
  ['meal_transactions', 'id'],
  ['tuition_rates', 'month_key'],
  ['tuition_enrollments', 'month_key,student_id'],
  ['tuition_attendance', 'month_key,student_id'],
  ['attendance_logs', 'month_key,student_id'],
  ['checkin_months', 'month_key'],
  ['checkin_records', 'month_key,student_id'],
  ['broadcast_templates', 'id'],
  ['broadcast_logs', 'id'],
  ['line_contacts', 'user_id'],
  ['promotion_logs', 'id'],
]

const CHUNK_SIZE = 500
let total = 0
for (const [t, onConflict] of TABLES) {
  const filePath = resolve(folderDir, `${t}.json`)
  if (!existsSync(filePath)) { console.log(`  ${t}: （無檔案，略過）`); continue }
  const rows = JSON.parse(readFileSync(filePath, 'utf8'))
  if (!rows.length) { console.log(`  ${t}: 0 筆`); continue }
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE)
    const { error } = await sb.from(t).upsert(chunk, { onConflict })
    if (error) { console.error(`  ❌ ${t} (offset ${i}): ${error.message}`); process.exit(1) }
  }
  total += rows.length
  console.log(`  ${t}: ${rows.length} 筆`)
}
console.log(`\n✅ 還原完成，共寫入 ${total} 筆（來源：${folder}）`)
