// Supabase Edge Function: send-broadcast
// 前端 invoke 這支 → 逐位打 LINE push API → 收集成功/失敗 → 寫 broadcast_logs → 回摘要
//
// 需要的 secrets：
//   LINE_CHANNEL_ACCESS_TOKEN   （LINE Developers 的 Messaging API channel token）
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY  （Edge Function 自動注入，不用手動設）
//
// 尚未設定 LINE token 時，會以「模擬」模式回傳（status: 'simulated'），方便先測整條流程。

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const LINE_TOKEN = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// 台灣本地時間帶時區 "YYYY-MM-DD HH:mm+08:00"，PostgreSQL 才能正確轉 UTC 存入
function nowTaipei() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + '+08:00'
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

// 打 LINE push API，回傳 { ok, error? }
async function pushToLine(to: string, text: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${LINE_TOKEN}`,
      },
      body: JSON.stringify({ to, messages: [{ type: 'text', text }] }),
    })
    if (resp.ok) return { ok: true }
    const body = await resp.text()
    return { ok: false, error: `LINE ${resp.status}: ${body.slice(0, 300)}` }
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 300) }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const { type, records } = await req.json()
    if (!Array.isArray(records) || records.length === 0) {
      return json({ error: '沒有收件人' }, 400)
    }

    // 分批並行發送（每次最多 10 筆），避免人數多時串行發送造成 Edge Function 逾時
    const BATCH_SIZE = 10
    const results = new Array(records.length)
    const notifiedTxIdSet = new Set<string>()
    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const slice = records.slice(i, i + BATCH_SIZE)
      const batchResults = await Promise.all(
        slice.map(async (r) => {
          const { transactionIds, ...logRecord } = r
          if (!logRecord.lineUserId) {
            return { result: { ...logRecord, status: 'failed', error: '未填 LINE ID' }, txIds: [] }
          }
          if (!LINE_TOKEN) {
            return {
              result: { ...logRecord, status: 'simulated' }, // 尚未接 LINE token
              txIds: Array.isArray(transactionIds) ? transactionIds : [],
            }
          }
          const res = await pushToLine(logRecord.lineUserId, logRecord.message)
          return res.ok
            ? {
                result: { ...logRecord, status: 'success' },
                txIds: Array.isArray(transactionIds) ? transactionIds : [],
              }
            : {
                result: { ...logRecord, status: 'failed', error: res.error },
                txIds: [],
              }
        }),
      )
      for (let j = 0; j < batchResults.length; j++) {
        results[i + j] = batchResults[j].result
        for (const txId of batchResults[j].txIds) {
          if (typeof txId === 'string' && txId) notifiedTxIdSet.add(txId)
        }
      }
    }

    const successCount = results.filter((r) => r.status === 'success' || r.status === 'simulated').length
    const failCount = results.length - successCount
    const sentAt = nowTaipei()

    // 由 Edge Function（service role）寫 log，紀錄真實結果
    const sb = createClient(SUPABASE_URL, SERVICE_KEY)
    const { data: log, error } = await sb
      .from('broadcast_logs')
      .insert({
        type,
        sent_at: sentAt,
        recipient_count: results.length,
        success_count: successCount,
        fail_count: failCount,
        records: results,
      })
      .select()
      .single()
    if (error) return json({ error: error.message }, 500)

    // 帳務通知成功送出後，將涵蓋的交易紀錄標記為已通知（僅更新尚未標記的筆數）
    let notifiedMarked = true
    if (type === 'expense' && notifiedTxIdSet.size > 0) {
      const allIds = Array.from(notifiedTxIdSet)
      const CHUNK_SIZE = 200
      for (let i = 0; i < allIds.length; i += CHUNK_SIZE) {
        const chunk = allIds.slice(i, i + CHUNK_SIZE)
        const { error: markErr } = await sb
          .from('meal_transactions')
          .update({ notified_at: sentAt })
          .in('id', chunk)
          .is('notified_at', null)
        if (markErr) {
          notifiedMarked = false
          console.error('Failed to mark meal_transactions notified_at:', markErr.message)
        }
      }
    }

    return json({ successCount, failCount, simulated: !LINE_TOKEN, log, notifiedMarked })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
