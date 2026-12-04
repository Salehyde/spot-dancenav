import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { processImage } from '../lib/image'
import { REGIONS, USAGE, LEVELS, guessRegion } from '../lib/constants'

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

export default function PinFormModal({ position, user, onClose, onSaved }) {
  const [labels, setLabels] = useState([])
  const [f, setF] = useState({
    name: '', usage: 'practice', region: guessRegion(position.lat, position.lng),
    crowd: 2, popularity: 2, description: '', bestTime: '',
  })
  const [shelter, setShelter] = useState(null)
  const [legality, setLegality] = useState(null)
  const [features, setFeatures] = useState(new Set())
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.from('labels').select('*').order('id').then(({ data }) => setLabels(data ?? []))
  }, [])

  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const byCat = (c) => labels.filter((l) => l.category === c)

  async function pickFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const out = await processImage(file)
      setImage(out)
      setPreview(URL.createObjectURL(out.blob))
      setError('')
    } catch (err) {
      setError(err.message)
      e.target.value = ''
    }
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
    if (f.name.trim().length < 2) return setError('Enter the location name.')
    if (!shelter) return setError('Choose a shelter label.')
    if (!legality) return setError('Choose a legality label (use "Unverified" if unsure).')

    setSaving(true)
    try {
      let image_url = null
      if (image) {
        const path = `${user.id}/${crypto.randomUUID()}.${image.ext}`
        const { error: upErr } = await supabase.storage.from('venue-images')
          .upload(path, image.blob, { contentType: image.type })
        if (upErr) throw upErr
        image_url = supabase.storage.from('venue-images').getPublicUrl(path).data.publicUrl
      }

      const { data: venue, error: vErr } = await supabase.from('venues').insert({
        name: f.name.trim(),
        usage_type: f.usage,
        region: f.region,
        crowd_level: f.crowd,
        popularity: f.popularity,
        description: f.description.trim() || null,
        best_time: f.bestTime.trim() || null,
        image_url,
        lat: position.lat,
        lng: position.lng,
        created_by: user.id,
      }).select('id').single()
      if (vErr) throw vErr

      const ids = [shelter, legality, ...features]
      const { error: lErr } = await supabase.from('venue_labels')
        .insert(ids.map((label_id) => ({ venue_id: venue.id, label_id })))
      if (lErr) throw lErr

      onSaved(venue.id)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>New spot</h2>
        <p className="muted">{position.lat.toFixed(5)}, {position.lng.toFixed(5)}</p>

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

        <fieldset><legend>Crowd level *</legend>
          <Segmented label="Crowd level" value={f.crowd} onChange={set('crowd')}
            options={LEVELS.map((l, i) => ({ value: i + 1, label: l }))} />
        </fieldset>

        <fieldset><legend>Popularity *</legend>
          <Segmented label="Popularity" value={f.popularity} onChange={set('popularity')}
            options={LEVELS.map((l, i) => ({ value: i + 1, label: l }))} />
        </fieldset>

        <fieldset><legend>Shelter *</legend>
          <Segmented label="Shelter" value={shelter} onChange={setShelter}
            options={byCat('shelter').map((l) => ({ value: l.id, label: l.name }))} />
        </fieldset>

        <fieldset><legend>Legality *</legend>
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

        <label>Best time to go (optional)
          <input value={f.bestTime} onChange={(e) => set('bestTime')(e.target.value)} maxLength={120} placeholder="e.g. Weekday mornings" />
        </label>

        <label>Description (optional)
          <textarea rows={4} value={f.description} onChange={(e) => set('description')(e.target.value)} maxLength={1000} />
        </label>

        <label>Photo (optional, JPG or PNG)
          <input type="file" accept="image/png,image/jpeg" onChange={pickFile} />
        </label>
        {preview && <img className="preview" src={preview} alt="Selected upload preview" />}

        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save pin'}</button>
        </div>
      </form>
    </div>
  )
}
