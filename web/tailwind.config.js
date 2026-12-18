/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0B1528",
          900: "#0F1B33",
          800: "#1B2A4A",
          700: "#263A63",
        },
        ivory: {
          50: "#FEFCF9",
          100: "#FBF6EE",
          200: "#F3EADB",
          300: "#E6D9C3",
        },
        amberbrand: {
          500: "#D98A2B",
          600: "#C77A1A",
          700: "#A66312",
        },
        sage: {
          50: "#F1F7F2",
          100: "#E1EFE3",
          600: "#4B7F52",
          700: "#39633F",
        },
        gold: {
          300: "#E6CFA3",
          400: "#D4B475",
          500: "#B8934A",
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', "Georgia", "Cambria", "serif"],
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        soft: "0 4px 20px -4px rgba(15, 27, 51, 0.08)",
        card: "0 2px 12px -2px rgba(15, 27, 51, 0.06)",
      },
    },
  },
  plugins: [],
};
