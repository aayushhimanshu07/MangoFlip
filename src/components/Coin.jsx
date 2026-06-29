import { useEffect, useState } from 'react'
import '../styles/coin.css'

export default function Coin({ flipping, result }) {
  const spinDeg = result === 'tails' ? 2340 : 2160
  const [restDeg, setRestDeg] = useState(0)

  useEffect(() => {
    if (!flipping) return
    const timer = setTimeout(() => {
      setRestDeg(spinDeg)
    }, 10000)
    return () => clearTimeout(timer)
  }, [flipping, spinDeg])

  const transform = flipping || !restDeg ? undefined : `rotateY(${restDeg}deg)`

  return (
    <div className="coin-scene mx-auto">
      <div
        className={`coin ${flipping ? 'flipping' : restDeg ? '' : 'coin-idle'}`}
        style={{
          '--spin-deg': `${spinDeg}deg`,
          transform,
        }}
      >
        <div className="coin-edge-ring" />
        <div className="coin-face coin-face-heads">
          <div className="coin-face-inner">
            <span className="coin-icon">👑</span>
            <span className="coin-label">Heads</span>
          </div>
        </div>
        <div className="coin-face coin-face-tails">
          <div className="coin-face-inner">
            <span className="coin-icon">★</span>
            <span className="coin-label">Tails</span>
          </div>
        </div>
      </div>
    </div>
  )
}
