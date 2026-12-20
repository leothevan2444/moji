import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const repoDir = path.resolve(import.meta.dirname, "../..");
const webDir = path.join(repoDir, "web");
const binaryPath = process.env.MOJI_E2E_BIN || "/tmp/moji-v2-e2e";

if (!fs.existsSync(binaryPath)) {
  console.error(`Moji binary not found at ${binaryPath}. Build with: CGO_ENABLED=0 go build -o ${binaryPath} ./cmd/moji`);
  process.exit(1);
}

// Isolated local helper HTTP server emulating Stash and qBittorrent on loopback
function startHelperServer() {
  const server = http.createServer((req, res) => {
    const url = req.url || "/";
    if (url.startsWith("/stash/graphql")) {
      let raw = "";
      req.on("data", (chunk) => { raw += chunk; });
      req.on("end", () => {
        const body = JSON.parse(raw || "{}");
        const q = String(body.query || "");
        let data = {};
        if (q.includes("version")) {
          data = { version: { version: "0.28.0" } };
        } else if (q.includes("configuration")) {
          data = { configuration: { general: { stashes: [{ path: "/tmp/moji-e2e-lib" }], stashBoxes: [] } } };
        } else if (q.includes("findPerformers")) {
          data = { findPerformers: { count: 0, performers: [] } };
        } else if (q.includes("findScenes")) {
          data = { findScenes: { count: 0, scenes: [] } };
        } else if (q.includes("stats")) {
          data = { stats: { scene_count: 0, scenes_size: 0, scenes_duration: 0, performer_count: 0 } };
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ data }));
      });
      return;
    }
    if (url.startsWith("/qb/api/v2/auth/login")) {
      res.writeHead(200, { "set-cookie": "SID=e2e-session; Path=/" });
      res.end("Ok.");
      return;
    }
    if (url.startsWith("/qb/api/v2/sync/maindata")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        rid: 1,
        full_update: true,
        torrents: {},
        server_state: {
          dl_info_speed: 0,
          up_info_speed: 0,
          dl_rate_limit: 0,
          up_rate_limit: 0,
          connection_status: "connected",
          dht_nodes: 0,
          free_space_on_disk: 100_000_000_000,
        },
      }));
      return;
    }
    if (url.startsWith("/qb/api/v2/torrents/info")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("[]");
      return;
    }
    if (url.startsWith("/qb/api/v2/app/preferences")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ queueing_enabled: true, max_active_downloads: 3, max_active_uploads: 3, max_active_torrents: 5 }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

async function waitForHealth(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for Moji backend at ${url}`);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "moji-v2-e2e-"));
const dataDir = path.join(tmpDir, "data");
const backupDir = path.join(tmpDir, "backups");
const logFile = path.join(tmpDir, "moji.log");
const configPath = path.join(tmpDir, "config.yaml");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(backupDir, { recursive: true });

const helper = await startHelperServer();
const mojiPort = await findFreePort();
const baseURL = `http://127.0.0.1:${mojiPort}`;

const yaml = `config_version: 4
system:
  language: zh-CN
  timezone: Asia/Shanghai
  developer_mode: false
stash:
  connection:
    url: http://127.0.0.1:${helper.port}/stash
downloader:
  qbittorrent:
    url: http://127.0.0.1:${helper.port}/qb
    username: e2e
    password: e2e
`;
fs.writeFileSync(configPath, yaml, "utf8");

const mojiProc = spawn(
  binaryPath,
  [
    "-config", configPath,
    "-data-dir", dataDir,
    "-backup-dir", backupDir,
    "-addr", `127.0.0.1:${mojiPort}`,
  ],
  {
    cwd: repoDir,
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let mojiStderr = "";
mojiProc.stderr.on("data", (d) => { mojiStderr += d.toString(); });
mojiProc.stdout.on("data", (d) => { mojiStderr += d.toString(); });

let exitCode = 1;
try {
  await waitForHealth(`${baseURL}/healthz`);
  const pw = spawn(
    "npx",
    ["playwright", "test", "--config", "playwright.e2e.config.ts"],
    {
      cwd: webDir,
      env: { ...process.env, MOJI_E2E_BASE_URL: baseURL },
      stdio: "inherit",
    },
  );
  exitCode = await new Promise((resolve) => pw.on("close", (code) => resolve(code ?? 1)));
} catch (err) {
  console.error(err);
  console.error("Moji server output:\n", mojiStderr.slice(-3000));
  exitCode = 1;
} finally {
  mojiProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  mojiProc.kill("SIGKILL");
  helper.server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(exitCode);
}
