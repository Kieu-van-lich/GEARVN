import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Standard async data-fetching hooks & Three.js/R3F mutable GPU state
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    files: [
      "src/components/three/**/*.{ts,tsx}",
      "src/components/home/HeroShowcase3D.tsx",
      "src/components/studio/Studio3DCanvas.tsx",
    ],
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
