import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const repoDir = path.resolve(import.meta.dirname, "../..");
const webDir = path.join(repoDir, "web");
const binaryPath = process.env.MOJI_E2E_BIN || "/tmp/moji-e2e";

if (!fs.existsSync(binaryPath)) {
  console.error(
    `Moji binary not found at ${binaryPath}. Build with: CGO_ENABLED=0 go build -mod=readonly -buildvcs=false -o ${binaryPath} ./cmd/moji`,
  );
  process.exit(1);
}

function makeSolidPng(width, height, r, g, b) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, "ascii");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x++) {
      const off = y * rowSize + 1 + x * 3;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const COVER_PNG = makeSolidPng(90, 60, 45, 82, 120);
const PORTRAIT_PNG = makeSolidPng(60, 100, 92, 89, 84);

// Isolated local helper HTTP server emulating Stash, qBittorrent, and local image assets on loopback
function startHelperServer() {
  let baseUrl = "";
  const server = http.createServer((req, res) => {
    const url = req.url || "/";
    if (url.startsWith("/img/cover.png")) {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(COVER_PNG);
      return;
    }
    if (url.startsWith("/img/portrait.png")) {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(PORTRAIT_PNG);
      return;
    }
    if (url.startsWith("/stash")) {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        const body = JSON.parse(raw || "{}");
        const q = String(body.query || "");
        const op = String(body.operationName || "");
        const vars = body.variables || {};
        const performers = [
          {
            id: "perf-1",
            name: "Aoi Takahashi",
            alias_list: ["高橋葵", "Aoi"],
            image_path: `${baseUrl}/img/portrait.png`,
            favorite: true,
            scene_count: 14,
            custom_fields: { moji_subscribed: "true" },
            stash_ids: [{ endpoint: "https://stashbox.local/graphql", stash_id: "sb-perf-1" }],
            created_at: "2026-01-10T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
          },
          {
            id: "perf-2",
            name: "Haruka Sato",
            alias_list: ["佐藤遥"],
            image_path: `${baseUrl}/img/portrait.png`,
            favorite: false,
            scene_count: 8,
            custom_fields: { moji_subscribed: "true" },
            stash_ids: [{ endpoint: "https://stashbox.local/graphql", stash_id: "sb-perf-2" }],
            created_at: "2026-02-15T00:00:00Z",
            updated_at: "2026-12-02T00:00:00Z",
          },
          {
            id: "perf-3",
            name: "Ren Kobayashi",
            alias_list: ["小林蓮"],
            image_path: `${baseUrl}/img/portrait.png`,
            favorite: false,
            scene_count: 5,
            custom_fields: {},
            stash_ids: [],
            created_at: "2026-03-20T00:00:00Z",
            updated_at: "2026-12-03T00:00:00Z",
          },
        ];

        const scenes = [
          {
            id: "stash-scene-only-1",
            title: "STASHONLY-001 Exclusive Library Archival Feature",
            code: "STASHONLY-001",
            date: "2026-11-12",
            paths: { screenshot: `${baseUrl}/img/cover.png` },
            performers: [{ id: "perf-1", name: "Aoi Takahashi" }],
            stash_ids: [{ endpoint: "https://stashbox.local/graphql", stash_id: "sb-scene-only-1" }],
            studio: { id: "studio-1", name: "S1" },
            files: [{ duration: 7200, size: 4200000000 }],
          },
          {
            id: "stash-scene-2",
            title: "MOJI-201 Secondary Library Release",
            code: "MOJI-201",
            date: "2026-10-08",
            paths: { screenshot: `${baseUrl}/img/cover.png` },
            performers: [{ id: "perf-1", name: "Aoi Takahashi" }],
            stash_ids: [{ endpoint: "https://stashbox.local/graphql", stash_id: "sb-scene-2" }],
            studio: { id: "studio-1", name: "S1" },
            files: [{ duration: 6400, size: 3600000000 }],
          },
        ];

        let data = {};
        if (op === "PerformerSubscriptionFlagsByIDs" || q.includes("PerformerSubscriptionFlagsByIDs")) {
          const out = {};
          for (const [k, v] of Object.entries(vars)) {
            if (k.startsWith("id")) {
              const idx = k.slice(2);
              const found = performers.find((p) => p.id === String(v));
              out[`p${idx}`] = found
                ? { id: found.id, custom_fields: found.custom_fields }
                : null;
            }
          }
          data = out;
        } else if (op === "PerformerSubscriptionFlags") {
          data = {
            allPerformers: performers.map(({ id, custom_fields }) => ({ id, custom_fields })),
          };
        } else if (op === "PerformerList" || q.includes("PerformerListFragment")) {
          data = {
            allPerformers: performers.map(
              ({ created_at, id, name, alias_list, favorite, image_path, scene_count, custom_fields }) => ({
                created_at,
                id,
                name,
                alias_list,
                favorite,
                image_path,
                scene_count,
                custom_fields,
              }),
            ),
          };
        } else if (q.includes("allPerformers")) {
          data = {
            allPerformers: performers.map(
              ({ created_at, id, name, alias_list, favorite, image_path, scene_count, custom_fields, stash_ids }) => ({
                created_at,
                id,
                name,
                alias_list,
                favorite,
                image_path,
                scene_count,
                custom_fields,
                stash_ids,
              }),
            ),
          };
        } else if (op === "GetVersion" || q.includes("GetVersion") || q.includes("version {")) {
          data = { version: { version: "0.28.0", hash: "e2e-hash", build_time: "2026-01-01" } };
        } else if (op === "Configuration" || q.includes("configuration")) {
          data = {
            configuration: {
              general: {
                stashes: [{ path: "/tmp/moji-e2e-lib" }],
                stashBoxes: [],
              },
            },
          };
        } else if (op === "FindPerformerByID" || q.includes("findPerformer(")) {
          const targetId = String(vars.id || "perf-1");
          const p = performers.find((item) => item.id === targetId) ?? performers[0];
          data = {
            findPerformer: {
              created_at: p.created_at,
              id: p.id,
              name: p.name,
              alias_list: p.alias_list,
              favorite: p.favorite,
              image_path: p.image_path,
              scene_count: p.scene_count,
              custom_fields: p.custom_fields,
              stash_ids: p.stash_ids,
            },
          };
        } else if (op === "SearchLibraryPerformers") {
          const filterQ = String(vars?.filter?.q || "").trim().toLowerCase();
          const matched = filterQ
            ? performers.filter(
                (p) =>
                  p.name.toLowerCase().includes(filterQ) ||
                  p.alias_list.some((a) => a.toLowerCase().includes(filterQ)),
              )
            : performers;
          data = {
            findPerformers: {
              count: matched.length,
              performers: matched.map(({ id, name, image_path, alias_list, stash_ids, custom_fields }) => ({
                id,
                name,
                image_path,
                alias_list,
                stash_ids,
                custom_fields,
              })),
            },
          };
        } else if (q.includes("findPerformers")) {
          const filterQ = String(vars?.filter?.q || "").trim().toLowerCase();
          const matched = filterQ
            ? performers.filter(
                (p) =>
                  p.name.toLowerCase().includes(filterQ) ||
                  p.alias_list.some((a) => a.toLowerCase().includes(filterQ)),
              )
            : performers;
          data = {
            findPerformers: {
              count: matched.length,
              performers: matched.map(
                ({ created_at, id, name, alias_list, favorite, image_path, scene_count, custom_fields, stash_ids }) => ({
                  created_at,
                  id,
                  name,
                  alias_list,
                  favorite,
                  image_path,
                  scene_count,
                  custom_fields,
                  stash_ids,
                }),
              ),
            },
          };
        } else if (op === "FindSceneCount") {
          data = { findScenes: { count: scenes.length } };
        } else if (op === "SceneLibraryIdentities") {
          data = {
            findScenes: {
              count: scenes.length,
              scenes: scenes.map(({ id, stash_ids }) => ({ id, stash_ids })),
            },
          };
        } else if (op === "SearchLibraryScenes") {
          const filterQ = String(vars?.filter?.q || "").trim().toLowerCase();
          const matched = filterQ
            ? scenes.filter(
                (s) =>
                  s.code.toLowerCase().includes(filterQ) ||
                  s.title.toLowerCase().includes(filterQ),
              )
            : scenes;
          data = {
            findScenes: {
              count: matched.length,
              scenes: matched.map(({ id, title, code, date, stash_ids, paths, performers: scPerfs }) => ({
                id,
                title,
                code,
                date,
                stash_ids,
                paths,
                performers: scPerfs.map(({ name }) => ({ name })),
              })),
            },
          };
        } else if (q.includes("findScenes")) {
          const filterQ = String(vars?.filter?.q || "").trim().toLowerCase();
          const matched = filterQ
            ? scenes.filter(
                (s) =>
                  s.code.toLowerCase().includes(filterQ) ||
                  s.title.toLowerCase().includes(filterQ),
              )
            : scenes;
          data = {
            findScenes: {
              count: matched.length,
              scenes: matched.map(({ id, title, code, date, stash_ids, paths, performers: scPerfs, studio }) => ({
                id,
                title,
                code,
                date,
                stash_ids,
                paths,
                performers: scPerfs,
                studio,
              })),
            },
          };
        } else if (op === "LibraryStats" || q.includes("stats")) {
          data = {
            stats: {
              scene_count: scenes.length,
              scenes_size: 7800000000,
              scenes_duration: 13600,
              performer_count: performers.length,
            },
          };
        } else {
          console.error("[helper] unhandled stash query:", op, q.slice(0, 120));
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
    const torrentsMap = {
      "1111111111111111111111111111111111111111": {
        hash: "1111111111111111111111111111111111111111",
        name: "[FHD] MOJI-102 Active Download Feature.mp4",
        size: 5_200_000_000,
        progress: 0.42,
        dlspeed: 8_400_000,
        upspeed: 1_200_000,
        num_seeds: 14,
        num_complete: 22,
        num_leechs: 5,
        num_incomplete: 9,
        ratio: 0.35,
        state: "downloading",
        category: "moji",
        tags: "moji",
        save_path: "/downloads/moji",
        added_on: 1766000000,
        completion_on: 0,
        seeding_time: 1800,
        downloaded: 2_184_000_000,
        uploaded: 764_000_000,
      },
      "2222222222222222222222222222222222222222": {
        hash: "2222222222222222222222222222222222222222",
        name: "STANDALONE-999 Unlinked Seeding Archive",
        size: 3_100_000_000,
        progress: 1.0,
        dlspeed: 0,
        upspeed: 320_000,
        num_seeds: 6,
        num_complete: 10,
        num_leechs: 2,
        num_incomplete: 4,
        ratio: 1.85,
        state: "uploading",
        category: "moji",
        tags: "moji",
        save_path: "/downloads/other",
        added_on: 1765000000,
        completion_on: 1765010000,
        seeding_time: 86400,
        downloaded: 3_100_000_000,
        uploaded: 5_735_000_000,
      },
    };
    if (url.startsWith("/qb/api/v2/sync/maindata")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          rid: 1,
          full_update: true,
          torrents: torrentsMap,
          server_state: {
            dl_info_speed: 8_400_000,
            up_info_speed: 1_520_000,
            dl_rate_limit: 0,
            up_rate_limit: 0,
            connection_status: "connected",
            dht_nodes: 120,
            free_space_on_disk: 420_000_000_000,
          },
        }),
      );
      return;
    }
    if (url.startsWith("/qb/api/v2/torrents/info")) {
      const parsed = new URL(url, "http://127.0.0.1");
      const hashes = (parsed.searchParams.get("hashes") || "").split("|").filter(Boolean);
      const list = hashes.length
        ? hashes.map((h) => torrentsMap[h]).filter(Boolean)
        : Object.values(torrentsMap);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(list));
      return;
    }
    if (url.startsWith("/qb/api/v2/torrents/files")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify([
          {
            index: 0,
            name: "[FHD] MOJI-102 Active Download Feature.mp4",
            size: 5_200_000_000,
            progress: 0.42,
            priority: 1,
            availability: 1.0,
          },
        ]),
      );
      return;
    }
    if (url.startsWith("/qb/api/v2/torrents/pieceStates")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify([2, 2, 1, 0, 0]));
      return;
    }
    if (url.startsWith("/qb/api/v2/app/preferences")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          queueing_enabled: true,
          max_active_downloads: 3,
          max_active_uploads: 3,
          max_active_torrents: 5,
        }),
      );
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve({ server, port: address.port, baseUrl });
    });
  });
}

