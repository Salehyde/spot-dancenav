import MiniMap from './MiniMap'
import { diffWords } from '../lib/diff'
import { FIELD_LABELS, FIELD_ORDER, OPTIONAL_WHEN_EMPTY, fmtValue, formatDistance, metres } from '../lib/activity'

const isEmpty = (v) => v === null || v === undefined || v === ''
import { formatDMY, formatHM } from '../lib/format'

function DiffText({ before, after }) {
  return (
    <p className="diff">
      {diffWords(before ?? '', after ?? '').map((s, i) =>
        s.type === 'del' ? <del key={i} className="diff-del">{s.text}</del>
        : s.type === 'add' ? <strong key={i} className="diff-add">{s.text}</strong>
        : <span key={i}>{s.text}</span>)}
    </p>
  )
}

function Labels({ names }) {
  if (!names?.length) return <span>—</span>
  return <ul className="chips">{names.map((n) => <li key={n} className="label">{n}</li>)}</ul>
}

// A whole pin: used for Create and Delete entries
function PinSummary({ pin, labels }) {
  return (
    <div className="act-pin">
      {pin.image_url && <img className="act-thumb" src={pin.image_url} alt={`Photo of ${pin.name}`} />}
      <dl className="act-dl">
        {FIELD_ORDER.filter((k) => !(OPTIONAL_WHEN_EMPTY.includes(k) && isEmpty(pin[k]))).map((k) => (
          <div key={k}><dt>{FIELD_LABELS[k]}</dt><dd>{fmtValue(k, pin[k])}</dd></div>
        ))}
        <div><dt>Labels</dt><dd><Labels names={labels} /></dd></div>
      </dl>
      {typeof pin.lat === 'number' && <MiniMap lat={pin.lat} lng={pin.lng} label="Location" />}
    </div>
  )
}

function UpdateDetail({ d }) {
  const changes = d.changes ?? {}
  const after = d.after ?? {}
  const added = d.labels_added ?? []
  const removed = d.labels_removed ?? []
  const labelsChanged = added.length > 0 || removed.length > 0
  const unchangedLabels = (d.labels_now ?? []).filter((l) => !added.includes(l))

  const changedKeys = FIELD_ORDER.filter((k) => changes[k])
  const unchangedKeys = FIELD_ORDER.filter((k) => !changes[k] && !(OPTIONAL_WHEN_EMPTY.includes(k) && isEmpty(after[k])))
  const loc = changes.location

  return (
    <div className="act-update">
      <section>
        <h4>Changed</h4>
        <table className="act-mini-table">
          <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>
            {changedKeys.filter((k) => k !== 'description').map((k) => (
              <tr key={k}>
                <th scope="row">{FIELD_LABELS[k]}</th>
                <td>{fmtValue(k, changes[k].from)}</td>
                <td><strong>{fmtValue(k, changes[k].to)}</strong></td>
              </tr>
            ))}
            {changes.description && (
              <tr>
                <th scope="row">Description</th>
                <td colSpan={2}>
                  <DiffText before={changes.description.from} after={changes.description.to} />
                  <p className="diff-legend"><del className="diff-del">Struck through</del> = removed, <strong>bold</strong> = added</p>
                </td>
              </tr>
            )}
            {labelsChanged && (
              <tr>
                <th scope="row">Labels</th>
                <td colSpan={2}>
                  <ul className="chips">
                    {unchangedLabels.map((n) => <li key={n} className="label">{n}</li>)}
                    {removed.map((n) => <li key={`r-${n}`} className="label"><del className="diff-del">{n}</del></li>)}
                    {added.map((n) => <li key={`a-${n}`} className="label"><strong className="diff-add">+ {n}</strong></li>)}
                  </ul>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {loc && (
          <>
            <p className="act-moved">Moved the pin about {formatDistance(metres(loc.from, loc.to))}</p>
            <div className="act-maps">
              <MiniMap lat={loc.from.lat} lng={loc.from.lng} label="Before" />
              <MiniMap lat={loc.to.lat} lng={loc.to.lng} label="After" />
            </div>
          </>
        )}
      </section>

      <section>
        <h4>Unchanged</h4>
        <dl className="act-dl">
          {unchangedKeys.map((k) => (
            <div key={k}><dt>{FIELD_LABELS[k]}</dt><dd>{fmtValue(k, after[k])}</dd></div>
          ))}
          {!loc && typeof after.lat === 'number' && (
            <div><dt>Location</dt><dd>{after.lat.toFixed(5)}, {after.lng.toFixed(5)}</dd></div>
          )}
          {(!labelsChanged || unchangedLabels.length > 0) && (
            <div><dt>Labels</dt><dd><Labels names={labelsChanged ? unchangedLabels : d.labels_now} /></dd></div>
          )}
        </dl>
      </section>
    </div>
  )
}

function AdminDetail({ e }) {
  const d = e.details ?? {}
  const text = {
    admin_promoted: `${d.target_name} was promoted from Member to Admin.`,
    admin_demoted: `${d.target_name} is no longer an admin and is now a regular member.`,
    admin_removed: `${d.target_name} (admin) was deleted from the database. Their account and saved spots are gone. Pins they posted remain and show “Unknown” as the poster.`,
    admin_invited: `${d.target_name} was invited as an admin with a temporary password that works until ${d.expires_at ? `${formatDMY(d.expires_at)} ${formatHM(d.expires_at)}` : 'it expires'}.`,
    admin_invite_resent: `${d.target_name} was sent a new temporary password, valid until ${d.expires_at ? `${formatDMY(d.expires_at)} ${formatHM(d.expires_at)}` : 'it expires'}. The old one no longer works.`,
    admin_invite_cancelled: `The invite for ${d.target_name} was cancelled and the account was removed.`,
    admin_invite_accepted: `${d.target_name} chose their own password and now has admin access.`,
  }[e.action]
  return (
    <div>
      <p>{text}</p>
      <p className="muted">
        Done by {e.actor_name}.
        {e.actor_name === 'System' && ' “System” means the change was made directly in Supabase, not through the app.'}
      </p>
    </div>
  )
}

export default function ActivityDetail({ e }) {
  const d = e.details ?? {}
  switch (e.action) {
    case 'pin_created':
    case 'pin_deleted':
      return d.pin ? <PinSummary pin={d.pin} labels={d.labels} /> : <p className="muted">No details recorded.</p>
    case 'photo_added':
    case 'photo_removed':
      return (
        <div className="act-pin">
          <img className="act-thumb big" src={d.image_url} alt="Photo" />
          <p>{e.action === 'photo_added' ? 'Photo added to' : 'Photo removed from'} <strong>{e.venue_name}</strong>.</p>
        </div>
      )
    case 'pin_updated': return <UpdateDetail d={d} />
    default: return <AdminDetail e={e} />
  }
}
