import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

export function usernameToEmail(username) {
  return `${username.trim().toLowerCase()}@coinflip.fake`
}

export function friendlyError(error) {
  if (!error) return 'Something went wrong. Please try again.'
  const msg = error.message ?? String(error)

  if (msg.includes('Invalid login credentials')) return 'Incorrect username or password.'
  if (msg.includes('User already registered')) return 'This username is already taken.'
  if (msg.includes('Password should be at least')) return 'Password must be at least 6 characters.'
  if (msg.includes('duplicate key') || msg.includes('users_profile_username_key')) {
    return 'This username is already taken.'
  }
  if (msg.includes('Insufficient balance')) return 'Insufficient balance.'
  if (msg.includes('Not friends') || msg.includes('accepted friends')) {
    return 'You can only send coins to accepted friends.'
  }
  if (msg.includes('Amount must be positive') || msg.includes('Invalid bet amount')) {
    return 'Enter a valid amount.'
  }
  if (msg.includes('Direct balance updates')) return 'Something went wrong. Please try again.'
  if (msg.includes('Not authenticated')) return 'Please log in again.'

  return msg.length > 120 ? 'Something went wrong. Please try again.' : msg
}
