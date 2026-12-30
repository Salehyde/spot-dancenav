import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { processImage } from '../lib/image'
import { REGIONS, USAGE, LEVELS, guessRegion } from '../lib/constants'
import { useToast } from './Toasts'
import { friendlyError } from '../lib/errors'
import { checkUrl } from '../lib/validation'

const todaySG = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' }) // YYYY-MM-DD

function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={value === o.value}
          className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Pass `venue` to edit an existing spot; leave it out to create a new one.
export default function PinFormModal({ venue, position, user, onClose, onSaved }) {
  const editing = !!venue
  const toast = useToast()
  const currentLabels = (venue?.venue_labels ?? []).map((vl) => vl.labels).filter(Boolean)
  const originalIds = new Set(currentLabels.map((l) => l.id))
  const labelOf = (cat) => currentLabels.find((l) => l.category === cat)?.id ?? null

  const [labels, setLabels] = useState([])
  const [f, setF] = useState({
    name: venue?.name ?? '',
    usage: venue?.usage_type ?? 'practice',
    region: venue?.region ?? guessRegion(position.lat, position.lng),
    crowd: venue?.crowd_level ?? 2,
    popularity: venue?.popularity ?? 2,
    description: venue?.description ?? '',
    bestTime: venue?.best_time ?? '',
    price: venue?.price_note ?? '',
    link: venue?.studio_url ?? '',
  })
  const [shelter, setShelter] = useState(labelOf('shelter'))
  const [legality, setLegality] = useState(labelOf('legality'))
  const [features, setFeatures] = useState(
    new Set(currentLabels.filter((l) => l.category === 'feature').map((l) => l.id))
  )
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => {
    supabase.from('labels').select('*').order('id').then(({ data }) => setLabels(data ?? []))
  }, [])

  const isStudio = f.usage === 'studio'
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const byCat = (c) => labels.filter((l) => l.category === c)

  async function pickFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const out = await processImage(file)
      setImage(out)
      setPreview(URL.createObjectURL(out.blob))
      setRemoveImage(false)
      setError('')
    } catch (err) {
      setError(err.message)
      e.target.value = ''
    }
  }

  function dropPhoto() {
    setImage(null)
    setPreview(null)
    setRemoveImage(true)
    if (fileRef.current) fileRef.current.value = ''
  }

  function toggleFeature(id) {
    setFeatures((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    const fail = (msg) => {
      setError(msg)
      toast.error('Couldn’t save yet. Please complete the compulsory fields.')
    }
    if (f.name.trim().length < 2) return fail('Enter the location name.')
    // Shelter and legality tags describe public spots, so they are optional for rental studios
    if (!isStudio && !shelter) return fail('Choose a shelter label.')
    if (!isStudio && !legality) return fail('Choose a legality label (use "Unverified" if unsure).')
    let studioUrl = null
    if (isStudio) {
      if (f.price.trim().length < 2) return fail('Enter a short price description, for example “From $25 an hour”.')
      const u = checkUrl(f.link)
      if (!u.ok) return fail(u.message)
      studioUrl = u.value
    }

    setSaving(true)
    try {
      let image_url = removeImage ? null : (venue?.image_url ?? null)
      if (image) {
        const path = `${user.id}/${crypto.randomUUID()}.${image.ext}`
        const { error: upErr } = await supabase.storage.from('venue-images')
          .upload(path, image.blob, { contentType: image.type })
        if (upErr) throw upErr
        image_url = supabase.storage.from('venue-images').getPublicUrl(path).data.publicUrl
      }

      const fields = {
        name: f.name.trim(),
        usage_type: f.usage,
        region: f.region,
        crowd_level: isStudio ? null : f.crowd,
        popularity: f.popularity,
        description: f.description.trim() || null,
        best_time: isStudio ? null : (f.bestTime.trim() || null),
        price_note: isStudio ? f.price.trim() : null,
        studio_url: studioUrl,
        image_url,
        lat: position.lat,
        lng: position.lng,
      }

      let venueId
      if (editing) {
        const patch = verified ? { ...fields, last_verified: todaySG() } : fields
        const { data, error: vErr } = await supabase.from('venues')
          .update(patch).eq('id', venue.id).select('id')
        if (vErr) throw vErr
        if (!data?.length) throw new Error('Saving was blocked. Check that your admin account is approved.')
        venueId = venue.id
      } else {
        const { data, error: vErr } = await supabase.from('venues')
          .insert({ ...fields, created_by: user.id }).select('id').single()
        if (vErr) throw vErr
        venueId = data.id
      }

      // Only touch the labels that actually changed
      const wanted = new Set([shelter, legality, ...features].filter((id) => id != null))
      const toAdd = [...wanted].filter((id) => !originalIds.has(id))
      const toRemove = [...originalIds].filter((id) => !wanted.has(id))
      if (toRemove.length) {
        const { error: dErr } = await supabase.from('venue_labels')
          .delete().eq('venue_id', venueId).in('label_id', toRemove)
        if (dErr) throw dErr
      }
      if (toAdd.length) {
        const { error: lErr } = await supabase.from('venue_labels')
          .insert(toAdd.map((label_id) => ({ venue_id: venueId, label_id })))
        if (lErr) throw lErr
      }

      onSaved(venueId, f.name.trim())
    } catch (err) {
      setError(err.message)
      toast.error(friendlyError(err, `Couldn’t save the spot: ${err.message}`))
      setSaving(false)
    }
  }

  const shownPhoto = preview ?? (!removeImage ? venue?.image_url : null)

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{editing ? 'Edit spot' : 'New spot'}</h2>
        <p className="muted">
          Pin location: {position.lat.toFixed(5)}, {position.lng.toFixed(5)}
          {editing && ' (Cancel and drag the pin on the map to change it.)'}
        </p>

        <label>Location name *
          <input value={f.name} onChange={(e) => set('name')(e.target.value)} maxLength={100} required />
        </label>

        <fieldset><legend>Usage type *</legend>
          <Segmented label="Usage type" value={f.usage} onChange={set('usage')}
            options={USAGE.map((u) => ({ value: u.id, label: u.label }))} />
        </fieldset>

        <label>Region *
          <select value={f.region} onChange={(e) => set('region')(e.target.value)}>
            {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>

        {!isStudio && (
          <fieldset><legend>Crowd level *</legend>
            <Segmented label="Crowd level" value={f.crowd} onChange={set('crowd')}
              options={LEVELS.map((l, i) => ({ value: i + 1, label: l }))} />
          </fieldset>
        )}

        <fieldset><legend>Popularity *</legend>
          <Segmented label="Popularity" value={f.popularity} onChange={set('popularity')}
            options={LEVELS.map((l, i) => ({ value: i + 1, label: l }))} />
        </fieldset>

        {isStudio && (
          <>
            <label>Price (short description) *
              <input value={f.price} onChange={(e) => set('price')(e.target.value)} maxLength={120}
                placeholder="e.g. From $25 an hour" />
            </label>
            <label>Studio link *
              <input value={f.link} onChange={(e) => set('link')(e.target.value)} maxLength={300}
                inputMode="url" placeholder="https://…" />
            </label>
          </>
        )}

        <fieldset><legend>Shelter{isStudio ? ' (optional)' : ' *'}</legend>
          <Segmented label="Shelter" value={shelter} onChange={setShelter}
            options={byCat('shelter').map((l) => ({ value: l.id, label: l.name }))} />
        </fieldset>

        <fieldset><legend>Legality{isStudio ? ' (optional)' : ' *'}</legend>
          <Segmented label="Legality" value={legality} onChange={setLegality}
            options={byCat('legality').map((l) => ({ value: l.id, label: l.name }))} />
        </fieldset>

        <fieldset><legend>Features (optional)</legend>
          <div className="check-grid">
            {byCat('feature').map((l) => (
              <label key={l.id} className="check">
                <input type="checkbox" checked={features.has(l.id)} onChange={() => toggleFeature(l.id)} /> {l.name}
              </label>
            ))}
          </div>
        </fieldset>

        {!isStudio && (
          <label>Best time to go (optional)
            <input value={f.bestTime} onChange={(e) => set('bestTime')(e.target.value)} maxLength={120} placeholder="e.g. Weekday mornings" />
          </label>
        )}

        <label>Description (optional)
          <textarea rows={4} value={f.description} onChange={(e) => set('description')(e.target.value)} maxLength={1000} />
        </label>

        <label>{editing && venue?.image_url ? 'Replace photo (JPG or PNG)' : 'Photo (optional, JPG or PNG)'}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" onChange={pickFile} />
        </label>
        {shownPhoto && (
          <>
            <img className="preview" src={shownPhoto} alt="Spot photo preview" />
            <button type="button" className="btn" onClick={dropPhoto}>Remove photo</button>
          </>
        )}

        {editing && (
          <label className="check">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            I've checked this spot is still accurate (sets "last verified" to today)
          </label>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save pin'}
          </button>
        </div>
      </form>
    </div>
  )
}
