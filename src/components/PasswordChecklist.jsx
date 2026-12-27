export default function PasswordChecklist({ rules }) {
  return (
    <ul className="pw-rules" aria-label="Password rules">
      {rules.map((r) => (
        <li key={r.id} className={r.pass ? 'ok' : ''}>
          <span aria-hidden="true">{r.pass ? '✓' : '○'}</span> {r.label}
          <span className="sr-only">{r.pass ? ' (met)' : ' (not met yet)'}</span>
        </li>
      ))}
    </ul>
  )
}
