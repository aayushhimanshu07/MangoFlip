import { useState, useEffect, useCallback } from 'react'
import { supabase, friendlyError } from './supabaseClient'
import Auth from './components/Auth'
import Home from './components/Home'
import Terminal from './components/Terminal'
import Friends from './components/Friends'
import Profile from './components/Profile'
import NavBar from './components/NavBar'
import Toast from './components/Toast'

function ThemeToggle({ theme, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center justify-center w-9 h-9 rounded-lg bg-app-surface-alt border border-app-border text-app-text hover:border-app-accent transition-colors"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? '🌙' : '☀️'}
    </button>
  )
}

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [view, setView] = useState('home')
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark')

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      document.documentElement.classList.remove('dark', 'light')
      document.documentElement.classList.add(next)
      localStorage.setItem('theme', next)
      return next
    })
  }

  const fetchProfile = async (userId) => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('users_profile')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) throw error
      setProfile(data)
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession)
      if (currentSession) {
        fetchProfile(currentSession.user.id)
      } else {
        setLoading(false)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession)
      if (currentSession) {
        fetchProfile(currentSession.user.id)
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleAuthSuccess = () => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (currentSession) {
        fetchProfile(currentSession.user.id)
      }
    })
  }

  const handleBalanceChange = (newBalance) => {
    setProfile((prev) => (prev ? { ...prev, balance: newBalance } : prev))
  }

  const handleLogout = () => {
    setProfile(null)
    setSession(null)
    setView('home')
  }

  if (loading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-app-bg">
        <div className="font-heading text-2xl text-app-accent animate-pulse">Loading…</div>
      </div>
    )
  }

  if (!session || !profile) {
    return (
      <>
        <Auth theme={theme} onToggleTheme={toggleTheme} onAuthSuccess={handleAuthSuccess} />
        {toast && (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onDismiss={dismissToast}
          />
        )}
      </>
    )
  }

  return (
    <div className="min-h-screen bg-app-bg">
      <NavBar view={view} setView={setView} />

      {/* Top bar with theme toggle */}
      <header className="fixed top-0 right-0 left-0 md:left-[220px] z-30 flex items-center justify-between px-3 py-2 bg-app-surface border-b border-app-border h-[44px]">
        <span className="font-heading text-sm font-semibold text-app-subtext truncate">
          {view === 'home' && 'Mango Flip'}
          {view === 'terminal' && 'Terminal'}
          {view === 'friends' && 'Friends'}
          {view === 'profile' && 'Profile'}
        </span>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </header>

      <div className="md:ml-[220px] pt-[44px] pb-[52px] md:pb-0 min-h-screen">
        {view === 'home' && (
          <Home
            profile={profile}
            onBalanceChange={handleBalanceChange}
            showToast={showToast}
          />
        )}
        {view === 'terminal' && (
          <Terminal profile={profile} onBalanceChange={handleBalanceChange} />
        )}
        {view === 'friends' && (
          <Friends
            profile={profile}
            onBalanceChange={handleBalanceChange}
            showToast={showToast}
          />
        )}
        {view === 'profile' && (
          <Profile
            profile={profile}
            onLogout={handleLogout}
            showToast={showToast}
          />
        )}
      </div>

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onDismiss={dismissToast}
        />
      )}
    </div>
  )
}
