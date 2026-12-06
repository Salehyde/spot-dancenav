import { REGIONS, USAGE } from '../lib/constants'

export default function SavedModal({ venues, onOpen, onRemove, onClose }) {
  const regionLabel = (id) => REGIONS.find((r) => r.id === id)?.label

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Saved spots</h2>
        {venues.length === 0 && <p className="muted">Nothing saved yet. Open a spot and tap Save to add it here.</p>}
        <ul className="saved-list">
          {venues.map((v) => {
            const u = USAGE.find((x) => x.id === v.usage_type)
            return (
              <li key={v.id}>
                <button className="saved-open" onClick={() => onOpen(v.id)}>
                  <strong>{v.name}</strong>
                  <span><span className="dot" style={{ '--c': u.color }} /> {u.label} · {regionLabel(v.region)}</span>
                </button>
                <button className="btn" onClick={() => onRemove(v)}>Remove</button>
              </li>
            )
          })}
        </ul>
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}
