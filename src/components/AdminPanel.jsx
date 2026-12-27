import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from './Toasts'
import { friendlyError } from '../lib/errors'
import { checkDisplayName, checkEmail } from '../lib/validation'
import { formatDMY, formatHM } from '../lib/format'

const when = (iso) => `${formatDMY(iso)} ${formatHM(iso)}`
const isPast = (iso) => new Date(iso) < new Date()

// Talks to the invite service (a Supabase Edge Function); it sends the email and holds the secret key
async function callInvite(body) {
  const { data, error } = await supabase.functions.invoke('invite-admin', { body })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); if (j?.error) msg = j.error } catch { /* keep the generic message */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

export default function AdminPanel({ onClose, selfId }) {
  const toast = useToast()
  const [people, setPeople] = useState([])
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const [invEmail, setInvEmail] = useState('')
  const [invName, setInvName] = useState('')
  const [busy, setBusy] = useState('')            // 'invite' or the id of the person being worked on
  const [fallback, setFallback] = useState(null)  // shown once if the email could not be sent

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_accounts')
    if (error) setError(error.message)
    else { setPeople(data); setError('') }
  }, [])
  useEffect(() => { load() }, [load])

  function report(res, name, email, verb) {
    if (res.emailed) {
      toast.success(`${verb} ${email}. The temporary password works until ${when(res.expiresAt)}.`)
    } else {
      setFallback({ name, email, password: res.tempPassword, expiresAt: res.expiresAt })
      toast.error('The email couldn’t be sent. Send the password to them yourself.')
    }
  }

  async function invite(e) {
    e.preventDefault()
    setError('')
    const em = checkEmail(invEmail)
    if (!em.ok) return setError(em.message)
    const nm = checkDisplayName(invName)
    if (!nm.ok) return setError(nm.message)
    setBusy('invite')
    try {
      const res = await callInvite({ action: 'invite', email: em.value, name: nm.value })
      report(res, nm.value, em.value, 'Invite emailed to')
      setInvEmail(''); setInvName('')
      load()
    } catch (err) {
      setError(err.message)
      toast.error(friendlyError(err, err.message))
    } finally {
      setBusy('')
    }
  }

  async function resend(p) {
    if (!window.confirm(`Send ${p.display_name} a new temporary password? The old one will stop working.`)) return
    setBusy(p.id)
    try {
      const res = await callInvite({ action: 'resend', user_id: p.id })
      report(res, p.display_name, p.email, 'New invite emailed to')
      load()
    } catch (err) {
      toast.error(friendlyError(err, err.message))
    } finally {
      setBusy('')
    }
  }

  async function cancel(p) {
    if (!window.confirm(`Cancel the invite for ${p.display_name} (${p.email})? Their account will be deleted.`)) return
    setBusy(p.id)
    try {
      await callInvite({ action: 'cancel', user_id: p.id })
      toast.success(`Cancelled the invite for ${p.display_name}.`)
      load()
    } catch (err) {
      toast.error(friendlyError(err, err.message))
    } finally {
      setBusy('')
    }
  }

  async function setRole(p, role) {
    const verb = role === 'admin' ? 'make an admin' : 'remove admin access from'
    if (!window.confirm(`${verb[0].toUpperCase() + verb.slice(1)} ${p.display_name} (${p.email})?`)) return
    const { error } = await supabase.rpc('admin_set_role', { target: p.id, new_role: role })
    if (error) {
      setError(error.message)
      toast.error(friendlyError(error, `Couldn’t change ${p.display_name}’s role: ${error.message}`))
    } else {
      toast.success(role === 'admin' ? `${p.display_name} is now an admin.` : `${p.display_name} is no longer an admin.`)
      load()
    }
  }

  const needle = q.trim().toLowerCase()
  const shown = people.filter((p) => !needle || `${p.email} ${p.display_name}`.toLowerCase().includes(needle))
  const pending = shown.filter((p) => p.invite_expires_at)
  const admins = shown.filter((p) => !p.invite_expires_at && p.role !== 'member')
  const members = shown.filter((p) => !p.invite_expires_at && p.role === 'member')

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Manage admins</h2>

        <form className="invite-box" onSubmit={invite} noValidate>
          <strong>Invite a new admin</strong>
          <p className="muted small">
            They get an email with a temporary password that works for 3 days. For someone who already has an
            account, use Make admin below instead.
          </p>
          <div className="row">
            <input placeholder="Name" value={invName} onChange={(e) => setInvName(e.target.value)} maxLength={40} aria-label="Name" />
            <input type="email" placeholder="Email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} maxLength={254} aria-label="Email" />
          </div>
          <button className="btn primary" disabled={busy === 'invite'}>{busy === 'invite' ? 'Sending…' : 'Send invite'}</button>
        </form>

        {fallback && (
          <div className="secret-box" role="alert">
            <strong>The email to {fallback.email} couldn’t be sent.</strong>
            <span>Send them this temporary password yourself. It is shown only once and works until {when(fallback.expiresAt)}.</span>
            <code>{fallback.password}</code>
            <div className="row">
              <button className="btn" onClick={() => navigator.clipboard?.writeText(fallback.password)}>Copy</button>
              <button className="btn" onClick={() => setFallback(null)}>I’ve sent it</button>
            </div>
          </div>
        )}

        <input className="search" type="search" placeholder="Search by name or email" value={q}
          onChange={(e) => setQ(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}

        {pending.length > 0 && (
          <>
            <h3>Pending invites ({pending.length})</h3>
            <ul className="people">
              {pending.map((p) => {
                const expired = isPast(p.invite_expires_at)
                return (
                  <li key={p.id}>
                    <span>
                      {p.display_name} <span className={`tag ${expired ? 'expired' : ''}`}>{expired ? 'Expired' : 'Waiting'}</span>
                      <small>{p.email} · {expired ? 'expired' : 'expires'} {when(p.invite_expires_at)}</small>
                    </span>
                    <span className="btns">
                      <button className="btn primary" disabled={busy === p.id} onClick={() => resend(p)}>Resend</button>
                      <button className="btn" disabled={busy === p.id} onClick={() => cancel(p)}>Cancel</button>
                    </span>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        <h3>Admins ({admins.length})</h3>
        <ul className="people">
          {admins.map((p) => (
            <li key={p.id}>
              <span>{p.display_name} {p.role === 'superadmin' && <em>(owner)</em>}<small>{p.email}</small></span>
              {p.role === 'admin' && p.id !== selfId && (
                <button className="btn" onClick={() => setRole(p, 'member')}>Remove admin</button>
              )}
            </li>
          ))}
        </ul>

        <h3>Members ({members.length})</h3>
        {members.length === 0 && <p className="muted">No members found.</p>}
        <ul className="people">
          {members.map((p) => (
            <li key={p.id}>
              <span>{p.display_name}<small>{p.email}</small></span>
              <button className="btn primary" onClick={() => setRole(p, 'admin')}>Make admin</button>
            </li>
          ))}
        </ul>
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}
