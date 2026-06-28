export default function NavBar({ view, setView }) {
  const items = [
    { id: 'home', label: 'Home', icon: '🏠' },
    { id: 'terminal', label: 'Terminal', icon: '💻' },
    { id: 'friends', label: 'Friends', icon: '👥' },
    { id: 'profile', label: 'Profile', icon: '👤' },
  ]

  const desktopBtnClass = (id) =>
    `flex flex-row items-center gap-3 px-4 py-2.5 rounded-lg transition-colors min-h-[44px] w-full text-left ${
      view === id
        ? 'text-app-accent bg-app-surface-alt'
        : 'text-app-subtext hover:text-app-text hover:bg-app-surface'
    }`

  return (
    <>
      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-app-surface border-t border-app-border flex justify-around items-stretch">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setView(item.id)}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 px-2 py-2 min-h-[52px] nav-item-mobile ${
              view === item.id ? 'active text-app-accent' : 'text-app-subtext'
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Desktop sidebar */}
      <nav className="hidden md:flex fixed left-0 top-0 bottom-0 w-[220px] z-40 bg-app-surface border-r border-app-border flex-col pt-4 px-3 gap-1">
        <h1 className="font-heading text-xl font-bold text-app-accent px-2 mb-4 tracking-wide">
          MangoFlip
        </h1>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setView(item.id)}
            className={desktopBtnClass(item.id)}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="font-medium text-sm">{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  )
}
