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
  const [modal, setModal] = useState(null) // 'auth' | 'admin' | null

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('venues')
      .select('*, profiles(display_name), venue_labels(labels(id, name, category))')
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
  const canManage = !!selected && !!auth.user &&
    ((selected.created_by === auth.user.id && auth.isApproved) || auth.isSuper)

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
                <button className={`btn ${addMode ? 'active' : 'light'}`} onClick={() => { setAddMode((m) => !m); setSelectedId(null) }}>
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
          onSelect={setSelectedId}
          addMode={addMode}
          onPick={(latlng) => { setDraftPos(latlng); setAddMode(false) }}
          draftPos={draftPos}
        />
        {addMode && <div className="hint" role="status">Tap the map where the spot is.</div>}
        {loadError && <div className="hint error" role="alert">Couldn't load spots: {loadError}</div>}
        {selected && (
          <VenueCard venue={selected} canManage={canManage} onClose={() => setSelectedId(null)} onDelete={deleteVenue} />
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
    </div>
  )
}
