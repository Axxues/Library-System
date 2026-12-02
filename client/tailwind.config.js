// Tailwind v3 ships CommonJS with no "exports" map, so the extensionless
// 'tailwindcss/plugin' only resolves through a bundler. Naming the file makes
// the import work under Node's own ESM loader too, which is what Render uses.
import plugin from 'tailwindcss/plugin.js';
import animate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Crisp Civic Modern tokens */
        canvas: "hsl(var(--canvas))",
        line: "hsl(var(--line))",
        ink: "hsl(var(--ink))",
        "ink-muted": "hsl(var(--ink-muted))",
        surface: {
          DEFAULT: "hsl(var(--surface))",
          subtle: "hsl(var(--surface-subtle))",
          foreground: "hsl(var(--ink))",
        },
        "surface-subtle": "hsl(var(--surface-subtle))",
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          soft: "hsl(var(--accent-soft))",
          ink: "hsl(var(--accent-ink))",
        },
        "accent-ink": "hsl(var(--accent-ink))",

        /* Legacy aliases keep existing components/pages working until rebuilt. */
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          ink: "hsl(var(--destructive-ink))",
        },
        "destructive-ink": "hsl(var(--destructive-ink))",
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
          ink: "hsl(var(--success-ink))",
        },
        "success-ink": "hsl(var(--success-ink))",
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
          ink: "hsl(var(--warning-ink))",
        },
        "warning-ink": "hsl(var(--warning-ink))",
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
          ink: "hsl(var(--info-ink))",
        },
        "info-ink": "hsl(var(--info-ink))",
        "sidebar-bg": "hsl(var(--sidebar-bg))",
        "sidebar-hover": "hsl(var(--sidebar-hover))",
        "sidebar-active": "hsl(var(--sidebar-active))",
        "sidebar-foreground": "hsl(var(--sidebar-foreground))",
        "card-hover": "hsl(var(--card-hover))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xs: "calc(var(--radius) - 6px)",
        "radius-sm": "var(--radius-sm)",
        "radius-md": "var(--radius-md)",
        "radius-lg": "var(--radius-lg)",
        "radius-xl": "var(--radius-xl)",
        "radius-2xl": "var(--radius-2xl)",
      },
      boxShadow: {
        "xs": "0 1px 2px 0 hsl(var(--shadow) / 0.05)",
        "soft": "0 1px 2px 0 hsl(var(--shadow) / 0.06)",
        "subtle": "0 1px 3px 0 hsl(var(--shadow) / 0.08)",
        "card": "0 2px 6px -2px hsl(var(--shadow) / 0.12)",
        "card-hover": "0 8px 18px -8px hsl(var(--shadow) / 0.2)",
        "lifted": "0 10px 20px -8px hsl(var(--shadow) / 0.2)",
        "elevated": "0 16px 28px -12px hsl(var(--shadow) / 0.22)",
        "float": "0 24px 40px -16px hsl(var(--shadow) / 0.28)",
        "inner-soft": "inset 0 2px 4px 0 hsl(var(--shadow) / 0.05)",
        "inner-subtle": "inset 0 1px 2px 0 hsl(var(--shadow) / 0.06)",
        "glow-sm": "0 0 0 3px hsl(var(--accent) / 0.16)",
        "glow": "0 0 0 4px hsl(var(--accent) / 0.2)",
        "glow-lg": "0 0 0 6px hsl(var(--accent) / 0.24)",
        "primary-sm": "0 1px 2px 0 hsl(var(--accent) / 0.2), 0 0 0 1px hsl(var(--accent) / 0.08)",
        "primary": "0 4px 6px -1px hsl(var(--accent) / 0.22), 0 2px 4px -2px hsl(var(--accent) / 0.18), 0 0 0 1px hsl(var(--accent) / 0.1)",
        "primary-md": "0 8px 16px -4px hsl(var(--accent) / 0.26), 0 4px 6px -2px hsl(var(--accent) / 0.18), 0 0 0 1px hsl(var(--accent) / 0.1)",
        "primary-lg": "0 20px 25px -5px hsl(var(--accent) / 0.28), 0 8px 10px -6px hsl(var(--accent) / 0.18), 0 0 0 1px hsl(var(--accent) / 0.1)",
        "success": "0 4px 6px -1px hsl(var(--success) / 0.22), 0 2px 4px -2px hsl(var(--success) / 0.18)",
        "warning": "0 4px 6px -1px hsl(var(--warning) / 0.22), 0 2px 4px -2px hsl(var(--warning) / 0.18)",
        "destructive": "0 4px 6px -1px hsl(var(--destructive) / 0.22), 0 2px 4px -2px hsl(var(--destructive) / 0.18)",
      },
      animation: {
        'bounce-in': 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        'fade-in-up': 'fadeInUp 0.4s ease-out forwards',
        'fade-in-down': 'fadeInDown 0.4s ease-out forwards',
        'slide-in-right': 'slideInRight 0.3s ease-out forwards',
        'slide-in-left': 'slideInLeft 0.3s ease-out forwards',
        'pulse-soft': 'pulseSoft 2s infinite ease-in-out',
        'pulse-ring': 'pulseRing 1.5s infinite ease-out',
        'progress-loading': 'progress 2s infinite linear',
        'slow-fade': 'fade 3s infinite ease-in-out',
        'spin-slow': 'spin 3s linear infinite',
      },
      keyframes: {
        bounceIn: {
          '0%': { opacity: '0', transform: 'scale(0.3)' },
          '50%': { transform: 'scale(1.05)' },
          '70%': { transform: 'scale(0.9)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        fadeInUp: {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        fadeInDown: {
          from: { opacity: '0', transform: 'translateY(-16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          from: { opacity: '0', transform: 'translateX(16px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        slideInLeft: {
          from: { opacity: '0', transform: 'translateX(-16px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.8)', opacity: '0.8' },
          '80%, 100%': { transform: 'scale(1.8)', opacity: '0' },
        },
        progress: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        fade: {
          '0%, 100%': { opacity: '0.3' },
          '50%': { opacity: '1' },
        },
      },
      fontFamily: { display: ['"Instrument Sans"', 'system-ui', 'sans-serif'], sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'] },
    },
  },
  plugins: [
    animate,
    plugin(({ addUtilities }) => {
      addUtilities({
        '.text-balance': { 'text-wrap': 'balance' },
        '.text-pretty': { 'text-wrap': 'pretty' },
        '.animate-delay-100': { 'animation-delay': '100ms' },
        '.animate-delay-200': { 'animation-delay': '200ms' },
        '.animate-delay-300': { 'animation-delay': '300ms' },
        '.animate-delay-500': { 'animation-delay': '500ms' },
        '.animate-duration-300': { 'animation-duration': '300ms' },
        '.animate-duration-500': { 'animation-duration': '500ms' },
        '.animate-duration-700': { 'animation-duration': '700ms' },
      });
    }),
  ],
}
