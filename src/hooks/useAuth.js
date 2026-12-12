import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Set when someone actually signs in, so the welcome message shows once
// (and not every time a returning visitor's session is restored).
export const WELCOME_KEY = 'ds-welcome'
const flagWelcome = (on) => {
  try { on ? sessionStorage.setItem(WELCOME_KEY, '1') : sessionStorage.removeItem(WELCOME_KEY) } catch { /* private mode */ }
}

export function useAuth() {
  const [session, setSession] = useState(undefined) // undefined = still loading
  const [profile, setProfile] = useState(null)
  const [profileFor, setProfileFor] = useState(null) // user id whose profile has finished loading

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) { setProfile(null); setProfileFor(null); return }
    let alive = true
    supabase.from('profiles').select('*').eq('id', userId).single()
      .then(({ data }) => { if (alive) { setProfile(data); setProfileFor(userId) } })
    return () => { alive = false }
  }, [userId])

  const role = profile?.role
  return {
    // true once we know who the visitor is AND what their role is
    ready: session !== undefined && (!userId || profileFor === userId),
    user: session?.user ?? null,
    profile,
    isAdmin: role === 'admin' || role === 'superadmin',
    isSuper: role === 'superadmin',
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
    signOut: () => { flagWelcome(false); return supabase.auth.signOut() },
  }
}
