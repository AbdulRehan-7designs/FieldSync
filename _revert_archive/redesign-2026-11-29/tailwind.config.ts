import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Forest — deep, calm, agricultural. Replaces the old emerald primary. */
        primary: {
          50: "#eff2e9",
          100: "#dfe5d7",
          200: "#c3cfbc",
          300: "#a9bb9a",
          400: "#7c9a7c",
          500: "#567b5b",
          600: "#3f6047",
          700: "#2e4c37",
          800: "#1f3a2e",
          900: "#17281c",
          950: "#101c13",
        },
        /* Leaf — muted sage, used sparingly in gradients and marks. */
        leaf: {
          50: "#f2f5ee",
          100: "#e4ebdc",
          200: "#ccd9c1",
          300: "#adc19e",
          400: "#8fa98f",
          500: "#74906c",
          600: "#5b7555",
          700: "#485d44",
          800: "#3a4a38",
          900: "#2e3a2d",
          950: "#161f16",
        },
        /* Earth — dry-earth tan and amber accents. */
        earth: {
          50: "#fbf6ed",
          100: "#f3e8d3",
          200: "#e5d2b0",
          300: "#d3b583",
          400: "#c09256",
          500: "#a87738",
          600: "#8a5f2c",
          700: "#6e4b24",
          800: "#583d20",
          900: "#46311b",
          950: "#281b0e",
        },
        ink: {
          DEFAULT: "#1c1b17",
          soft: "#3a3831",
          mute: "#6b6759",
        },
        bone: "#faf7f0",
        ivory: "#f7f3ea",
        line: "#e4ddce",
        sage: "#8fa98f",
        amber: "#c4762b",
        rust: "#a4502a",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      letterSpacing: {
        label: "0.18em",
      },
      maxWidth: {
        shell: "1280px",
      },
      transitionTimingFunction: {
        editorial: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      animation: {
        "fade-in": "fadeIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "rise-in": "riseIn 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        shimmer: "shimmer 1.8s linear infinite",
        "drift-slow": "driftSlow 18s ease-in-out infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        riseIn: {
          "0%": { opacity: "0", transform: "translateY(22px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-480px 0" },
          "100%": { backgroundPosition: "480px 0" },
        },
        driftSlow: {
          "0%, 100%": { transform: "translate3d(0, 0, 0)" },
          "50%": { transform: "translate3d(0, -8px, 0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;