function seedCoreDatabase(coreDbPath, dataDir, helperBaseUrl) {
  const db = new DatabaseSync(coreDbPath);
  const now = new Date().toISOString();
  const endpoint = "https://stashbox.local/graphql";
  const cover = `${helperBaseUrl}/img/cover.png`;
  const coversDir = path.join(dataDir, "task-covers");
  fs.mkdirSync(coversDir, { recursive: true });

  const insertTask = db.prepare(`
    INSERT INTO tasks (
      id, source, code, film_json, sourcing_mode, resource_confirmed,
      stage, stage_status, stage_error_code, stage_error_message,
      revision, generation, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'AUTO', 0, ?, ?, ?, ?, 1, 1, ?, ?)
  `);

  const taskRows = [
    {
      id: "task-blocked-1",
      code: "MOJI-101",
      title: "MOJI-101 Blocked Sourcing Scene With Long Descriptive Title For Truncation Audit",
      stage: "SOURCING",
      status: "BLOCKED",
      errCode: "NO_CANDIDATES",
      errMsg: "No matching candidates found",
      createdAt: "2026-12-21T09:30:00Z",
    },
    {
      id: "task-running-1",
      code: "MOJI-102",
      title: "MOJI-102 Active Download Feature",
      stage: "DOWNLOADING",
      status: "RUNNING",
      errCode: null,
      errMsg: null,
      createdAt: "2026-12-21T09:20:00Z",
    },
    {
      id: "task-done-1",
      code: "MOJI-103",
      title: "MOJI-103 Completed Library Delivery",
      stage: "COMPLETED",
      status: "DONE",
      errCode: null,
      errMsg: null,
      createdAt: "2026-12-21T09:10:00Z",
    },
    {
      id: "task-vr-1",
      code: "SAVR-404",
      title: "SAVR-404 Immersive VR Experience",
      stage: "SOURCING",
      status: "BLOCKED",
      errCode: "STALLED_DOWNLOAD",
      errMsg: "Waiting for manual selection",
      createdAt: "2026-12-21T09:00:00Z",
    },
  ];

  const insertTaskDownload = db.prepare(`
    INSERT INTO task_downloads (task_id, torrent_url, save_path, category, tags, torrent_hash)
    VALUES (?, '', ?, ?, ?, ?)
  `);
  const insertTaskIngest = db.prepare(`
    INSERT INTO task_ingest (task_id, stash_scene_recovery_count)
    VALUES (?, 0)
  `);
  const insertTaskCandidate = db.prepare(`
    INSERT INTO task_candidates (task_id, title, tracker, info_hash, link, magnet_uri, size, seeders, peers)
    VALUES (?, '', '', '', '', '', 0, 0, 0)
  `);
  const insertTaskCheckpoint = db.prepare(`
    INSERT INTO task_checkpoints (task_id, payload_version, ingest_completed_at)
    VALUES (?, 1, ?)
  `);

  for (let i = 0; i < taskRows.length; i++) {
    const r = taskRows[i];
    const filmJson = JSON.stringify({
      Endpoint: endpoint,
      SceneID: `sb-task-${i + 1}`,
      Code: r.code,
      Title: r.title,
      Date: "2026-12-15",
      Studio: { ID: "st-1", Name: "S1" },
      Performers: [{ ID: "perf-1", Name: "Aoi Takahashi" }],
      ImageURL: cover,
      URL: `${endpoint}/scenes/sb-task-${i + 1}`,
      ConfirmedAt: now,
    });
    insertTask.run(
      r.id,
      "MANUAL",
      r.code,
      filmJson,
      r.stage,
      r.status,
      r.errCode,
      r.errMsg,
      r.createdAt,
      now,
    );
    const isRunning = r.id === "task-running-1";
    insertTaskDownload.run(
      r.id,
      isRunning ? "/downloads/moji" : "",
      isRunning ? "moji" : "",
      isRunning ? "moji" : "",
      isRunning ? "1111111111111111111111111111111111111111" : "",
    );
    insertTaskIngest.run(r.id);
    insertTaskCandidate.run(r.id);
    insertTaskCheckpoint.run(r.id, r.stage === "COMPLETED" ? now : null);
    fs.writeFileSync(path.join(coversDir, `${r.id}.png`), COVER_PNG);
  }

  // Seed release reviews: 2 PENDING + 2 REJECTED (history with very long title + 12 performers for RWD-02)
  const manyActors = Array.from({ length: 12 }, (_, idx) => `Performer Name ${idx + 1}`);
  const insertReview = db.prepare(`
    INSERT INTO subscription_release_reviews (
      release_key, source_endpoint, source_scene_id, status, reason,
      snapshot_json, created_at, updated_at, error_code, error_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', '')
  `);
  const insertReviewPerf = db.prepare(`
    INSERT INTO subscription_review_performers (release_key, performer_id, name, position)
    VALUES (?, ?, ?, ?)
  `);

  const reviews = [
    {
      key: `stashbox:${endpoint}:rev-pending-1`,
      sceneId: "rev-pending-1",
      status: "PENDING",
      reason: "group_review",
      code: "REV-501",
      title: "REV-501 Pending Multi-Performer Review Item For Inspector And Batch Testing",
      actors: ["Aoi Takahashi", "佐藤遥", "Ren Kobayashi", "Guest Unlinked Review Actor"],
      stashActors: [
        { id: "perf-1", name: "Aoi Takahashi" },
      ],
      createdAt: "2026-12-21T08:00:00Z",
    },
    {
      key: `stashbox:${endpoint}:rev-history-1`,
      sceneId: "rev-history-1",
      status: "REJECTED",
      reason: "group_review",
      code: "REV-900",
      title:
        "REV-900 Ultra Long Historical Compilation Title Repeated To Stress Test 390px Narrow Viewport Card Height Clamping And Prevent 1644px Overflow Across Multiple Lines Of Metadata And Performer Links",
      actors: manyActors,
      stashActors: manyActors.map((name, idx) => ({ id: `perf-${idx + 1}`, name })),
      createdAt: "2026-12-20T08:00:00Z",
    },
  ];
  for (const rev of reviews) {
    insertReview.run(
      rev.key,
      endpoint,
      rev.sceneId,
      rev.status,
      rev.reason,
      JSON.stringify({
        Code: rev.code,
        Title: rev.title,
        Date: "2026-12-19",
        URL: `${endpoint}/scenes/${rev.sceneId}`,
        ImageURL: cover,
        PerformerCount: rev.actors.length,
        PerformerNames: rev.actors,
        Classification: "GROUP",
      }),
      rev.createdAt,
      now,
    );
    rev.stashActors.forEach((actor, idx) => {
      insertReviewPerf.run(rev.key, actor.id, actor.name, idx);
    });
  }

  // Seed 26 upcoming releases across 2 pages (24 per page) including 8-actor release for RWD-05 & BUG-07
  const insertUpcoming = db.prepare(`
    INSERT INTO subscription_upcoming_releases (
      release_key, release_date, state, next_check_at, code, title, revision, record_json
    ) VALUES (?, ?, 'WAITING', ?, ?, ?, 1, ?)
  `);
  const insertUpcomingPerf = db.prepare(`
    INSERT INTO subscription_upcoming_performers (release_key, performer_id, name)
    VALUES (?, ?, ?)
  `);

  for (let i = 1; i <= 26; i++) {
    const code = `UP-${String(i).padStart(3, "0")}`;
    const key = `stashbox:${endpoint}:up-${i}`;
    const releaseDate = i <= 5 ? "2026-12-25" : "2027-01-15";
    const actors =
      i === 1
        ? [{ ID: "perf-1", Name: "Aoi Takahashi" }]
        : [{ ID: "perf-1", Name: "Aoi Takahashi" }];
    const allPerformerNames =
      i === 1
        ? [
            "Aoi Takahashi",
            "Ren Kobayashi",
            "佐藤遥",
            "Unlinked Upcoming Actor 4",
            "Unlinked Upcoming Actor 5",
            "Unlinked Upcoming Actor 6",
            "Unlinked Upcoming Actor 7",
            "Unlinked Upcoming Actor 8",
          ]
        : actors.map((a) => a.Name);
    const title =
      i === 1
        ? `${code} Multi-Performer Ensemble Upcoming Feature With All Eight Performer Links Accessible`
        : `${code} Scheduled Upcoming Release #${i}`;
    const record = {
      Release: {
        Key: key,
        SceneID: `up-${i}`,
        Code: code,
        Title: title,
        Date: releaseDate,
        URL: `${endpoint}/scenes/up-${i}`,
        ImageURL: cover,
        PerformerCount: allPerformerNames.length,
        PerformerNames: allPerformerNames,
      },
      OriginalDate: releaseDate,
      Endpoint: endpoint,
      State: "WAITING",
      FirstSeenAt: now,
      MetadataCheckedAt: now,
      NextCheckAt: "2026-12-25T00:00:00Z",
      Revision: 1,
      Performers: actors,
    };
    insertUpcoming.run(key, releaseDate, "2026-12-25T00:00:00Z", code, title, JSON.stringify(record));
    for (const actor of actors) {
      insertUpcomingPerf.run(key, actor.ID, actor.Name);
    }
  }

  db.close();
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

async function startMoji(configPath, dataDir, backupDir, port) {
  const proc = spawn(
    binaryPath,
    [
      "-config",
      configPath,
      "-data-dir",
      dataDir,
      "-backup-dir",
      backupDir,
      "-addr",
      `127.0.0.1:${port}`,
    ],
    {
      cwd: repoDir,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  proc.stderr.on("data", (d) => {
    output += d.toString();
  });
  proc.stdout.on("data", (d) => {
    output += d.toString();
  });
  await waitForHealth(`http://127.0.0.1:${port}/healthz`);
  return { proc, getOutput: () => output };
}

async function stopMoji(proc) {
  if (!proc) return;
  proc.kill("SIGTERM");
  await new Promise((r) => {
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      r();
    }, 3000);
    proc.once("exit", () => {
      clearTimeout(timer);
      r();
    });
  });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "moji-e2e-"));
