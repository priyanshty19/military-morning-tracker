import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        oswald: ["Oswald", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
        body: ["Hanken Grotesk", "sans-serif"],
      },
      colors: {
        // Stitch design tokens
        primary: "#add461",
        "on-primary": "#243600",
        "primary-container": "#789c31",
        background: "#0a0a0a",
        surface: "#131313",
        "surface-dim": "#131313",
        "surface-container-lowest": "#0e0e0e",
        "surface-container-low": "#1c1b1b",
        "surface-container": "#201f1f",
        "surface-container-high": "#2a2a2a",
        "surface-container-highest": "#353534",
        "on-surface": "#e5e2e1",
        "on-surface-variant": "#c4c9b4",
        outline: "#8e9380",
        "outline-variant": "#444939",
        secondary: "#ffb77d",
        "on-secondary": "#4d2600",
        tertiary: "#a5c8ff",
        // Legacy
        olive: { 400: "#8aad2a", 500: "#6B8E23", 600: "#556B1A" },
        military: { black: "#0a0a0a", dark: "#111111", card: "#161616" },
      },
    },
  },
  plugins: [],
};
export default config;
