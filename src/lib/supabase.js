import { createClient } from '@supabase/supabase-js'

// Captured before Supabase tidies the address bar: was this page opened from an emailed link?
const hash = typeof window !== 'undefined' ? window.location.hash : ''
export const openedFromRecoveryLink = /[#&]type=recovery(&|$)/.test(hash)
export const authLinkError = (hash.match(/[#&]error_code=([^&]+)/) || [])[1] ?? '' // e.g. otp_expired

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
