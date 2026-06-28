import { useState, useEffect } from 'react'
import { supabase, friendlyError } from '../supabaseClient'

const TYPE_LABELS = {
  bet_win: { label: 'Bet Won', color: 'text-win' },
  bet_loss: { label: 'Bet Lost', color: 'text-loss' },
  transfer: { label: 'Transfer', color: 'text-blue-400' },
  ad_reward: { label: 'Ad Reward', color: 'text-win' },
}

export default function Profile({ profile, onLogout, showToast }) {
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [logoutLoading, setLogoutLoading] = useState(false)

  useEffect(() => {
    loadTransactions()
  }, [profile.id])

  const loadTransactions = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .or(`from_id.eq.${profile.id},to_id.eq.${profile.id}`)
        .order('created_at', { ascending: false })
        .limit(20)

      if (error) throw error
      setTransactions(data ?? [])
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    setLogoutLoading(true)
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      onLogout()
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setLogoutLoading(false)
    }
  }

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatAmount = (tx) => {
    const isIncoming =
      tx.type === 'bet_win' ||
      tx.type === 'ad_reward' ||
      (tx.type === 'transfer' && tx.to_id === profile.id)
    const prefix = isIncoming ? '+' : '-'
    return `${prefix}${tx.amount}`
  }

  return (
    <div className="flex flex-col min-h-full">
      <div className="card mx-3 mt-3 p-4 text-center">
        <p className="font-heading text-3xl font-bold text-app-text mb-1">{profile.username}</p>
        <p className="font-heading text-2xl font-bold text-app-accent mb-2">
          🪙 {profile.balance.toLocaleString()} coins
        </p>
        <p className="text-app-subtext text-xs max-w-md mx-auto">
          Your username is your only identity. Keep it safe.
        </p>
      </div>

      <div className="flex-1 p-3">
        <h2 className="font-heading text-base font-semibold mb-2 px-1">Transaction History</h2>

        {loading ? (
          <p className="text-app-subtext text-sm px-1">Loading transactions…</p>
        ) : transactions.length === 0 ? (
          <p className="text-app-subtext text-sm px-1">No transactions yet.</p>
        ) : (
          <div className="space-y-1.5">
            {transactions.map((tx) => {
              const meta = TYPE_LABELS[tx.type] ?? { label: tx.type, color: 'text-app-text' }
              const isPositive = formatAmount(tx).startsWith('+')
              return (
                <div
                  key={tx.id}
                  className="card flex items-center justify-between px-3 py-2.5"
                >
                  <div>
                    <p className={`font-medium text-sm ${meta.color}`}>{meta.label}</p>
                    <p className="text-app-subtext text-xs mt-0.5">{formatDate(tx.created_at)}</p>
                  </div>
                  <span
                    className={`font-heading text-base font-bold ${
                      isPositive ? 'text-win' : 'text-loss'
                    }`}
                  >
                    {formatAmount(tx)} coins
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="p-3 border-t border-app-border">
        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutLoading}
          className="w-full max-w-md mx-auto block bg-app-surface-alt text-app-text font-medium rounded-lg py-3 min-h-[44px] hover:bg-loss hover:text-white transition-colors disabled:opacity-50"
        >
          {logoutLoading ? 'Logging out…' : 'Logout'}
        </button>
      </div>
    </div>
  )
}
