import { useState } from 'react'
import { supabase, usernameToEmail, friendlyError } from '../supabaseClient'

function ThemeToggle({ theme, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute top-4 right-4 flex items-center justify-center w-9 h-9 rounded-lg bg-app-surface-alt border border-app-border text-app-text hover:border-app-accent transition-colors"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? '🌙' : '☀️'}
    </button>
  )
}

export default function Auth({ theme, onToggleTheme, onAuthSuccess }) {
  const [tab, setTab] = useState('login')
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

  return (
    <div className="min-h-screen flex items-center justify-center p-3 bg-app-bg relative">
      <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      <div className="card w-full max-w-md p-5 md:p-6">
        <h1 className="font-heading text-3xl font-bold text-app-accent text-center mb-1">
          MangoFlip
        </h1>
        <p className="text-app-subtext text-center mb-5 text-sm">Bet coins. Flip. Win big.</p>

        <div className="flex mb-4 bg-app-bg rounded-lg p-1 border border-app-border">
          {['login', 'signup'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t)
                resetForm()
              }}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors min-h-[44px] ${
                tab === t
                  ? 'bg-app-surface-alt text-app-text'
                  : 'text-app-subtext hover:text-app-text'
              }`}
            >
              {t === 'login' ? 'Login' : 'Sign Up'}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-loss/10 border border-loss/30 text-loss text-sm">
            {error}
          </div>
        )}

        {tab === 'login' ? (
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
