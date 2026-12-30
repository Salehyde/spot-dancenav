import StepMeter from './StepMeter'
import { USAGE, formatSG } from '../lib/constants'

const ORDER = { shelter: 0, legality: 1, feature: 2 }

export default function VenueCard({ venue, isFav, onToggleFav, canEdit, canDelete, onClose, onEdit, onHistory, onDelete }) {
  const usage = USAGE.find((u) => u.id === venue.usage_type)
  const labels = (venue.venue_labels ?? [])
    .map((vl) => vl.labels)
    .filter(Boolean)
    .sort((a, b) => ORDER[a.category] - ORDER[b.category])

  const isStudio = venue.usage_type === 'studio'
  const studioUrl = isStudio && /^https?:\/\//i.test(venue.studio_url ?? '') ? venue.studio_url : null
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}`

  return (
    <aside className="card" aria-label={`Details for ${venue.name}`}>
      <button className="icon-btn close" onClick={onClose} aria-label="Close details">×</button>
      {venue.image_url && <img className="card-img" src={venue.image_url} alt={venue.name} />}

      <div className="card-body">
        <h2>{venue.name}</h2>
        <p className="usage" style={{ '--c': usage.color }}>
          <span className="dot" /> {usage.label}
        </p>

        {!isStudio && venue.crowd_level != null && <StepMeter label="Crowd level" level={venue.crowd_level} kind="crowd" />}
        <StepMeter label="Popularity" level={venue.popularity} kind="pop" />
        {isStudio && venue.price_note && <p className="best-time"><strong>Price:</strong> {venue.price_note}</p>}
        {venue.best_time && <p className="best-time"><strong>Best time:</strong> {venue.best_time}</p>}

        <ul className="chips">
          {labels.map((l) => (
            <li key={l.id} className={`label label-${l.category}`}>{l.name}</li>
          ))}
        </ul>

        {venue.description && <p className="desc">{venue.description}</p>}

        <p className="meta">
          Posted by <strong>{venue.creator?.display_name ?? 'Unknown'}</strong> on {formatSG(venue.created_at)}
          {venue.updated_at && (
            <><br />Last edited by <strong>{venue.updater?.display_name ?? 'Unknown'}</strong> on {formatSG(venue.updated_at)}</>
          )}
          <br />Last verified {new Date(venue.last_verified).toLocaleDateString('en-SG', { dateStyle: 'medium' })}
        </p>
        <p className="disclaimer">
          {isStudio
            ? 'Prices and availability can change. Check with the studio before you book.'
            : 'Rules and crowds change. Check with the venue or relevant authority before you film or practise.'}
        </p>

        <div className="card-actions">
          {studioUrl && <a className="btn primary" href={studioUrl} target="_blank" rel="noopener noreferrer">Visit studio page</a>}
          <a className={`btn ${studioUrl ? '' : 'primary'}`} href={directions} target="_blank" rel="noreferrer">Get directions</a>
          <button className={`btn heart ${isFav ? 'on' : ''}`} aria-pressed={isFav} onClick={() => onToggleFav(venue)}>
            {isFav ? '♥ Saved' : '♡ Save'}
          </button>
          {canEdit && <button className="btn" onClick={() => onEdit(venue)}>Edit</button>}
          {canEdit && <button className="btn" onClick={() => onHistory(venue)}>History</button>}
          {canDelete && <button className="btn danger" onClick={() => onDelete(venue)}>Delete pin</button>}
        </div>
      </div>
    </aside>
  )
}
