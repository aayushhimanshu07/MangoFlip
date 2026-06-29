import { useState, useEffect, useRef } from 'react'
import { supabase, friendlyError } from '../supabaseClient'

const AVATAR_COLORS = ['#e74c3c', '#3498db', '#9b59b6', '#e67e22', '#1abc9c', '#f39c12', '#2ecc71', '#8e44ad']

function avatarColor(username) {
  let hash = 0
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash)
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

function Avatar({ username, size = 'md' }) {
  const dim = size === 'sm' ? 'w-9 h-9 text-sm' : 'w-11 h-11 text-base'
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center text-white font-bold shrink-0`}
      style={{ backgroundColor: avatarColor(username) }}
    >
      {username[0]?.toUpperCase()}
    </div>
  )
}

function isTransferMessage(content) {
  return content.startsWith('🪙') && content.includes('sent you')
}

export default function Friends({ profile, onBalanceChange, showToast }) {
  const [tab, setTab] = useState('friends')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [pendingRequests, setPendingRequests] = useState([])
  const [friends, setFriends] = useState([])
  const [selectedFriend, setSelectedFriend] = useState(null)
  const [messages, setMessages] = useState([])
  const [messageText, setMessageText] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [transferAmount, setTransferAmount] = useState('')
  const [transferLoading, setTransferLoading] = useState(false)
  const [transferNotice, setTransferNotice] = useState(null)
  const messagesEndRef = useRef(null)

  const userId = profile.id

  useEffect(() => {
    loadFriendData()
  }, [userId])

  useEffect(() => {
    if (selectedFriend) {
      loadMessages(selectedFriend.id)
    }
  }, [selectedFriend])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const loadFriendData = async () => {
    setLoading(true)
    try {
      const { data: allFriendships, error } = await supabase
        .from('friendships')
        .select(`
          id,
          requester_id,
          receiver_id,
          status,
          requester:users_profile!requester_id(id, username),
          receiver:users_profile!receiver_id(id, username)
        `)
        .or(`requester_id.eq.${userId},receiver_id.eq.${userId}`)

      if (error) throw error

      const pending = (allFriendships ?? [])
        .filter((f) => f.status === 'pending' && f.receiver_id === userId)
        .map((f) => ({
          id: f.id,
          user: f.requester,
        }))

      const accepted = (allFriendships ?? [])
        .filter((f) => f.status === 'accepted')
        .map((f) => {
          const friend = f.requester_id === userId ? f.receiver : f.requester
          return { friendshipId: f.id, ...friend }
        })

      setPendingRequests(pending)
      setFriends(accepted)
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setLoading(false)
    }
  }

  const getRelationshipStatus = async (targetId) => {
    const { data } = await supabase
      .from('friendships')
      .select('id, status, requester_id')
      .or(
        `and(requester_id.eq.${userId},receiver_id.eq.${targetId}),and(requester_id.eq.${targetId},receiver_id.eq.${userId})`
      )
      .maybeSingle()

    if (!data) return 'none'
    if (data.status === 'accepted') return 'friends'
    if (data.requester_id === userId) return 'sent'
    return 'received'
  }

  const handleSearch = async () => {
    const term = searchTerm.trim()
    if (!term) {
      setSearchResults([])
      return
    }

    setSearchLoading(true)
    try {
      const { data, error } = await supabase.rpc('search_users', { p_query: term })
      if (error) throw error

      const withStatus = await Promise.all(
        (data ?? []).map(async (user) => ({
          ...user,
          status: await getRelationshipStatus(user.id),
        }))
      )

      setSearchResults(withStatus)
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setSearchLoading(false)
    }
  }

  const sendRequest = async (receiverId) => {
    try {
      const { error } = await supabase.from('friendships').insert({
        requester_id: userId,
        receiver_id: receiverId,
      })
      if (error) throw error
      showToast('Friend request sent!', 'info')
      handleSearch()
      loadFriendData()
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    }
  }

  const acceptRequest = async (friendshipId) => {
    try {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId)
      if (error) throw error
      showToast('Friend request accepted!', 'win')
      loadFriendData()
      setTab('friends')
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    }
  }

  const declineRequest = async (friendshipId) => {
    try {
      const { error } = await supabase.from('friendships').delete().eq('id', friendshipId)
      if (error) throw error
      loadFriendData()
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    }
  }

  const loadMessages = async (friendId) => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(
          `and(sender_id.eq.${userId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${userId})`
        )
        .order('created_at', { ascending: true })

      if (error) throw error
      setMessages(data ?? [])
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    }
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    const content = messageText.trim().slice(0, 2000)
    if (!content || !selectedFriend || sending) return

    setSending(true)
    try {
      const { error } = await supabase.from('messages').insert({
        sender_id: userId,
        receiver_id: selectedFriend.id,
        content,
      })
      if (error) throw error
      setMessageText('')
      await loadMessages(selectedFriend.id)
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setSending(false)
    }
  }

  const handleTransfer = async () => {
    const amount = Math.floor(Number(transferAmount))
    if (!amount || amount <= 0) {
      showToast('Enter a valid amount.', 'info')
      return
    }
    if (amount > profile.balance) {
      showToast('Insufficient balance.', 'info')
      return
    }

    setTransferLoading(true)
    try {
      const { error } = await supabase.rpc('transfer_coins', {
        p_to_id: selectedFriend.id,
        p_amount: amount,
      })
      if (error) throw error

      const transferContent = `🪙 ${profile.username} sent you ${amount} coins!`
      await supabase.from('messages').insert({
        sender_id: userId,
        receiver_id: selectedFriend.id,
        content: transferContent,
      })

      onBalanceChange(profile.balance - amount)
      setTransferAmount('')
      setShowTransferModal(false)
      setTransferNotice({
        text: `Sent ${amount} coins to ${selectedFriend.username}`,
      })
      setTimeout(() => setTransferNotice(null), 4000)
      await loadMessages(selectedFriend.id)
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setTransferLoading(false)
    }
  }

  const openChat = (friend) => {
    setSelectedFriend(friend)
    setTransferNotice(null)
    setShowTransferModal(false)
  }

  const closeChat = () => {
    setSelectedFriend(null)
    setShowTransferModal(false)
    setTransferNotice(null)
  }

  const statusLabel = (status) => {
    if (status === 'friends') return <span className="text-win text-xs">Friends</span>
    if (status === 'sent') return <span className="text-app-subtext text-xs">Request Sent</span>
    return null
  }

  /* ── Full-screen DM view ── */
  if (selectedFriend) {
    return (
      <div className="fixed inset-0 md:left-[220px] top-[44px] bottom-[52px] md:bottom-0 z-20 flex flex-col bg-app-bg">
        <div className="flex items-center gap-3 px-3 py-2.5 border-b border-app-border bg-app-surface shrink-0">
          <button
            type="button"
            onClick={closeChat}
            className="text-app-text text-xl w-10 h-10 flex items-center justify-center hover:text-app-accent"
            aria-label="Back"
          >
            ←
          </button>
          <Avatar username={selectedFriend.username} size="sm" />
          <span className="font-heading font-semibold text-app-text flex-1 truncate">
            {selectedFriend.username}
          </span>
          <button
            type="button"
            onClick={() => setShowTransferModal(true)}
            className="text-xs font-semibold text-app-accent border border-app-accent px-3 py-1.5 rounded-full hover:bg-app-accent/10"
          >
            Send Coins
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
          {messages.map((msg) => {
            if (isTransferMessage(msg.content)) {
              const isReceiver = msg.receiver_id === userId
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <div className="px-4 py-2 rounded-full bg-app-surface-alt border border-app-border text-xs text-app-subtext text-center max-w-[90%]">
                    {isReceiver
                      ? msg.content.replace('🪙 ', '')
                      : `You sent ${msg.content.match(/(\d+) coins/)?.[1] ?? ''} coins to ${selectedFriend.username}`}
                  </div>
                </div>
              )
            }

            const isMine = msg.sender_id === userId
            return (
              <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[78%] px-4 py-2 rounded-3xl text-sm ${
                    isMine
                      ? 'bg-app-accent text-app-on-accent rounded-br-md'
                      : 'bg-[#2a2a2a] text-app-text rounded-bl-md'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            )
          })}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={sendMessage}
          className="flex gap-2 px-3 py-3 border-t border-app-border bg-app-surface shrink-0"
        >
          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Message…"
            maxLength={2000}
            className="input-app flex-1 px-4 py-2.5 min-h-[44px] rounded-full"
          />
          <button
            type="submit"
            disabled={sending || !messageText.trim()}
            className="bg-app-accent text-app-on-accent font-semibold px-5 rounded-full min-h-[44px] hover:bg-app-accent-hover disabled:opacity-50"
          >
            {sending ? '…' : 'Send'}
          </button>
        </form>

        {showTransferModal && (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
            <div className="card w-full max-w-sm p-5 space-y-4">
              <h3 className="font-heading text-lg font-bold text-app-text">
                Send Coins to {selectedFriend.username}
              </h3>
              <input
                type="number"
                min={1}
                max={profile.balance}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="Amount"
                className="input-app w-full px-3 py-2.5 min-h-[44px]"
              />
              <p className="text-xs text-app-subtext">
                Your balance: {profile.balance.toLocaleString()} 🪙
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleTransfer}
                  disabled={transferLoading}
                  className="flex-1 bg-app-accent text-app-on-accent font-semibold py-2.5 rounded-lg min-h-[44px] hover:bg-app-accent-hover disabled:opacity-50"
                >
                  {transferLoading ? 'Sending…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 text-app-subtext min-h-[44px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {transferNotice && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 pointer-events-none">
            <div className="result-popup bg-app-surface border-2 border-app-accent px-6 py-5 rounded-2xl text-center shadow-2xl">
              <p className="text-3xl mb-2">🪙</p>
              <p className="font-heading text-lg font-bold text-app-accent">{transferNotice.text}</p>
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ── Friends list view ── */
  return (
    <div className="flex flex-col min-h-[calc(100vh-96px)] md:min-h-[calc(100vh-44px)]">
      <div className="px-3 pt-3 pb-2 border-b border-app-border bg-app-surface">
        <div className="flex gap-2 mb-3">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold min-h-[40px] ${
              tab === 'friends'
                ? 'bg-app-accent text-app-on-accent'
                : 'bg-app-surface-alt text-app-subtext'
            }`}
          >
            Friends
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold min-h-[40px] relative ${
              tab === 'requests'
                ? 'bg-app-accent text-app-on-accent'
                : 'bg-app-surface-alt text-app-subtext'
            }`}
          >
            Requests
            {pendingRequests.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-loss text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                {pendingRequests.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search users…"
            className="input-app flex-1 px-3 py-2 text-sm min-h-[40px] rounded-full"
          />
          <button
            type="button"
            onClick={handleSearch}
            disabled={searchLoading}
            className="bg-app-accent text-app-on-accent font-semibold px-4 rounded-full min-h-[40px] text-sm hover:bg-app-accent-hover disabled:opacity-50"
          >
            {searchLoading ? '…' : 'Go'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {searchResults.map((user) => (
              <div
                key={user.id}
                className="card flex items-center justify-between px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <Avatar username={user.username} size="sm" />
                  <span className="font-medium text-sm">{user.username}</span>
                </div>
                {user.status === 'none' ? (
                  <button
                    type="button"
                    onClick={() => sendRequest(user.id)}
                    className="text-xs bg-app-surface-alt px-3 py-1.5 rounded-full hover:bg-app-accent hover:text-app-on-accent transition-colors"
                  >
                    Add
                  </button>
                ) : (
                  statusLabel(user.status)
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {loading ? (
          <p className="text-app-subtext text-sm">Loading…</p>
        ) : tab === 'requests' ? (
          pendingRequests.length === 0 ? (
            <p className="text-app-subtext text-sm text-center py-8">No pending requests</p>
          ) : (
            <div className="space-y-2">
              {pendingRequests.map((req) => (
                <div key={req.id} className="card flex items-center justify-between px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar username={req.user?.username ?? '?'} />
                    <span className="font-medium">{req.user?.username}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => acceptRequest(req.id)}
                      className="text-xs bg-win text-black px-3 py-1.5 rounded-full font-semibold"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => declineRequest(req.id)}
                      className="text-xs bg-app-surface-alt px-3 py-1.5 rounded-full hover:bg-loss hover:text-white"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : friends.length === 0 ? (
          <p className="text-app-subtext text-sm text-center py-8">
            No friends yet — search above to add some!
          </p>
        ) : (
          <div className="space-y-2">
            {friends.map((friend) => (
              <button
                key={friend.id}
                type="button"
                onClick={() => openChat(friend)}
                className="card w-full flex items-center gap-3 px-4 py-3 text-left hover:border-app-accent/50 transition-colors"
              >
                <Avatar username={friend.username} />
                <span className="font-heading font-semibold text-app-text">{friend.username}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
