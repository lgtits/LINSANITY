import { createClient } from '@supabase/supabase-js'
import config from '../../config.json'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

export const isDemoMode = config.demoMode === true

/**
 * 自動分頁抓齊 Supabase 查詢結果（突破 PostgREST 單次預設 1000 筆上限）。
 * buildQuery 應包含穩定排序（含主鍵）避免跨頁重複或漏筆。
 */
export async function fetchAllRows(buildQuery, pageSize = 1000) {
  const all = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) throw error
    if (!data || !data.length) break
    all.push(...data)
    if (data.length < pageSize) break
  }
  return all
}
