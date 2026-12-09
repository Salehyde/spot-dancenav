import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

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
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUp: (email, password, displayName) =>
      supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } }),
    signInWithGoogle: () =>
      supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }),
    signOut: () => supabase.auth.signOut(),
  }
}
