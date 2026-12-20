import { readFileSync, readdirSync } from "node:fs";
import { buildSchema, graphqlSync } from "graphql";
import { expect, test as base } from "@playwright/test";

const schemaDir = new URL("../../../graphql/moji/", import.meta.url);
const typesDir = new URL("types/", schemaDir);
const schema = buildSchema([
  readFileSync(new URL("schema.graphql", schemaDir), "utf8"),
  ...readdirSync(typesDir).filter((name) => name.endsWith(".graphql"))
    .sort().map((name) => readFileSync(new URL(name, typesDir), "utf8")),
].join("\n"));

const now = "2026-01-15T12:00:00Z";
function homeTask(id: string, stage: string, status = "RUNNING", extra: Record<string, unknown> = {}) {
  return { version:"00000000000000000001",revision:1,stashSceneId: (extra.stashSceneIds as string[] | undefined)?.[0] ?? null, id, code: id, source: "SUBSCRIPTION", stage, stageStatus: status, stageLabel: stage, stageStatusLabel: status,
    stallSeconds: 0, stallCounting: false, deadScore: 0, deadReasons: [],
    candidate: { title: id, tracker: "", infoHash: "", link: "", magnetUri: "", size: 0, seeders: 0, peers: 0 }, files: [], torrentUrl: "", progress: 0, stashSceneIds: [], createdAt: "2026-01-14T12:00:00Z", updatedAt: now, ...extra };
}
export const homeOverview = {
  total: 26, attention: 3, active: 8, waiting: 12, completedLast24Hours: 3,
  attentionTasks: [
    homeTask("MOJI-101", "DOWNLOADING", "BLOCKED", { stageErrorCode: "FILE_SELECTION_REQUIRED", files: [{ index: 0, path: "MOJI-101.mp4", size: 1000, kind: "UNKNOWN_VIDEO", part: 0, selected: false, reason: "IDENTITY_UNCERTAIN" }] }),
    homeTask("MOJI-102", "SOURCING", "BLOCKED", { stageErrorCode: "SOURCING_FAILED" }),
    homeTask("MOJI-103", "SCANNING", "BLOCKED", { stageErrorCode: "STASH_IDENTIFY_FAILED" }),
  ],
  activeTasks: [homeTask("MOJI-201", "DOWNLOADING", "RUNNING", { progress: .62 }), homeTask("MOJI-202", "TRANSFERRING"), homeTask("MOJI-203", "SCANNING", "RUNNING", { stashIngestPhase: "IDENTIFY" })],
  recentTasks: [homeTask("MOJI-301", "COMPLETED", "DONE", { ingestCompletedAt: "2026-01-15T11:50:00Z", stashSceneIds: ["301"] }), homeTask("MOJI-302", "COMPLETED", "DONE", { ingestCompletedAt: "2026-01-15T11:25:00Z", stashSceneIds: ["302"] })],
};
// Execute the real queries against the schema so missing non-null fields fail
// the test instead of silently producing an error page or a loading indicator.
export const transferPreferences = {queueingEnabled:true,maxActiveDownloads:3,maxActiveUploads:3,maxActiveTorrents:5,dontCountSlowTorrents:true,slowTorrentDlRateThreshold:2,slowTorrentUlRateThreshold:2,slowTorrentInactiveTimer:60,maxRatioEnabled:false,maxRatio:1,maxRatioAction:0,maxSeedingTimeEnabled:false,maxSeedingTime:1440,maxInactiveSeedingTimeEnabled:false,maxInactiveSeedingTime:1440,shareLimitMode:"MatchAny"};
export const downloaderSnapshot = {
    checkedAt: now, connected: true, stale: false, storageAvailable: true, freeSpace: 230000000000,
    downloadSpeed: 12500000, uploadSpeed: 2400000, downloadLimit: 0, uploadLimit: 0,
    connectionStatus: "connected", dhtNodes: 230, completedBytes: 19440000000, remainingBytes: 4560000000,
    total: 2, attentionCount: 0, cleanup:{enabled:false,phase:"IDLE",reason:"",hash:"",name:"",updatedAt:""}, policy: { enabled: false, capacityEnabled: false, minFreeGb: 50, capacityOrder: "DISK_USAGE", deleteFiles: true, afterIngest: false },
    torrents: [
      { hash: "a".repeat(40), name: "MOJI-301 - Completed and seeding", state: "uploading", present: true,
        taskId: "MOJI-301", taskCode: "MOJI-301", associationConflict:false, managementTagMissing:false, taskCompleted: true, canDeleteFiles: true,
        progress: 1, downloadSpeed: 0, uploadSpeed: 2400000, size: 12000000000, completedBytes: 12000000000,
        downloaded: 12000000000, uploaded: 32000000000, ratio: 2.67, seedingSeconds: 90000, eta: 0, seeds: 8, peers: 12,
        seedsTotal:40,peersTotal:100,activeSeconds:123456,lastSeenCompleteAt:"2026-01-15T11:30:00Z",availability: 3.4, savePath: "/downloads/MOJI-301", category: "moji", tags: "subscription,moji",
        lastSeenAt: now, removedAt: "", removalReason: "", cleanupError: false, needsAttention: false },
      { hash: "b".repeat(40), name: "An independently added qB torrent", state: "downloading", present: true,
        taskId: "", taskCode: "", associationConflict:false, managementTagMissing:false, taskCompleted: false, canDeleteFiles: false,
        progress: .62, downloadSpeed: 12500000, uploadSpeed: 0, size: 12000000000, completedBytes: 7440000000,
        downloaded: 7440000000, uploaded: 2000000000, ratio: .27, seedingSeconds: 0, eta: 0, seeds: 0, peers: 0,
        seedsTotal:20,peersTotal:35,activeSeconds:7200,lastSeenCompleteAt:null,availability: 0, savePath: "/downloads/MOJI-201", category: "moji", tags: "subscription,moji",
        lastSeenAt: now, removedAt: "", removalReason: "", cleanupError: false, needsAttention: false }
    ]
  };

