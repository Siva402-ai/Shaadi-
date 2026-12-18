import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const winVenvPython = path.join(repoRoot, ".venv", "Scripts", "python.exe");
const winVenv314Python = path.join(repoRoot, ".venv314", "Scripts", "python.exe");
const posixVenvPython = path.join(repoRoot, ".venv", "bin", "python");
const pythonBin = fs.existsSync(winVenvPython)
  ? winVenvPython
  : fs.existsSync(winVenv314Python)
    ? winVenv314Python
    : fs.existsSync(posixVenvPython)
      ? posixVenvPython
      : process.platform === "win32"
        ? "python"
        : "python3";

export default defineConfig({
  testDir: "./tests",
  reporter: "list",
  timeout: 90_000,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:8010",
    headless: true,
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: process.env.PLAYWRIGHT_NO_SERVER
    ? undefined
    : {
        command: `"${pythonBin}" -m uvicorn seating_core.api_server:app --host 127.0.0.1 --port 8010`,
        cwd: path.join(repoRoot, "services", "seating_core"),
        url: "http://127.0.0.1:8010/api/health",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
