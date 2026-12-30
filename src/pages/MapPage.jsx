import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toasts'
import { friendlyError, isNetworkError } from '../lib/errors'
import MapView from '../components/MapView'
import Filters from '../components/Filters'
import VenueCard from '../components/VenueCard'
import AdminPanel from '../components/AdminPanel'
import PinFormModal from '../components/PinFormModal'
import SavedModal from '../components/SavedModal'
import GuideModal from '../components/GuideModal'

export default function MapPage({ auth }) {
  const navigate = useNavigate()
  const toast = useToast()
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
  const [modal, setModal] = useState(null)         // 'admin' | 'saved' | 'guide' | null
  const [favIds, setFavIds] = useState(new Set())

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('venues')
      .select(`*,
        creator:profiles!created_by(display_name),
        updater:profiles!updated_by(display_name),
        venue_labels(labels(id, name, category))`)
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(error.message)
      toast.error(isNetworkError(error)
        ? friendlyError(error)
        : `Couldn’t load the spots: ${error.message}`)
    } else {
      setVenues(data)
      setLoadError('')
    }
  }, [toast])
  useEffect(() => { load() }, [load])

  // Favourites for whoever is logged in
  const userId = auth.user?.id
  useEffect(() => {
    if (!userId) { setFavIds(new Set()); return }
    supabase.from('favourites').select('venue_id')
      .then(({ data }) => setFavIds(new Set((data ?? []).map((r) => r.venue_id))))
  }, [userId])

  async function toggleFav(v) {
    if (!auth.user) {
      toast.info('Log in to save spots to your favourites.')
      return navigate('/login')
    }
    const had = favIds.has(v.id)
    const flip = () => setFavIds((s) => { const n = new Set(s); n.has(v.id) ? n.delete(v.id) : n.add(v.id); return n })
    flip() // update the heart straight away
    const { error } = had
      ? await supabase.from('favourites').delete().eq('venue_id', v.id).eq('user_id', auth.user.id)
      : await supabase.from('favourites').insert({ user_id: auth.user.id, venue_id: v.id })
    if (error) {
      flip()
      toast.error(friendlyError(error, 'Couldn’t update your favourites. Please try again.'))
    } else {
      toast.success(had ? `Removed “${v.name}” from your favourites.` : `Saved “${v.name}” to your favourites.`)
    }
  }

  const filtered = useMemo(() => venues.filter((v) =>
    (region === 'all' || v.region === region) &&
    (usage === 'all' || v.usage_type === usage || (v.usage_type === 'both' && usage !== 'studio'))
  ), [venues, region, usage])

  const selected = filtered.find((v) => v.id === selectedId) ?? null
  const editVenue = edit ? venues.find((v) => v.id === edit.id) ?? null : null
  const moved = !!editVenue && (edit.pos.lat !== editVenue.lat || edit.pos.lng !== editVenue.lng)
  const savedVenues = venues.filter((v) => favIds.has(v.id))

  const canDelete = !!selected && !!auth.user &&
    ((selected.created_by === auth.user.id && auth.isAdmin) || auth.isSuper)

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
    if (error || !data?.length) {
      return toast.error(friendlyError(error, 'Saving was blocked. Check that you have admin access.'))
    }
    toast.success(`Updated the location of “${editVenue.name}”.`)
    setEdit(null)
    load()
  }

  async function deleteVenue(v) {
    if (!window.confirm(`Delete "${v.name}"? This cannot be undone.`)) return
    const { error } = await supabase.from('venues').delete().eq('id', v.id)
    if (error) return toast.error(friendlyError(error, `Couldn’t delete “${v.name}”: ${error.message}`))
    toast.success(`Deleted “${v.name}”.`)
    setSelectedId(null)
    load()
  }

  function openSaved(id) {
    setRegion('all'); setUsage('all')   // make sure the spot isn't hidden by a filter
    setSelectedId(id)
    setModal(null)
  }

  async function logOut() {
    await auth.signOut()
    toast.info('You’ve been logged out.')
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Dance Spots SG</h1>
          <button className="btn light guide-btn" aria-label="Open the guide" onClick={() => setModal('guide')}>
            <span className="guide-q" aria-hidden="true">?</span><span className="guide-label">Guide</span>
          </button>
        </div>
        <nav className="top-actions">
          {auth.user ? (
            <>
              {auth.profile && (
                <Link className="btn light profile-link" to="/profile" aria-label="Your profile">
                  <span className="pl-name">{auth.profile.display_name}</span>
                  <span className="pl-short">Profile</span>
                </Link>
              )}
              <button className="btn light" onClick={() => setModal('saved')}>♥ Saved ({favIds.size})</button>
              {auth.isAdmin && (
                <button className={`btn ${addMode ? 'active' : 'light'}`} disabled={!!edit}
                  onClick={() => { setAddMode((m) => !m); setSelectedId(null) }}>
                  {addMode ? 'Cancel' : '+ Add pin'}
                </button>
              )}
              {auth.isAdmin && <button className="btn light" onClick={() => navigate('/activity')}>Activity</button>}
              {auth.isSuper && <button className="btn light" onClick={() => setModal('admin')}>Admins</button>}
              <button className="btn light" onClick={logOut}>Log out</button>
            </>
          ) : (
            <button className="btn light" onClick={() => navigate('/login')}>Log in</button>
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
        <Link className="privacy-link" to="/privacy">Privacy</Link>
        {addMode && <div className="hint" role="status">Tap the map where the spot is.</div>}
        {loadError && <div className="hint error" role="alert">Couldn't load spots: {loadError}</div>}

        {selected && !edit && (
          <VenueCard
            venue={selected}
            isFav={favIds.has(selected.id)}
            onToggleFav={toggleFav}
            canEdit={auth.isAdmin}
            canDelete={canDelete}
            onClose={() => setSelectedId(null)}
            onEdit={startEdit}
            onHistory={(v) => navigate(`/activity?pin=${v.id}`)}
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

      {modal === 'guide' && <GuideModal loggedIn={!!auth.user} onClose={() => setModal(null)} />}
      {modal === 'admin' && <AdminPanel selfId={auth.user.id} onClose={() => setModal(null)} />}
      {modal === 'saved' && (
        <SavedModal venues={savedVenues} onOpen={openSaved} onRemove={toggleFav} onClose={() => setModal(null)} />
      )}

      {draftPos && (
        <PinFormModal
          position={draftPos}
          user={auth.user}
          onClose={() => setDraftPos(null)}
          onSaved={async (id, name) => {
            setDraftPos(null)
            toast.success(`Created “${name}”.`)
            await load()
            setSelectedId(id)
          }}
        />
      )}

      {showEditForm && edit && editVenue && (
        <PinFormModal
          venue={editVenue}
          position={edit.pos}
          user={auth.user}
          onClose={() => setShowEditForm(false)}
          onSaved={async (id, name) => {
            setShowEditForm(false)
            setEdit(null)
            toast.success(`Updated “${name}”.`)
            await load()
            setSelectedId(id)
          }}
        />
      )}
    </div>
  )
}