export const indexerLibrary = {
  streamId: "visual-indexer", activeRevision: "a".repeat(40), previousRevision: "", availableRevision: "a".repeat(40), revision: 1,
  available: true, lastCheckedAt: now, checkErrorCode: "", errorCode: "", job: null,
  installed: [{ revision: "a".repeat(40), schemaVersion: 11, engineVersion: "cardigann-v11-1", definitionCount: 579, installedAt: now }]
};
export const indexerInstances = {
  jackettCatalogUpdatedAt: now, jackettCatalogStale:false, healthErrorCode: "", revision: "config-1", ruleRevision: "a".repeat(40), ruleErrorCode: "", catalogErrorCode: "", jackettEnabled: true, order: ["builtin-one", "jackett/onejav"],
  items: [
    {connectionRevision:"site-version-1",description:"",loginSupported:false,recent:{count:0,failures:0,latestFailed:false},health:{search:null,fetch:null}, id: "builtin-one", name: "Sukebei", kind: "BUILTIN", enabled: true, definitionId: "sukebei", baseUrl: "", siteUrl: "https://sukebei.nyaa.si/", privacy: "public", language: "en-US", trustedOrigins: [], ruleDigest: "digest", errorCode: "", modes: ["search"], settings: [
      { name: "filter", type: "select", label: "Filter", secret: false, configured: false, value: null, defaultValue: { string: "0", boolean: null, number: null }, options: [{ value: "0", label: "All" }, { value: "1", label: "Trusted only" }] },
      { name: "cookie", type: "text", label: "Cookie", secret: true, configured: true, value: null, defaultValue: null, options: [] }
    ] },
    {connectionRevision:"site-version-1",description:"",loginSupported:false,recent:{count:0,failures:0,latestFailed:false},health:{search:null,fetch:null}, id: "jackett/onejav", name: "OneJAV", kind: "JACKETT", enabled: true, definitionId: "", baseUrl: "", siteUrl: "https://onejav.com/", privacy: "public", language: "en-US", trustedOrigins: [], ruleDigest: "", errorCode: "", modes: ["search"], settings: [] }
  ]
};
export const searchCandidate = { id:"candidate-one",instanceId:"builtin-one",instanceName:"Sukebei",kind:"BUILTIN",title:"MOJI-102 Long resource title with release and encoding information",detailsUrl:"https://example.test/details?id=1",infoHash:null,size:null,seeders:null,peers:null,publishedAt:null,categories:[] };
export const torrentSearchSnapshot = {filterInstanceIds:[] as string[],filterInstanceId:null,candidateQuery:"",id:"search-one",state:"COMPLETED",revision:1,keywords:"MOJI-102",taskId:null,createdAt:now,updatedAt:now,expiresAt:"2099-01-15T12:00:00Z",finishedAt:now,cancelRequested:false,partial:false,truncated:false,errorCode:null,correlationId:"search-correlation",total:1,offset:0,limit:10,
 sites:[{instanceId:"builtin-one",name:"Sukebei",kind:"BUILTIN",state:"COMPLETED",candidateCount:1,results:1,cacheHit:true,fetchedAt:now,elapsedMs:20,partial:false,truncated:false,errorCode:null,correlationId:null,retryAt:null}],candidates:[searchCandidate]};
