/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        app: {
          bg: 'var(--color-bg)',
          surface: 'var(--color-surface)',
          border: 'var(--color-border)',
          accent: 'var(--color-accent)',
          'accent-hover': 'var(--color-accent-hover)',
          text: 'var(--color-text)',
          subtext: 'var(--color-subtext)',
          'surface-alt': 'var(--color-surface-alt)',
          'on-accent': 'var(--color-on-accent)',
        },
        win: 'var(--color-win)',
        loss: 'var(--color-loss)',
      },
      fontFamily: {
        heading: ['Rajdhani', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
