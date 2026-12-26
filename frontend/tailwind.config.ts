import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Ink: blue-green slate, not black. Page bg is surface-900.
        surface: {
          950: "#0f171a",
          900: "#131c20",
          850: "#172227",
          800: "#1b272d",
          700: "#223138",
          600: "#2b3c44",
        },
        // Primary accent: clinical teal.
        brand: {
          50: "#e9f5f3",
          100: "#c9e9e4",
          200: "#9dd6cd",
          300: "#6dbfb4",
          400: "#46a79b",
          500: "#2e9184",
          600: "#23776d",
          700: "#1d6159",
          800: "#194f49",
          900: "#15403c",
        },
        // Secondary accent: steel blue (was neon cyan).
        cyan: {
          50: "#eef4f9",
          100: "#d8e5f0",
          200: "#b5cde2",
          300: "#93b4d1",
          400: "#7699bb",
          500: "#5c7fa3",
          600: "#4a6888",
          700: "#3d556f",
          800: "#33475c",
          900: "#2b3b4c",
        },
        critical: "#e5534b",
        high: "#e08a3c",
        medium: "#d4b34a",
        low: "#4fae7f",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "none",
        card: "none",
      },
      backgroundImage: {
        "grid-faint": "none",
        "hero-radial": "none",
      },
      keyframes: {
        pulseRing: {
          "0%": { transform: "scale(.6)", opacity: "0.9" },
          "100%": { transform: "scale(2.4)", opacity: "0" },
        },
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(400%)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "pulse-ring": "pulseRing 2.4s ease-out infinite",
        scan: "scan 6s linear infinite",
        shimmer: "shimmer 1.6s infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
