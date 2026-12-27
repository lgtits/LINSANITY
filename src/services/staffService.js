import { api } from '../lib/api'
import { supabase, isDemoMode } from '../lib/supabase'

const toApp = r => ({
  id: r.id,
  name: r.name || '',
  phone: r.phone || '',
  notes: r.notes || ''
})

export const staffService = {
  async getAll() {
    if (isDemoMode) {
      const data = await api.get('staff')
      return data.map(toApp)
    }
    const { data, error } = await supabase
      .from('staff')
      .select('*')
      .order('created_at', { ascending: true })
    if (error) throw error
    return data.map(toApp)
  },

  async create(data) {
    const payload = {
      name: data.name.trim(),
      phone: (data.phone || '').trim(),
      notes: (data.notes || '').trim()
    }
    if (isDemoMode) return toApp(await api.post('staff', payload))
    const { data: result, error } = await supabase
      .from('staff')
      .insert(payload)
      .select()
      .single()
    if (error) throw error
    return toApp(result)
  },

  async update(id, data) {
    const payload = {
      name: data.name.trim(),
      phone: (data.phone || '').trim(),
      notes: (data.notes || '').trim()
    }
    if (isDemoMode) return toApp(await api.put('staff', id, payload))
    const { data: result, error } = await supabase
      .from('staff')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return toApp(result)
  },

  async remove(id) {
    if (isDemoMode) return api.remove('staff', id)
    const { error } = await supabase.from('staff').delete().eq('id', id)
    if (error) throw error
  }
}
