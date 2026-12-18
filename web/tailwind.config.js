/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        centblue: {
          50: '#F2F6FE',
          100: '#E5EEFD',
          200: '#C7DBFB',
          500: '#0050FF',
          600: '#0043D6',
          700: '#0035A8',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'cent': '0 10px 25px -5px rgba(0, 80, 255, 0.12), 0 8px 10px -6px rgba(0, 80, 255, 0.08)',
        'cent-lg': '0 20px 30px -10px rgba(0, 80, 255, 0.20)',
      }
    },
  },
  plugins: [],
}