const rootValue = {
  localSearch: ({page = 1, pageSize = 12}: {page?: number; pageSize?: number}) => ({total: 0, page, pageSize, issues: [], items: []}),
  indexerCheckActivity: [],
  testIndexer: ({input}:{input:{instanceId?:string;expectedRevision:string;connectionOnly?:boolean;search:boolean;download:boolean}})=>({id:"site-test",instanceId:input.instanceId??"draft-only",kind:input.instanceId?.startsWith("jackett/")?"JACKETT":"BUILTIN",configRevision:input.expectedRevision,ruleRevision:"a".repeat(40),startedAt:now,finishedAt:now,results:input.search?1:0,partial:false,truncated:false,stages:[...(input.connectionOnly?[{name:"CONNECTION",state:"PASSED",errorCode:"",elapsedMs:1}]:[]),{name:"CONFIGURATION",state:"PASSED",errorCode:"",elapsedMs:1},{name:"AUTHENTICATION",state:input.instanceId?.startsWith("jackett/")?"NOT_OBSERVED":"NOT_REQUIRED",errorCode:"",elapsedMs:0},{name:"SEARCH",state:input.search?"PASSED":"NOT_REQUESTED",errorCode:"",elapsedMs:2},{name:"DOWNLOAD",state:input.download?"PASSED":"NOT_REQUESTED",errorCode:"",elapsedMs:3}]}),

  indexerDefinitionPolicy: {revision:"config-one",source:"prowlarr",schemaVersion:11,checkIntervalHours:24,autoUpdate:false},
  updateIndexerDefinitionPolicy: ({input}:{input:{checkIntervalHours?:number;autoUpdate?:boolean}})=>({revision:"config-two",source:"prowlarr",schemaVersion:11,checkIntervalHours:input.checkIntervalHours??24,autoUpdate:input.autoUpdate??false}),
  prepareTorrentDownload: ()=>({kind:"TORRENT",downloadUrl:"/api/indexers/downloads/"+"d".repeat(64),expiresAt:new Date(Date.now()+300000).toISOString()}),
  torrentSearch: ({id,offset=0,limit=100,instanceIds=[]}:{id:string;offset:number;limit:number;instanceIds?:string[]})=>({...torrentSearchSnapshot,id,offset,limit,filterInstanceIds:instanceIds,taskId:id.startsWith("task-search-")?id.slice(12):null}),
  startTorrentSearch: ({input}:{input:{keywords:string;taskId?:string}})=>({...torrentSearchSnapshot,id:input.taskId?`task-search-${input.taskId}`:"search-one",taskId:input.taskId??null,keywords:input.keywords,state:"QUEUED",total:0,candidates:[]}),
  resolveTaskSourcingCandidate: ({input}:{input:{taskId:string;expectedRevision:number}})=>homeTask(input.taskId,"SOURCING","PENDING",{revision:input.expectedRevision+1,sourcingNextCheckAt:null}),
  cancelTorrentSearch: ({id}:{id:string})=>({...torrentSearchSnapshot,id,state:"CANCELLED",cancelRequested:true}),
  previewTorrentSelection: ({input}:{input:{searchId:string;offset?:number;limit?:number}})=>({searchId:input.searchId,searchRevision:1,partial:false,total:1,offset:input.offset??0,limit:input.limit??100,candidates:[searchCandidate],evaluations:[]}),
  queueTorrentCandidate: homeTask("queued-candidate","SOURCING","PENDING"),
  torrentSearchEvents: ({id}:{id:string})=>({streamId:"search-stream",sequence:0,searchId:id}),

  indexerNetworkSettings: {flareSolverrMaxTimeoutMs:90000,revision:"config-1",requestTimeoutSeconds:30,siteTimeoutSeconds:120,proxyEnabled:false,proxyUrl:"",proxyUsername:"",proxyPasswordConfigured:false,flareSolverrEnabled:false,flareSolverrUrl:""},
  indexerCacheStatus: {revision:"config-1",enabled:true,ttlSeconds:300,emptyTtlSeconds:30,maxSizeMb:32,entries:0,usedBytes:0,activeRequests:0,activeWaiters:0},
  clearIndexerSearchCache: {revision:"config-1",enabled:true,ttlSeconds:300,emptyTtlSeconds:30,maxSizeMb:32,entries:0,usedBytes:0,activeRequests:0,activeWaiters:0},
  indexerEvents: {streamId:"visual-indexers",sequence:0,kind:"READY"},
  indexerDefinitionStatus: indexerLibrary,
  indexerDefinitionEvents: indexerLibrary,
  checkIndexerDefinitionUpdate: indexerLibrary,
  indexerDiagnostics: {items:[],sites:[],total:0,hasMore:false},
  indexerInstances,
  indexerDefinitions: { revision: "a".repeat(40), totalCount: 1, offset: 0, limit: 30, items: [{ id: "sukebei", name: "Sukebei", description: "Public torrent index", categories: ["XXX", "XXX/DVD"], language: "en-US", privacy: "public", loginSupported: false, digest: "digest", links: ["https://sukebei.nyaa.si/"], modes: ["search"], warnings: [], settings: indexerInstances.items[0].settings }] },
  setIndexerEnabled: indexerInstances,
  refreshJackettIndexers: indexerInstances,
  reorderIndexers: indexerInstances,
 upcomingReleases: () => ({items:[],performers:[],totalCount:0,page:1,pageSize:24,totalPages:0,subscribedCount:2,timezone:"Asia/Shanghai",today:"2026-10-31"}),
  version: "0.0.0-visual",
  testServiceConnection: {code:"OK"},
  refreshDownloader: true,
  setDownloaderSpeedLimit: true,
  controlTorrent: true,
  updateDownloaderPolicy: ({input}: {input: Record<string,unknown>}) => ({...downloaderSnapshot.policy,...input}),
  downloader: downloaderSnapshot,
 downloaderTransferPreferences: transferPreferences,
 updateDownloaderTransferPreferences: ({input}:{input:Record<string,unknown>})=>({...transferPreferences,...input}),
  homeIndexerSummary: ({hours=72}:{hours?:number})=>({revision:"indexers-config-1",total:2,hours,statisticsErrorCode:"",statistics:{windowStartedAt:new Date(Date.parse(now)-hours*3600000).toISOString(),windowEndedAt:now,searches:120,successRate:95,averageElapsedMs:2400,records:240}}),
  homeOverview,
  homeSubscriptionSummary: { total: 24, attention: 1, unchecked: 0, lastCheckedAt: "2026-01-15T11:30:00Z", attentionPerformerIds: ["p1"] },
  tasks: [],
  task: ({ id }: { id: string }) => [...homeOverview.attentionTasks, ...homeOverview.activeTasks, ...homeOverview.recentTasks].find(task => task.id === id),
  taskStashScenes: [],
  torrentPieces: ({hash}:{hash:string})=>({hash,total:32,observedAt:now,buckets:Array.from({length:32},(_,i)=>({start:i,count:1,missing:hash.startsWith("b")&&i>=24?1:0,downloading:hash.startsWith("b")&&i>=20&&i<24?1:0,downloaded:hash.startsWith("b")?(i<20?1:0):1}))}),
  taskFilmSources: [{name:"Test source",endpoint:"https://metadata.example/graphql"}],
  trendingScenes: ({input}:any) => ({batchId:"initial-ranking",items:[],source:{name:"Test source",endpoint:input.endpoint||"https://metadata.example/graphql"},page:input.page??1,pageSize:input.pageSize??24,totalCount:0,totalPages:0}),
  discoverScenes: { items: [], usedStashBox: null, fallbackCount: 0, searchedQuery: "" },
  taskReview: ({ days = 30 }: { days?: number }) => ({
    rangeStartedAt: "2026-01-01T00:00:00Z",
    rangeEndedAt: now,
    timezone: "Asia/Shanghai",
    days: Array.from({ length: days }, (_, index) => ({
      date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
      manual: 0,
      search: 0,
      subscription: 0,
      bytes: 0
    })),
    deliveredCount: 0,
    deliveredBytes: 0,
    durations: { total: null, sourcing: null, downloading: null, delivering: null },
    subscriptionCompleted: 0,
    subscriptionAutomatic: 0,
    blockedReasons: [],
    waiting: { count: 0, underDay: 0, underWeek: 0, underMonth: 0, overMonth: 0 }
  }),
  subscriptionReview: () => ({
    rangeStartedAt: "2026-01-01T00:00:00Z",
    rangeEndedAt: now,
    discovered: 0,
    autoQueued: 0,
    sentToReview: 0,
    policySkipped: 0,
    undecided: 0,
    reviewApproved: 0,
    reviewRejected: 0,
    checkRuns: 0,
    checkSucceeded: 0,
    checkFailed: 0,
    checkSkipped: 0,
    checkCoverageStartedAt: null
  }),
  libraryGrowth: () => ({
    rangeStartedAt: "2026-01-01T00:00:00Z",
    rangeEndedAt: now,
    firstSampledOn: null,
    samples: []
  }),
  indexerReview: () => ({
    windowStartedAt: "2026-01-01T00:00:00Z",
    windowEndedAt: now,
    statisticsErrorCode: "",
    sites: []
  }),
  releaseWorkSummary: { pendingCount: 2, upcomingCount: 3 },
  releaseReviews: ({ input }: { input: { status?: string; page?: number } }) => ({
    totalCount: 2, pendingCount: 2, failedCount: 0, historyCount: 0, page: input.page ?? 1, pageSize: 24, totalPages: 1,
    performers: [{ id: "review-actor", name: "Example performer", pendingCount: 2 }],
    items: [
      { key: "review-1", code: "ABCVR-123", title: "A release recorded for manual review", date: "2026-01-12", url: "https://example.com/releases/1", imageUrl: null, source: "stash-box:https://example.com/graphql", vr: true, status: "PENDING", reasonCode: "vr_behavior_review", error: null, taskId: null, seenAt: now, updatedAt: now, performerNames: ["Example performer"], performers: [{ id: "review-actor", name: "Example performer" }] },
      { key: "review-2", code: "ABC-456", title: "A second release awaiting a download decision", date: null, url: null, imageUrl: null, source: "stash-box:https://example.com/graphql", vr: false, status: "PENDING", reasonCode: "group_behavior_review", error: null, taskId: null, seenAt: now, updatedAt: now, performerNames: ["Example performer", "Another performer"], performers: [{ id: "review-actor", name: "Example performer" }] }
    ]
  }),
  settings: {
    stash: { configured: true, url: "http://stash.test", apiKeyConfigured: false, apiKey: "" },
    jackett: {
      configured: true, url: "http://jackett.test", apiKeyConfigured: false,
      apiKey: "", passwordConfigured: false, password: "",
    },
    qbittorrent: {
      configured: true, url: "http://qbittorrent.test", username: "moji",
      usernameConfigured: true, passwordConfigured: false, password: "",
      defaultSavePath: "/downloads", category: "moji", tags: "",
    },
    ingest: {
      generateTranscodes: false,
      keepSubtitles: false,
      downloads: { qbRoot: "/downloads", mojiRoot: "/downloads" },
      library: { mojiRoot: "/library", stashRoot: "/library" },
      transfer: { action: "COPY" },
    },
    automation: {
      taskProcessingFrequency: "MEDIUM", sourcingRetryIntervalHours: 6, stashBoxEndpoints: [],
      subscriptionReleasePolicy: {
        soloBehavior: "DOWNLOAD", groupBehavior: "REVIEW", compilationBehavior: "BLOCK", vrBehavior: "REVIEW",
        maxGroupPerformerCount: 5, reviewOutOfRange: true, releaseDateRange: "ALL",
      },
      torrentSelection: {version:7,activeGroup:"",rules:[],groups:[]},
    },
    system: { timezone:"auto",effectiveTimezone:"UTC",systemTimezone:"UTC",
      developerMode: false,
      taskDeletePolicy: "KEEP_ONLY",
      imageCache: { enabled: true, maxSizeMb: 1024, retentionDays: 30 },
      stashBoxDataCache: { ttlHours: 24 },
    },
  },
  settingsStatus: {
    stash: { configured: true, ready: true },
    jackett: { configured: true, ready: true },
    qbittorrent: { configured: true, ready: true },
    ingest: { configured: true },
    automation: {
      taskProcessingFrequency: "MEDIUM",

    },
    stashBox: { stashBoxes: [], stashBoxesLoaded: true, stashBoxesLoadError: null },
    stashLibraries: [{ path: "/library" }],
    stashLibrariesLoadError: null,
    stashStats: { version: "0.28.0", sceneCount: 0, pendingMojiScanCount: 0, lastError: null, okAt: now },
    jackettStats: {
      indexerCount: 2, configuredIndexerCount: 2, lastIndexerLatencyMs: 0,
      lastIndexerError: null, lastIndexerSearchAt: null, lastError: null, okAt: now,
    },
    qbittorrentStats: {
      downloadSpeed: 0, uploadSpeed: 0, activeTorrentCount: 0, connectionStatus: "connected",
      altSpeedLimitEnabled: false, lastError: null, okAt: now,
    },
    imageCache: {
      usedBytes: 0, entryCount: 0, cacheDirectory: "/data/images", lastCleanupAt: null, lastError: null,
    },
    stashBoxDataCache: {
      usedBytes: 0, sceneCount: 0, performerCount: 0, snapshotCount: 0,
      databasePath: "/data/stashbox.db", lastCleanupAt: null, lastError: null,
    },
  },
  homeSubscriptionChecks: { enabled: true, nextRunAt: "2026-01-15T18:00:00Z", activeCount: 0, latestScheduled: null, latestFinishedScheduled: null, statistics: { runCount: 0, succeededCount: 0, failedCount: 0, skippedCount: 0 }, activeRuns: [], recentRuns: [] },
  subscriptionCheckActivity: { activeCount: 0, allRunId: null, performers: [] },
  subscriptionCheck: null,
  subscriptionCheckHistory: [],
  performerActivity: ({id}:{id:string}) => ({id,evaluationStatus:"READY",value:3.25,rank:4,lowerBound:false,observedAt:now,lastSuccessAt:now,nextCheckAt:"2026-01-18T12:00:00Z"}),
  performerWorkspace: {
    filterCounts: {total:0,subscribed:0,favorite:0,review:0,error:0},
    activities: [],
    performers: {
      items: [], page: 1, pageSize: 24, totalCount: 0, totalPages: 1,
      hasPrevPage: false, hasNextPage: false,
    },
    subscribedPerformers: [],
  },
};

