export default {
  content: ['./public/**/*.{html,js}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Lora"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        night: { 950: '#130f18', 900: '#17131d', 850: '#1e1824', 800: '#251e2d', 700: '#32293d' },
        amberwarm: { 300: '#fad09a', 400: '#f7bc6c', 500: '#f5ad56', 600: '#e69638' },
        ivory: '#f4f0ea',
        muted: '#a89fb5',
      },
    },
  },
};
