/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        apex: {
          lime:    '#C8F135',
          dark:    '#080C0A',
          accent:  '#2DD882',
          orange:  '#FF6B35',
          blue:    '#35B8FF',
          pink:    '#FF6B9D',
          gold:    '#FFD700',
        },
        // All human.* tokens reference CSS variables so they switch automatically
        // with the theme. Tailwind uses space-separated R G B for opacity support.
        human: {
          bg:      'rgb(var(--h-bg)      / <alpha-value>)',
          card:    'rgb(var(--h-card)    / <alpha-value>)',
          surface: 'rgb(var(--h-surface) / <alpha-value>)',
          hover:   'rgb(var(--h-hover)   / <alpha-value>)',
          border:  'rgb(var(--h-border)  / <alpha-value>)',
          muted:   'rgb(var(--h-muted)   / <alpha-value>)',
          body:    'rgb(var(--h-body)    / <alpha-value>)',
          text:    'rgb(var(--h-text)    / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['Syne',           'sans-serif'],
        body:    ['DM Sans',        'sans-serif'],
        mono:    ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      animation: {
        'slide-up':    'slideUp   0.4s cubic-bezier(0.16,1,0.3,1)',
        'slide-down':  'slideDown 0.3s cubic-bezier(0.16,1,0.3,1)',
        'fade-in':     'fadeIn    0.25s ease',
        'scale-in':    'scaleIn   0.2s cubic-bezier(0.16,1,0.3,1)',
        'pulse-dot':   'pulseDot  2s ease infinite',
        'shimmer':     'shimmer   1.6s linear infinite',
        'spin-slow':   'spin      8s linear infinite',
        'theme-swap':  'themeSwap 0.3s ease',
      },
      keyframes: {
        slideUp:    { from: { opacity:'0', transform:'translateY(16px)' },   to: { opacity:'1', transform:'translateY(0)' }     },
        slideDown:  { from: { opacity:'0', transform:'translateY(-8px)' },   to: { opacity:'1', transform:'translateY(0)' }     },
        fadeIn:     { from: { opacity:'0' },                                  to: { opacity:'1' }                               },
        scaleIn:    { from: { opacity:'0', transform:'scale(0.95)' },         to: { opacity:'1', transform:'scale(1)' }         },
        pulseDot:   { '0%,100%': { opacity:'1',scale:'1' },    '50%': { opacity:'0.4', scale:'0.8' }                           },
        shimmer:    { '0%': { backgroundPosition:'-200% 0' },  '100%': { backgroundPosition:'200% 0' }                        },
        themeSwap:  { from: { opacity:'0.6', transform:'scale(0.9) rotate(-10deg)' }, to: { opacity:'1', transform:'scale(1) rotate(0deg)' } },
      },
      boxShadow: {
        'card':      '0 1px 2px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.08)',
        'card-md':   '0 4px 6px rgba(0,0,0,0.07), 0 12px 24px rgba(0,0,0,0.10)',
        'card-lg':   '0 10px 40px rgba(0,0,0,0.15)',
        'modal':     '0 25px 60px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.05)',
        'glow':      '0 0 20px rgba(200,241,53,0.20), 0 4px 16px rgba(0,0,0,0.30)',
        'glow-sm':   '0 0 10px rgba(200,241,53,0.12), 0 2px 8px rgba(0,0,0,0.20)',
        'glow-green':'0 0 16px rgba(45,216,130,0.25)',
        // Dark-specific shadows (used in .dark via CSS vars)
        'card-dark': '0 1px 3px rgba(0,0,0,0.50), 0 6px 16px rgba(0,0,0,0.35)',
        'inset':     'inset 0 1px 0 rgba(255,255,255,0.05)',
      },
    },
  },
  plugins: [],
}
