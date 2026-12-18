import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

export default defineConfig({
  testDir: "./tests",
  reporter: "list",
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:8010",
    headless: true,
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: process.env.PLAYWRIGHT_NO_SERVER
    ? undefined
    : {
        command: `"${path.join(repoRoot, ".venv", "Scripts", "python.exe")}" -m uvicorn seating_core.api_server:app --host 127.0.0.1 --port 8010`,
        cwd: path.join(repoRoot, "services", "seating_core"),
        url: "http://127.0.0.1:8010/api/health",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
