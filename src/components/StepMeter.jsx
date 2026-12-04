import { LEVELS } from '../lib/constants'

// 3-step meter used for both crowd level and popularity.
export default function StepMeter({ label, level, kind }) {
  return (
    <div className="meter">
      <span className="meter-label">{label}</span>
      <div className="steps" role="img" aria-label={`${label}: ${LEVELS[level - 1]}, ${level} of 3`}>
        {[1, 2, 3].map((i) => (
          <span key={i} className={`step ${i <= level ? `on ${kind}-${level}` : ''}`} />
        ))}
      </div>
      <span className="meter-value">{LEVELS[level - 1]}</span>
    </div>
  )
}
