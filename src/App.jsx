import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import { useAuth } from './hooks/useAuth'
import MapView from './components/MapView'
import Filters from './components/Filters'
import VenueCard from './components/VenueCard'
import AuthModal from './components/AuthModal'
import AdminPanel from './components/AdminPanel'
import PinFormModal from './components/PinFormModal'

export default function App() {
  const auth = useAuth()
  const [venues, setVenues] = useState([])
  const [loadError, setLoadError] = useState('')
  const [region, setRegion] = useState('all')
  const [usage, setUsage] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [addMode, setAddMode] = useState(false)
  const [draftPos, setDraftPos] = useState(null)
  const [edit, setEdit] = useState(null)           // { id, pos: {lat, lng} } while moving/editing a pin
  const [showEditForm, setShowEditForm] = useState(false)
  const [savingPos, setSavingPos] = useState(false)
  const [modal, setModal] = useState(null)         // 'auth' | 'admin' | null

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('venues')
      .select(`*,
        creator:profiles!created_by(display_name),
        updater:profiles!updated_by(display_name),
        venue_labels(labels(id, name, category))`)
      .order('created_at', { ascending: false })
    if (error) setLoadError(error.message)
    else { setVenues(data); setLoadError('') }
  }, [])
  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => venues.filter((v) =>
    (region === 'all' || v.region === region) &&
    (usage === 'all' || v.usage_type === usage || v.usage_type === 'both')
  ), [venues, region, usage])

  const selected = filtered.find((v) => v.id === selectedId) ?? null
  const editVenue = edit ? venues.find((v) => v.id === edit.id) ?? null : null
  const moved = !!editVenue && (edit.pos.lat !== editVenue.lat || edit.pos.lng !== editVenue.lng)

  const canEdit = !!auth.user && auth.isApproved
  const canDelete = !!selected && !!auth.user &&
    ((selected.created_by === auth.user.id && auth.isApproved) || auth.isSuper)

  function startEdit(v) {
    setAddMode(false)
    setEdit({ id: v.id, pos: { lat: v.lat, lng: v.lng } })
  }

  function cancelEdit() {
    setEdit(null)
    setShowEditForm(false)
  }

  async function savePosition() {
    setSavingPos(true)
    const { data, error } = await supabase.from('venues')
      .update({ lat: edit.pos.lat, lng: edit.pos.lng }).eq('id', edit.id).select('id')
    setSavingPos(false)
    if (error || !data?.length) return alert(error?.message ?? 'Saving was blocked. Check that your admin account is approved.')
    setEdit(null)
    load()
  }

  async function deleteVenue(v) {
    if (!window.confirm(`Delete "${v.name}"? This cannot be undone.`)) return
    const { error } = await supabase.from('venues').delete().eq('id', v.id)
    if (error) return alert(error.message)
    setSelectedId(null)
    load()
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Dance Spots SG</h1>
        <nav className="top-actions">
          {auth.user ? (
            <>
              {auth.isApproved ? (
                <button className={`btn ${addMode ? 'active' : 'light'}`} disabled={!!edit}
                  onClick={() => { setAddMode((m) => !m); setSelectedId(null) }}>
                  {addMode ? 'Cancel' : '+ Add pin'}
                </button>
              ) : (
                <span className="badge">Awaiting approval</span>
              )}
              {auth.isSuper && <button className="btn light" onClick={() => setModal('admin')}>Admins</button>}
              <button className="btn light" onClick={auth.signOut}>Log out</button>
            </>
          ) : (
            <button className="btn light" onClick={() => setModal('auth')}>Admin login</button>
          )}
        </nav>
      </header>

      <Filters region={region} usage={usage} onRegion={setRegion} onUsage={setUsage} count={filtered.length} />

      <main className="stage">
        <MapView
          venues={filtered}
          selected={selected}
          onSelect={(id) => { if (!edit) setSelectedId(id) }}
          addMode={addMode}
          onPick={(latlng) => { setDraftPos(latlng); setAddMode(false) }}
          draftPos={draftPos}
          edit={edit && editVenue ? { venue: editVenue, pos: edit.pos } : null}
          onEditMove={(pos) => setEdit((e) => (e ? { ...e, pos } : e))}
        />
        {addMode && <div className="hint" role="status">Tap the map where the spot is.</div>}
        {loadError && <div className="hint error" role="alert">Couldn't load spots: {loadError}</div>}

        {selected && !edit && (
          <VenueCard
            venue={selected}
            canEdit={canEdit}
            canDelete={canDelete}
            onClose={() => setSelectedId(null)}
            onEdit={startEdit}
            onDelete={deleteVenue}
          />
        )}

        {edit && editVenue && (
          <div className="editbar" role="region" aria-label="Move pin">
            <p><strong>{editVenue.name}</strong><br />Drag the pin, or tap the map, to move it.</p>
            <div className="editbar-actions">
              <button className="btn" onClick={cancelEdit}>Cancel</button>
              <button className="btn" onClick={() => setShowEditForm(true)}>Edit details</button>
              <button className="btn primary" disabled={!moved || savingPos} onClick={savePosition}>
                {savingPos ? 'Saving…' : 'Save position'}
              </button>
            </div>
          </div>
        )}
      </main>

      {modal === 'auth' && <AuthModal auth={auth} onClose={() => setModal(null)} />}
      {modal === 'admin' && <AdminPanel selfId={auth.user.id} onClose={() => setModal(null)} />}

      {draftPos && (
        <PinFormModal
          position={draftPos}
          user={auth.user}
          onClose={() => setDraftPos(null)}
          onSaved={async (id) => { setDraftPos(null); await load(); setSelectedId(id) }}
        />
      )}

      {showEditForm && edit && editVenue && (
        <PinFormModal
          venue={editVenue}
          position={edit.pos}
          user={auth.user}
          onClose={() => setShowEditForm(false)}
          onSaved={async (id) => { setShowEditForm(false); setEdit(null); await load(); setSelectedId(id) }}
        />
      )}
    </div>
  )
}
