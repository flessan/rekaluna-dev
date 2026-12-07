/**
 * Runs the server-side render smoke test for every page.
 *
 * Usage: node scripts/smoke.mjs
 */
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const server = await createServer({
  configFile: false,
  appType: "custom",
  server: { middlewareMode: true },
  plugins: [react()],
  logLevel: "error",
});

try {
  const mod = await server.ssrLoadModule("/scripts/smoke.tsx");
  const result = mod.runSmokeTests();
  process.exit(result.failed === 0 ? 0 : 1);
} catch (error) {
  console.error("smoke test crashed:", error);
  process.exit(1);
} finally {
  await server.close();
}
