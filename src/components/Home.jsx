import { useState, useEffect, useRef } from 'react'
import { supabase, friendlyError } from '../supabaseClient'
import Coin from './Coin'

const MANGO_PARTICLES = [
  { left: '10%', size: 30, duration: 26, delay: 0, opacity: 0.05 },
  { left: '25%', size: 22, duration: 22, delay: 4, opacity: 0.05 },
  { left: '42%', size: 40, duration: 28, delay: 2, opacity: 0.05 },
  { left: '60%', size: 24, duration: 20, delay: 7, opacity: 0.05 },
  { left: '75%', size: 36, duration: 25, delay: 1, opacity: 0.05 },
  { left: '88%', size: 28, duration: 23, delay: 5, opacity: 0.05 },
]

const ADD_COINS_WAIT_SECONDS = 60

function MangoBackground() {
  return (
    <div className="mango-bg">
      {MANGO_PARTICLES.map((p, i) => (
        <span
          key={i}
          className="mango-particle"
          style={{
            left: p.left,
            fontSize: p.size,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
            '--mango-opacity': p.opacity,
          }}
        >
          🥭
        </span>
      ))}
    </div>
  )
}

export default function Home({ profile, onBalanceChange, showToast }) {
  const [bet, setBet] = useState(10)
  const [flipping, setFlipping] = useState(false)
  const [result, setResult] = useState('heads')
  const [showCoinsModal, setShowCoinsModal] = useState(false)
  const [coinsCountdown, setCoinsCountdown] = useState(null)
  const [claimingCoins, setClaimingCoins] = useState(false)
  const [resultPopup, setResultPopup] = useState(null)
  const countdownRef = useRef(null)

  const balance = profile.balance
  const waitingForCoins = coinsCountdown !== null
  const disabled = flipping || claimingCoins || waitingForCoins

  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current)
    }
  }, [])

  const setBetAmount = (amount) => {
    const val = Math.min(Math.max(1, amount), balance)
    setBet(val)
  }

  const handleFlip = async (choice) => {
    const betAmount = Math.floor(Number(bet))
    if (!betAmount || betAmount < 1) {
      showToast('Enter a valid bet amount.', 'info')
      return
    }
    if (betAmount > balance) {
      showToast('Insufficient balance for this bet.', 'info')
      return
    }

    setFlipping(true)
    setResultPopup(null)

    try {
      const { data, error } = await supabase.rpc('flip_coin', {
        p_amount: betAmount,
        p_choice: choice,
      })

      if (error) throw error

      const flipResult = data.result
      const won = data.won
      const newBalance = data.new_balance

      setResult(flipResult)
      onBalanceChange(newBalance)

      setTimeout(() => {
        setResultPopup({ won, betAmount, newBalance })
        setFlipping(false)
        setTimeout(() => setResultPopup(null), 3500)
      }, 10000)
    } catch (err) {
      setFlipping(false)
      showToast(friendlyError(err), 'loss')
    }
  }

  const claimCoinsReward = async () => {
    setClaimingCoins(true)
    try {
      const { data, error } = await supabase.rpc('claim_ad_reward')
      if (error) throw error

      onBalanceChange(data.new_balance)
      setShowCoinsModal(false)
      setCoinsCountdown(null)
      showToast('✅ +500 coins added!', 'win')
    } catch (err) {
      showToast(friendlyError(err), 'loss')
      setShowCoinsModal(false)
      setCoinsCountdown(null)
    } finally {
      setClaimingCoins(false)
    }
  }

  const startAddCoins = () => {
    if (disabled) return

    setShowCoinsModal(true)
    setCoinsCountdown(ADD_COINS_WAIT_SECONDS)

    let count = ADD_COINS_WAIT_SECONDS
    if (countdownRef.current) clearInterval(countdownRef.current)

    countdownRef.current = setInterval(() => {
      count -= 1
      if (count <= 0) {
        clearInterval(countdownRef.current)
        countdownRef.current = null
        setCoinsCountdown(0)
        claimCoinsReward()
      } else {
        setCoinsCountdown(count)
      }
    }, 1000)
  }

  return (
    <div className="flex flex-col min-h-full relative">
      <MangoBackground />

      <header className="relative z-10 flex items-center justify-between px-3 py-2 border-b border-app-border bg-app-surface/90 backdrop-blur-sm">
        <span className="font-heading text-base font-semibold text-app-text">
          👤 {profile.username}
        </span>
        <span className="font-heading text-3xl md:text-4xl font-bold text-app-accent flex items-center gap-1">
          <span>🪙</span>
          <span>{balance.toLocaleString()}</span>
        </span>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center px-3 py-4">
        <div className="home-play-card w-full max-w-md p-5 space-y-4">
          <div className="flex justify-center py-2">
            <Coin flipping={flipping} result={result} />
          </div>

          <div>
            <label className="block text-xs text-app-subtext mb-1">Bet Amount</label>
            <input
              type="number"
              min={1}
              max={balance}
              value={bet}
              disabled={disabled}
              onChange={(e) => setBetAmount(Number(e.target.value))}
              className="input-app w-full px-3 py-2 font-heading text-lg min-h-[44px] disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[10, 50, 100].map((amount) => (
              <button
                key={amount}
                type="button"
                disabled={disabled || balance < amount}
                onClick={() => setBetAmount(amount)}
                className="bet-pill py-2.5 min-h-[44px]"
              >
                {amount}
              </button>
            ))}
            <button
              type="button"
              disabled={disabled || balance < 1}
              onClick={() => setBetAmount(balance)}
              className="bet-pill py-2.5 min-h-[44px] text-xs"
            >
              All In
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleFlip('heads')}
              className="flip-btn disabled:opacity-50 disabled:cursor-not-allowed"
            >
              👑 HEADS
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleFlip('tails')}
              className="flip-btn disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ⭐ TAILS
            </button>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={startAddCoins}
            className="w-full py-3 text-sm font-medium text-app-text border border-app-border rounded-xl hover:border-app-accent hover:text-app-accent transition-colors min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {waitingForCoins
              ? `Please wait... ${coinsCountdown}`
              : claimingCoins
                ? 'Adding coins…'
                : 'Add Coins → +500'}
          </button>
        </div>
      </main>

      {resultPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 pointer-events-none">
          <div
            className={`result-popup px-8 py-6 rounded-2xl text-center shadow-2xl max-w-xs w-full ${
              resultPopup.won
                ? 'bg-win/20 border-2 border-win'
                : 'bg-loss/20 border-2 border-loss'
            }`}
          >
            <p className="text-4xl mb-2">{resultPopup.won ? '🎉' : '😔'}</p>
            <p
              className={`font-heading text-2xl font-bold ${
                resultPopup.won ? 'text-win' : 'text-loss'
              }`}
            >
              {resultPopup.won
                ? `You won ${resultPopup.betAmount} coins!`
                : `You lost ${resultPopup.betAmount} coins`}
            </p>
            <p className="text-app-subtext text-sm mt-2">
              Balance: {resultPopup.newBalance.toLocaleString()} 🪙
            </p>
          </div>
        </div>
      )}

      {showCoinsModal && coinsCountdown !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="card p-8 text-center max-w-sm w-full">
            <p className="font-heading text-3xl md:text-4xl font-bold text-app-accent leading-snug">
              Please wait... {coinsCountdown}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
