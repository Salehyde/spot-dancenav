import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from './Toasts'
import { friendlyError } from '../lib/errors'

export default function AdminPanel({ onClose, selfId }) {
  const toast = useToast()
  const [people, setPeople] = useState([])
  const [q, setQ] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_accounts')
    if (error) setError(error.message)
    else { setPeople(data); setError('') }
  }, [])
  useEffect(() => { load() }, [load])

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
  const admins = shown.filter((p) => p.role !== 'member')
  const members = shown.filter((p) => p.role === 'member')

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Manage admins</h2>
        <p className="muted">
          To add an admin, ask them to create a member account (email or Google), then find them below.
        </p>
        <input className="search" type="search" placeholder="Search by name or email" value={q}
          onChange={(e) => setQ(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}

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
