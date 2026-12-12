import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { formatDMY, formatHM, sgMinutes } from '../lib/format'
import { TYPES, TYPE_LABEL, clip, shortText, toMinutes } from '../lib/activity'
import ActivityDetail from '../components/ActivityDetail'
import { useToast } from '../components/Toasts'

const PAGE = 500

const dayStart = (ymd) => new Date(`${ymd}T00:00:00+08:00`).toISOString()
const dayEnd = (ymd) => new Date(`${ymd}T23:59:59.999+08:00`).toISOString()

export default function ActivityPage({ auth }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const pin = params.get('pin')

  // filters
  const [types, setTypes] = useState(new Set())     // empty = all types
  const [typeOpen, setTypeOpen] = useState(false)   // collapsed by default
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [timeFrom, setTimeFrom] = useState('')
  const [timeTo, setTimeTo] = useState('')

  // data
  const [rows, setRows] = useState([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(new Set())

  // Non-admins are sent back to the map with an explanation
  useEffect(() => {
    if (auth.ready && !auth.isAdmin) toast.error('The activity log is only available to admins.')
  }, [auth.ready, auth.isAdmin, toast])

  // Close the activity-type dropdown when clicking elsewhere or pressing Escape
  const typeRef = useRef(null)
  useEffect(() => {
    if (!typeOpen) return
    const onDown = (e) => { if (typeRef.current && !typeRef.current.contains(e.target)) setTypeOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setTypeOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [typeOpen])

  // validation
  const hasTime = !!(timeFrom || timeTo)
  const datesBackwards = !!(start && end && end < start)
  const endOnly = !!end && !start
  const dateInvalid = datesBackwards || endOnly
  const errors = []
  if (hasTime && !(timeFrom && timeTo)) errors.push('Fill in both From and To to use the time range.')
  if (hasTime && !start && !end) errors.push('Choose a date or date range to use the time range.')
  if (endOnly) errors.push('Enter an exact date (start date only) or a valid date range (start and end date).')
  if (timeFrom && timeTo && timeFrom > timeTo) errors.push('The From time must be earlier than the To time.')
  if (datesBackwards) errors.push('The end date must be on or after the start date.')

  // A start date alone means that exact day. An end date alone is not valid, so no date filter is applied.
  const effStart = dateInvalid ? '' : start
  const effEnd = dateInvalid ? '' : (end || start)
  const startISO = effStart ? dayStart(effStart) : ''
  const endISO = effEnd ? dayEnd(effEnd) : ''
  // The time range works with an exact date or a date range
  const timeActive = !!(timeFrom && timeTo && timeFrom <= timeTo && start && !dateInvalid)
  const typesKey = [...types].sort().join(',')

  const fetchPage = useCallback((offset) => {
    let q = supabase.from('activity_log').select('*')
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + PAGE - 1)
    if (pin) q = q.eq('venue_id', pin)
    if (typesKey) q = q.in('type', typesKey.split(','))
    if (startISO) q = q.gte('created_at', startISO)
    if (endISO) q = q.lte('created_at', endISO)
    return q
  }, [pin, typesKey, startISO, endISO])

  useEffect(() => {
    if (!auth.isAdmin) return
    let alive = true
    ;(async () => {
      setLoading(true); setError('')
      let all = []
      let hasMore = false
      // The time range is applied in the browser, so load every page of the chosen dates
      for (let page = 0; page < (timeActive ? 10 : 1); page++) {
        const { data, error } = await fetchPage(all.length)
        if (!alive) return
        if (error) { setError(error.message); setLoading(false); return }
        all = all.concat(data)
        hasMore = data.length === PAGE
        if (!hasMore) break
      }
      setRows(all); setMore(hasMore); setLoading(false)
    })()
    return () => { alive = false }
  }, [auth.isAdmin, fetchPage, timeActive])

  async function loadMore() {
    const { data, error } = await fetchPage(rows.length)
    if (error) return setError(error.message)
    setRows((r) => [...r, ...data])
    setMore(data.length === PAGE)
  }

  const shown = useMemo(() => {
    if (!timeActive) return rows
    const from = toMinutes(timeFrom)
    const to = toMinutes(timeTo)
    return rows.filter((e) => { const m = sgMinutes(e.created_at); return m >= from && m <= to })
  }, [rows, timeActive, timeFrom, timeTo])

  const filtersActive = types.size > 0 || !!start || !!end || hasTime

  function toggleType(id) {
    setTypes((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function toggleRow(id) {
    setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function clearFilters() {
    setTypes(new Set()); setStart(''); setEnd(''); setTimeFrom(''); setTimeTo('')
  }

  if (!auth.ready) return <div className="login-page"><p className="muted pad">Loading…</p></div>
  if (!auth.isAdmin) return <Navigate to="/" replace />

  const typeSummary = types.size === 0 ? 'All'
    : TYPES.filter((t) => types.has(t.id)).map((t) => t.label).join(', ')

  return (
    <div className="login-page">
      <header className="topbar">
        <Link to="/" className="back">← Back to map</Link>
        <h1>Dance Spots SG</h1>
      </header>

      <main className="act-main">
        <h1>Admin activity</h1>
        <p className="act-sub">Every change admins make, newest first. Dates and times are Singapore time.</p>

        {pin && (
          <p className="act-banner">
            Showing the history of one spot.{' '}
            <button className="link" onClick={() => setParams({})}>Show all activity</button>
          </p>
        )}

        <section className="act-filters" aria-label="Filters">
          <div className="filter-group">
            <span>Activity type</span>
            <div className="type-dropdown" ref={typeRef}>
              <button type="button" className="btn type-toggle" aria-expanded={typeOpen} aria-controls="type-menu"
                onClick={() => setTypeOpen((o) => !o)}>
                <span className="type-summary">{typeSummary}</span>
                <span aria-hidden="true">{typeOpen ? '▴' : '▾'}</span>
              </button>
              {typeOpen && (
                <div className="type-menu" id="type-menu" role="group" aria-label="Activity types">
                  {TYPES.map((t) => (
                    <label key={t.id} className="type-option">
                      <input type="checkbox" checked={types.has(t.id)} onChange={() => toggleType(t.id)} />
                      {t.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="filter-group">
            <span>Date range</span>
            <div className="filter-row">
              <label>Start date<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label>End date<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            </div>
          </div>

          <div className="filter-group">
            <span>Time range</span>
            <div className="filter-row">
              <label>From<input type="time" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)} /></label>
              <label>To<input type="time" value={timeTo} onChange={(e) => setTimeTo(e.target.value)} /></label>
            </div>
          </div>

          {filtersActive && <button type="button" className="link clear" onClick={clearFilters}>Clear filters</button>}
        </section>

        {errors.length > 0 && (
          <ul className="act-errors" role="alert">
            {errors.map((m) => <li key={m} className="error">{m}</li>)}
          </ul>
        )}
        {error && <p className="error" role="alert">{error}</p>}

        <div className="act-table-wrap">
          <table className="act-table">
            <thead>
              <tr>
                <th className="col-toggle"><span className="sr-only">Expand</span></th>
                <th className="col-date">Date</th>
                <th className="col-time">Time</th>
                <th className="col-type">Activity type</th>
                <th>Activity short description</th>
                <th className="col-admin">Admin name</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const isOpen = open.has(e.id)
                const full = shortText(e)
                return (
                  <Fragment key={e.id}>
                    <tr className={`act-row ${isOpen ? 'open' : ''}`} onClick={() => toggleRow(e.id)}>
                      <td className="col-toggle">
                        <button className="act-toggle" aria-expanded={isOpen}
                          aria-label={isOpen ? 'Hide details' : 'Show details'}
                          onClick={(ev) => { ev.stopPropagation(); toggleRow(e.id) }}>
                          {isOpen ? '▾' : '▸'}
                        </button>
                      </td>
                      <td className="col-date">{formatDMY(e.created_at)}</td>
                      <td className="col-time">{formatHM(e.created_at)}</td>
                      <td className="col-type"><span className={`act-badge act-${e.type}`}>{TYPE_LABEL[e.type]}</span></td>
                      <td title={full}>{clip(full)}</td>
                      <td className="col-admin">{e.actor_name}</td>
                    </tr>
                    {isOpen && (
                      <tr className="act-detail-row">
                        <td colSpan={6}><ActivityDetail e={e} /></td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {loading && <p className="muted pad">Loading…</p>}
          {!loading && !error && shown.length === 0 && (
            <p className="muted pad">
              {filtersActive ? 'There are no logs with this filter' : 'No activity has been recorded yet.'}
            </p>
          )}
        </div>

        {more && !timeActive && <button className="btn" onClick={loadMore}>Load older activity</button>}
      </main>
    </div>
  )
}
