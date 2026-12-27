import { useEffect, useState } from 'react'
import { openedFromRecoveryLink, supabase } from '../lib/supabase'

// Set when someone actually signs in, so the welcome message shows once
// (and not every time a returning visitor's session is restored).
export const WELCOME_KEY = 'ds-welcome'
const flagWelcome = (on) => {
  try { on ? sessionStorage.setItem(WELCOME_KEY, '1') : sessionStorage.removeItem(WELCOME_KEY) } catch { /* private mode */ }
}

// Set while someone arrived through a password-reset link and hasn't chosen a new password yet.
// Kept in sessionStorage so a page refresh can't skip the step.
export const RECOVERY_KEY = 'ds-recovery'
const readRecovery = () => { try { return sessionStorage.getItem(RECOVERY_KEY) === '1' } catch { return false } }
const writeRecovery = (on) => {
  try { on ? sessionStorage.setItem(RECOVERY_KEY, '1') : sessionStorage.removeItem(RECOVERY_KEY) } catch { /* private mode */ }
}
if (openedFromRecoveryLink) writeRecovery(true)

const NO_INVITE = { pending: false, expires_at: null }

async function fetchProfile(id) {
  const [p, i] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).single(),
    supabase.rpc('my_invite_status'),
  ])
  const row = Array.isArray(i.data) ? i.data[0] : i.data
  return { profile: p.data ?? null, invite: i.error ? NO_INVITE : (row ?? NO_INVITE) }
}

export function useAuth() {
  const [session, setSession] = useState(undefined) // undefined = still loading
  const [profile, setProfile] = useState(null)
  const [invite, setInvite] = useState(null)         // { pending, expires_at }: an admin invite waiting for a new password
  const [profileFor, setProfileFor] = useState(null) // user id whose profile has finished loading
  const [recovery, setRecovery] = useState(readRecovery)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') { writeRecovery(true); setRecovery(true) }
      if (event === 'SIGNED_OUT') { writeRecovery(false); setRecovery(false) }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) { setProfile(null); setInvite(null); setProfileFor(null); return }
    let alive = true
    fetchProfile(userId).then((r) => {
      if (!alive) return
      setProfile(r.profile); setInvite(r.invite); setProfileFor(userId)
    })
    return () => { alive = false }
  }, [userId])

  const role = profile?.role
  return {
    // true once we know who the visitor is AND what their role is
    ready: session !== undefined && (!userId || profileFor === userId),
    user: session?.user ?? null,
    profile,
    invite,
    recovery, // true until a password-reset link has been used to choose a new password
    finishRecovery: () => { writeRecovery(false); setRecovery(false) },
    // An invited admin has no admin powers until they have chosen their own password
    isAdmin: (role === 'admin' || role === 'superadmin') && !invite?.pending,
    isSuper: role === 'superadmin',
    refresh: async () => {
      if (!userId) return
      const r = await fetchProfile(userId)
      setProfile(r.profile); setInvite(r.invite)
    },
    signIn: async (email, password) => {
      const res = await supabase.auth.signInWithPassword({ email, password })
      if (!res.error) flagWelcome(true)
      return res
    },
    signUp: async (email, password, displayName) => {
      const res = await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
      if (!res.error && res.data?.session) flagWelcome(true)
      return res
    },
    signInWithGoogle: async () => {
      flagWelcome(true) // the page reloads after Google, so remember it across the redirect
      const res = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
      if (res.error) flagWelcome(false)
      return res
    },
    signOut: () => { flagWelcome(false); writeRecovery(false); setRecovery(false); return supabase.auth.signOut() },
  }
}
