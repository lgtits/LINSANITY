import { api } from '../lib/api'
import { supabase, isDemoMode, fetchAllRows } from '../lib/supabase'

const toApp = r => ({
  userId: r.user_id,
  displayName: r.display_name ?? '',
  pictureUrl: r.picture_url ?? '',
  lastMessage: r.last_message ?? '',
  linkedParentId: r.linked_parent_id ?? null,
  linkedRestaurantId: r.linked_restaurant_id ?? null,
  isFollowing: r.is_following !== false,
  unfollowedAt: r.unfollowed_at ?? null,
  notes: r.notes ?? '',
})

const normalizeDemo = r => ({
  ...r,
  linkedParentId: r.linkedParentId ?? null,
  linkedRestaurantId: r.linkedRestaurantId ?? null,
  isFollowing: r.isFollowing !== false,
  unfollowedAt: r.unfollowedAt ?? null,
  notes: r.notes ?? '',
})

export const lineContactService = {
  async getAll() {
    if (isDemoMode) return (await api.get('lineContacts')).map(normalizeDemo)
    const data = await fetchAllRows(() =>
      supabase.from('line_contacts').select('*')
        .order('updated_at', { ascending: false })
        .order('user_id', { ascending: true })
    )
    return data.map(toApp)
  },

  // 綁定：把聯絡人連到家長（一個家長只綁一個 userId，先清掉舊的）
  async link(userId, parentId) {
    if (isDemoMode) {
      await api.mutate('lineContacts', rows => {
        for (const c of rows) if (c.linkedParentId === parentId) c.linkedParentId = null
        const c = rows.find(x => x.userId === userId)
        if (c) c.linkedParentId = parentId
      })
      return
    }
    await supabase.from('line_contacts').update({ linked_parent_id: null }).eq('linked_parent_id', parentId)
    const { error } = await supabase.from('line_contacts').update({ linked_parent_id: parentId }).eq('user_id', userId)
    if (error) throw error
  },

  async unlink(userId) {
    if (isDemoMode) {
      await api.mutate('lineContacts', rows => {
        const c = rows.find(x => x.userId === userId)
        if (c) c.linkedParentId = null
      })
      return
    }
    const { error } = await supabase.from('line_contacts').update({ linked_parent_id: null }).eq('user_id', userId)
    if (error) throw error
  },

  // 綁定：把聯絡人連到餐廳（一間餐廳只綁一個 userId，先清掉舊的）
  async linkRestaurant(userId, restaurantId) {
    if (isDemoMode) {
      await api.mutate('lineContacts', rows => {
        for (const c of rows) if (c.linkedRestaurantId === restaurantId) c.linkedRestaurantId = null
        const c = rows.find(x => x.userId === userId)
        if (c) c.linkedRestaurantId = restaurantId
      })
      return
    }
    await supabase.from('line_contacts').update({ linked_restaurant_id: null }).eq('linked_restaurant_id', restaurantId)
    const { error } = await supabase.from('line_contacts').update({ linked_restaurant_id: restaurantId }).eq('user_id', userId)
    if (error) throw error
  },

  async unlinkRestaurant(restaurantId) {
    if (isDemoMode) {
      await api.mutate('lineContacts', rows => {
        for (const c of rows) if (c.linkedRestaurantId === restaurantId) c.linkedRestaurantId = null
      })
      return
    }
    const { error } = await supabase.from('line_contacts').update({ linked_restaurant_id: null }).eq('linked_restaurant_id', restaurantId)
    if (error) throw error
  },

  async updateNotes(userId, notes) {
    const clean = (notes ?? '').trim()
    if (isDemoMode) {
      await api.mutate('lineContacts', rows => {
        const c = rows.find(x => x.userId === userId)
        if (c) c.notes = clean
      })
      return
    }
    const { error } = await supabase
      .from('line_contacts')
      .update({ notes: clean, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
    if (error) throw error
  },
}