export const settingsSnapshot = rootValue.settings;
export const serviceStatusSnapshot = rootValue.settingsStatus;

export const test = base.extend<{ graphqlOverrides: Record<string, unknown> }>({
  graphqlOverrides: [{}, { option: true }],
  page: async ({ page, graphqlOverrides }, use) => {
    await page.route("**/api/auth/session", route => route.fulfill({ json: { required: false, authenticated: true } }));
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.clock.setFixedTime(new Date(now));
    const effective = { ...rootValue, ...graphqlOverrides } as Record<string, any>;
    const cursor = () => effective.taskSnapshotCursor?.() ?? {sequence:0,streamId:"visual"};
    const taskDefaults = (task: any) => ({sourcingMode:"AUTO",film:{endpoint:"https://example.test/graphql",sceneId:task.id,code:task.code??task.id,title:"",date:"",studio:"",performers:[],imageUrl:"",url:"",confirmationDigest:"fixture"},version:"00000000000000000001",revision:1,stashSceneId:task.stashSceneIds?.[0] ?? null,...task});
    const taskArray = () => (typeof effective.tasks === "function" ? effective.tasks() : effective.tasks) as any[];
    effective.homeTaskSnapshot ??= { ...cursor(),...effective.homeOverview };
    effective.taskDetailSnapshot ??= ({id}:{id:string}) => ({...cursor(),task: (()=>{const task=typeof effective.task === "function" ? effective.task({id}) : effective.task;return task?taskDefaults(task):null})()});
    const group=(task:any)=>task.stage==="COMPLETED"?"COMPLETED":task.stageStatus==="BLOCKED"?"ATTENTION":task.stage==="SOURCING"&&task.stageStatus==="PENDING"&&task.sourcingNextCheckAt?"WAITING":"ACTIVE";
    effective.taskAttentionQueue ??= () => ({...cursor(),items:taskArray().filter(task=>group(task)==="ATTENTION").sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)).map(taskDefaults)});
    effective.taskPage ??= ({input}:{input:{page:number;pageSize:number;status:string;sort:string;direction?:string;search?:string;completedWithin24Hours?:boolean;ids?:string[]}}) => {
      input=Object.assign({page:1,pageSize:24,status:"ALL",sort:"CREATED",direction:"DESC"},input);
      const all=taskArray(); let scope=all.filter(task=>(!input.ids||input.ids.includes(task.id))&&(!input.search||`${task.code} ${task.torrentName??""}`.toLowerCase().includes(input.search.toLowerCase())));
      if(input.completedWithin24Hours)scope=scope.filter(task=>task.stage==="COMPLETED"&&Date.parse(task.ingestCompletedAt)>=Date.parse(now)-86400000&&Date.parse(task.ingestCompletedAt)<=Date.parse(now));
      const filterCounts={total:scope.length,active:scope.filter(t=>group(t)==="ACTIVE").length,waiting:scope.filter(t=>group(t)==="WAITING").length,completed:scope.filter(t=>group(t)==="COMPLETED").length,attention:scope.filter(t=>group(t)==="ATTENTION").length};
      const items=scope.filter(task=>input.status==="ALL"||group(task)===input.status);
      items.sort((a,b)=>{
        let comparison=0;
        if(input.sort==="TITLE") comparison=(a.code||a.torrentName||a.id).localeCompare(b.code||b.torrentName||b.id,"en",{numeric:true,sensitivity:"base"});
        else if(input.sort==="PROGRESS") comparison=a.progress-b.progress;
        else if(input.sort==="RELEASE_DATE") {
          const left=a.releaseDate??"",right=b.releaseDate??"";
          if(Boolean(left)!==Boolean(right))return left?-1:1;
          comparison=left.localeCompare(right);
        } else comparison=a.createdAt.localeCompare(b.createdAt);
        return comparison?(input.direction==="ASC"?comparison:-comparison):b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id);
      });
      const totalPages=Math.max(1,Math.ceil(items.length/input.pageSize)); const page=Math.min(input.page,totalPages);
      const completed=all.filter(t=>group(t)==="COMPLETED").length,attention=all.filter(t=>group(t)==="ATTENTION").length,waiting=all.filter(t=>group(t)==="WAITING").length;
      return {filterCounts,items:items.slice((page-1)*input.pageSize,page*input.pageSize).map(taskDefaults),page,pageSize:input.pageSize,totalPages,totalCount:items.length,...cursor(),stats:{total:all.length,active:all.length-completed,completed,attention,waiting,downloading:0,pendingScans:0,failed:attention}};
    };
    await page.addInitScript(() => {
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/graphql")) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
          headers.set("x-moji-test-locale", localStorage.getItem("moji:locale") ?? "auto");
          init = { ...init, headers };
        }
        return originalFetch(input, init);
      };
    });
    await page.route("**/graphql", async (route) => {
      const request = route.request().postDataJSON();
      // Locale-oriented tests use their requested browser preference unless
      // an explicit saved instance language was supplied by the test.
      const browserPreference = route.request().headers()["x-moji-test-locale"] ?? "auto";
      const settings = typeof effective.settings === "function" ? effective.settings() : effective.settings;
      const requestRoot = { ...effective, settings: { ...settings, system: { ...settings.system, language: settings.system.language ?? browserPreference } } };
      const result = graphqlSync({
        schema, rootValue: requestRoot, source: request.query,
        variableValues: request.variables, operationName: request.operationName,
      });
      errors.push(...(result.errors ?? []).map((error) => error.message));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) });
    });
    // Keep GraphQL subscriptions connected without a live backend or retry loop.
    await page.routeWebSocket("**/graphql", (socket) => {
      socket.onMessage((data) => {
        const message = JSON.parse(String(data));
        if (message.type === "connection_init") socket.send(JSON.stringify({ type: "connection_ack" }));
        if (message.type === "subscribe" && message.payload?.query?.includes("subscription TaskEvents")) socket.send(JSON.stringify({id:message.id,type:"next",payload:{data:{taskEvents:{__typename:"TaskEvent",type:"READY",sequence:0,streamId:"visual",taskId:"",listChanged:false,task:null,dashboardStats:null}}}}));
        if (message.type === "ping") socket.send(JSON.stringify({ type: "pong" }));
        if (message.type === "subscribe" && message.payload?.query?.includes("subscription TorrentSearchEvents")) {
          const result = graphqlSync({schema,rootValue:{...rootValue,...graphqlOverrides},source:message.payload.query,variableValues:message.payload.variables,operationName:message.payload.operationName});
          errors.push(...(result.errors??[]).map(error=>error.message));socket.send(JSON.stringify({id:message.id,type:"next",payload:result}));
        }
        if (message.type === "subscribe" && message.payload?.query?.includes("subscription IndexerCheckActivity")) {
          const result = graphqlSync({ schema, rootValue: { ...rootValue, ...graphqlOverrides }, source: message.payload.query, variableValues: message.payload.variables, operationName: message.payload.operationName });
          errors.push(...(result.errors ?? []).map(error => error.message));
          socket.send(JSON.stringify({ id: message.id, type: "next", payload: result }));
        }
        if (message.type === "subscribe" && message.payload?.query?.includes("subscription IndexerEvents")) {
          const result = graphqlSync({ schema, rootValue: { ...rootValue, ...graphqlOverrides }, source: message.payload.query, variableValues: message.payload.variables, operationName: message.payload.operationName });
          errors.push(...(result.errors ?? []).map(error => error.message));
          socket.send(JSON.stringify({ id: message.id, type: "next", payload: result }));
        }
        if (message.type === "subscribe" && message.payload?.query?.includes("subscription DatabasePerformanceDocument")) {
          const result = graphqlSync({ schema, rootValue: { ...rootValue, ...graphqlOverrides }, source: message.payload.query, variableValues: message.payload.variables, operationName: message.payload.operationName });
          errors.push(...(result.errors ?? []).map(error => error.message));
          socket.send(JSON.stringify({ id: message.id, type: "next", payload: result }));
        }
        if (message.type === "subscribe" && (message.payload?.query?.includes("subscription IndexerDefinitionEvents"))) {
          const result = graphqlSync({ schema, rootValue: { ...rootValue, ...graphqlOverrides }, source: message.payload.query, variableValues: message.payload.variables, operationName: message.payload.operationName });
          errors.push(...(result.errors ?? []).map(error => error.message));
          socket.send(JSON.stringify({ id: message.id, type: "next", payload: result }));
        }
      });
    });
    await use(page);
    expect(errors, "Page and GraphQL fixture errors must not become screenshot baselines").toEqual([]);
  },
});
