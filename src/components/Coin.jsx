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

  const transform = flipping ? undefined : `rotateY(${restDeg}deg)`

  return (
    <div className={`coin-scene mx-auto ${!flipping ? 'idle-glow' : ''}`}>
      <div
        className={`coin ${flipping ? 'flipping' : ''}`}
        style={{
          '--spin-deg': `${spinDeg}deg`,
          transform: flipping ? undefined : transform,
        }}
      >
        <div className="coin-face coin-face-heads">
          <span className="coin-letter">H</span>
        </div>
        <div className="coin-face coin-face-tails">
          <span className="coin-letter">T</span>
        </div>
      </div>
    </div>
  )
}
