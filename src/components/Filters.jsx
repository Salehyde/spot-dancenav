import { REGIONS, USAGE } from '../lib/constants'

export default function Filters({ region, usage, onRegion, onUsage, count }) {
  return (
    <section className="filters" aria-label="Filters">
      <div className="chip-row" role="group" aria-label="Region">
        <button className={`chip ${region === 'all' ? 'active' : ''}`} onClick={() => onRegion('all')}>All regions</button>
        {REGIONS.map((r) => (
          <button key={r.id} className={`chip ${region === r.id ? 'active' : ''}`} onClick={() => onRegion(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="chip-row" role="group" aria-label="Usage type">
        <button className={`chip ${usage === 'all' ? 'active' : ''}`} onClick={() => onUsage('all')}>All uses</button>
        {USAGE.filter((u) => u.id !== 'both').map((u) => (
          <button
            key={u.id}
            className={`chip ${usage === u.id ? 'active' : ''}`}
            style={{ '--c': u.color }}
            onClick={() => onUsage(u.id)}
          >
            <span className="dot" /> {u.label}
          </button>
        ))}
        <span className="count">{count} {count === 1 ? 'spot' : 'spots'}</span>
      </div>
    </section>
  )
}
