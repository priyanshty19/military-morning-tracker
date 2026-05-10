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
        rajdhani: ["Rajdhani", "sans-serif"],
      },
      colors: {
        olive: {
          400: "#8aad2a",
          500: "#6B8E23",
          600: "#556B1A",
        },
        military: {
          black: "#0a0a0a",
          dark: "#111111",
          card: "#161616",
        },
      },
    },
  },
  plugins: [],
};
export default config;
