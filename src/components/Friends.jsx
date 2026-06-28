import { useState, useEffect, useRef } from 'react'
import { supabase, friendlyError } from '../supabaseClient'

export default function Friends({ profile, onBalanceChange, showToast }) {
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
  const [showTransfer, setShowTransfer] = useState(false)
  const [transferAmount, setTransferAmount] = useState('')
  const [transferLoading, setTransferLoading] = useState(false)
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

      onBalanceChange(profile.balance - amount)
      setTransferAmount('')
      setShowTransfer(false)
      showToast(`✅ Sent ${amount} coins to ${selectedFriend.username}!`, 'win')
    } catch (err) {
      showToast(friendlyError(err), 'loss')
    } finally {
      setTransferLoading(false)
    }
  }

  const statusLabel = (status) => {
    if (status === 'friends') return <span className="text-win text-xs">Friends</span>
    if (status === 'sent') return <span className="text-app-subtext text-xs">Request Sent</span>
    return null
  }

  return (
    <div className="flex flex-col md:flex-row h-full min-h-[calc(100vh-96px)] md:min-h-[calc(100vh-44px)]">
      {/* Left panel */}
      <div className="w-full md:w-72 lg:w-80 border-b md:border-b-0 md:border-r border-app-border flex flex-col bg-app-bg md:max-h-[calc(100vh-44px)] md:overflow-y-auto">
        <div className="p-3 border-b border-app-border">
          <h2 className="font-heading text-base font-bold mb-2">Find Friends</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Search username…"
              className="input-app flex-1 px-2.5 py-2 text-sm min-h-[40px]"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={searchLoading}
              className="bg-app-accent text-app-on-accent font-semibold px-3 rounded-lg min-h-[40px] text-sm hover:bg-app-accent-hover disabled:opacity-50"
            >
              {searchLoading ? '…' : 'Search'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {searchResults.map((user) => (
                <div
                  key={user.id}
                  className="card flex items-center justify-between px-2.5 py-2"
                >
                  <span className="font-medium text-sm">{user.username}</span>
                  {user.status === 'none' ? (
                    <button
                      type="button"
                      onClick={() => sendRequest(user.id)}
                      className="text-xs bg-app-surface-alt px-2.5 py-1 rounded-full hover:bg-app-accent hover:text-app-on-accent transition-colors min-h-[32px]"
                    >
                      Send Request
                    </button>
                  ) : (
                    statusLabel(user.status)
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-3 text-app-subtext text-sm">Loading…</div>
        ) : (
          <>
            {pendingRequests.length > 0 && (
              <div className="p-3 border-b border-app-border">
                <h3 className="font-heading text-xs font-semibold text-app-subtext uppercase tracking-wide mb-2">
                  Pending Requests
                </h3>
                <div className="space-y-1.5">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="card flex items-center justify-between px-2.5 py-2"
                    >
                      <span className="text-sm">{req.user?.username}</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => acceptRequest(req.id)}
                          className="text-xs bg-win text-black px-2.5 py-1 rounded-lg font-medium min-h-[32px]"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => declineRequest(req.id)}
                          className="text-xs bg-app-surface-alt px-2.5 py-1 rounded-lg hover:bg-loss hover:text-white transition-colors min-h-[32px]"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3 flex-1">
              <h3 className="font-heading text-xs font-semibold text-app-subtext uppercase tracking-wide mb-2">
                Friends
              </h3>
              {friends.length === 0 ? (
                <p className="text-app-subtext text-xs">No friends yet. Search above to add some!</p>
              ) : (
                <div className="space-y-0.5">
                  {friends.map((friend) => (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => {
                        setSelectedFriend(friend)
                        setShowTransfer(false)
                      }}
                      className={`w-full text-left px-2.5 py-2.5 rounded-lg transition-colors min-h-[40px] text-sm ${
                        selectedFriend?.id === friend.id
                          ? 'bg-app-accent/20 text-app-accent border border-app-accent/30'
                          : 'hover:bg-app-surface text-app-text'
                      }`}
                    >
                      {friend.username}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right panel — chat */}
      <div className="flex-1 flex flex-col min-h-[300px] md:min-h-0">
        {selectedFriend ? (
          <>
            <div className="px-3 py-2 border-b border-app-border bg-app-surface">
              <h2 className="font-heading text-base font-semibold">{selectedFriend.username}</h2>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.sender_id === userId ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[75%] px-3 py-1.5 rounded-2xl text-sm ${
                      msg.sender_id === userId
                        ? 'bg-app-accent text-app-on-accent rounded-br-sm'
                        : 'card rounded-bl-sm'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-3 border-t border-app-border bg-app-surface space-y-2">
              {showTransfer ? (
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    min={1}
                    max={profile.balance}
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="Amount"
                    className="input-app flex-1 px-2.5 py-2 min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={handleTransfer}
                    disabled={transferLoading}
                    className="bg-app-accent text-app-on-accent font-semibold px-3 rounded-lg min-h-[40px] text-sm hover:bg-app-accent-hover disabled:opacity-50"
                  >
                    {transferLoading ? '…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTransfer(false)}
                    className="text-app-subtext px-2 min-h-[40px] text-sm"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTransfer(true)}
                  className="text-xs text-app-accent hover:underline"
                >
                  Send Coins
                </button>
              )}

              <form onSubmit={sendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Type a message…"
                  maxLength={2000}
                  className="input-app flex-1 px-3 py-2 min-h-[40px]"
                />
                <button
                  type="submit"
                  disabled={sending || !messageText.trim()}
                  className="bg-app-accent text-app-on-accent font-semibold px-4 rounded-lg min-h-[40px] text-sm hover:bg-app-accent-hover disabled:opacity-50"
                >
                  {sending ? '…' : 'Send'}
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-app-subtext p-6 text-center text-sm">
            Select a friend to start chatting
          </div>
        )}
      </div>
    </div>
  )
}
