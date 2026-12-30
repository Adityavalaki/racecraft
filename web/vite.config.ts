import { defineConfig } from "vitest/config";

// The API runs separately in development; in production FastAPI serves web/dist.
export default defineConfig({
  // one page for each view (D-048); the server chooses
  build: { rollupOptions: { input: ["index.html", "simple.html"] } },
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/testSetup.ts"],
    css: { include: [/page\.css/] }, // paint.test.ts reads it; every other style sheet is empty in a test
  },
});
