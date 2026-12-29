// Supabase Edge Function: line-webhook
// LINE 在用戶「加好友 / 傳訊息」時 POST 到這裡 → 取 userId + 暱稱 → 存進 line_contacts
// 後台再到「家長管理」把聯絡人綁定到家長。
//
// 需要的 secrets：
//   LINE_CHANNEL_ACCESS_TOKEN  （取得 profile / 回覆訊息）
//   LINE_CHANNEL_SECRET        （驗證 webhook 簽章）
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY （自動注入）
//
// ⚠️ 部署時要關閉 JWT 驗證（LINE 不會帶 Supabase token）：
//     npx supabase functions deploy line-webhook --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const TOKEN = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN') ?? ''
const SECRET = Deno.env.get('LINE_CHANNEL_SECRET') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// 驗證 x-line-signature = base64(HMAC-SHA256(channelSecret, rawBody))
async function verify(rawBody: string, signature: string): Promise<boolean> {
  if (!SECRET || !signature) return false
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody))
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)))
  return expected === signature
}

async function getProfile(userId: string) {
  try {
    const r = await fetch(`https://api.line.me/v2/bot/profile/${userId}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    })
    if (!r.ok) {
      console.error(`getProfile failed: ${r.status}`, await r.text())
      return null
    }
    return await r.json()
  } catch (e) {
    console.error('getProfile error:', e)
    return null
  }
}

async function replyText(replyToken: string, text: string) {
  try {
    await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ replyToken, messages: [{ type: 'text', text }] }),
    })
  } catch { /* ignore */ }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')

  const rawBody = await req.text()
  const signature = req.headers.get('x-line-signature') ?? ''
  if (!(await verify(rawBody, signature))) {
    return new Response('invalid signature', { status: 401 })
  }

  let events: any[] = []
  try { events = JSON.parse(rawBody).events ?? [] } catch { /* ignore */ }

  // 先回 200 給 LINE，再背景處理（避免 LINE 等太久關閉連線）
  const process = async () => {
    const sb = createClient(SUPABASE_URL, SERVICE_KEY)
    for (const ev of events) {
      const userId = ev?.source?.userId
      if (!userId) continue

      // 取消好友／封鎖：保留資料與綁定紀錄，僅標記為已封鎖
      if (ev.type === 'unfollow') {
        const now = new Date().toISOString()
        await sb.from('line_contacts').update({
          is_following: false,
          unfollowed_at: now,
          updated_at: now,
        }).eq('user_id', userId)
        continue
      }

      if (ev.type !== 'follow' && ev.type !== 'message') continue

      const [profile, { data: existing }] = await Promise.all([
        getProfile(userId),
        sb.from('line_contacts').select('display_name, picture_url, last_message').eq('user_id', userId).maybeSingle(),
      ])
      const textMsg = ev.type === 'message' && ev.message?.type === 'text' ? ev.message.text : null
      await sb.from('line_contacts').upsert({
        user_id: userId,
        display_name: profile?.displayName || existing?.display_name || '',
        picture_url: profile?.pictureUrl || existing?.picture_url || '',
        last_message: textMsg !== null ? textMsg : (existing?.last_message ?? null),
        is_following: true,
        unfollowed_at: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

      if (ev.type === 'follow' && ev.replyToken) {
        await replyText(ev.replyToken, '感謝加入！補習班人員會盡快為您綁定，之後就會在此收到孩子的餐費與課務通知 🙌')
      }
    }
  }

  // EdgeRuntime.waitUntil 讓背景任務在回應後繼續執行
  // @ts-ignore
  if (typeof EdgeRuntime !== 'undefined') {
    EdgeRuntime.waitUntil(process())
  } else {
    await process()
  }

  return new Response('ok')
})
