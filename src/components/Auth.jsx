import { useState } from 'react'
import { supabase, usernameToEmail, friendlyError } from '../supabaseClient'

const MANGO_PARTICLES = [
  { left: '6%', size: 32, duration: 24, delay: 0, opacity: 0.12 },
  { left: '18%', size: 22, duration: 20, delay: 3, opacity: 0.09 },
  { left: '32%', size: 48, duration: 28, delay: 1, opacity: 0.15 },
  { left: '45%', size: 26, duration: 22, delay: 6, opacity: 0.1 },
  { left: '58%', size: 38, duration: 26, delay: 2, opacity: 0.13 },
  { left: '72%', size: 20, duration: 18, delay: 8, opacity: 0.08 },
  { left: '85%', size: 44, duration: 30, delay: 4, opacity: 0.14 },
  { left: '94%', size: 28, duration: 21, delay: 7, opacity: 0.11 },
  { left: '12%', size: 36, duration: 25, delay: 10, opacity: 0.1 },
  { left: '52%', size: 24, duration: 19, delay: 12, opacity: 0.09 },
  { left: '78%', size: 52, duration: 32, delay: 5, opacity: 0.15 },
  { left: '38%', size: 30, duration: 23, delay: 9, opacity: 0.12 },
]

function MangoBackground({ subtle = false }) {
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
            '--mango-opacity': subtle ? Math.min(p.opacity, 0.05) : p.opacity,
          }}
        >
          🥭
        </span>
      ))}
    </div>
  )
}

function ThemeToggle({ theme, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-lg bg-app-surface-alt border border-app-border text-app-text hover:border-app-accent transition-colors"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? '🌙' : '☀️'}
    </button>
  )
}

function Landing({ onLogin, onSignup }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative bg-[#0a0a0a] px-4">
      <MangoBackground />
      <div className="relative z-10 flex flex-col items-center text-center">
        <h1 className="font-display font-extrabold text-[#f5c518] text-5xl md:text-[72px] leading-tight animate-fade-in-up">
          MangoFlip
        </h1>
        <p className="mt-4 text-[#888888] text-lg font-light animate-fade-in-up-delay">
          Flip. Win. Send. Repeat.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4 animate-fade-in-up-delay-2">
          <button
            type="button"
            onClick={onLogin}
            className="min-w-[140px] min-h-[52px] px-8 rounded-full bg-[#f5c518] text-black font-semibold text-base hover:bg-[#ffe566] transition-colors"
          >
            Login
          </button>
          <button
            type="button"
            onClick={onSignup}
            className="min-w-[140px] min-h-[52px] px-8 rounded-full bg-transparent border-2 border-[#f5c518] text-[#f5c518] font-semibold text-base hover:bg-[#f5c518]/10 transition-colors"
          >
            Sign Up
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Auth({ theme, onToggleTheme, onAuthSuccess }) {
  const [screen, setScreen] = useState('landing')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const resetForm = () => {
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  const goToLanding = () => {
    resetForm()
    setScreen('landing')
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const trimmed = username.trim()
      if (!trimmed || !password) {
        setError('Please enter username and password.')
        return
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: usernameToEmail(trimmed),
        password,
      })

      if (authError) throw authError
      onAuthSuccess()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const trimmed = username.trim().toLowerCase()
      if (!trimmed || !password) {
        setError('Please fill in all fields.')
        return
      }
      if (trimmed.length < 3) {
        setError('Username must be at least 3 characters.')
        return
      }
      if (!/^[a-z0-9_]+$/.test(trimmed)) {
        setError('Username can only contain letters, numbers, and underscores.')
        return
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }

      const { data, error: authError } = await supabase.auth.signUp({
        email: usernameToEmail(trimmed),
        password,
      })

      if (authError) throw authError
      if (!data.user) throw new Error('Signup failed. Please try again.')

      const { error: profileError } = await supabase.from('users_profile').insert({
        id: data.user.id,
        username: trimmed,
      })

      if (profileError) throw profileError
      onAuthSuccess()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  if (screen === 'landing') {
    return (
      <>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <Landing
          onLogin={() => {
            resetForm()
            setScreen('login')
          }}
          onSignup={() => {
            resetForm()
            setScreen('signup')
          }}
        />
      </>
    )
  }

  const isLogin = screen === 'login'

  return (
    <div className="min-h-screen flex items-center justify-center p-3 bg-app-bg relative">
      <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      <div className="card w-full max-w-md p-5 md:p-6 relative z-10">
        <button
          type="button"
          onClick={goToLanding}
          className="text-app-subtext text-sm mb-4 hover:text-app-accent transition-colors"
        >
          ← Back
        </button>

        <h1 className="font-heading text-3xl font-bold text-app-accent text-center mb-1">
          {isLogin ? 'Welcome Back' : 'Create Account'}
        </h1>
        <p className="text-app-subtext text-center mb-5 text-sm">
          {isLogin ? 'Log in to your MangoFlip account' : 'Join MangoFlip today'}
        </p>

        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-loss/10 border border-loss/30 text-loss text-sm">
            {error}
          </div>
        )}

        {isLogin ? (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs text-app-subtext mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
                placeholder="your_username"
                autoComplete="username"
              />
            </div>
            <div>
              <label className="block text-xs text-app-subtext mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-app-accent text-app-on-accent font-heading font-bold text-lg rounded-lg py-2.5 min-h-[44px] hover:bg-app-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Logging in…' : 'Login'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignup} className="space-y-3">
            <div className="p-2.5 rounded-lg bg-app-accent/10 border border-app-accent/30 text-app-accent text-xs">
              ⚠️ Remember your username exactly. If you forget it, your account cannot be recovered.
            </div>
            <div>
              <label className="block text-xs text-app-subtext mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
                placeholder="pick_a_username"
                autoComplete="username"
              />
            </div>
            <div>
              <label className="block text-xs text-app-subtext mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="block text-xs text-app-subtext mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-app-accent text-app-on-accent font-heading font-bold text-lg rounded-lg py-2.5 min-h-[44px] hover:bg-app-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating account…' : 'Sign Up'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
