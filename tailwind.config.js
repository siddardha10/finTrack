/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#3b82f6', dark: '#2563eb' },
        emerald: { DEFAULT: '#10b981', light: '#34d399' },
        // CSS variable colors for theming
        'base': 'var(--bg-base, #0f1117)',
        'card': 'var(--bg-card, #161b27)',
        'surface': 'var(--bg-surface, #1e2535)',
        'hover': 'var(--bg-hover, #252d3d)',
        'primary-text': 'var(--text-primary, #f0f4ff)',
        'secondary-text': 'var(--text-secondary, #94a3b8)',
        'muted-text': 'var(--text-muted, #64748b)',
        'border-color': 'var(--border, #2a3448)',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'sans-serif'],
      },
      backgroundColor: {
        'base': 'var(--bg-base, #0f1117)',
        'card': 'var(--bg-card, #161b27)',
        'surface': 'var(--bg-surface, #1e2535)',
        'hover': 'var(--bg-hover, #252d3d)',
      },
      textColor: {
        'primary': 'var(--text-primary, #f0f4ff)',
        'secondary': 'var(--text-secondary, #94a3b8)',
        'muted': 'var(--text-muted, #64748b)',
      },
      borderColor: {
        'color': 'var(--border, #2a3448)',
      },
      keyframes: {
        slideUp: {
          '0%':   { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
      },
      animation: {
        slideUp: 'slideUp 0.25s ease',
      },
    },
  },
  plugins: [],
}
