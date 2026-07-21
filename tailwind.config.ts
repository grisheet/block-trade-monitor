import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          0: "var(--surface-0)",
          1: "var(--surface-1)",
          2: "var(--surface-2)",
          3: "var(--surface-3)",
        },
        line: {
          DEFAULT: "var(--line)",
          strong: "var(--line-strong)",
        },
        ink: {
          DEFAULT: "var(--ink)",
          muted: "var(--ink-muted)",
          faint: "var(--ink-faint)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          dim: "var(--accent-dim)",
          wash: "var(--accent-wash)",
        },
        bull: "var(--bull)",
        bear: "var(--bear)",
        warn: "var(--warn)",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        micro: ["10px", { lineHeight: "13px", letterSpacing: "0.06em" }],
        tiny: ["11px", { lineHeight: "15px" }],
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "18px" }],
        base: ["14px", { lineHeight: "20px" }],
        lg: ["16px", { lineHeight: "22px" }],
        xl: ["19px", { lineHeight: "25px" }],
        num: ["22px", { lineHeight: "26px", letterSpacing: "-0.02em" }],
      },
      borderRadius: { DEFAULT: "3px", sm: "2px", md: "4px", lg: "6px" },
      spacing: { 4.5: "18px", 13: "52px", 15: "60px" },
    },
  },
  plugins: [],
};
export default config;
