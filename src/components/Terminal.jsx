import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase, friendlyError } from '../supabaseClient'
import '../styles/terminal.css'

const WELCOME = [
  'Welcome to MangoFlip Terminal v1.0',
  'Type mango help to see available commands.',
]

const HELP_TEXT = `Available commands:
  mango bal                      — Check your coin balance
  mango cf <amount>              — Flip a coin and bet amount coins
  mango friends                  — View your friends list
  mango send <user> <amount>     — Send coins to a friend
  mango profile                  — View your profile
  mango help                     — Show this help message
  clear                          — Clear the terminal`

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default function Terminal({ profile, onBalanceChange }) {
  const [lines, setLines] = useState(WELCOME)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const outputRef = useRef(null)

  useEffect(() => {
    outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight, behavior: 'smooth' })
  }, [lines, busy])

  const appendLines = useCallback((newLines) => {
    setLines((prev) => [...prev, ...newLines])
  }, [])

  const fetchBalance = async () => {
    const { data, error } = await supabase
      .from('users_profile')
      .select('balance')
      .eq('id', profile.id)
      .single()
    if (error) throw error
    return data.balance
  }

  const fetchFriends = async () => {
    const { data, error } = await supabase
      .from('friendships')
      .select(`
        id, requester_id, receiver_id, status,
        requester:users_profile!requester_id(id, username),
        receiver:users_profile!receiver_id(id, username)
      `)
      .or(`requester_id.eq.${profile.id},receiver_id.eq.${profile.id}`)
      .eq('status', 'accepted')

    if (error) throw error

    return (data ?? []).map((f) =>
      f.requester_id === profile.id ? f.receiver : f.requester
    )
  }

  const handleCf = async (amount) => {
    const balance = await fetchBalance()

    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      appendLines(['Invalid amount. Usage: mango cf <amount>'])
      return
    }
    if (amount > balance) {
      appendLines([`Insufficient balance. You only have ${balance} coins.`])
      return
    }

    setBusy(true)
    appendLines([`Placing bet of ${amount} coins...`])
    await delay(800)
    appendLines(['A coin is tossed into the air...'])
    await delay(1000)
    appendLines(['It spins... and spins...'])
    await delay(1200)
    appendLines(['The results are...'])
    await delay(1000)

    try {
      const { data, error } = await supabase.rpc('flip_coin', {
        p_amount: amount,
        p_choice: null,
      })

      if (error) {
        appendLines([friendlyError(error)])
        setBusy(false)
        return
      }

      const won = data.won
      const finalBalance = data.new_balance

      if (won) {
        appendLines([
          `HEADS! You won ${amount} coins!`,
          `New balance: ${finalBalance} coins`,
        ])
      } else {
        appendLines([
          `TAILS! You lost ${amount} coins.`,
          `New balance: ${finalBalance} coins`,
        ])
      }

      onBalanceChange(finalBalance)
    } catch {
      appendLines(['Something went wrong. Please try again.'])
    } finally {
      setBusy(false)
    }
  }

  const handleSend = async (username, amount) => {
    const balance = await fetchBalance()

    if (!username || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      appendLines(['Invalid usage. Usage: mango send <user> <amount>'])
      return
    }
    if (amount > balance) {
      appendLines([`Insufficient balance. You only have ${balance} coins.`])
      return
    }

    const friends = await fetchFriends()
    const friend = friends.find(
      (f) => f.username.toLowerCase() === username.toLowerCase()
    )

    if (!friend) {
      appendLines([`You are not friends with ${username}.`])
      return
    }

    setBusy(true)
    appendLines([`Sending ${amount} coins to ${friend.username}...`])
    await delay(800)

    const { error } = await supabase.rpc('transfer_coins', {
      p_to_id: friend.id,
      p_amount: amount,
    })

    if (error) {
      appendLines([friendlyError(error)])
      setBusy(false)
      return
    }

    const newBalance = balance - amount
    onBalanceChange(newBalance)
    appendLines([
      `Done! Sent ${amount} coins to ${friend.username}.`,
      `New balance: ${newBalance} coins`,
    ])
    setBusy(false)
  }

  const runCommand = async (raw) => {
    const trimmed = raw.trim()
    if (!trimmed) return

    appendLines([`$ ${trimmed}`])
    setHistory((prev) => [...prev, trimmed])
    setHistoryIndex(-1)

    const parts = trimmed.split(/\s+/)
    const cmd = parts[0].toLowerCase()

    if (cmd === 'clear') {
      setLines([])
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'help') {
      appendLines([HELP_TEXT])
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'bal') {
      try {
        const bal = await fetchBalance()
        appendLines([`Balance: ${bal} coins`])
      } catch {
        appendLines(['Failed to fetch balance.'])
      }
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'cf') {
      try {
        await handleCf(parseInt(parts[2], 10))
      } catch {
        appendLines(['Something went wrong. Please try again.'])
        setBusy(false)
      }
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'friends') {
      try {
        const friends = await fetchFriends()
        if (friends.length === 0) {
          appendLines(['no friends yet — use the Friends page to add some'])
        } else {
          appendLines(['Your friends:', ...friends.map((f) => `  ${f.username}`)])
        }
      } catch {
        appendLines(['Failed to fetch friends.'])
      }
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'send') {
      try {
        await handleSend(parts[2], parseInt(parts[3], 10))
      } catch {
        appendLines(['Something went wrong. Please try again.'])
        setBusy(false)
      }
      return
    }

    if (cmd === 'mango' && parts[1]?.toLowerCase() === 'profile') {
      const memberSince = new Date(profile.created_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
      try {
        const bal = await fetchBalance()
        appendLines([
          `Username: ${profile.username}`,
          `Balance: ${bal} coins`,
          `Member since: ${memberSince}`,
        ])
      } catch {
        appendLines(['Failed to fetch profile.'])
      }
      return
    }

    appendLines([`Unknown command: ${trimmed}. Type mango help for available commands.`])
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (busy || !input.trim()) return
    const value = input
    setInput('')
    runCommand(value)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (history.length === 0) return
      const newIndex = historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1)
      setHistoryIndex(newIndex)
      setInput(history[newIndex])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex === -1) return
      const newIndex = historyIndex + 1
      if (newIndex >= history.length) {
        setHistoryIndex(-1)
        setInput('')
      } else {
        setHistoryIndex(newIndex)
        setInput(history[newIndex])
      }
    }
  }

  return (
    <div className="terminal-root flex flex-col h-[calc(100vh-44px-52px)] md:h-[calc(100vh-44px)]">
      <div className="terminal-topbar px-3 py-2 text-xs shrink-0">
        MangoFlip Terminal v1.0 — type mango help to start
      </div>

      <div ref={outputRef} className="terminal-output flex-1 overflow-y-auto px-3 py-2">
        {lines.map((line, i) => (
          <div key={i} className="terminal-line whitespace-pre-wrap">
            {line}
          </div>
        ))}
        {busy && (
          <div className="terminal-line">
            <span className="terminal-cursor">▌</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="terminal-input-bar flex items-center px-3 py-2 shrink-0 gap-1">
        <span className="terminal-prompt shrink-0">$</span>
        {busy ? (
          <span className="terminal-cursor flex-1">▌</span>
        ) : (
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            className="terminal-input flex-1 bg-transparent outline-none"
            autoComplete="off"
            spellCheck={false}
            maxLength={500}
          />
        )}
      </form>
    </div>
  )
}