const dataDir = path.join(tmpDir, "data");
const backupDir = path.join(tmpDir, "backups");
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
tasks:
  task_processing_frequency: LOW
stash:
  connection:
    url: http://127.0.0.1:${helper.port}/stash/graphql
    api_key: e2e-stash-key
downloader:
  qbittorrent:
    url: http://127.0.0.1:${helper.port}/qb
    username: e2e
    password: e2e
    tags: moji
`;
fs.writeFileSync(configPath, yaml, "utf8");

function findFileRecursive(dir, filename) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === filename) return full;
    if (entry.isDirectory()) {
      const found = findFileRecursive(full, filename);
      if (found) return found;
    }
  }
  return null;
}

let running = null;
let exitCode = 1;
try {
  // 1. Boot once so internal/storage.Manager applies all core migrations cleanly
  running = await startMoji(configPath, dataDir, backupDir, mojiPort);
  await stopMoji(running.proc);
  running = null;

  // 2. Seed realistic tasks, reviews, and upcoming releases into moji.db
  const coreDbPath = findFileRecursive(dataDir, "moji.db");
  if (!coreDbPath) throw new Error(`moji.db not found under ${dataDir}`);
  seedCoreDatabase(coreDbPath, dataDir, helper.baseUrl);

  // 3. Boot Moji with seeded database
  running = await startMoji(configPath, dataDir, backupDir, mojiPort);

  const customScript = process.env.MOJI_E2E_CUSTOM_SCRIPT;
  const cmd = customScript ? "node" : "npx";
  const args = customScript
    ? [customScript]
    : ["playwright", "test", "--config", "playwright.e2e.config.ts", ...process.argv.slice(2)];

  const child = spawn(cmd, args, {
    cwd: webDir,
    env: { ...process.env, MOJI_E2E_BASE_URL: baseURL, MOJI_E2E_HELPER_URL: helper.baseUrl },
    stdio: "inherit",
  });
  exitCode = await new Promise((resolve) => child.on("close", (code) => resolve(code ?? 1)));
  if (exitCode !== 0 && running) {
    console.error("Moji server output:\n", running.getOutput().slice(-2500));
  }
} catch (err) {
  console.error(err);
  if (running) console.error("Moji server output:\n", running.getOutput().slice(-3000));
  exitCode = 1;
} finally {
  if (running) await stopMoji(running.proc);
  helper.server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(exitCode);
}
