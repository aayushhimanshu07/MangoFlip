import { useEffect } from 'react'

const styles = {
  win: 'bg-win/20 border-win text-win',
  loss: 'bg-loss/20 border-loss text-loss',
  info: 'bg-blue-500/20 border-blue-500 text-blue-400',
}

export default function Toast({ message, type = 'info', onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 3000)
    return () => clearTimeout(timer)
  }, [onDismiss])

  return (
    <div className="fixed bottom-[60px] md:bottom-8 left-1/2 -translate-x-1/2 z-50 px-3 w-full max-w-sm pointer-events-none">
      <div
        className={`px-3 py-2.5 rounded-lg border text-center text-sm font-medium shadow-lg backdrop-blur-sm ${styles[type] ?? styles.info}`}
      >
        {message}
      </div>
    </div>
  )
}
