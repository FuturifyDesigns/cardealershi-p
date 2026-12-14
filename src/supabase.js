import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
export const useSupabase = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = useSupabase
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'motorhouse-staff',
      },
    })
  : null

export const publicSupabase = useSupabase
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'motorhouse-public',
      },
    })
  : null

export function storagePublicUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path) || path.startsWith('/cars/')) return path
  const { data } = supabase.storage.from('vehicle-photos').getPublicUrl(path.replace(/^vehicle-photos\//, ''))
  return data.publicUrl
}
