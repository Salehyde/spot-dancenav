import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { USAGE } from '../lib/constants'

export default function GuideModal({ loggedIn, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal guide" role="dialog" aria-modal="true" aria-labelledby="guide-title"
        onClick={(e) => e.stopPropagation()}>
        <div className="guide-head">
          <h2 id="guide-title">How Dance Spots SG works</h2>
          <button className="icon-btn" aria-label="Close guide" onClick={onClose}>×</button>
        </div>

        <section>
          <h3>Find a spot</h3>
          <p>Each pin is a place in Singapore to practise dance or film covers, or a studio you can rent. Click or tap a pin to open its card.</p>
          <ul className="guide-legend">
            {USAGE.map((u) => (
              <li key={u.id}><span className="dot" style={{ '--c': u.color }} /> {u.label}</li>
            ))}
          </ul>
        </section>

        <section>
          <h3>Read a card</h3>
          <ul className="guide-list">
            <li><strong>Crowd level</strong> and <strong>Popularity</strong> each have three steps, from Low to High.</li>
            <li><strong>Labels</strong> show whether it is sheltered, whether practising or filming is allowed there, and extras like mirrors.</li>
            <li>You’ll also see the best time to go, who posted the spot, and when it was last checked.</li>
            <li><strong>Studio - Rental</strong> pins (yellow) show a price and a link to the studio instead of a crowd level, so you can check or enquire about a space.</li>
            <li><strong>Get directions</strong> opens Google Maps at the pin. Rules change, so check with the venue or the relevant authority before you film or practise.</li>
          </ul>
        </section>

        <section>
          <h3>Narrow it down</h3>
          <p>Use the Region and Practice or Filming buttons above the map. The count shows how many spots match.</p>
        </section>

        <section>
          <h3>Move around</h3>
          <p>
            Drag the map to move it. Zoom with the mouse wheel or the + and − buttons. The Zoom badge beside them
            reads 100% when you arrive, and the lower the number, the closer you are, down to 1%.
          </p>
        </section>

        <section>
          <h3>Save favourites</h3>
          <p>Members can tap ♡ Save on a card. Your saved spots are listed under ♥ Saved at the top.</p>
        </section>

        {!loggedIn && (
          <p className="guide-cta">
            Want to save your favourite spots?{' '}
            <Link to="/login" onClick={onClose}>Sign up/Log in now!</Link>
          </p>
        )}
      </div>
    </div>
  )
}
