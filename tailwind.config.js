/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "var(--brand)",
          strong: "var(--brand-strong)",
          text: "var(--brand-text)",
          soft: "var(--brand-soft)",
          line: "var(--brand-line)",
        },
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        "surface-3": "var(--surface-3)",
        canvas: "var(--canvas)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        ok: "var(--ok)",
        danger: "var(--danger)",
      },
      fontFamily: {
        // System stacks only: Rekaluna must open instantly and work with no
        // network, so no webfont is fetched at runtime.
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Noto Sans",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "Liberation Mono",
          "DejaVu Sans Mono",
          "monospace",
        ],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(26,25,23,0.05), 0 2px 8px rgba(26,25,23,0.05)",
        pop: "0 8px 24px rgba(26,25,23,0.12)",
        ring: "0 0 0 3px rgba(156,28,38,0.18)",
        sheet: "0 1px 2px rgba(26,25,23,0.06), 0 10px 28px rgba(26,25,23,0.1)",
      },
      borderRadius: {
        xl: "12px",
        "2xl": "16px",
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "0.875rem" }],
      },
      transitionTimingFunction: {
        snappy: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      },
    },
  },
  plugins: [],
};
