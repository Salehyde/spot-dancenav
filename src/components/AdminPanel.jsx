import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function AdminPanel({ onClose, selfId }) {
  const [people, setPeople] = useState([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setPeople(data)
  }, [])
  useEffect(() => { load() }, [load])

  async function setApproved(id, approved) {
    const { error } = await supabase.from('profiles').update({ approved }).eq('id', id)
    if (error) setError(error.message)
    else load()
  }

  const pending = people.filter((p) => !p.approved)
  const approved = people.filter((p) => p.approved)

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Manage admins</h2>
        {error && <p className="error" role="alert">{error}</p>}

        <h3>Waiting for approval ({pending.length})</h3>
        {pending.length === 0 && <p className="muted">No pending requests.</p>}
        <ul className="people">
          {pending.map((p) => (
            <li key={p.id}>
              <span>{p.display_name}</span>
              <button className="btn primary" onClick={() => setApproved(p.id, true)}>Approve</button>
            </li>
          ))}
        </ul>

        <h3>Approved ({approved.length})</h3>
        <ul className="people">
          {approved.map((p) => (
            <li key={p.id}>
              <span>{p.display_name} {p.role === 'superadmin' && <em>(owner)</em>}</span>
              {p.id !== selfId && <button className="btn" onClick={() => setApproved(p.id, false)}>Revoke</button>}
            </li>
          ))}
        </ul>
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}
