/* eslint-disable */
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  Long: { input: number; output: number; }
  Upload: { input: File; output: File; }
};

export type AccessApiKey = {
  __typename?: 'AccessAPIKey';
  /** Null for an imported key whose original creation time is unknown. */
  createdAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lastUsedAt?: Maybe<Scalars['String']['output']>;
  maskedKey: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type AccessSettings = {
  __typename?: 'AccessSettings';
  allowedOrigins: Array<Scalars['String']['output']>;
  apiKeys: Array<AccessApiKey>;
  authenticationEnabled: Scalars['Boolean']['output'];
  username: Scalars['String']['output'];
};

/** Confirmed activity observation; absent value/rank means evaluation is incomplete. */
export enum ActivityEvaluationStatus {
  CheckFailed = 'CHECK_FAILED',
  IncompleteCatalog = 'INCOMPLETE_CATALOG',
  InvalidDates = 'INVALID_DATES',
  InvalidMembership = 'INVALID_MEMBERSHIP',
  NotChecked = 'NOT_CHECKED',
  Ready = 'READY'
}

export type AutomationSettings = {
  __typename?: 'AutomationSettings';
  sourcingRetryIntervalHours: Scalars['Int']['output'];
  /** Endpoint URLs in the user-defined order used for subscription lookups. Endpoints not listed here are still queried, in their Stash order, appended after the listed ones. An empty list means use Stash's order as-is. */
  stashBoxEndpoints: Array<Scalars['String']['output']>;
  subscriptionReleasePolicy: SubscriptionReleasePolicy;
  taskProcessingFrequency: TaskProcessingFrequency;
  torrentSelection: TorrentSelectionSettings;
};

/** Legacy aggregate mutation input; new section mutations use SettingsSection. */
export enum AutomationSettingsSection {
  All = 'ALL',
  Indexers = 'INDEXERS',
  Metadata = 'METADATA',
  Resources = 'RESOURCES',
  Tasks = 'TASKS',
  TaskDeletion = 'TASK_DELETION'
}

export type AutomationStatus = {
  __typename?: 'AutomationStatus';
  subscriptionPollEnabled: Scalars['Boolean']['output'];
  taskProcessingFrequency: TaskProcessingFrequency;
};

export type BuiltinIndexerInput = {
  baseUrl?: InputMaybe<Scalars['String']['input']>;
  definitionId: Scalars['ID']['input'];
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  settings?: InputMaybe<Array<IndexerSettingChangeInput>>;
  trustedOrigins?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type BuiltinIndexerPatchInput = {
  baseUrl?: InputMaybe<Scalars['String']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  settings?: InputMaybe<Array<IndexerSettingChangeInput>>;
  trustedOrigins?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type BuiltinIndexerResult = {
  __typename?: 'BuiltinIndexerResult';
  instance: IndexerInstance;
  revision: Scalars['String']['output'];
};

export enum CapacityCleanupOrder {
  DiskUsage = 'DISK_USAGE',
  Ratio = 'RATIO',
  SeedTime = 'SEED_TIME'
}

export enum CleanupPhase {
  Error = 'ERROR',
  Idle = 'IDLE',
  Running = 'RUNNING',
  Warning = 'WARNING'
}

export type CreateFilmTaskInput = {
  candidateId?: InputMaybe<Scalars['ID']['input']>;
  category?: InputMaybe<Scalars['String']['input']>;
  confirmationDigest: Scalars['String']['input'];
  endpoint: Scalars['String']['input'];
  paused?: InputMaybe<Scalars['Boolean']['input']>;
  resourceConfirmed?: Scalars['Boolean']['input'];
  resourceUrl?: InputMaybe<Scalars['String']['input']>;
  savePath?: InputMaybe<Scalars['String']['input']>;
  sceneId: Scalars['ID']['input'];
  searchId?: InputMaybe<Scalars['ID']['input']>;
  tags?: InputMaybe<Scalars['String']['input']>;
};

export type CreatedAccessApiKey = {
  __typename?: 'CreatedAccessAPIKey';
  apiKey: AccessApiKey;
  /** Displayed only once; the server persists its hash. */
  key: Scalars['String']['output'];
};

export type DashboardStats = {
  __typename?: 'DashboardStats';
  active: Scalars['Int']['output'];
  attention: Scalars['Int']['output'];
  completed: Scalars['Int']['output'];
  downloading: Scalars['Int']['output'];
  failed: Scalars['Int']['output'];
  pendingScans: Scalars['Int']['output'];
  total: Scalars['Int']['output'];
  waiting: Scalars['Int']['output'];
};

export type DatabasePerformance = {
  __typename?: 'DatabasePerformance';
  averageExecutionMilliseconds: Scalars['Float']['output'];
  averageWaitMilliseconds: Scalars['Float']['output'];
  busyRetries: Scalars['Long']['output'];
  databaseBytes: Scalars['Long']['output'];
  freeBytes: Scalars['Long']['output'];
  queueCanceled: Scalars['Long']['output'];
  queueCapacity: Scalars['Int']['output'];
  queueRejected: Scalars['Long']['output'];
  queued: Scalars['Int']['output'];
  reader: DatabasePoolMetrics;
  role: Scalars['String']['output'];
  totalExecutionMilliseconds: Scalars['Float']['output'];
  totalWaitMilliseconds: Scalars['Float']['output'];
  walBytes: Scalars['Long']['output'];
  writeAttempts: Scalars['Long']['output'];
  writeErrors: Scalars['Long']['output'];
  writer: DatabasePoolMetrics;
  writesPerSecond: Scalars['Float']['output'];
};

export type DatabasePerformanceSnapshot = {
  __typename?: 'DatabasePerformanceSnapshot';
  databases: Array<DatabasePerformance>;
  intervalSeconds: Scalars['Float']['output'];
  lastError: Scalars['String']['output'];
  sampledAt: Scalars['String']['output'];
  startedAt: Scalars['String']['output'];
};

export type DatabasePoolMetrics = {
  __typename?: 'DatabasePoolMetrics';
  idle: Scalars['Int']['output'];
  inUse: Scalars['Int']['output'];
  limit: Scalars['Int']['output'];
  open: Scalars['Int']['output'];
  waitCount: Scalars['Long']['output'];
  waitMilliseconds: Scalars['Float']['output'];
};

export type DeliveryPatchInput = {
  downloads?: InputMaybe<DownloadRootsPatchInput>;
  generate_transcodes?: InputMaybe<Scalars['Boolean']['input']>;
  keep_subtitles?: InputMaybe<Scalars['Boolean']['input']>;
  library?: InputMaybe<LibraryRootsPatchInput>;
  transfer?: InputMaybe<TransferPatchInput>;
};

export type DiscoverSceneConnection = {
  __typename?: 'DiscoverSceneConnection';
  fallbackCount: Scalars['Int']['output'];
  items: Array<DiscoveredScene>;
  searchedQuery: Scalars['String']['output'];
  usedStashBox?: Maybe<MatchedStashBox>;
};

export type DiscoverScenesInput = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  query: Scalars['String']['input'];
  sortBy?: InputMaybe<DiscoverSortBy>;
};

export enum DiscoverSortBy {
  DateAsc = 'DATE_ASC',
  DateDesc = 'DATE_DESC',
  DurationDesc = 'DURATION_DESC',
  Relevance = 'RELEVANCE',
  TitleAsc = 'TITLE_ASC'
}

export type DiscoveredScene = {
  __typename?: 'DiscoveredScene';
  code?: Maybe<Scalars['String']['output']>;
  date?: Maybe<Scalars['String']['output']>;
  derivedQuery: Scalars['String']['output'];
  durationSeconds?: Maybe<Scalars['Int']['output']>;
  imageUrl?: Maybe<Scalars['String']['output']>;
  inLibrary?: Maybe<Scalars['Boolean']['output']>;
  key: Scalars['ID']['output'];
  performerNames: Array<Scalars['String']['output']>;
  reviewStatus?: Maybe<Scalars['String']['output']>;
  sceneId: Scalars['ID']['output'];
  stashBoxEndpoint: Scalars['String']['output'];
  stashBoxName: Scalars['String']['output'];
  stashSceneUrl?: Maybe<Scalars['String']['output']>;
  studioName?: Maybe<Scalars['String']['output']>;
  taskId?: Maybe<Scalars['ID']['output']>;
  title: Scalars['String']['output'];
  upcomingState?: Maybe<Scalars['String']['output']>;
  url?: Maybe<Scalars['String']['output']>;
};

export type DownloadCandidate = {
  __typename?: 'DownloadCandidate';
  infoHash: Scalars['String']['output'];
  link: Scalars['String']['output'];
  magnetUri: Scalars['String']['output'];
  peers: Scalars['Int']['output'];
  seeders: Scalars['Int']['output'];
  size: Scalars['Long']['output'];
  title: Scalars['String']['output'];
  tracker: Scalars['String']['output'];
};

export type DownloadRootsPatchInput = {
  moji_root?: InputMaybe<Scalars['String']['input']>;
  qb_root?: InputMaybe<Scalars['String']['input']>;
};

export type DownloaderCleanupStatus = {
  __typename?: 'DownloaderCleanupStatus';
  enabled: Scalars['Boolean']['output'];
  fileBlock?: Maybe<TorrentFileBlock>;
  hash: Scalars['String']['output'];
  name: Scalars['String']['output'];
  phase: CleanupPhase;
  reason: Scalars['String']['output'];
  updatedAt: Scalars['String']['output'];
};

export type DownloaderConnectionPatchInput = {
  qbittorrent?: InputMaybe<QbConnectionPatchInput>;
};

export type DownloaderOverview = {
  __typename?: 'DownloaderOverview';
  attentionCount: Scalars['Int']['output'];
  checkedAt: Scalars['String']['output'];
  cleanup: DownloaderCleanupStatus;
  completedBytes: Scalars['Long']['output'];
  connected: Scalars['Boolean']['output'];
  connectionStatus: Scalars['String']['output'];
  dhtNodes: Scalars['Long']['output'];
  downloadLimit: Scalars['Long']['output'];
  downloadSpeed: Scalars['Long']['output'];
  freeSpace?: Maybe<Scalars['Long']['output']>;
  policy: DownloaderPolicy;
  remainingBytes: Scalars['Long']['output'];
  stale: Scalars['Boolean']['output'];
  storageAvailable: Scalars['Boolean']['output'];
  torrents: Array<ManagedTorrent>;
  total: Scalars['Int']['output'];
  uploadLimit: Scalars['Long']['output'];
  uploadSpeed: Scalars['Long']['output'];
};

export type DownloaderPolicy = {
  __typename?: 'DownloaderPolicy';
  afterIngest: Scalars['Boolean']['output'];
  capacityEnabled: Scalars['Boolean']['output'];
  capacityOrder: CapacityCleanupOrder;
  deleteFiles: Scalars['Boolean']['output'];
  enabled: Scalars['Boolean']['output'];
  minFreeGb: Scalars['Float']['output'];
};

export type DownloaderPolicyInput = {
  afterIngest?: InputMaybe<Scalars['Boolean']['input']>;
  capacityEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  capacityOrder?: InputMaybe<CapacityCleanupOrder>;
  deleteFiles?: InputMaybe<Scalars['Boolean']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  minFreeGb?: InputMaybe<Scalars['Float']['input']>;
};

export type DownloaderTransferPreferences = {
  __typename?: 'DownloaderTransferPreferences';
  dontCountSlowTorrents?: Maybe<Scalars['Boolean']['output']>;
  maxActiveDownloads?: Maybe<Scalars['Int']['output']>;
  maxActiveTorrents?: Maybe<Scalars['Int']['output']>;
  maxActiveUploads?: Maybe<Scalars['Int']['output']>;
  maxInactiveSeedingTime?: Maybe<Scalars['Int']['output']>;
  maxInactiveSeedingTimeEnabled?: Maybe<Scalars['Boolean']['output']>;
  maxRatio?: Maybe<Scalars['Float']['output']>;
  maxRatioAction?: Maybe<Scalars['Int']['output']>;
  maxRatioEnabled?: Maybe<Scalars['Boolean']['output']>;
  maxSeedingTime?: Maybe<Scalars['Int']['output']>;
  maxSeedingTimeEnabled?: Maybe<Scalars['Boolean']['output']>;
  queueingEnabled?: Maybe<Scalars['Boolean']['output']>;
  shareLimitMode?: Maybe<Scalars['String']['output']>;
  slowTorrentDlRateThreshold?: Maybe<Scalars['Int']['output']>;
  slowTorrentInactiveTimer?: Maybe<Scalars['Int']['output']>;
  slowTorrentUlRateThreshold?: Maybe<Scalars['Int']['output']>;
};

export type DownloaderTransferPreferencesInput = {
  dontCountSlowTorrents?: InputMaybe<Scalars['Boolean']['input']>;
  maxActiveDownloads?: InputMaybe<Scalars['Int']['input']>;
  maxActiveTorrents?: InputMaybe<Scalars['Int']['input']>;
  maxActiveUploads?: InputMaybe<Scalars['Int']['input']>;
  maxInactiveSeedingTime?: InputMaybe<Scalars['Int']['input']>;
  maxInactiveSeedingTimeEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  maxRatio?: InputMaybe<Scalars['Float']['input']>;
  maxRatioAction?: InputMaybe<Scalars['Int']['input']>;
  maxRatioEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  maxSeedingTime?: InputMaybe<Scalars['Int']['input']>;
  maxSeedingTimeEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  queueingEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  shareLimitMode?: InputMaybe<Scalars['String']['input']>;
  slowTorrentDlRateThreshold?: InputMaybe<Scalars['Int']['input']>;
  slowTorrentInactiveTimer?: InputMaybe<Scalars['Int']['input']>;
  slowTorrentUlRateThreshold?: InputMaybe<Scalars['Int']['input']>;
};

export type DownloadsIngestSettings = {
  __typename?: 'DownloadsIngestSettings';
  mojiRoot: Scalars['String']['output'];
  qbRoot: Scalars['String']['output'];
};

export type DownloadsIngestSettingsInput = {
  mojiRoot: Scalars['String']['input'];
  qbRoot: Scalars['String']['input'];
};

export type DurationStat = {
  __typename?: 'DurationStat';
  medianSeconds: Scalars['Float']['output'];
  p90Seconds: Scalars['Float']['output'];
  sampleCount: Scalars['Int']['output'];
};

export enum ExternalService {
  Jackett = 'JACKETT',
  Qbittorrent = 'QBITTORRENT',
  Stash = 'STASH'
}

/** Basic service health */
export type Health = {
  __typename?: 'Health';
  message: Scalars['String']['output'];
  ok: Scalars['Boolean']['output'];
};

export type HomeCheckPerformer = {
  __typename?: 'HomeCheckPerformer';
  name: Scalars['String']['output'];
  performerId: Scalars['ID']['output'];
};

/** Local statistics. Reading this field never contacts a remote indexer. */
export type HomeIndexerSummary = {
  __typename?: 'HomeIndexerSummary';
  hours: Scalars['Int']['output'];
  revision: Scalars['String']['output'];
  statistics?: Maybe<IndexerExecutionStatistics>;
  statisticsErrorCode: Scalars['String']['output'];
  /** Current enabled sites; independent of the selected statistics window. */
  total: Scalars['Int']['output'];
};

export type HomeOverview = {
  __typename?: 'HomeOverview';
  active: Scalars['Int']['output'];
  activeTasks: Array<Task>;
  attention: Scalars['Int']['output'];
  attentionTasks: Array<Task>;
  completedLast24Hours: Scalars['Int']['output'];
  recentTasks: Array<Task>;
  total: Scalars['Int']['output'];
  waiting: Scalars['Int']['output'];
};

export type HomeSubscriptionCheckRun = {
  __typename?: 'HomeSubscriptionCheckRun';
  completedCount: Scalars['Int']['output'];
  currentPerformers: Array<HomeCheckPerformer>;
  failedCount: Scalars['Int']['output'];
  finishedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  scope: SubscriptionCheckScope;
  skippedCount: Scalars['Int']['output'];
  startedAt: Scalars['String']['output'];
  status: SubscriptionCheckStatus;
  succeededCount: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
  trigger: SubscriptionCheckTrigger;
};

/** Actor outcomes from at most 100 most recently started retained finished runs; manual and scheduled, repeated actors counted per attempt. Interrupted items count as failed. */
export type HomeSubscriptionCheckStatistics = {
  __typename?: 'HomeSubscriptionCheckStatistics';
  failedCount: Scalars['Int']['output'];
  runCount: Scalars['Int']['output'];
  skippedCount: Scalars['Int']['output'];
  succeededCount: Scalars['Int']['output'];
};

export type HomeSubscriptionChecks = {
  __typename?: 'HomeSubscriptionChecks';
  activeCount: Scalars['Int']['output'];
  activeRuns: Array<HomeSubscriptionCheckRun>;
  enabled: Scalars['Boolean']['output'];
  /** Latest retained scheduled run that has finished, including interrupted runs. */
  latestFinishedScheduled?: Maybe<HomeSubscriptionCheckRun>;
  latestScheduled?: Maybe<HomeSubscriptionCheckRun>;
  nextRunAt?: Maybe<Scalars['String']['output']>;
  recentRuns: Array<HomeSubscriptionCheckRun>;
  statistics: HomeSubscriptionCheckStatistics;
};

export type HomeSubscriptionSummary = {
  __typename?: 'HomeSubscriptionSummary';
  attention: Scalars['Int']['output'];
  attentionPerformerIds: Array<Scalars['ID']['output']>;
  lastCheckedAt?: Maybe<Scalars['String']['output']>;
  total: Scalars['Int']['output'];
  unchecked: Scalars['Int']['output'];
};

export type HomeTaskSnapshot = {
  __typename?: 'HomeTaskSnapshot';
  active: Scalars['Int']['output'];
  activeTasks: Array<TaskSummary>;
  attention: Scalars['Int']['output'];
  attentionTasks: Array<TaskSummary>;
  completedLast24Hours: Scalars['Int']['output'];
  recentTasks: Array<TaskSummary>;
  sequence: Scalars['Int']['output'];
  streamId: Scalars['String']['output'];
  total: Scalars['Int']['output'];
  waiting: Scalars['Int']['output'];
};

export type ImageCachePatchInput = {
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  max_size_mb?: InputMaybe<Scalars['Int']['input']>;
  retention_days?: InputMaybe<Scalars['Int']['input']>;
};

export type ImageCacheSettings = {
  __typename?: 'ImageCacheSettings';
  enabled: Scalars['Boolean']['output'];
  maxSizeMb: Scalars['Int']['output'];
  retentionDays: Scalars['Int']['output'];
};

export type ImageCacheSettingsInput = {
  enabled: Scalars['Boolean']['input'];
  maxSizeMb: Scalars['Int']['input'];
  retentionDays: Scalars['Int']['input'];
};

export type ImageCacheStatus = {
  __typename?: 'ImageCacheStatus';
  cacheDirectory: Scalars['String']['output'];
  entryCount: Scalars['Int']['output'];
  lastCleanupAt?: Maybe<Scalars['String']['output']>;
  lastError?: Maybe<Scalars['String']['output']>;
  usedBytes: Scalars['Long']['output'];
};

/** Aggregate counters only; no query keys, source settings, candidates or locators. */
export type IndexerCacheStatus = {
  __typename?: 'IndexerCacheStatus';
  activeRequests: Scalars['Int']['output'];
  activeWaiters: Scalars['Int']['output'];
  emptyTtlSeconds: Scalars['Int']['output'];
  enabled: Scalars['Boolean']['output'];
  entries: Scalars['Int']['output'];
  maxSizeMb: Scalars['Int']['output'];
  revision: Scalars['String']['output'];
  ttlSeconds: Scalars['Int']['output'];
  usedBytes: Scalars['Long']['output'];
};

export type IndexerCheckActivity = {
  __typename?: 'IndexerCheckActivity';
  instanceId: Scalars['ID']['output'];
  requestId: Scalars['ID']['output'];
  state: IndexerCheckActivityState;
};

export enum IndexerCheckActivityState {
  Queued = 'QUEUED',
  Running = 'RUNNING'
}

export type IndexerCheckReport = {
  __typename?: 'IndexerCheckReport';
  configRevision: Scalars['String']['output'];
  finishedAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  instanceId: Scalars['ID']['output'];
  kind?: Maybe<IndexerSourceKind>;
  partial: Scalars['Boolean']['output'];
  results: Scalars['Int']['output'];
  ruleRevision: Scalars['String']['output'];
  stages: Array<IndexerCheckStage>;
  startedAt: Scalars['String']['output'];
  truncated: Scalars['Boolean']['output'];
};

export type IndexerCheckStage = {
  __typename?: 'IndexerCheckStage';
  elapsedMs: Scalars['Long']['output'];
  errorCode: Scalars['String']['output'];
  name: IndexerCheckStageName;
  state: IndexerCheckStageState;
};

export enum IndexerCheckStageName {
  Authentication = 'AUTHENTICATION',
  Configuration = 'CONFIGURATION',
  Connection = 'CONNECTION',
  Download = 'DOWNLOAD',
  Search = 'SEARCH'
}

export enum IndexerCheckStageState {
  Empty = 'EMPTY',
  Failed = 'FAILED',
  NotObserved = 'NOT_OBSERVED',
  NotRequested = 'NOT_REQUESTED',
  NotRequired = 'NOT_REQUIRED',
  NoCandidate = 'NO_CANDIDATE',
  Partial = 'PARTIAL',
  Passed = 'PASSED',
  Skipped = 'SKIPPED'
}

export type IndexerDefinition = {
  __typename?: 'IndexerDefinition';
  categories: Array<Scalars['String']['output']>;
  description: Scalars['String']['output'];
  digest: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  language: Scalars['String']['output'];
  links: Array<Scalars['String']['output']>;
  /** Whether the rule declares a login flow; independent of site privacy. */
  loginSupported: Scalars['Boolean']['output'];
  modes: Array<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  privacy: Scalars['String']['output'];
  settings: Array<IndexerSetting>;
  warnings: Array<Scalars['String']['output']>;
};

export type IndexerDefinitionChangeInput = {
  expectedActiveRevision: Scalars['String']['input'];
  targetRevision?: InputMaybe<Scalars['String']['input']>;
};

export type IndexerDefinitionFilterInput = {
  capability?: InputMaybe<Scalars['String']['input']>;
  language?: InputMaybe<Scalars['String']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: InputMaybe<Scalars['Int']['input']>;
  privacy?: InputMaybe<Scalars['String']['input']>;
  query?: InputMaybe<Scalars['String']['input']>;
};

export type IndexerDefinitionJob = {
  __typename?: 'IndexerDefinitionJob';
  correlationId: Scalars['String']['output'];
  downloadedBytes: Scalars['Long']['output'];
  errorCode: Scalars['String']['output'];
  expectedActiveRevision: Scalars['String']['output'];
  finishedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  kind: IndexerDefinitionJobKind;
  revision: Scalars['Long']['output'];
  startedAt: Scalars['String']['output'];
  state: IndexerDefinitionJobState;
  targetRevision: Scalars['String']['output'];
};

export enum IndexerDefinitionJobKind {
  Install = 'INSTALL',
  Repair = 'REPAIR',
  Rollback = 'ROLLBACK',
  Update = 'UPDATE'
}

export enum IndexerDefinitionJobState {
  Activating = 'ACTIVATING',
  Cancelled = 'CANCELLED',
  CheckingInstances = 'CHECKING_INSTANCES',
  Completed = 'COMPLETED',
  Downloading = 'DOWNLOADING',
  Failed = 'FAILED',
  Interrupted = 'INTERRUPTED',
  Queued = 'QUEUED',
  Validating = 'VALIDATING'
}

export type IndexerDefinitionManifest = {
  __typename?: 'IndexerDefinitionManifest';
  definitionCount: Scalars['Int']['output'];
  engineVersion: Scalars['String']['output'];
  installedAt: Scalars['String']['output'];
  revision: Scalars['String']['output'];
  schemaVersion: Scalars['Int']['output'];
};

export type IndexerDefinitionPage = {
  __typename?: 'IndexerDefinitionPage';
  items: Array<IndexerDefinition>;
  limit: Scalars['Int']['output'];
  offset: Scalars['Int']['output'];
  revision: Scalars['String']['output'];
  totalCount: Scalars['Int']['output'];
};

export type IndexerDefinitionPolicy = {
  __typename?: 'IndexerDefinitionPolicy';
  autoUpdate: Scalars['Boolean']['output'];
  checkIntervalHours: Scalars['Int']['output'];
  revision: Scalars['String']['output'];
  schemaVersion: Scalars['Int']['output'];
  source: Scalars['String']['output'];
};

export type IndexerDefinitionPolicyPatchInput = {
  autoUpdate?: InputMaybe<Scalars['Boolean']['input']>;
  checkIntervalHours?: InputMaybe<Scalars['Int']['input']>;
};

export type IndexerDefinitionStatus = {
  __typename?: 'IndexerDefinitionStatus';
  activeRevision: Scalars['String']['output'];
  available: Scalars['Boolean']['output'];
  availableRevision: Scalars['String']['output'];
  checkErrorCode: Scalars['String']['output'];
  errorCode: Scalars['String']['output'];
  installed: Array<IndexerDefinitionManifest>;
  job?: Maybe<IndexerDefinitionJob>;
  lastCheckedAt?: Maybe<Scalars['String']['output']>;
  previousRevision: Scalars['String']['output'];
  revision: Scalars['Long']['output'];
  streamId: Scalars['String']['output'];
};

export type IndexerDiagnostic = {
  __typename?: 'IndexerDiagnostic';
  bundleRevision: Scalars['String']['output'];
  cacheHit: Scalars['Boolean']['output'];
  categories: Array<Scalars['Int']['output']>;
  code: Scalars['String']['output'];
  configRevision: Scalars['String']['output'];
  correlationId: Scalars['String']['output'];
  elapsedKnown: Scalars['Boolean']['output'];
  elapsedMs: Scalars['Int']['output'];
  errorCode: Scalars['String']['output'];
  executed: Scalars['Boolean']['output'];
  finishedAt: Scalars['String']['output'];
  httpStatus: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  instanceId: Scalars['ID']['output'];
  issueCount: Scalars['Int']['output'];
  limit: Scalars['Int']['output'];
  mode: Scalars['String']['output'];
  name: Scalars['String']['output'];
  offset: Scalars['Int']['output'];
  operation: Scalars['String']['output'];
  partial: Scalars['Boolean']['output'];
  resourceId: Scalars['ID']['output'];
  results: Scalars['Int']['output'];
  retryAt?: Maybe<Scalars['String']['output']>;
  searchId: Scalars['ID']['output'];
  startedAt: Scalars['String']['output'];
  taskId: Scalars['ID']['output'];
  trigger: Scalars['String']['output'];
  truncated: Scalars['Boolean']['output'];
};

export type IndexerDiagnosticFilterInput = {
  before?: InputMaybe<Scalars['ID']['input']>;
  instanceId?: InputMaybe<Scalars['ID']['input']>;
  limit?: Scalars['Int']['input'];
  operation?: InputMaybe<Scalars['String']['input']>;
  outcome?: InputMaybe<Scalars['String']['input']>;
  query?: InputMaybe<Scalars['String']['input']>;
  since?: InputMaybe<Scalars['String']['input']>;
};

export type IndexerDiagnosticPage = {
  __typename?: 'IndexerDiagnosticPage';
  hasMore: Scalars['Boolean']['output'];
  items: Array<IndexerDiagnostic>;
  sites: Array<IndexerDiagnosticSite>;
  total: Scalars['Int']['output'];
};

export type IndexerDiagnosticSite = {
  __typename?: 'IndexerDiagnosticSite';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

/** Invalidation only: reread the relevant bounded snapshot after READY or a change. */
export type IndexerEvent = {
  __typename?: 'IndexerEvent';
  kind: IndexerEventKind;
  sequence: Scalars['Long']['output'];
  streamId: Scalars['String']['output'];
};

export enum IndexerEventKind {
  Cache = 'CACHE',
  Catalog = 'CATALOG',
  Configuration = 'CONFIGURATION',
  Ready = 'READY',
  Site = 'SITE'
}

export type IndexerExecutionStatistics = {
  __typename?: 'IndexerExecutionStatistics';
  averageElapsedMs?: Maybe<Scalars['Float']['output']>;
  records: Scalars['Int']['output'];
  searches: Scalars['Int']['output'];
  successRate?: Maybe<Scalars['Float']['output']>;
  windowEndedAt: Scalars['String']['output'];
  windowStartedAt: Scalars['String']['output'];
};

/** Last observed outcome of each operation; absence means no matching observation. */
export type IndexerHealth = {
  __typename?: 'IndexerHealth';
  fetch?: Maybe<IndexerObservation>;
  search?: Maybe<IndexerObservation>;
};

export type IndexerInstance = {
  __typename?: 'IndexerInstance';
  baseUrl: Scalars['String']['output'];
  connectionRevision: Scalars['String']['output'];
  definitionId: Scalars['String']['output'];
  description: Scalars['String']['output'];
  enabled: Scalars['Boolean']['output'];
  errorCode: Scalars['String']['output'];
  health: IndexerHealth;
  id: Scalars['ID']['output'];
  kind: IndexerSourceKind;
  language: Scalars['String']['output'];
  /** Whether the current built-in rule declares a login flow. */
  loginSupported: Scalars['Boolean']['output'];
  modes: Array<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  privacy: Scalars['String']['output'];
  recent: IndexerRecentExecutions;
  ruleDigest: Scalars['String']['output'];
  settings: Array<IndexerSetting>;
  siteUrl: Scalars['String']['output'];
  trustedOrigins: Array<Scalars['String']['output']>;
};

export type IndexerInstances = {
  __typename?: 'IndexerInstances';
  catalogErrorCode: Scalars['String']['output'];
  healthErrorCode: Scalars['String']['output'];
  items: Array<IndexerInstance>;
  jackettCatalogStale: Scalars['Boolean']['output'];
  jackettCatalogUpdatedAt?: Maybe<Scalars['String']['output']>;
  jackettEnabled: Scalars['Boolean']['output'];
  order: Array<Scalars['ID']['output']>;
  revision: Scalars['String']['output'];
  ruleErrorCode: Scalars['String']['output'];
  ruleRevision: Scalars['String']['output'];
};

export type IndexerLoginChallenge = {
  __typename?: 'IndexerLoginChallenge';
  id: Scalars['ID']['output'];
  imageData?: Maybe<Scalars['String']['output']>;
  prompt: Scalars['String']['output'];
  type: Scalars['String']['output'];
};

export type IndexerLoginInput = {
  expectedRevision: Scalars['String']['input'];
  instanceId: Scalars['ID']['input'];
};

export type IndexerLoginReport = {
  __typename?: 'IndexerLoginReport';
  challenge?: Maybe<IndexerLoginChallenge>;
  configRevision: Scalars['String']['output'];
  expiresAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  instanceId: Scalars['ID']['output'];
  ruleRevision: Scalars['String']['output'];
  state: IndexerLoginState;
};

export enum IndexerLoginState {
  NotRequired = 'NOT_REQUIRED',
  Ready = 'READY',
  Waiting = 'WAITING'
}

export type IndexerNetworkPatchInput = {
  clearProxyPassword?: InputMaybe<Scalars['Boolean']['input']>;
  flareSolverrEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  flareSolverrMaxTimeoutMs?: InputMaybe<Scalars['Int']['input']>;
  flareSolverrUrl?: InputMaybe<Scalars['String']['input']>;
  proxyEnabled?: InputMaybe<Scalars['Boolean']['input']>;
  proxyPassword?: InputMaybe<Scalars['String']['input']>;
  proxyUrl?: InputMaybe<Scalars['String']['input']>;
  proxyUsername?: InputMaybe<Scalars['String']['input']>;
  requestTimeoutSeconds?: InputMaybe<Scalars['Int']['input']>;
  siteTimeoutSeconds?: InputMaybe<Scalars['Int']['input']>;
};

export type IndexerNetworkSettings = {
  __typename?: 'IndexerNetworkSettings';
  flareSolverrEnabled: Scalars['Boolean']['output'];
  flareSolverrMaxTimeoutMs: Scalars['Int']['output'];
  flareSolverrUrl: Scalars['String']['output'];
  proxyEnabled: Scalars['Boolean']['output'];
  proxyPasswordConfigured: Scalars['Boolean']['output'];
  proxyUrl: Scalars['String']['output'];
  proxyUsername: Scalars['String']['output'];
  requestTimeoutSeconds: Scalars['Int']['output'];
  revision: Scalars['String']['output'];
  siteTimeoutSeconds: Scalars['Int']['output'];
};

export type IndexerObservation = {
  __typename?: 'IndexerObservation';
  correlationId: Scalars['String']['output'];
  errorCode: Scalars['String']['output'];
  finishedAt: Scalars['String']['output'];
  retryAt?: Maybe<Scalars['String']['output']>;
  startedAt: Scalars['String']['output'];
};

export type IndexerRecentExecutions = {
  __typename?: 'IndexerRecentExecutions';
  count: Scalars['Int']['output'];
  failures: Scalars['Int']['output'];
  latestFailed: Scalars['Boolean']['output'];
};

export type IndexerReview = {
  __typename?: 'IndexerReview';
  sites: Array<IndexerSiteReview>;
  statisticsErrorCode: Scalars['String']['output'];
  windowEndedAt: Scalars['String']['output'];
  windowStartedAt: Scalars['String']['output'];
};

export type IndexerSearchCachePatchInput = {
  emptyTtlSeconds?: InputMaybe<Scalars['Int']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  maxSizeMb?: InputMaybe<Scalars['Int']['input']>;
  ttlSeconds?: InputMaybe<Scalars['Int']['input']>;
};

export type IndexerSetting = {
  __typename?: 'IndexerSetting';
  configured: Scalars['Boolean']['output'];
  defaultValue?: Maybe<IndexerSettingValue>;
  label: Scalars['String']['output'];
  name: Scalars['String']['output'];
  options: Array<IndexerSettingOption>;
  secret: Scalars['Boolean']['output'];
  type: Scalars['String']['output'];
  value?: Maybe<IndexerSettingValue>;
};

export type IndexerSettingChangeInput = {
  clear?: InputMaybe<Scalars['Boolean']['input']>;
  name: Scalars['String']['input'];
  value?: InputMaybe<IndexerSettingValueInput>;
};

export type IndexerSettingOption = {
  __typename?: 'IndexerSettingOption';
  label: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type IndexerSettingValue = {
  __typename?: 'IndexerSettingValue';
  boolean?: Maybe<Scalars['Boolean']['output']>;
  number?: Maybe<Scalars['Float']['output']>;
  string?: Maybe<Scalars['String']['output']>;
};

export type IndexerSettingValueInput = {
  boolean?: InputMaybe<Scalars['Boolean']['input']>;
  number?: InputMaybe<Scalars['Float']['input']>;
  string?: InputMaybe<Scalars['String']['input']>;
};

export type IndexerSiteReview = {
  __typename?: 'IndexerSiteReview';
  averageElapsedMs?: Maybe<Scalars['Float']['output']>;
  instanceId: Scalars['String']['output'];
  name: Scalars['String']['output'];
  searches: Scalars['Int']['output'];
  successRate?: Maybe<Scalars['Float']['output']>;
};

export enum IndexerSourceKind {
  Builtin = 'BUILTIN',
  Jackett = 'JACKETT'
}

export type IndexersPatchInput = {
  jackett?: InputMaybe<JackettPatchInput>;
  query_order?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type IngestSettings = {
  __typename?: 'IngestSettings';
  downloads: DownloadsIngestSettings;
  generateTranscodes: Scalars['Boolean']['output'];
  keepSubtitles: Scalars['Boolean']['output'];
  library: LibraryIngestSettings;
  transfer: TransferIngestSettings;
};

export type IngestStatus = {
  __typename?: 'IngestStatus';
  /** Whether the ingest pipeline is fully wired for the selected mode. Becomes true only when the mode-specific fields are all filled in; reaches false as soon as any required field is cleared. */
  configured: Scalars['Boolean']['output'];
};

export type JackettPatchInput = {
  api_key?: InputMaybe<Scalars['String']['input']>;
  password?: InputMaybe<Scalars['String']['input']>;
  url?: InputMaybe<Scalars['String']['input']>;
};

export type JackettSettings = {
  __typename?: 'JackettSettings';
  /** Currently configured Jackett API key. Returned in plaintext for the settings UI; never logged. */
  apiKey: Scalars['String']['output'];
  apiKeyConfigured: Scalars['Boolean']['output'];
  configured: Scalars['Boolean']['output'];
  /** Currently configured Jackett dashboard password. Returned in plaintext for the settings UI; never logged. */
  password: Scalars['String']['output'];
  passwordConfigured: Scalars['Boolean']['output'];
  url: Scalars['String']['output'];
};

export type JackettStats = {
  __typename?: 'JackettStats';
  /** Subset of indexerCount that are marked as configured in Jackett. */
  configuredIndexerCount: Scalars['Int']['output'];
  /** Total indexers reported by Jackett (configured + unconfigured). */
  indexerCount: Scalars['Int']['output'];
  /** Most recent error message from any Jackett-side refresh. Null = OK. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** First non-empty Error field from the most recent search, if any. */
  lastIndexerError?: Maybe<Scalars['String']['output']>;
  /** Worst indexer latency (ms) from the most recent /all/results search. 0 if no search has happened. */
  lastIndexerLatencyMs: Scalars['Int']['output'];
  /** Timestamp of the most recent /all/results search. Null if no search has happened yet. */
  lastIndexerSearchAt?: Maybe<Scalars['String']['output']>;
  /** ISO 8601 timestamp of the most recent successful refresh. Null until the first probe completes successfully. */
  okAt?: Maybe<Scalars['String']['output']>;
};

export enum LibraryFilter {
  All = 'ALL',
  InLibrary = 'IN_LIBRARY',
  NotInLibrary = 'NOT_IN_LIBRARY'
}

export type LibraryGrowth = {
  __typename?: 'LibraryGrowth';
  firstSampledOn?: Maybe<Scalars['String']['output']>;
  rangeEndedAt: Scalars['String']['output'];
  rangeStartedAt: Scalars['String']['output'];
  samples: Array<LibrarySample>;
};

export type LibraryIngestSettings = {
  __typename?: 'LibraryIngestSettings';
  mojiRoot: Scalars['String']['output'];
  stashRoot: Scalars['String']['output'];
};

export type LibraryIngestSettingsInput = {
  mojiRoot: Scalars['String']['input'];
  stashRoot: Scalars['String']['input'];
};

export type LibraryRootsPatchInput = {
  moji_root?: InputMaybe<Scalars['String']['input']>;
  stash_root?: InputMaybe<Scalars['String']['input']>;
};

export type LibrarySample = {
  __typename?: 'LibrarySample';
  date: Scalars['String']['output'];
  performerCount: Scalars['Int']['output'];
  sceneCount: Scalars['Int']['output'];
  scenesBytes: Scalars['Float']['output'];
  scenesDurationSeconds: Scalars['Float']['output'];
};

export type LocalSearchItem = {
  __typename?: 'LocalSearchItem';
  associationConflict: Scalars['Boolean']['output'];
  code?: Maybe<Scalars['String']['output']>;
  date?: Maybe<Scalars['String']['output']>;
  detail: Scalars['String']['output'];
  external: Scalars['Boolean']['output'];
  href: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  identities: Array<Scalars['String']['output']>;
  image?: Maybe<Scalars['String']['output']>;
  performers: Array<Scalars['String']['output']>;
  progress?: Maybe<Scalars['Float']['output']>;
  reviewKey?: Maybe<Scalars['String']['output']>;
  reviewStatus?: Maybe<Scalars['String']['output']>;
  stashHref?: Maybe<Scalars['String']['output']>;
  state?: Maybe<Scalars['String']['output']>;
  subscribed?: Maybe<Scalars['Boolean']['output']>;
  task?: Maybe<TaskSummary>;
  taskHref?: Maybe<Scalars['String']['output']>;
  title: Scalars['String']['output'];
  torrentHref?: Maybe<Scalars['String']['output']>;
  torrentName?: Maybe<Scalars['String']['output']>;
  upcomingKey?: Maybe<Scalars['String']['output']>;
  upcomingState?: Maybe<Scalars['String']['output']>;
};

export type LocalSearchPage = {
  __typename?: 'LocalSearchPage';
  issues: Array<Scalars['String']['output']>;
  items: Array<LocalSearchItem>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  total: Scalars['Int']['output'];
};

export enum LocalSearchSource {
  Downloads = 'DOWNLOADS',
  Films = 'FILMS',
  Performers = 'PERFORMERS',
  Scenes = 'SCENES',
  Tasks = 'TASKS',
  Work = 'WORK'
}

export type LogEntry = {
  __typename?: 'LogEntry';
  level: LogLevel;
  message: Scalars['String']['output'];
  sequence: Scalars['Int']['output'];
  time: Scalars['String']['output'];
};

export type LogEvent = {
  __typename?: 'LogEvent';
  entry: LogEntry;
  sequence: Scalars['Int']['output'];
};

export enum LogLevel {
  Debug = 'Debug',
  Error = 'Error',
  Info = 'Info',
  Warning = 'Warning'
}

export type ManagedTorrent = {
  __typename?: 'ManagedTorrent';
  activeSeconds?: Maybe<Scalars['Long']['output']>;
  associationConflict: Scalars['Boolean']['output'];
  availability: Scalars['Float']['output'];
  canDeleteFiles: Scalars['Boolean']['output'];
  category: Scalars['String']['output'];
  cleanupError: Scalars['Boolean']['output'];
  completedBytes: Scalars['Long']['output'];
  downloadSpeed: Scalars['Long']['output'];
  downloaded: Scalars['Long']['output'];
  eta: Scalars['Long']['output'];
  fileBlock?: Maybe<TorrentFileBlock>;
  hash: Scalars['String']['output'];
  lastSeenAt: Scalars['String']['output'];
  lastSeenCompleteAt?: Maybe<Scalars['String']['output']>;
  managementTagMissing: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  needsAttention: Scalars['Boolean']['output'];
  peers: Scalars['Long']['output'];
  peersTotal?: Maybe<Scalars['Long']['output']>;
  present: Scalars['Boolean']['output'];
  progress: Scalars['Float']['output'];
  ratio: Scalars['Float']['output'];
  removalReason: Scalars['String']['output'];
  removedAt: Scalars['String']['output'];
  savePath: Scalars['String']['output'];
  seedingSeconds: Scalars['Long']['output'];
  seeds: Scalars['Long']['output'];
  seedsTotal?: Maybe<Scalars['Long']['output']>;
  size: Scalars['Long']['output'];
  stallCounting: Scalars['Boolean']['output'];
  stallSeconds: Scalars['Long']['output'];
  state: Scalars['String']['output'];
  tags: Scalars['String']['output'];
  taskCode: Scalars['String']['output'];
  taskCompleted: Scalars['Boolean']['output'];
  taskId: Scalars['ID']['output'];
  uploadSpeed: Scalars['Long']['output'];
  uploaded: Scalars['Long']['output'];
};

export type MatchedStashBox = {
  __typename?: 'MatchedStashBox';
  endpoint: Scalars['String']['output'];
  name: Scalars['String']['output'];
  performerId: Scalars['ID']['output'];
  performerName: Scalars['String']['output'];
};

export type Mutation = {
  __typename?: 'Mutation';
  addBuiltinIndexer: BuiltinIndexerResult;
  answerIndexerChallenge: IndexerLoginReport;
  beginIndexerLogin: IndexerLoginReport;
  cancelIndexerDefinitionUpdate: IndexerDefinitionJob;
  cancelIndexerLogin: Scalars['Boolean']['output'];
  cancelTorrentSearch: TorrentSearch;
  checkIndexerDefinitionUpdate: IndexerDefinitionStatus;
  /** Delete cached image files while preserving registered proxy keys */
  clearImageCache: ImageCacheStatus;
  clearIndexerSearchCache: IndexerCacheStatus;
  /** Delete all cached StashBox metadata snapshots and entities */
  clearStashBoxDataCache: StashBoxDataCacheStatus;
  controlTorrent: Scalars['Boolean']['output'];
  /** Add a named key without replacing other keys. Requires account credentials. At most 100 keys. */
  createAPIKey: CreatedAccessApiKey;
  createFilmTask: Task;
  deleteAPIKey: Scalars['Boolean']['output'];
  /** Delete a persisted Moji task record */
  deleteTask: Task;
  /** Delete selected tasks using the configured deletion policy */
  deleteTasks: TaskBatchPayload;
  installIndexerDefinitions: IndexerDefinitionJob;
  /** Merge only supplied configuration fields and persist atomically. Objects merge; lists replace. */
  patchSettings: Settings;
  prepareTorrentDownload: PreparedTorrentDownload;
  previewTorrentSelection: TorrentSelectionPreview;
  processReleaseReviews: ReleaseReviewPayload;
  /** Advance selected tasks through transfer and Stash ingest */
  processTaskIngest: TaskBatchPayload;
  /** Queue selected performer scenes into the standard Moji download workflow */
  queuePerformerScenes: QueuePerformerScenesPayload;
  refreshDownloader: Scalars['Boolean']['output'];
  refreshJackettIndexers: IndexerInstances;
  /** Re-fetch the Stash-Box list from the configured Stash server. The updated list and load status are reflected in the returned Settings snapshot. */
  refreshStashBoxes: Settings;
  /** Force-refresh one performer StashBox cache and return the requested page */
  refreshStashPerformerScenes: StashPerformerSceneConnection;
  /**
   * Legacy synchronous performer check; prefer startSubscriptionCheck for background execution
   * @deprecated Use startSubscriptionCheck(ids: [...]) for tracked background checks.
   */
  refreshSubscribedPerformer: SubscribedPerformer;
  /** Refresh selected subscribed performers against the configured release source */
  refreshSubscribedPerformers: PerformerBatchPayload;
  /** Refresh all subscribed performers against the configured release source */
  refreshSubscriptionsNow: Array<SubscribedPerformer>;
  /** Refresh one configured source ranking directly from StashBox */
  refreshTrendingScenes: TrendingSceneConnection;
  refreshUpcomingRelease: UpcomingRelease;
  removeBuiltinIndexer: IndexerInstances;
  renameAPIKey: AccessApiKey;
  reorderIndexers: IndexerInstances;
  repairIndexerDefinitions: IndexerDefinitionJob;
  /** Resolve a blocked sourcing task with a manually selected torrent */
  resolveBlockedSourcingTask: Task;
  /** Choose main video files in playback order for a blocked download */
  resolveTaskFiles: Task;
  resolveTaskSourcingCandidate: Task;
  restartTaskSourcing: Task;
  /** Retry a blocked task or immediately check a task waiting for resources */
  retryTask: Task;
  /** Retry blocked tasks or check waiting resources with per-task results */
  retryTasks: TaskBatchPayload;
  rollbackIndexerDefinitions: IndexerDefinitionJob;
  /** Delete downloaded and delivered files and linked Stash scenes, clear execution state, and return to automatic torrent search and selection */
  selectTaskReportCandidate: Task;
  setDownloaderSpeedLimit: Scalars['Boolean']['output'];
  setIndexerEnabled: IndexerInstances;
  /** Start a background check. Omit ids to check all subscriptions. Duplicate active checks return the existing run. */
  startSubscriptionCheck: SubscriptionCheckRun;
  startTorrentSearch: TorrentSearch;
  /** Mark a Stash performer as subscribed by Moji */
  subscribePerformer: SubscribedPerformer;
  /** Subscribe selected Stash performers */
  subscribePerformers: PerformerBatchPayload;
  /** Synchronize downloads and advance file preparation and Stash ingest, matching one background processing cycle */
  syncTaskProgress: Array<Task>;
  testIndexer: IndexerCheckReport;
  /** Test the supplied credentials without saving configuration or updating runtime state. */
  testServiceConnection: ServiceConnectionTestResult;
  /** Trigger Stash metadata scans for completed Moji tasks */
  triggerStashScans: Array<Task>;
  /** Trigger a Stash metadata scan for a single completed Moji task */
  triggerTaskStashScan: Task;
  /** Remove Moji subscription mark from a Stash performer */
  unsubscribePerformer: Scalars['Boolean']['output'];
  /** Unsubscribe selected Stash performers */
  unsubscribePerformers: PerformerBatchPayload;
  updateAccessOrigins: AccessSettings;
  updateAccountCredentials: AccessSettings;
  /**
   * Update automation settings and persist them to backend config
   * @deprecated Use updateSettingsSection to save independent business sections.
   */
  updateAutomationSettings: Settings;
  updateBuiltinIndexer: BuiltinIndexerResult;
  updateDownloaderPolicy: DownloaderPolicy;
  updateDownloaderTransferPreferences: DownloaderTransferPreferences;
  updateIndexerDefinitionPolicy: IndexerDefinitionPolicy;
  updateIndexerDefinitions: IndexerDefinitionJob;
  updateIndexerNetwork: IndexerNetworkSettings;
  updateIndexerSearchCache: IndexerCacheStatus;
  /** Update ingest settings and persist them to backend config */
  updateIngestSettings: Settings;
  /** Update Jackett settings and persist them to backend config */
  updateJackettSettings: Settings;
  /** Update qBittorrent settings and persist them to backend config */
  updateQBittorrentSettings: Settings;
  updateSettingsSection: Settings;
  updateStashBoxCacheSettings: Settings;
  /** Update Stash settings and persist them to backend config */
  updateStashSettings: Settings;
  /** Update system settings and persist them to backend config */
  updateSystemSettings: Settings;
};


export type MutationAddBuiltinIndexerArgs = {
  expectedRevision: Scalars['String']['input'];
  input: BuiltinIndexerInput;
};


export type MutationAnswerIndexerChallengeArgs = {
  answer: Scalars['String']['input'];
  id: Scalars['ID']['input'];
  input: IndexerLoginInput;
};


export type MutationBeginIndexerLoginArgs = {
  input: IndexerLoginInput;
};


export type MutationCancelIndexerDefinitionUpdateArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCancelIndexerLoginArgs = {
  id: Scalars['ID']['input'];
  input: IndexerLoginInput;
};


export type MutationCancelTorrentSearchArgs = {
  id: Scalars['ID']['input'];
};


export type MutationClearIndexerSearchCacheArgs = {
  instanceId?: InputMaybe<Scalars['ID']['input']>;
};


export type MutationControlTorrentArgs = {
  action: TorrentAction;
  hash: Scalars['String']['input'];
};


export type MutationCreateApiKeyArgs = {
  name: Scalars['String']['input'];
};


export type MutationCreateFilmTaskArgs = {
  input: CreateFilmTaskInput;
};


export type MutationDeleteApiKeyArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteTaskArgs = {
  deleteStashScene?: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
};


export type MutationDeleteTasksArgs = {
  deleteStashScene?: Scalars['Boolean']['input'];
  ids: Array<Scalars['ID']['input']>;
};


export type MutationInstallIndexerDefinitionsArgs = {
  input: IndexerDefinitionChangeInput;
};


export type MutationPatchSettingsArgs = {
  input: SettingsPatchInput;
};


export type MutationPrepareTorrentDownloadArgs = {
  input: PrepareTorrentDownloadInput;
};


export type MutationPreviewTorrentSelectionArgs = {
  input: PreviewTorrentSelectionInput;
};


export type MutationProcessReleaseReviewsArgs = {
  input: ProcessReleaseReviewsInput;
};


export type MutationProcessTaskIngestArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type MutationQueuePerformerScenesArgs = {
  input: QueuePerformerScenesInput;
};


export type MutationRefreshStashPerformerScenesArgs = {
  id: Scalars['ID']['input'];
  input: StashPerformerScenesInput;
};


export type MutationRefreshSubscribedPerformerArgs = {
  stashPerformerID: Scalars['ID']['input'];
};


export type MutationRefreshSubscribedPerformersArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type MutationRefreshTrendingScenesArgs = {
  input: TrendingScenesInput;
};


export type MutationRefreshUpcomingReleaseArgs = {
  key: Scalars['ID']['input'];
};


export type MutationRemoveBuiltinIndexerArgs = {
  expectedRevision: Scalars['String']['input'];
  id: Scalars['ID']['input'];
};


export type MutationRenameApiKeyArgs = {
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
};


export type MutationReorderIndexersArgs = {
  expectedRevision: Scalars['String']['input'];
  ids: Array<Scalars['ID']['input']>;
};


export type MutationRepairIndexerDefinitionsArgs = {
  input: IndexerDefinitionChangeInput;
};


export type MutationResolveBlockedSourcingTaskArgs = {
  id: Scalars['ID']['input'];
  input: ResolveBlockedSourcingTaskInput;
};


export type MutationResolveTaskFilesArgs = {
  id: Scalars['ID']['input'];
  videoIndices: Array<Scalars['Int']['input']>;
};


export type MutationResolveTaskSourcingCandidateArgs = {
  input: ResolveTaskSourcingCandidateInput;
};


export type MutationRestartTaskSourcingArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRetryTaskArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRetryTasksArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type MutationRollbackIndexerDefinitionsArgs = {
  input: IndexerDefinitionChangeInput;
};


export type MutationSelectTaskReportCandidateArgs = {
  candidateId: Scalars['ID']['input'];
  expectedRevision: Scalars['Long']['input'];
  id: Scalars['ID']['input'];
  reportId: Scalars['ID']['input'];
};


export type MutationSetDownloaderSpeedLimitArgs = {
  kibPerSecond: Scalars['Int']['input'];
  upload: Scalars['Boolean']['input'];
};


export type MutationSetIndexerEnabledArgs = {
  enabled: Scalars['Boolean']['input'];
  expectedRevision: Scalars['String']['input'];
  id: Scalars['ID']['input'];
};


export type MutationStartSubscriptionCheckArgs = {
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};


export type MutationStartTorrentSearchArgs = {
  input: StartTorrentSearchInput;
};


export type MutationSubscribePerformerArgs = {
  stashPerformerID: Scalars['ID']['input'];
};


export type MutationSubscribePerformersArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type MutationTestIndexerArgs = {
  input: TestIndexerInput;
};


export type MutationTestServiceConnectionArgs = {
  input: TestServiceConnectionInput;
};


export type MutationTriggerTaskStashScanArgs = {
  id: Scalars['ID']['input'];
};


export type MutationUnsubscribePerformerArgs = {
  stashPerformerID: Scalars['ID']['input'];
};


export type MutationUnsubscribePerformersArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type MutationUpdateAccessOriginsArgs = {
  origins: Array<Scalars['String']['input']>;
};


export type MutationUpdateAccountCredentialsArgs = {
  input: UpdateAccountCredentialsInput;
};


export type MutationUpdateAutomationSettingsArgs = {
  input: UpdateAutomationSettingsInput;
};


export type MutationUpdateBuiltinIndexerArgs = {
  expectedRevision: Scalars['String']['input'];
  id: Scalars['ID']['input'];
  input: BuiltinIndexerPatchInput;
};


export type MutationUpdateDownloaderPolicyArgs = {
  input: DownloaderPolicyInput;
};


export type MutationUpdateDownloaderTransferPreferencesArgs = {
  input: DownloaderTransferPreferencesInput;
};


export type MutationUpdateIndexerDefinitionPolicyArgs = {
  expectedRevision: Scalars['String']['input'];
  input: IndexerDefinitionPolicyPatchInput;
};


export type MutationUpdateIndexerDefinitionsArgs = {
  input: IndexerDefinitionChangeInput;
};


export type MutationUpdateIndexerNetworkArgs = {
  expectedRevision: Scalars['String']['input'];
  input: IndexerNetworkPatchInput;
};


export type MutationUpdateIndexerSearchCacheArgs = {
  expectedRevision: Scalars['String']['input'];
  input: IndexerSearchCachePatchInput;
};


export type MutationUpdateIngestSettingsArgs = {
  input: UpdateIngestSettingsInput;
};


export type MutationUpdateJackettSettingsArgs = {
  input: UpdateJackettSettingsInput;
};


export type MutationUpdateQBittorrentSettingsArgs = {
  input: UpdateQBittorrentSettingsInput;
};


export type MutationUpdateSettingsSectionArgs = {
  input: UpdateSettingsSectionInput;
};


export type MutationUpdateStashBoxCacheSettingsArgs = {
  ttlHours: Scalars['Int']['input'];
};


export type MutationUpdateStashSettingsArgs = {
  input: UpdateStashSettingsInput;
};


export type MutationUpdateSystemSettingsArgs = {
  input: UpdateSystemSettingsInput;
};

export type PerformerActivity = {
  __typename?: 'PerformerActivity';
  evaluationStatus: ActivityEvaluationStatus;
  id: Scalars['ID']['output'];
  lastSuccessAt?: Maybe<Scalars['String']['output']>;
  lowerBound: Scalars['Boolean']['output'];
  nextCheckAt?: Maybe<Scalars['String']['output']>;
  observedAt?: Maybe<Scalars['String']['output']>;
  rank?: Maybe<Scalars['Int']['output']>;
  value?: Maybe<Scalars['Float']['output']>;
};

export type PerformerBatchPayload = {
  __typename?: 'PerformerBatchPayload';
  batchId: Scalars['ID']['output'];
  results: Array<PerformerBatchResult>;
  summary: PerformerBatchSummary;
};

export type PerformerBatchResult = {
  __typename?: 'PerformerBatchResult';
  performer?: Maybe<StashPerformer>;
  performerId: Scalars['ID']['output'];
  reasonCode: Scalars['String']['output'];
  state?: Maybe<SubscribedPerformer>;
  status: PerformerBatchStatus;
};

export enum PerformerBatchStatus {
  Failed = 'FAILED',
  Skipped = 'SKIPPED',
  Succeeded = 'SUCCEEDED'
}

export type PerformerBatchSummary = {
  __typename?: 'PerformerBatchSummary';
  failedCount: Scalars['Int']['output'];
  requestedCount: Scalars['Int']['output'];
  skippedCount: Scalars['Int']['output'];
  succeededCount: Scalars['Int']['output'];
};

export type PerformerCheckActivity = {
  __typename?: 'PerformerCheckActivity';
  performerId: Scalars['ID']['output'];
  runId: Scalars['ID']['output'];
  status: SubscriptionCheckStatus;
};

export type PerformerFilterCounts = {
  __typename?: 'PerformerFilterCounts';
  error: Scalars['Int']['output'];
  favorite: Scalars['Int']['output'];
  /** Actors with pending reviews; null when review counts could not be read. */
  review?: Maybe<Scalars['Int']['output']>;
  subscribed: Scalars['Int']['output'];
  total: Scalars['Int']['output'];
};

export type PerformerLatestRelease = {
  __typename?: 'PerformerLatestRelease';
  code: Scalars['String']['output'];
  date: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

export type PerformerLink = {
  __typename?: 'PerformerLink';
  name: Scalars['String']['output'];
  stashPerformerId?: Maybe<Scalars['ID']['output']>;
};

export enum PerformerListFilter {
  All = 'ALL',
  Error = 'ERROR',
  Favorite = 'FAVORITE',
  Review = 'REVIEW',
  Subscribed = 'SUBSCRIBED'
}

export type PerformerListOptions = {
  direction?: InputMaybe<SortDirection>;
  filter?: InputMaybe<PerformerListFilter>;
  sort?: InputMaybe<PerformerListSort>;
};

export enum PerformerListSort {
  Activity = 'ACTIVITY',
  Created = 'CREATED',
  Name = 'NAME',
  SceneCount = 'SCENE_COUNT'
}

export type PerformerScenePerson = {
  __typename?: 'PerformerScenePerson';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type PerformerSceneTag = {
  __typename?: 'PerformerSceneTag';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type PerformerSceneTask = {
  __typename?: 'PerformerSceneTask';
  id: Scalars['ID']['output'];
  progress: Scalars['Float']['output'];
  stage: TaskStage;
  stageLabel: Scalars['String']['output'];
  stageStatus: TaskStageStatus;
  stageStatusLabel: Scalars['String']['output'];
};

export type PerformerSubscriptionEvent = {
  __typename?: 'PerformerSubscriptionEvent';
  performerId: Scalars['ID']['output'];
  sequence: Scalars['Int']['output'];
  state?: Maybe<SubscribedPerformer>;
  type: PerformerSubscriptionEventType;
};

export enum PerformerSubscriptionEventType {
  Created = 'CREATED',
  Deleted = 'DELETED',
  Updated = 'UPDATED'
}

export type PerformerSubscriptionState = {
  __typename?: 'PerformerSubscriptionState';
  activity: PerformerActivity;
  exists: Scalars['Boolean']['output'];
  lastCheckedAt?: Maybe<Scalars['String']['output']>;
  nextCheckAt?: Maybe<Scalars['String']['output']>;
  /** Null when pending review counts could not be read. */
  pendingReviewCount?: Maybe<Scalars['Int']['output']>;
  performerId: Scalars['ID']['output'];
  subscribed: Scalars['Boolean']['output'];
};

export type PerformerWorkspaceSnapshot = {
  __typename?: 'PerformerWorkspaceSnapshot';
  /** Saved activity for visible page actors only; never reads StashBox */
  activities: Array<PerformerActivity>;
  filterCounts?: Maybe<PerformerFilterCounts>;
  performers: StashPerformerConnection;
  subscribedPerformers: Array<SubscribedPerformer>;
};

export type PrepareTorrentDownloadInput = {
  candidateId: Scalars['ID']['input'];
  searchId: Scalars['ID']['input'];
};

/** An explicitly acquired artifact; the URL only serves stored data and expires. */
export type PreparedTorrentDownload = {
  __typename?: 'PreparedTorrentDownload';
  downloadUrl: Scalars['String']['output'];
  expiresAt: Scalars['String']['output'];
  kind: PreparedTorrentDownloadKind;
};

export enum PreparedTorrentDownloadKind {
  Magnet = 'MAGNET',
  Torrent = 'TORRENT'
}

export type PreviewTorrentSelectionInput = {
  candidateIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  confirmationDigest?: InputMaybe<Scalars['String']['input']>;
  endpoint?: InputMaybe<Scalars['String']['input']>;
  groupID?: InputMaybe<Scalars['ID']['input']>;
  instanceIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: InputMaybe<Scalars['Int']['input']>;
  sceneId?: InputMaybe<Scalars['ID']['input']>;
  searchId: Scalars['ID']['input'];
  sortBy?: InputMaybe<TorrentSearchSort>;
  taskId?: InputMaybe<Scalars['ID']['input']>;
};

export type ProcessReleaseReviewsInput = {
  action: ReleaseReviewAction;
  keys: Array<Scalars['ID']['input']>;
};

export type QbConnectionPatchInput = {
  category?: InputMaybe<Scalars['String']['input']>;
  default_save_path?: InputMaybe<Scalars['String']['input']>;
  password?: InputMaybe<Scalars['String']['input']>;
  tags?: InputMaybe<Scalars['String']['input']>;
  url?: InputMaybe<Scalars['String']['input']>;
  username?: InputMaybe<Scalars['String']['input']>;
};

export type QBittorrentSettings = {
  __typename?: 'QBittorrentSettings';
  category: Scalars['String']['output'];
  configured: Scalars['Boolean']['output'];
  defaultSavePath: Scalars['String']['output'];
  /** Currently configured qBittorrent password. Returned in plaintext for the settings UI; never logged. */
  password: Scalars['String']['output'];
  passwordConfigured: Scalars['Boolean']['output'];
  tags: Scalars['String']['output'];
  url: Scalars['String']['output'];
  username: Scalars['String']['output'];
  usernameConfigured: Scalars['Boolean']['output'];
};

export type QBittorrentStats = {
  __typename?: 'QBittorrentStats';
  /** Count of torrents matching qBittorrent filter "active". */
  activeTorrentCount: Scalars['Int']['output'];
  /** Whether qBittorrent's alternative speed limits are enabled. */
  altSpeedLimitEnabled: Scalars['Boolean']['output'];
  /** qBittorrent connection status: connected | firewalled | disconnected. */
  connectionStatus: Scalars['String']['output'];
  /** Global download rate in bytes/sec. */
  downloadSpeed: Scalars['Int']['output'];
  /** Most recent error message from any qBittorrent-side refresh. Null = OK. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** ISO 8601 timestamp of the most recent successful refresh. Null until the first probe completes successfully. */
  okAt?: Maybe<Scalars['String']['output']>;
  /** Global upload rate in bytes/sec. */
  uploadSpeed: Scalars['Int']['output'];
};

export type Query = {
  __typename?: 'Query';
  /** Account and integration access settings. Secrets and hashes are never returned. */
  accessSettings: AccessSettings;
  /** Search scene metadata from preferred StashBox sources */
  discoverScenes: DiscoverSceneConnection;
  downloader: DownloaderOverview;
  downloaderTransferPreferences?: Maybe<DownloaderTransferPreferences>;
  health: Health;
  homeIndexerSummary: HomeIndexerSummary;
  /** Bounded task lists and mutually exclusive operational counts for Home. */
  homeOverview: HomeOverview;
  /** Bounded local check progress, schedule, and latest outcomes for Home. */
  homeSubscriptionChecks: HomeSubscriptionChecks;
  /** Persisted subscription health without an upstream performer catalogue read. */
  homeSubscriptionSummary: HomeSubscriptionSummary;
  homeTaskSnapshot: HomeTaskSnapshot;
  indexerCacheStatus: IndexerCacheStatus;
  indexerDefinitionPolicy: IndexerDefinitionPolicy;
  indexerDefinitionStatus: IndexerDefinitionStatus;
  indexerDefinitionUpdate?: Maybe<IndexerDefinitionJob>;
  indexerDefinitions: IndexerDefinitionPage;
  /** Execution records, newest first. Retains 14 days plus each configured site's latest ten effective executions. before is an exclusive record ID. */
  indexerDiagnostics: IndexerDiagnosticPage;
  indexerInstances: IndexerInstances;
  indexerLogin?: Maybe<IndexerLoginReport>;
  indexerNetworkSettings: IndexerNetworkSettings;
  indexerReview: IndexerReview;
  libraryGrowth: LibraryGrowth;
  /** Bounded, read-only search. DOWNLOADS includes only present torrents tagged moji. */
  localSearch?: Maybe<LocalSearchPage>;
  /** Retrieve recent Moji logs for troubleshooting */
  logs: Array<LogEntry>;
  performerActivity: PerformerActivity;
  /** Current membership and saved check state for at most 100 input Stash performer IDs; deduplicated in input order. Empty input returns []. Missing actors have exists=false. */
  performerSubscriptionStates: Array<PerformerSubscriptionState>;
  /** Load the actor list and subscription state from one Stash snapshot */
  performerWorkspace: PerformerWorkspaceSnapshot;
  releaseReviews: ReleaseReviewConnection;
  releaseWorkSummary: ReleaseWorkSummary;
  /** Get editable configuration for the Settings surface */
  settings: Settings;
  /** Get runtime state for the Settings surface */
  settingsStatus: SettingsStatus;
  /** Fetch Stash performer detail with Moji / StashBox context */
  stashPerformerDetail: StashPerformerDetail;
  /** Fetch basic performer information from Stash without external metadata requests */
  stashPerformerProfile: StashPerformerProfile;
  /** List deduplicated performer scenes from Stash and the preferred StashBox */
  stashPerformerScenes: StashPerformerSceneConnection;
  /** List Stash performers with current Moji subscription state */
  stashPerformers: StashPerformerConnection;
  /** List performers currently subscribed by Moji */
  subscribedPerformers: Array<SubscribedPerformer>;
  subscriptionCheck?: Maybe<SubscriptionCheckRun>;
  /** Check reservations for at most 256 visible or selected actors; no history or upstream reads. */
  subscriptionCheckActivity: SubscriptionCheckActivity;
  /** At most 100 retained runs; full actor results are loaded only on opening a run. */
  subscriptionCheckHistory: Array<HomeSubscriptionCheckRun>;
  subscriptionReview: SubscriptionReview;
  /** Get a Moji download task by id */
  task?: Maybe<Task>;
  /** A stable oldest-first review session, independent of list filters/pages. */
  taskAttentionQueue: TaskAttentionQueue;
  taskDetailSnapshot: TaskDetailSnapshot;
  taskFilm: TaskFilm;
  taskFilmCandidates: Array<TaskFilm>;
  taskFilmSources: Array<TaskFilmSource>;
  taskPage: TaskPage;
  taskReview: TaskReview;
  /** Read current Stash information for the scenes linked to a task. */
  taskStashScenes: Array<TaskStashScene>;
  /** List Moji download tasks, newest first */
  tasks: Array<Task>;
  torrentPieces: TorrentPieceMap;
  torrentSearch: TorrentSearch;
  /** Browse one configured StashBox site's upstream trending ranking */
  trendingScenes: TrendingSceneConnection;
  upcomingReleases: UpcomingReleaseConnection;
  version: Scalars['String']['output'];
};


export type QueryDiscoverScenesArgs = {
  input: DiscoverScenesInput;
};


export type QueryDownloaderArgs = {
  attentionOnly?: InputMaybe<Scalars['Boolean']['input']>;
  direction?: InputMaybe<SortDirection>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sort?: InputMaybe<TorrentSort>;
  taskId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryHomeIndexerSummaryArgs = {
  hours?: Scalars['Int']['input'];
};


export type QueryIndexerDefinitionUpdateArgs = {
  id: Scalars['ID']['input'];
};


export type QueryIndexerDefinitionsArgs = {
  input?: InputMaybe<IndexerDefinitionFilterInput>;
};


export type QueryIndexerDiagnosticsArgs = {
  input: IndexerDiagnosticFilterInput;
};


export type QueryIndexerLoginArgs = {
  input: IndexerLoginInput;
};


export type QueryIndexerReviewArgs = {
  days: Scalars['Int']['input'];
};


export type QueryLibraryGrowthArgs = {
  days: Scalars['Int']['input'];
};


export type QueryLocalSearchArgs = {
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  query: Scalars['String']['input'];
  source: LocalSearchSource;
};


export type QueryLogsArgs = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  minLevel?: InputMaybe<LogLevel>;
};


export type QueryPerformerActivityArgs = {
  id: Scalars['ID']['input'];
};


export type QueryPerformerSubscriptionStatesArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type QueryPerformerWorkspaceArgs = {
  options?: InputMaybe<PerformerListOptions>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryReleaseReviewsArgs = {
  input: ReleaseReviewQueryInput;
};


export type QueryStashPerformerDetailArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStashPerformerProfileArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStashPerformerScenesArgs = {
  id: Scalars['ID']['input'];
  input: StashPerformerScenesInput;
};


export type QueryStashPerformersArgs = {
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySubscriptionCheckArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySubscriptionCheckActivityArgs = {
  ids: Array<Scalars['ID']['input']>;
};


export type QuerySubscriptionReviewArgs = {
  days: Scalars['Int']['input'];
};


export type QueryTaskArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskDetailSnapshotArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskFilmArgs = {
  endpoint: Scalars['String']['input'];
  sceneId: Scalars['ID']['input'];
};


export type QueryTaskFilmCandidatesArgs = {
  input: TaskFilmSearchInput;
};


export type QueryTaskPageArgs = {
  input: TaskPageInput;
};


export type QueryTaskReviewArgs = {
  days: Scalars['Int']['input'];
};


export type QueryTaskStashScenesArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTorrentPiecesArgs = {
  hash: Scalars['String']['input'];
};


export type QueryTorrentSearchArgs = {
  candidateQuery?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  instanceId?: InputMaybe<Scalars['ID']['input']>;
  instanceIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: InputMaybe<Scalars['Int']['input']>;
  sortBy?: InputMaybe<TorrentSearchSort>;
};


export type QueryTrendingScenesArgs = {
  input: TrendingScenesInput;
};


export type QueryUpcomingReleasesArgs = {
  input: UpcomingReleaseQueryInput;
};

export type QueuePerformerSceneResult = {
  __typename?: 'QueuePerformerSceneResult';
  key: Scalars['ID']['output'];
  reasonCode: Scalars['String']['output'];
  resolvedCode?: Maybe<Scalars['String']['output']>;
  status: QueuePerformerSceneStatus;
  task?: Maybe<Task>;
};

export enum QueuePerformerSceneStatus {
  Failed = 'FAILED',
  Queued = 'QUEUED',
  Skipped = 'SKIPPED'
}

export type QueuePerformerScenesInput = {
  performerId: Scalars['ID']['input'];
  sceneKeys: Array<Scalars['ID']['input']>;
};

export type QueuePerformerScenesPayload = {
  __typename?: 'QueuePerformerScenesPayload';
  queuedTasks: Array<Task>;
  results: Array<QueuePerformerSceneResult>;
  summary: QueuePerformerScenesSummary;
};

export type QueuePerformerScenesSummary = {
  __typename?: 'QueuePerformerScenesSummary';
  failedCount: Scalars['Int']['output'];
  queuedCount: Scalars['Int']['output'];
  requestedCount: Scalars['Int']['output'];
  skippedCount: Scalars['Int']['output'];
};

export type ReleasePolicyPatchInput = {
  compilation_behavior?: InputMaybe<SubscriptionReleaseBehavior>;
  group_behavior?: InputMaybe<SubscriptionReleaseBehavior>;
  max_group_performer_count?: InputMaybe<Scalars['Int']['input']>;
  release_date_range?: InputMaybe<SubscriptionReleaseDateRange>;
  review_out_of_range?: InputMaybe<Scalars['Boolean']['input']>;
  solo_behavior?: InputMaybe<SubscriptionReleaseBehavior>;
  vr_behavior?: InputMaybe<SubscriptionReleaseBehavior>;
};

export type ReleaseReview = {
  __typename?: 'ReleaseReview';
  code: Scalars['String']['output'];
  date?: Maybe<Scalars['String']['output']>;
  error?: Maybe<Scalars['String']['output']>;
  failureCode?: Maybe<Scalars['String']['output']>;
  imageUrl?: Maybe<Scalars['String']['output']>;
  key: Scalars['ID']['output'];
  performerLinks: Array<PerformerLink>;
  performerNames: Array<Scalars['String']['output']>;
  performers: Array<ReleaseReviewPerformer>;
  reasonCode: Scalars['String']['output'];
  seenAt: Scalars['String']['output'];
  source: Scalars['String']['output'];
  status: ReleaseReviewStatus;
  taskId?: Maybe<Scalars['ID']['output']>;
  title: Scalars['String']['output'];
  updatedAt: Scalars['String']['output'];
  url?: Maybe<Scalars['String']['output']>;
  vr: Scalars['Boolean']['output'];
};

export enum ReleaseReviewAction {
  Download = 'DOWNLOAD',
  Reconsider = 'RECONSIDER',
  Reject = 'REJECT'
}

export type ReleaseReviewConnection = {
  __typename?: 'ReleaseReviewConnection';
  failedCount: Scalars['Int']['output'];
  historyCount: Scalars['Int']['output'];
  items: Array<ReleaseReview>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  pendingCount: Scalars['Int']['output'];
  performers: Array<ReleaseReviewPerformer>;
  totalCount: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type ReleaseReviewPayload = {
  __typename?: 'ReleaseReviewPayload';
  failedCount: Scalars['Int']['output'];
  results: Array<ReleaseReviewResult>;
  skippedCount: Scalars['Int']['output'];
  succeededCount: Scalars['Int']['output'];
};

export type ReleaseReviewPerformer = {
  __typename?: 'ReleaseReviewPerformer';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  pendingCount: Scalars['Int']['output'];
};

export type ReleaseReviewQueryInput = {
  direction?: InputMaybe<SortDirection>;
  key?: InputMaybe<Scalars['ID']['input']>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  performerIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  reason?: InputMaybe<Scalars['String']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sort?: InputMaybe<ReleaseReviewSort>;
  status?: InputMaybe<ReleaseReviewStatus>;
  view?: InputMaybe<ReleaseReviewView>;
};

export type ReleaseReviewResult = {
  __typename?: 'ReleaseReviewResult';
  key: Scalars['ID']['output'];
  outcome: Scalars['String']['output'];
  reasonCode: Scalars['String']['output'];
  release?: Maybe<ReleaseReview>;
};

export enum ReleaseReviewSort {
  Code = 'CODE',
  Date = 'DATE',
  Seen = 'SEEN'
}

export enum ReleaseReviewStatus {
  All = 'ALL',
  Approved = 'APPROVED',
  Pending = 'PENDING',
  Rejected = 'REJECTED',
  Resolved = 'RESOLVED'
}

export enum ReleaseReviewView {
  All = 'ALL',
  History = 'HISTORY',
  Pending = 'PENDING',
  Retry = 'RETRY'
}

export type ReleaseWorkSummary = {
  __typename?: 'ReleaseWorkSummary';
  pendingCount: Scalars['Int']['output'];
  upcomingCount?: Maybe<Scalars['Int']['output']>;
};

export type ResolveBlockedSourcingTaskInput = {
  confirmCodeMismatch?: InputMaybe<Scalars['Boolean']['input']>;
  expectedRevision?: InputMaybe<Scalars['Long']['input']>;
  infoHash?: InputMaybe<Scalars['String']['input']>;
  paused?: InputMaybe<Scalars['Boolean']['input']>;
  peers?: InputMaybe<Scalars['Int']['input']>;
  seeders?: InputMaybe<Scalars['Int']['input']>;
  size?: InputMaybe<Scalars['Long']['input']>;
  title?: InputMaybe<Scalars['String']['input']>;
  torrentFile?: InputMaybe<Scalars['Upload']['input']>;
  /** Provide exactly one URL or uploaded torrent file. */
  torrentUrl?: InputMaybe<Scalars['String']['input']>;
  tracker?: InputMaybe<Scalars['String']['input']>;
};

export type ResolveTaskSourcingCandidateInput = {
  candidateId: Scalars['ID']['input'];
  expectedRevision: Scalars['Long']['input'];
  paused?: InputMaybe<Scalars['Boolean']['input']>;
  searchId: Scalars['ID']['input'];
  taskId: Scalars['ID']['input'];
};

export type ResourceCondition = {
  __typename?: 'ResourceCondition';
  maximum: Scalars['String']['output'];
  minimum: Scalars['String']['output'];
  scope: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type ResourceConditionInput = {
  maximum: Scalars['String']['input'];
  minimum: Scalars['String']['input'];
  scope: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export type ResourceEvaluation = {
  __typename?: 'ResourceEvaluation';
  candidateId?: Maybe<Scalars['ID']['output']>;
  evidence: Array<ResourceEvidence>;
  evidenceOmitted: Scalars['Int']['output'];
  groupName: Scalars['String']['output'];
  preferred: Scalars['Boolean']['output'];
  reasons: Array<Scalars['String']['output']>;
  status: Scalars['String']['output'];
  tierName: Scalars['String']['output'];
  title: Scalars['String']['output'];
  unknownRules: Array<Scalars['String']['output']>;
};

export type ResourceEvidence = {
  __typename?: 'ResourceEvidence';
  attribute: Scalars['String']['output'];
  source: Scalars['String']['output'];
  text: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type ResourceRule = {
  __typename?: 'ResourceRule';
  conditions: Array<ResourceCondition>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type ResourceRuleGroup = {
  __typename?: 'ResourceRuleGroup';
  exclude: Array<Scalars['ID']['output']>;
  fallback: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  require: Array<Scalars['ID']['output']>;
  tiers: Array<ResourceRuleTier>;
};

export type ResourceRuleGroupInput = {
  exclude: Array<Scalars['ID']['input']>;
  fallback: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
  require: Array<Scalars['ID']['input']>;
  tiers: Array<ResourceRuleTierInput>;
};

export type ResourceRuleInput = {
  conditions: Array<ResourceConditionInput>;
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
};

export type ResourceRuleTier = {
  __typename?: 'ResourceRuleTier';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  rules: Array<Scalars['ID']['output']>;
};

export type ResourceRuleTierInput = {
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
  rules: Array<Scalars['ID']['input']>;
};

export type ResourceRulesPatchInput = {
  active_group?: InputMaybe<Scalars['String']['input']>;
  groups?: InputMaybe<Array<ResourceRuleGroupInput>>;
  rules?: InputMaybe<Array<ResourceRuleInput>>;
  version?: InputMaybe<Scalars['Int']['input']>;
};

export type ResourceSelectionCandidate = {
  __typename?: 'ResourceSelectionCandidate';
  candidateId?: Maybe<Scalars['ID']['output']>;
  excludedRules: Array<Scalars['String']['output']>;
  reasons: Array<Scalars['String']['output']>;
  recommended?: Maybe<Scalars['Boolean']['output']>;
  seeders?: Maybe<Scalars['Int']['output']>;
  selected: Scalars['Boolean']['output'];
  size?: Maybe<Scalars['Long']['output']>;
  status: Scalars['String']['output'];
  tierName: Scalars['String']['output'];
  title: Scalars['String']['output'];
  unavailableReason?: Maybe<Scalars['String']['output']>;
};

export type ResourceSelectionReport = {
  __typename?: 'ResourceSelectionReport';
  canSelect?: Maybe<Scalars['Boolean']['output']>;
  end: Scalars['String']['output'];
  evaluations: Array<ResourceSelectionCandidate>;
  groupName?: Maybe<Scalars['String']['output']>;
  partial: Scalars['Boolean']['output'];
  reportId?: Maybe<Scalars['ID']['output']>;
};

export enum SceneCastFilter {
  All = 'ALL',
  Group = 'GROUP',
  Solo = 'SOLO'
}

export enum SceneSource {
  Stash = 'STASH',
  Stashbox = 'STASHBOX'
}

export enum SceneSourceFilter {
  All = 'ALL',
  Stash = 'STASH',
  Stashbox = 'STASHBOX'
}

export enum ServiceConnectionTestCode {
  Failed = 'FAILED',
  InvalidUrl = 'INVALID_URL',
  Ok = 'OK',
  Timeout = 'TIMEOUT'
}

export type ServiceConnectionTestResult = {
  __typename?: 'ServiceConnectionTestResult';
  code: ServiceConnectionTestCode;
};

export type ServiceStatus = {
  __typename?: 'ServiceStatus';
  /** True iff the minimum connection fields are present, so the backend can attempt to talk to the upstream service. */
  configured: Scalars['Boolean']['output'];
  /** True iff the upstream service is configured AND a recent probe succeeded. A probe result older than ~4 minutes, or a failed probe, returns false. The proximate cause of a non-ready state lives on the corresponding *Stats.lastError. */
  ready: Scalars['Boolean']['output'];
};

export type ServiceStatusEvent = {
  __typename?: 'ServiceStatusEvent';
  observedAt: Scalars['String']['output'];
  sequence: Scalars['Int']['output'];
  services: Array<ExternalService>;
};

export type Settings = {
  __typename?: 'Settings';
  automation: AutomationSettings;
  ingest: IngestSettings;
  jackett: JackettSettings;
  qbittorrent: QBittorrentSettings;
  stash: StashSettings;
  system: SystemSettings;
};

export enum SettingsConnectionService {
  Jackett = 'JACKETT',
  Qbittorrent = 'QBITTORRENT',
  Stash = 'STASH'
}

export type SettingsPatchInput = {
  downloader?: InputMaybe<DownloaderConnectionPatchInput>;
  indexers?: InputMaybe<IndexersPatchInput>;
  stash?: InputMaybe<StashPatchInput>;
  system?: InputMaybe<SystemPatchInput>;
  tasks?: InputMaybe<TasksPatchInput>;
};

export enum SettingsSection {
  All = 'ALL',
  Indexers = 'INDEXERS',
  Metadata = 'METADATA',
  Resources = 'RESOURCES',
  Tasks = 'TASKS',
  TaskDeletion = 'TASK_DELETION'
}

export type SettingsStatus = {
  __typename?: 'SettingsStatus';
  automation: AutomationStatus;
  imageCache: ImageCacheStatus;
  ingest: IngestStatus;
  jackett: ServiceStatus;
  /** Runtime stats for the Jackett indexer aggregator. Refreshed by the stats collector. */
  jackettStats: JackettStats;
  qbittorrent: ServiceStatus;
  /** Runtime stats for the qBittorrent download client. Refreshed by the stats collector. */
  qbittorrentStats: QBittorrentStats;
  stash: ServiceStatus;
  stashBox: StashBoxStatus;
  stashBoxDataCache: StashBoxDataCacheStatus;
  stashLibraries: Array<StashLibrary>;
  stashLibrariesLoadError?: Maybe<Scalars['String']['output']>;
  /** Runtime stats for the Stash server. Refreshed by the stats collector. */
  stashStats: StashStats;
};

export enum SortDirection {
  Asc = 'ASC',
  Desc = 'DESC'
}

export type StartTorrentSearchInput = {
  categories?: InputMaybe<Array<Scalars['Int']['input']>>;
  instanceIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  keywords: Scalars['String']['input'];
  limit?: InputMaybe<Scalars['Int']['input']>;
  mode?: InputMaybe<Scalars['String']['input']>;
  parameters?: InputMaybe<Array<TorrentSearchParameterInput>>;
  refresh?: InputMaybe<Scalars['Boolean']['input']>;
  taskId?: InputMaybe<Scalars['ID']['input']>;
};

export type StashBoxDataCacheSettings = {
  __typename?: 'StashBoxDataCacheSettings';
  ttlHours: Scalars['Int']['output'];
};

export type StashBoxDataCacheSettingsInput = {
  ttlHours: Scalars['Int']['input'];
};

export type StashBoxDataCacheStatus = {
  __typename?: 'StashBoxDataCacheStatus';
  databasePath: Scalars['String']['output'];
  lastCleanupAt?: Maybe<Scalars['String']['output']>;
  lastError?: Maybe<Scalars['String']['output']>;
  performerCount: Scalars['Int']['output'];
  sceneCount: Scalars['Int']['output'];
  snapshotCount: Scalars['Int']['output'];
  usedBytes: Scalars['Long']['output'];
};

export type StashBoxEndpoint = {
  __typename?: 'StashBoxEndpoint';
  apiKeyConfigured: Scalars['Boolean']['output'];
  endpoint: Scalars['String']['output'];
  maxRequestsPerMinute: Scalars['Int']['output'];
  name: Scalars['String']['output'];
};

export type StashBoxStatus = {
  __typename?: 'StashBoxStatus';
  /** Stash Box instances currently configured inside the Stash server. */
  stashBoxes: Array<StashBoxEndpoint>;
  /** Reason for the most recent Stash Box load failure. Null when stashBoxesLoaded is true. */
  stashBoxesLoadError?: Maybe<Scalars['String']['output']>;
  /** Whether the last attempt to load Stash Box endpoints from Stash succeeded. */
  stashBoxesLoaded: Scalars['Boolean']['output'];
};

export type StashCachePatchInput = {
  ttl_hours?: InputMaybe<Scalars['Int']['input']>;
};

export type StashConnectionPatchInput = {
  api_key?: InputMaybe<Scalars['String']['input']>;
  url?: InputMaybe<Scalars['String']['input']>;
};

export type StashLibrary = {
  __typename?: 'StashLibrary';
  path: Scalars['String']['output'];
};

export type StashPatchInput = {
  connection?: InputMaybe<StashConnectionPatchInput>;
  data_cache?: InputMaybe<StashCachePatchInput>;
  ingest?: InputMaybe<DeliveryPatchInput>;
  metadata_priority?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type StashPerformer = {
  __typename?: 'StashPerformer';
  aliasList: Array<Scalars['String']['output']>;
  favorite: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  imagePath?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  sceneCount: Scalars['Int']['output'];
  subscribed: Scalars['Boolean']['output'];
};

export type StashPerformerConnection = {
  __typename?: 'StashPerformerConnection';
  hasNextPage: Scalars['Boolean']['output'];
  hasPrevPage: Scalars['Boolean']['output'];
  items: Array<StashPerformer>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type StashPerformerDetail = {
  __typename?: 'StashPerformerDetail';
  /** Unfinished tasks associated with loaded performer scenes, counted once per task */
  activeTaskCount: Scalars['Int']['output'];
  birthdate?: Maybe<Scalars['String']['output']>;
  country?: Maybe<Scalars['String']['output']>;
  dedupedSceneCount: Scalars['Int']['output'];
  disambiguation?: Maybe<Scalars['String']['output']>;
  ethnicity?: Maybe<Scalars['String']['output']>;
  eyeColor?: Maybe<Scalars['String']['output']>;
  heightCm?: Maybe<Scalars['Int']['output']>;
  /** Newest already released work in the loaded preferred source snapshot */
  latestRelease?: Maybe<PerformerLatestRelease>;
  matchedStashBox?: Maybe<MatchedStashBox>;
  performer: StashPerformer;
  rating100?: Maybe<Scalars['Int']['output']>;
  /** Whether the source catalog used for the task count is fully loaded */
  sceneStatsComplete: Scalars['Boolean']['output'];
  /** Whether the displayed source snapshot is awaiting background refresh */
  sceneStatsStale: Scalars['Boolean']['output'];
  stashBoxSceneCount: Scalars['Int']['output'];
  stashSceneCount: Scalars['Int']['output'];
  totalSceneCount: Scalars['Int']['output'];
  urls: Array<Scalars['String']['output']>;
};

export type StashPerformerProfile = {
  __typename?: 'StashPerformerProfile';
  birthdate?: Maybe<Scalars['String']['output']>;
  country?: Maybe<Scalars['String']['output']>;
  disambiguation?: Maybe<Scalars['String']['output']>;
  ethnicity?: Maybe<Scalars['String']['output']>;
  eyeColor?: Maybe<Scalars['String']['output']>;
  heightCm?: Maybe<Scalars['Int']['output']>;
  performer: StashPerformer;
  rating100?: Maybe<Scalars['Int']['output']>;
  urls: Array<Scalars['String']['output']>;
};

export type StashPerformerScene = {
  __typename?: 'StashPerformerScene';
  code?: Maybe<Scalars['String']['output']>;
  date?: Maybe<Scalars['String']['output']>;
  hasStashBoxSource: Scalars['Boolean']['output'];
  hasStashSource: Scalars['Boolean']['output'];
  imageUrl?: Maybe<Scalars['String']['output']>;
  inLibrary: Scalars['Boolean']['output'];
  key: Scalars['ID']['output'];
  matchedStashSceneId?: Maybe<Scalars['ID']['output']>;
  mojiTask?: Maybe<PerformerSceneTask>;
  performerCount: Scalars['Int']['output'];
  performers: Array<PerformerScenePerson>;
  primarySource: SceneSource;
  reviewStatus?: Maybe<ReleaseReviewStatus>;
  sourceLabels: Array<Scalars['String']['output']>;
  sourceSceneId: Scalars['ID']['output'];
  stashBoxEndpoint?: Maybe<Scalars['String']['output']>;
  stashBoxSceneId?: Maybe<Scalars['ID']['output']>;
  stashIds: Array<StashSceneId>;
  stashSceneUrl?: Maybe<Scalars['String']['output']>;
  studioName?: Maybe<Scalars['String']['output']>;
  tagCount: Scalars['Int']['output'];
  tags: Array<PerformerSceneTag>;
  title?: Maybe<Scalars['String']['output']>;
  upcomingState?: Maybe<Scalars['String']['output']>;
  url?: Maybe<Scalars['String']['output']>;
};

export type StashPerformerSceneConnection = {
  __typename?: 'StashPerformerSceneConnection';
  cacheComplete: Scalars['Boolean']['output'];
  cacheStale: Scalars['Boolean']['output'];
  cacheUpdatedAt?: Maybe<Scalars['String']['output']>;
  dedupedCount: Scalars['Int']['output'];
  hasNextPage: Scalars['Boolean']['output'];
  hasPrevPage: Scalars['Boolean']['output'];
  items: Array<StashPerformerScene>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  stashBoxCount: Scalars['Int']['output'];
  stashBoxLoadedCount: Scalars['Int']['output'];
  stashBoxRemoteCount: Scalars['Int']['output'];
  stashSceneCount: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
  totalCountExact: Scalars['Boolean']['output'];
  totalPages?: Maybe<Scalars['Int']['output']>;
};

export type StashPerformerScenesInput = {
  cast?: InputMaybe<SceneCastFilter>;
  inLibrary?: InputMaybe<LibraryFilter>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  source?: InputMaybe<SceneSourceFilter>;
};

export type StashSceneId = {
  __typename?: 'StashSceneID';
  endpoint: Scalars['String']['output'];
  stashId: Scalars['String']['output'];
};

export type StashSettings = {
  __typename?: 'StashSettings';
  /** Currently configured Stash API key. Returned in plaintext for the settings UI; never logged. */
  apiKey: Scalars['String']['output'];
  apiKeyConfigured: Scalars['Boolean']['output'];
  configured: Scalars['Boolean']['output'];
  url: Scalars['String']['output'];
};

/** Per-service runtime stats. okAt is the timestamp of the most recent successful refresh; lastError is the message from the most recent failed refresh (if any). When lastError is non-null, other numeric fields still reflect the last known-good snapshot. */
export type StashStats = {
  __typename?: 'StashStats';
  /** Most recent error message from any Stash-side refresh. Null = OK. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** ISO 8601 timestamp of the most recent successful refresh. Null until the first probe completes successfully. */
  okAt?: Maybe<Scalars['String']['output']>;
  /** Number of Moji-owned tasks currently in RUNNING or READY stash-scan state. */
  pendingMojiScanCount: Scalars['Int']['output'];
  /** Total scenes in the Stash library. Null if not yet fetched or query failed. */
  sceneCount?: Maybe<Scalars['Int']['output']>;
  /** Stash server version string, e.g. 0.27.2. Null if not yet fetched. */
  version?: Maybe<Scalars['String']['output']>;
};

export type SubscribedPerformer = {
  __typename?: 'SubscribedPerformer';
  activity: PerformerActivity;
  lastCheckedAt?: Maybe<Scalars['String']['output']>;
  lastError?: Maybe<Scalars['String']['output']>;
  pendingReleaseCount: Scalars['Int']['output'];
  performer: StashPerformer;
  processedReleaseCount: Scalars['Int']['output'];
  recentReleases: Array<SubscriptionRelease>;
  reviewReleaseCount: Scalars['Int']['output'];
};

export type Subscription = {
  __typename?: 'Subscription';
  /** Latest database metrics pushed by the live owner. Available only while developer mode is enabled. */
  databasePerformance: DatabasePerformanceSnapshot;
  indexerCheckActivity: Array<IndexerCheckActivity>;
  indexerDefinitionEvents: IndexerDefinitionStatus;
  indexerEvents: IndexerEvent;
  /** Stream new in-memory Moji log entries */
  logEvents: LogEvent;
  performerSubscriptionEvents: PerformerSubscriptionEvent;
  serviceStatusEvents: ServiceStatusEvent;
  taskEvents: TaskEvent;
  torrentSearchEvents: TorrentSearchEvent;
};


export type SubscriptionIndexerCheckActivityArgs = {
  clientId: Scalars['ID']['input'];
};


export type SubscriptionTorrentSearchEventsArgs = {
  id: Scalars['ID']['input'];
};

export type SubscriptionCheckActivity = {
  __typename?: 'SubscriptionCheckActivity';
  activeCount: Scalars['Int']['output'];
  allRunId?: Maybe<Scalars['ID']['output']>;
  performers: Array<PerformerCheckActivity>;
};

export type SubscriptionCheckDetails = {
  __typename?: 'SubscriptionCheckDetails';
  catalogErrorCode: Scalars['String']['output'];
  catalogMode: Scalars['String']['output'];
  catalogPages: Scalars['Int']['output'];
  catalogPagesWithResults: Scalars['Int']['output'];
  catalogReleases: Scalars['Int']['output'];
  catalogScenes: Scalars['Int']['output'];
  catalogSource: Scalars['String']['output'];
  catalogStatus: Scalars['String']['output'];
  catalogStopReason: Scalars['String']['output'];
  creationFailedCount: Scalars['Int']['output'];
  inLibraryCount: Scalars['Int']['output'];
  knownCount: Scalars['Int']['output'];
  newCount: Scalars['Int']['output'];
  omittedResults: Scalars['Int']['output'];
  phase: Scalars['String']['output'];
  queuedCount: Scalars['Int']['output'];
  results: Array<SubscriptionCheckReleaseResult>;
  retryAttempted: Scalars['Int']['output'];
  retryDeferred: Scalars['Int']['output'];
  retryFailed: Scalars['Int']['output'];
  retrySucceeded: Scalars['Int']['output'];
  retryTotal: Scalars['Int']['output'];
  reviewCount: Scalars['Int']['output'];
  skippedCount: Scalars['Int']['output'];
  upcomingCount: Scalars['Int']['output'];
};

export type SubscriptionCheckItem = {
  __typename?: 'SubscriptionCheckItem';
  details?: Maybe<SubscriptionCheckDetails>;
  error?: Maybe<Scalars['String']['output']>;
  finishedAt?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  performerId: Scalars['ID']['output'];
  startedAt?: Maybe<Scalars['String']['output']>;
  status: SubscriptionCheckStatus;
};

export type SubscriptionCheckReleaseResult = {
  __typename?: 'SubscriptionCheckReleaseResult';
  code: Scalars['String']['output'];
  error: Scalars['String']['output'];
  errorCode: Scalars['String']['output'];
  key: Scalars['ID']['output'];
  nextRetryAt?: Maybe<Scalars['String']['output']>;
  outcome: Scalars['String']['output'];
  phase: Scalars['String']['output'];
  reasonCode: Scalars['String']['output'];
  taskId?: Maybe<Scalars['ID']['output']>;
  title: Scalars['String']['output'];
};

export type SubscriptionCheckRun = {
  __typename?: 'SubscriptionCheckRun';
  completedCount: Scalars['Int']['output'];
  error?: Maybe<Scalars['String']['output']>;
  failedCount: Scalars['Int']['output'];
  finishedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  items: Array<SubscriptionCheckItem>;
  scope: SubscriptionCheckScope;
  skippedCount: Scalars['Int']['output'];
  startedAt: Scalars['String']['output'];
  status: SubscriptionCheckStatus;
  succeededCount: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
  trigger: SubscriptionCheckTrigger;
};

export enum SubscriptionCheckScope {
  All = 'ALL',
  Selected = 'SELECTED',
  Single = 'SINGLE'
}

export enum SubscriptionCheckStatus {
  Failed = 'FAILED',
  Interrupted = 'INTERRUPTED',
  Partial = 'PARTIAL',
  Pending = 'PENDING',
  Running = 'RUNNING',
  Skipped = 'SKIPPED',
  Succeeded = 'SUCCEEDED'
}

export enum SubscriptionCheckTrigger {
  Manual = 'MANUAL',
  Scheduled = 'SCHEDULED'
}

export type SubscriptionRelease = {
  __typename?: 'SubscriptionRelease';
  code?: Maybe<Scalars['String']['output']>;
  date?: Maybe<Scalars['String']['output']>;
  key: Scalars['ID']['output'];
  performerCount: Scalars['Int']['output'];
  performerNames: Array<Scalars['String']['output']>;
  seenAt: Scalars['String']['output'];
  source: Scalars['String']['output'];
  taskID?: Maybe<Scalars['ID']['output']>;
  title: Scalars['String']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

export enum SubscriptionReleaseBehavior {
  Block = 'BLOCK',
  Download = 'DOWNLOAD',
  Review = 'REVIEW'
}

export enum SubscriptionReleaseDateRange {
  All = 'ALL',
  FiveYears = 'FIVE_YEARS',
  OneYear = 'ONE_YEAR',
  ThreeYears = 'THREE_YEARS',
  TwoYears = 'TWO_YEARS'
}

export type SubscriptionReleasePolicy = {
  __typename?: 'SubscriptionReleasePolicy';
  compilationBehavior: SubscriptionReleaseBehavior;
  groupBehavior: SubscriptionReleaseBehavior;
  maxGroupPerformerCount: Scalars['Int']['output'];
  releaseDateRange: SubscriptionReleaseDateRange;
  reviewOutOfRange: Scalars['Boolean']['output'];
  soloBehavior: SubscriptionReleaseBehavior;
  vrBehavior: SubscriptionReleaseBehavior;
};

export type SubscriptionReleasePolicyInput = {
  compilationBehavior: SubscriptionReleaseBehavior;
  groupBehavior: SubscriptionReleaseBehavior;
  maxGroupPerformerCount: Scalars['Int']['input'];
  releaseDateRange: SubscriptionReleaseDateRange;
  reviewOutOfRange: Scalars['Boolean']['input'];
  soloBehavior: SubscriptionReleaseBehavior;
  /** Omit to preserve the current VR policy. VR is identified only by VR in the release code. */
  vrBehavior?: InputMaybe<SubscriptionReleaseBehavior>;
};

export type SubscriptionReview = {
  __typename?: 'SubscriptionReview';
  autoQueued: Scalars['Int']['output'];
  checkCoverageStartedAt?: Maybe<Scalars['String']['output']>;
  checkFailed: Scalars['Int']['output'];
  checkRuns: Scalars['Int']['output'];
  checkSkipped: Scalars['Int']['output'];
  checkSucceeded: Scalars['Int']['output'];
  discovered: Scalars['Int']['output'];
  policySkipped: Scalars['Int']['output'];
  rangeEndedAt: Scalars['String']['output'];
  rangeStartedAt: Scalars['String']['output'];
  reviewApproved: Scalars['Int']['output'];
  reviewRejected: Scalars['Int']['output'];
  sentToReview: Scalars['Int']['output'];
  undecided: Scalars['Int']['output'];
};

export type SystemPatchInput = {
  developer_mode?: InputMaybe<Scalars['Boolean']['input']>;
  image_cache?: InputMaybe<ImageCachePatchInput>;
  language?: InputMaybe<Scalars['String']['input']>;
  timezone?: InputMaybe<Scalars['String']['input']>;
};

export type SystemSettings = {
  __typename?: 'SystemSettings';
  developerMode: Scalars['Boolean']['output'];
  effectiveTimezone: Scalars['String']['output'];
  imageCache: ImageCacheSettings;
  language: Scalars['String']['output'];
  stashBoxDataCache: StashBoxDataCacheSettings;
  systemTimezone: Scalars['String']['output'];
  taskDeletePolicy: TaskDeletePolicy;
  timezone: Scalars['String']['output'];
};

export type Task = {
  __typename?: 'Task';
  candidate: DownloadCandidate;
  category?: Maybe<Scalars['String']['output']>;
  code: Scalars['String']['output'];
  contentPath?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  deadReasons: Array<Scalars['String']['output']>;
  deadScore: Scalars['Int']['output'];
  downloadCompletedAt?: Maybe<Scalars['String']['output']>;
  files: Array<TaskFile>;
  film: TaskFilm;
  id: Scalars['ID']['output'];
  /** Time when all ingest steps passed verification; null when not recorded. */
  ingestCompletedAt?: Maybe<Scalars['String']['output']>;
  /** Last observed execution change, excluding unchanged polling; null for untracked history. */
  lastProgressAt?: Maybe<Scalars['String']['output']>;
  mojiSourcePath?: Maybe<Scalars['String']['output']>;
  mojiTransferPath?: Maybe<Scalars['String']['output']>;
  performerLinks: Array<PerformerLink>;
  progress: Scalars['Float']['output'];
  qbittorrentState?: Maybe<Scalars['String']['output']>;
  revision: Scalars['Long']['output'];
  savePath?: Maybe<Scalars['String']['output']>;
  selectionReport?: Maybe<ResourceSelectionReport>;
  source: TaskSource;
  /** Time when a selected torrent was successfully submitted to the downloader; null when not recorded. */
  sourcingCompletedAt?: Maybe<Scalars['String']['output']>;
  /** Last automatic resource search; persists across restarts. */
  sourcingLastCheckedAt?: Maybe<Scalars['String']['output']>;
  sourcingMode: Scalars['String']['output'];
  /** Next scheduled resource search; null when no search is scheduled. */
  sourcingNextCheckAt?: Maybe<Scalars['String']['output']>;
  stage: TaskStage;
  stageErrorCode?: Maybe<Scalars['String']['output']>;
  stageErrorMessage?: Maybe<Scalars['String']['output']>;
  stageLabel: Scalars['String']['output'];
  stageStatus: TaskStageStatus;
  stageStatusLabel: Scalars['String']['output'];
  stallCounting: Scalars['Boolean']['output'];
  stallSeconds: Scalars['Long']['output'];
  stashGenerateJobId?: Maybe<Scalars['ID']['output']>;
  stashIdentifyJobId?: Maybe<Scalars['ID']['output']>;
  /** Current Stash ingest step: SCAN, GENERATE, IDENTIFY, or VERIFY */
  stashIngestPhase?: Maybe<Scalars['String']['output']>;
  stashScanError?: Maybe<Scalars['String']['output']>;
  stashScanHint?: Maybe<Scalars['String']['output']>;
  stashScanJobId?: Maybe<Scalars['ID']['output']>;
  stashScanPath?: Maybe<Scalars['String']['output']>;
  stashScanStartedAt?: Maybe<Scalars['String']['output']>;
  stashSceneIds: Array<Scalars['ID']['output']>;
  stashSceneUrl?: Maybe<Scalars['String']['output']>;
  tags?: Maybe<Scalars['String']['output']>;
  torrentHash?: Maybe<Scalars['String']['output']>;
  torrentName?: Maybe<Scalars['String']['output']>;
  torrentUrl: Scalars['String']['output'];
  transferAction?: Maybe<Scalars['String']['output']>;
  transferError?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['String']['output'];
  version: Scalars['String']['output'];
};

export type TaskAttentionQueue = {
  __typename?: 'TaskAttentionQueue';
  items: Array<TaskSummary>;
  sequence: Scalars['Int']['output'];
  streamId: Scalars['String']['output'];
};

export type TaskBatchPayload = {
  __typename?: 'TaskBatchPayload';
  batchId: Scalars['ID']['output'];
  results: Array<TaskBatchResult>;
  summary: TaskBatchSummary;
};

export type TaskBatchResult = {
  __typename?: 'TaskBatchResult';
  reasonCode: Scalars['String']['output'];
  status: TaskBatchStatus;
  task?: Maybe<Task>;
  taskId: Scalars['ID']['output'];
};

export enum TaskBatchStatus {
  Failed = 'FAILED',
  Skipped = 'SKIPPED',
  Succeeded = 'SUCCEEDED'
}

export type TaskBatchSummary = {
  __typename?: 'TaskBatchSummary';
  failedCount: Scalars['Int']['output'];
  requestedCount: Scalars['Int']['output'];
  skippedCount: Scalars['Int']['output'];
  succeededCount: Scalars['Int']['output'];
};

export type TaskBlockedReason = {
  __typename?: 'TaskBlockedReason';
  code: Scalars['String']['output'];
  count: Scalars['Int']['output'];
  stage: Scalars['String']['output'];
};

export enum TaskDeletePolicy {
  KeepOnly = 'KEEP_ONLY',
  RemoveTorrent = 'REMOVE_TORRENT',
  RemoveTorrentAndFiles = 'REMOVE_TORRENT_AND_FILES'
}

export type TaskDetailSnapshot = {
  __typename?: 'TaskDetailSnapshot';
  sequence: Scalars['Int']['output'];
  streamId: Scalars['String']['output'];
  task?: Maybe<Task>;
};

export type TaskDurationReview = {
  __typename?: 'TaskDurationReview';
  delivering?: Maybe<DurationStat>;
  downloading?: Maybe<DurationStat>;
  sourcing?: Maybe<DurationStat>;
  total?: Maybe<DurationStat>;
};

export type TaskEvent = {
  __typename?: 'TaskEvent';
  dashboardStats?: Maybe<DashboardStats>;
  listChanged: Scalars['Boolean']['output'];
  sequence: Scalars['Int']['output'];
  streamId: Scalars['String']['output'];
  summary?: Maybe<TaskSummary>;
  task?: Maybe<Task>;
  taskId: Scalars['ID']['output'];
  type: TaskEventType;
};

export enum TaskEventType {
  Created = 'CREATED',
  Deleted = 'DELETED',
  Ready = 'READY',
  Updated = 'UPDATED'
}

/** A classified qBittorrent file; order applies to selected main video parts */
export type TaskFile = {
  __typename?: 'TaskFile';
  index: Scalars['Int']['output'];
  kind: Scalars['String']['output'];
  part: Scalars['Int']['output'];
  path: Scalars['String']['output'];
  reason: Scalars['String']['output'];
  selected: Scalars['Boolean']['output'];
  size: Scalars['Long']['output'];
};

export type TaskFilm = {
  __typename?: 'TaskFilm';
  code: Scalars['String']['output'];
  confirmationDigest: Scalars['String']['output'];
  date: Scalars['String']['output'];
  durationSeconds?: Maybe<Scalars['Int']['output']>;
  endpoint: Scalars['String']['output'];
  imageUrl: Scalars['String']['output'];
  performers: Array<Scalars['String']['output']>;
  sceneId: Scalars['ID']['output'];
  studio: Scalars['String']['output'];
  title: Scalars['String']['output'];
  url: Scalars['String']['output'];
};

export type TaskFilmSearchInput = {
  candidateId?: InputMaybe<Scalars['ID']['input']>;
  endpoint?: InputMaybe<Scalars['String']['input']>;
  keywords?: InputMaybe<Scalars['String']['input']>;
  resourceUrl?: InputMaybe<Scalars['String']['input']>;
  searchId?: InputMaybe<Scalars['ID']['input']>;
};

export type TaskFilmSource = {
  __typename?: 'TaskFilmSource';
  endpoint: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type TaskFilterCounts = {
  __typename?: 'TaskFilterCounts';
  active: Scalars['Int']['output'];
  attention: Scalars['Int']['output'];
  completed: Scalars['Int']['output'];
  total: Scalars['Int']['output'];
  waiting: Scalars['Int']['output'];
};

export enum TaskListSort {
  Created = 'CREATED',
  DeadScore = 'DEAD_SCORE',
  Progress = 'PROGRESS',
  ReleaseDate = 'RELEASE_DATE',
  StalledDuration = 'STALLED_DURATION',
  Title = 'TITLE'
}

export enum TaskListStatus {
  Active = 'ACTIVE',
  All = 'ALL',
  Attention = 'ATTENTION',
  Completed = 'COMPLETED',
  Waiting = 'WAITING'
}

export type TaskPage = {
  __typename?: 'TaskPage';
  /** Counts within the search/time scope, before the status filter and pagination. */
  filterCounts?: Maybe<TaskFilterCounts>;
  items: Array<TaskSummary>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  sequence: Scalars['Int']['output'];
  stats: DashboardStats;
  streamId: Scalars['String']['output'];
  totalCount: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type TaskPageInput = {
  completedWithin24Hours?: InputMaybe<Scalars['Boolean']['input']>;
  direction?: InputMaybe<SortDirection>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sort?: InputMaybe<TaskListSort>;
  status?: InputMaybe<TaskListStatus>;
};

export enum TaskProcessingFrequency {
  High = 'HIGH',
  Low = 'LOW',
  Medium = 'MEDIUM'
}

export type TaskReview = {
  __typename?: 'TaskReview';
  blockedReasons: Array<TaskBlockedReason>;
  days: Array<TaskReviewDay>;
  deliveredBytes: Scalars['Float']['output'];
  deliveredCount: Scalars['Int']['output'];
  durations: TaskDurationReview;
  rangeEndedAt: Scalars['String']['output'];
  rangeStartedAt: Scalars['String']['output'];
  subscriptionAutomatic: Scalars['Int']['output'];
  subscriptionCompleted: Scalars['Int']['output'];
  timezone: Scalars['String']['output'];
  waiting: TaskWaitingReview;
};

export type TaskReviewDay = {
  __typename?: 'TaskReviewDay';
  bytes: Scalars['Float']['output'];
  date: Scalars['String']['output'];
  manual: Scalars['Int']['output'];
  search: Scalars['Int']['output'];
  subscription: Scalars['Int']['output'];
};

export type TaskSettingsInput = {
  sourcingRetryIntervalHours: Scalars['Int']['input'];
  subscriptionReleasePolicy: SubscriptionReleasePolicyInput;
  taskProcessingFrequency: TaskProcessingFrequency;
};

export enum TaskSource {
  Manual = 'MANUAL',
  Search = 'SEARCH',
  Subscription = 'SUBSCRIPTION'
}

export enum TaskStage {
  Completed = 'COMPLETED',
  Downloading = 'DOWNLOADING',
  PendingIngest = 'PENDING_INGEST',
  Scanning = 'SCANNING',
  Sourcing = 'SOURCING',
  Transferring = 'TRANSFERRING'
}

export enum TaskStageStatus {
  Blocked = 'BLOCKED',
  Done = 'DONE',
  Pending = 'PENDING',
  Running = 'RUNNING'
}

/** A Stash scene linked to a task's ingest result. */
export type TaskStashScene = {
  __typename?: 'TaskStashScene';
  code: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  imageUrl?: Maybe<Scalars['String']['output']>;
  performers: Array<Scalars['String']['output']>;
  studio: Scalars['String']['output'];
  title: Scalars['String']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

/** Small list/event projection. File plans, candidates and paths belong to task details. */
export type TaskSummary = {
  __typename?: 'TaskSummary';
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  deadReasons: Array<Scalars['String']['output']>;
  deadScore: Scalars['Int']['output'];
  downloadCompletedAt?: Maybe<Scalars['String']['output']>;
  filmTitle?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  ingestCompletedAt?: Maybe<Scalars['String']['output']>;
  lastProgressAt?: Maybe<Scalars['String']['output']>;
  performerLinks: Array<PerformerLink>;
  performerNames: Array<Scalars['String']['output']>;
  progress: Scalars['Float']['output'];
  qbittorrentState?: Maybe<Scalars['String']['output']>;
  releaseDate?: Maybe<Scalars['String']['output']>;
  revision: Scalars['Long']['output'];
  source: TaskSource;
  sourcingCompletedAt?: Maybe<Scalars['String']['output']>;
  sourcingLastCheckedAt?: Maybe<Scalars['String']['output']>;
  sourcingNextCheckAt?: Maybe<Scalars['String']['output']>;
  stage: TaskStage;
  stageErrorCode?: Maybe<Scalars['String']['output']>;
  stageErrorMessage?: Maybe<Scalars['String']['output']>;
  stageLabel: Scalars['String']['output'];
  stageStatus: TaskStageStatus;
  stageStatusLabel: Scalars['String']['output'];
  stallCounting: Scalars['Boolean']['output'];
  stallSeconds: Scalars['Long']['output'];
  stashIngestPhase?: Maybe<Scalars['String']['output']>;
  stashSceneId?: Maybe<Scalars['ID']['output']>;
  stashSceneUrl?: Maybe<Scalars['String']['output']>;
  torrentName?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['String']['output'];
  version: Scalars['String']['output'];
};

export type TaskWaitingReview = {
  __typename?: 'TaskWaitingReview';
  count: Scalars['Int']['output'];
  overMonth: Scalars['Int']['output'];
  underDay: Scalars['Int']['output'];
  underMonth: Scalars['Int']['output'];
  underWeek: Scalars['Int']['output'];
};

export type TasksPatchInput = {
  sourcing_retry_interval_hours?: InputMaybe<Scalars['Int']['input']>;
  subscription_release_policy?: InputMaybe<ReleasePolicyPatchInput>;
  task_delete_policy?: InputMaybe<TaskDeletePolicy>;
  task_processing_frequency?: InputMaybe<TaskProcessingFrequency>;
  torrent_selection?: InputMaybe<ResourceRulesPatchInput>;
};

export type TestIndexerInput = {
  clientId?: InputMaybe<Scalars['ID']['input']>;
  connectionOnly?: Scalars['Boolean']['input'];
  definitionId?: InputMaybe<Scalars['String']['input']>;
  download?: Scalars['Boolean']['input'];
  draft?: InputMaybe<BuiltinIndexerPatchInput>;
  expectedConnectionRevision?: InputMaybe<Scalars['String']['input']>;
  expectedRevision: Scalars['String']['input'];
  instanceId?: InputMaybe<Scalars['ID']['input']>;
  keywords?: InputMaybe<Scalars['String']['input']>;
  requestId?: InputMaybe<Scalars['ID']['input']>;
  search?: Scalars['Boolean']['input'];
};

export type TestServiceConnectionInput = {
  apiKey?: InputMaybe<Scalars['String']['input']>;
  password?: InputMaybe<Scalars['String']['input']>;
  service: SettingsConnectionService;
  url: Scalars['String']['input'];
  username?: InputMaybe<Scalars['String']['input']>;
};

export enum TorrentAction {
  Pause = 'PAUSE',
  Reannounce = 'REANNOUNCE',
  Recheck = 'RECHECK',
  Remove = 'REMOVE',
  RemoveFiles = 'REMOVE_FILES',
  Resume = 'RESUME'
}

export type TorrentFileBlock = {
  __typename?: 'TorrentFileBlock';
  otherHash: Scalars['String']['output'];
  otherName: Scalars['String']['output'];
  otherPath: Scalars['String']['output'];
  reason: Scalars['String']['output'];
  targetHash: Scalars['String']['output'];
  targetPath: Scalars['String']['output'];
};

export type TorrentPieceBucket = {
  __typename?: 'TorrentPieceBucket';
  count: Scalars['Int']['output'];
  downloaded: Scalars['Int']['output'];
  downloading: Scalars['Int']['output'];
  missing: Scalars['Int']['output'];
  start: Scalars['Int']['output'];
};

export type TorrentPieceMap = {
  __typename?: 'TorrentPieceMap';
  buckets: Array<TorrentPieceBucket>;
  hash: Scalars['String']['output'];
  observedAt: Scalars['String']['output'];
  total: Scalars['Int']['output'];
};

/** A persisted, bounded search snapshot. Events invalidate this snapshot. */
export type TorrentSearch = {
  __typename?: 'TorrentSearch';
  cancelRequested: Scalars['Boolean']['output'];
  candidateQuery: Scalars['String']['output'];
  candidates: Array<TorrentSearchCandidate>;
  correlationId: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  errorCode?: Maybe<Scalars['String']['output']>;
  expiresAt: Scalars['String']['output'];
  filterInstanceId?: Maybe<Scalars['ID']['output']>;
  filterInstanceIds: Array<Scalars['ID']['output']>;
  finishedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  keywords: Scalars['String']['output'];
  limit: Scalars['Int']['output'];
  offset: Scalars['Int']['output'];
  partial: Scalars['Boolean']['output'];
  revision: Scalars['Long']['output'];
  sites: Array<TorrentSearchSite>;
  state: TorrentSearchState;
  taskId?: Maybe<Scalars['ID']['output']>;
  total: Scalars['Int']['output'];
  truncated: Scalars['Boolean']['output'];
  updatedAt: Scalars['String']['output'];
};

/** Only this server-owned candidate ID may be selected; locators and credentials are private. */
export type TorrentSearchCandidate = {
  __typename?: 'TorrentSearchCandidate';
  categories: Array<Scalars['Int']['output']>;
  detailsUrl?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  infoHash?: Maybe<Scalars['String']['output']>;
  instanceId: Scalars['ID']['output'];
  instanceName: Scalars['String']['output'];
  kind: IndexerSourceKind;
  peers?: Maybe<Scalars['Int']['output']>;
  publishedAt?: Maybe<Scalars['String']['output']>;
  seeders?: Maybe<Scalars['Int']['output']>;
  size?: Maybe<Scalars['Long']['output']>;
  title: Scalars['String']['output'];
};

export type TorrentSearchEvent = {
  __typename?: 'TorrentSearchEvent';
  searchId: Scalars['ID']['output'];
  sequence: Scalars['Long']['output'];
  streamId: Scalars['String']['output'];
};

/**
 * Case-insensitive structured query fields. Unknown names, duplicate case aliases,
 * top-level fields and derived variables are rejected before accepting a search.
 */
export type TorrentSearchParameterInput = {
  key: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export type TorrentSearchSite = {
  __typename?: 'TorrentSearchSite';
  cacheHit: Scalars['Boolean']['output'];
  candidateCount: Scalars['Int']['output'];
  correlationId?: Maybe<Scalars['String']['output']>;
  elapsedMs: Scalars['Long']['output'];
  errorCode?: Maybe<Scalars['String']['output']>;
  fetchedAt?: Maybe<Scalars['String']['output']>;
  instanceId: Scalars['ID']['output'];
  kind?: Maybe<IndexerSourceKind>;
  name: Scalars['String']['output'];
  partial: Scalars['Boolean']['output'];
  results: Scalars['Int']['output'];
  retryAt?: Maybe<Scalars['String']['output']>;
  state: TorrentSearchSiteState;
  truncated: Scalars['Boolean']['output'];
};

export enum TorrentSearchSiteState {
  Cancelled = 'CANCELLED',
  Completed = 'COMPLETED',
  Failed = 'FAILED',
  Interrupted = 'INTERRUPTED',
  Queued = 'QUEUED',
  Running = 'RUNNING',
  Skipped = 'SKIPPED'
}

export enum TorrentSearchSort {
  DateDesc = 'DATE_DESC',
  Relevance = 'RELEVANCE',
  SeedersDesc = 'SEEDERS_DESC',
  SizeDesc = 'SIZE_DESC'
}

export enum TorrentSearchState {
  Cancelled = 'CANCELLED',
  Completed = 'COMPLETED',
  Failed = 'FAILED',
  Interrupted = 'INTERRUPTED',
  Partial = 'PARTIAL',
  Queued = 'QUEUED',
  Running = 'RUNNING'
}

export type TorrentSelectionPreview = {
  __typename?: 'TorrentSelectionPreview';
  candidates: Array<TorrentSearchCandidate>;
  evaluations: Array<ResourceEvaluation>;
  limit: Scalars['Int']['output'];
  offset: Scalars['Int']['output'];
  partial: Scalars['Boolean']['output'];
  searchId: Scalars['ID']['output'];
  searchRevision: Scalars['Long']['output'];
  total: Scalars['Int']['output'];
};

export type TorrentSelectionSettings = {
  __typename?: 'TorrentSelectionSettings';
  activeGroup: Scalars['String']['output'];
  groups: Array<ResourceRuleGroup>;
  rules: Array<ResourceRule>;
  version: Scalars['Int']['output'];
};

export type TorrentSelectionSettingsInput = {
  activeGroup: Scalars['String']['input'];
  groups: Array<ResourceRuleGroupInput>;
  rules: Array<ResourceRuleInput>;
  version: Scalars['Int']['input'];
};

export enum TorrentSort {
  DownloadSpeed = 'DOWNLOAD_SPEED',
  Eta = 'ETA',
  Name = 'NAME',
  Peers = 'PEERS',
  Progress = 'PROGRESS',
  Ratio = 'RATIO',
  SeedingSeconds = 'SEEDING_SECONDS',
  Seeds = 'SEEDS',
  Size = 'SIZE',
  StallSeconds = 'STALL_SECONDS',
  State = 'STATE',
  TaskCode = 'TASK_CODE',
  UploadSpeed = 'UPLOAD_SPEED'
}

export type TransferIngestSettings = {
  __typename?: 'TransferIngestSettings';
  action: Scalars['String']['output'];
};

export type TransferIngestSettingsInput = {
  action: Scalars['String']['input'];
};

export type TransferPatchInput = {
  action?: InputMaybe<Scalars['String']['input']>;
};

export type TrendingSceneConnection = {
  __typename?: 'TrendingSceneConnection';
  batchId: Scalars['ID']['output'];
  items: Array<DiscoveredScene>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  source?: Maybe<MatchedStashBox>;
  totalCount: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type TrendingScenesInput = {
  endpoint?: InputMaybe<Scalars['String']['input']>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
};

export type UpcomingPerformer = {
  __typename?: 'UpcomingPerformer';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type UpcomingRelease = {
  __typename?: 'UpcomingRelease';
  code: Scalars['String']['output'];
  date: Scalars['String']['output'];
  decision: Scalars['String']['output'];
  errorCode: Scalars['String']['output'];
  imageUrl: Scalars['String']['output'];
  key: Scalars['ID']['output'];
  metadataCheckedAt: Scalars['String']['output'];
  performerLinks: Array<PerformerLink>;
  performerNames: Array<Scalars['String']['output']>;
  performers: Array<UpcomingPerformer>;
  sourceUrl: Scalars['String']['output'];
  state: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

export type UpcomingReleaseConnection = {
  __typename?: 'UpcomingReleaseConnection';
  items: Array<UpcomingRelease>;
  page: Scalars['Int']['output'];
  pageSize: Scalars['Int']['output'];
  performers: Array<UpcomingPerformer>;
  subscribedCount: Scalars['Int']['output'];
  timezone: Scalars['String']['output'];
  today: Scalars['String']['output'];
  totalCount: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type UpcomingReleaseQueryInput = {
  dateFrom?: InputMaybe<Scalars['String']['input']>;
  dateTo?: InputMaybe<Scalars['String']['input']>;
  days?: InputMaybe<Scalars['Int']['input']>;
  direction?: InputMaybe<SortDirection>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  performerId?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sort?: InputMaybe<UpcomingReleaseSort>;
};

export enum UpcomingReleaseSort {
  Date = 'DATE',
  Title = 'TITLE'
}

export type UpdateAccountCredentialsInput = {
  /** Empty or omitted password retains the current hash. Required for first setup. */
  password?: InputMaybe<Scalars['String']['input']>;
  /** Empty username disables authentication and deletes all API keys. */
  username: Scalars['String']['input'];
};

export type UpdateAutomationSettingsInput = {
  section?: InputMaybe<AutomationSettingsSection>;
  sourcingRetryIntervalHours?: Scalars['Int']['input'];
  stashBoxEndpoints: Array<Scalars['String']['input']>;
  subscriptionReleasePolicy: SubscriptionReleasePolicyInput;
  taskProcessingFrequency: TaskProcessingFrequency;
  torrentSelection: TorrentSelectionSettingsInput;
};

export type UpdateIngestSettingsInput = {
  downloads: DownloadsIngestSettingsInput;
  generateTranscodes?: InputMaybe<Scalars['Boolean']['input']>;
  keepSubtitles?: InputMaybe<Scalars['Boolean']['input']>;
  library: LibraryIngestSettingsInput;
  transfer: TransferIngestSettingsInput;
};

export type UpdateJackettSettingsInput = {
  apiKey?: InputMaybe<Scalars['String']['input']>;
  /** Jackett dashboard password. Always sent by the UI and overwrites the stored value; pass an empty string to clear it. */
  password: Scalars['String']['input'];
  url: Scalars['String']['input'];
};

export type UpdateQBittorrentSettingsInput = {
  category: Scalars['String']['input'];
  defaultSavePath: Scalars['String']['input'];
  password?: InputMaybe<Scalars['String']['input']>;
  tags: Scalars['String']['input'];
  url: Scalars['String']['input'];
  username: Scalars['String']['input'];
};

export type UpdateSettingsSectionInput = {
  metadataPriority?: InputMaybe<Array<Scalars['String']['input']>>;
  queryOrder?: InputMaybe<Array<Scalars['String']['input']>>;
  resources?: InputMaybe<TorrentSelectionSettingsInput>;
  section: SettingsSection;
  taskDeletePolicy?: InputMaybe<TaskDeletePolicy>;
  tasks?: InputMaybe<TaskSettingsInput>;
};

export type UpdateStashSettingsInput = {
  apiKey?: InputMaybe<Scalars['String']['input']>;
  url: Scalars['String']['input'];
};

export type UpdateSystemSettingsInput = {
  developerMode?: InputMaybe<Scalars['Boolean']['input']>;
  imageCache?: InputMaybe<ImageCacheSettingsInput>;
  language?: InputMaybe<Scalars['String']['input']>;
  stashBoxDataCache?: InputMaybe<StashBoxDataCacheSettingsInput>;
  taskDeletePolicy?: InputMaybe<TaskDeletePolicy>;
};

export type AccessKeyFieldsFragment = { __typename?: 'AccessAPIKey', id: string, name: string, maskedKey: string, createdAt?: string | null, lastUsedAt?: string | null } & { ' $fragmentName'?: 'AccessKeyFieldsFragment' };

export type AccessSettingsFieldsFragment = { __typename?: 'AccessSettings', authenticationEnabled: boolean, username: string, allowedOrigins: Array<string>, apiKeys: Array<(
    { __typename?: 'AccessAPIKey' }
    & { ' $fragmentRefs'?: { 'AccessKeyFieldsFragment': AccessKeyFieldsFragment } }
  )> } & { ' $fragmentName'?: 'AccessSettingsFieldsFragment' };

export type AccessSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type AccessSettingsQuery = { __typename?: 'Query', accessSettings: (
    { __typename?: 'AccessSettings' }
    & { ' $fragmentRefs'?: { 'AccessSettingsFieldsFragment': AccessSettingsFieldsFragment } }
  ) };

export type UpdateAccountCredentialsMutationVariables = Exact<{
  input: UpdateAccountCredentialsInput;
}>;


export type UpdateAccountCredentialsMutation = { __typename?: 'Mutation', updateAccountCredentials: (
    { __typename?: 'AccessSettings' }
    & { ' $fragmentRefs'?: { 'AccessSettingsFieldsFragment': AccessSettingsFieldsFragment } }
  ) };

export type UpdateAccessOriginsMutationVariables = Exact<{
  origins: Array<Scalars['String']['input']> | Scalars['String']['input'];
}>;


export type UpdateAccessOriginsMutation = { __typename?: 'Mutation', updateAccessOrigins: (
    { __typename?: 'AccessSettings' }
    & { ' $fragmentRefs'?: { 'AccessSettingsFieldsFragment': AccessSettingsFieldsFragment } }
  ) };

export type CreateApiKeyMutationVariables = Exact<{
  name: Scalars['String']['input'];
}>;


export type CreateApiKeyMutation = { __typename?: 'Mutation', createAPIKey: { __typename?: 'CreatedAccessAPIKey', key: string, apiKey: (
      { __typename?: 'AccessAPIKey' }
      & { ' $fragmentRefs'?: { 'AccessKeyFieldsFragment': AccessKeyFieldsFragment } }
    ) } };

export type RenameApiKeyMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
}>;


export type RenameApiKeyMutation = { __typename?: 'Mutation', renameAPIKey: (
    { __typename?: 'AccessAPIKey' }
    & { ' $fragmentRefs'?: { 'AccessKeyFieldsFragment': AccessKeyFieldsFragment } }
  ) };

export type DeleteApiKeyMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteApiKeyMutation = { __typename?: 'Mutation', deleteAPIKey: boolean };

export type DownloaderDocumentQueryVariables = Exact<{
  offset?: InputMaybe<Scalars['Int']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  taskId?: InputMaybe<Scalars['ID']['input']>;
  attentionOnly?: InputMaybe<Scalars['Boolean']['input']>;
  sort?: InputMaybe<TorrentSort>;
  direction?: InputMaybe<SortDirection>;
}>;


export type DownloaderDocumentQuery = { __typename?: 'Query', downloader: { __typename?: 'DownloaderOverview', checkedAt: string, connected: boolean, stale: boolean, storageAvailable: boolean, freeSpace?: number | null, downloadSpeed: number, uploadSpeed: number, downloadLimit: number, uploadLimit: number, connectionStatus: string, dhtNodes: number, completedBytes: number, remainingBytes: number, total: number, attentionCount: number, cleanup: { __typename?: 'DownloaderCleanupStatus', enabled: boolean, phase: CleanupPhase, reason: string, fileBlock?: (
        { __typename?: 'TorrentFileBlock' }
        & { ' $fragmentRefs'?: { 'TorrentFileBlockFieldsFragment': TorrentFileBlockFieldsFragment } }
      ) | null }, policy: { __typename?: 'DownloaderPolicy', enabled: boolean, deleteFiles: boolean, afterIngest: boolean, capacityEnabled: boolean, minFreeGb: number, capacityOrder: CapacityCleanupOrder }, torrents: Array<{ __typename?: 'ManagedTorrent', hash: string, name: string, state: string, present: boolean, taskId: string, taskCode: string, associationConflict: boolean, managementTagMissing: boolean, taskCompleted: boolean, stallSeconds: number, stallCounting: boolean, canDeleteFiles: boolean, progress: number, downloadSpeed: number, uploadSpeed: number, size: number, completedBytes: number, downloaded: number, uploaded: number, ratio: number, seedingSeconds: number, eta: number, seeds: number, peers: number, seedsTotal?: number | null, peersTotal?: number | null, activeSeconds?: number | null, lastSeenCompleteAt?: string | null, availability: number, savePath: string, category: string, tags: string, lastSeenAt: string, removedAt: string, removalReason: string, cleanupError: boolean, needsAttention: boolean, fileBlock?: (
        { __typename?: 'TorrentFileBlock' }
        & { ' $fragmentRefs'?: { 'TorrentFileBlockFieldsFragment': TorrentFileBlockFieldsFragment } }
      ) | null }> } };

export type RefreshDownloaderDocumentMutationVariables = Exact<{ [key: string]: never; }>;


export type RefreshDownloaderDocumentMutation = { __typename?: 'Mutation', refreshDownloader: boolean };

export type UpdateDownloaderPolicyDocumentMutationVariables = Exact<{
  input: DownloaderPolicyInput;
}>;


export type UpdateDownloaderPolicyDocumentMutation = { __typename?: 'Mutation', updateDownloaderPolicy: { __typename?: 'DownloaderPolicy', enabled: boolean, deleteFiles: boolean, afterIngest: boolean, capacityEnabled: boolean, minFreeGb: number, capacityOrder: CapacityCleanupOrder } };

export type ControlTorrentDocumentMutationVariables = Exact<{
  hash: Scalars['String']['input'];
  action: TorrentAction;
}>;


export type ControlTorrentDocumentMutation = { __typename?: 'Mutation', controlTorrent: boolean };

export type SetDownloaderSpeedLimitDocumentMutationVariables = Exact<{
  upload: Scalars['Boolean']['input'];
  kibPerSecond: Scalars['Int']['input'];
}>;


export type SetDownloaderSpeedLimitDocumentMutation = { __typename?: 'Mutation', setDownloaderSpeedLimit: boolean };

export type DownloaderSummaryDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type DownloaderSummaryDocumentQuery = { __typename?: 'Query', downloader: { __typename?: 'DownloaderOverview', checkedAt: string, connected: boolean, stale: boolean, storageAvailable: boolean, freeSpace?: number | null, downloadSpeed: number, uploadSpeed: number, completedBytes: number, remainingBytes: number, total: number, attentionCount: number, connectionStatus: string, cleanup: { __typename?: 'DownloaderCleanupStatus', enabled: boolean, phase: CleanupPhase, reason: string, fileBlock?: (
        { __typename?: 'TorrentFileBlock' }
        & { ' $fragmentRefs'?: { 'TorrentFileBlockFieldsFragment': TorrentFileBlockFieldsFragment } }
      ) | null } } };

export type DownloaderSettingsDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type DownloaderSettingsDocumentQuery = { __typename?: 'Query', downloader: { __typename?: 'DownloaderOverview', stale: boolean, downloadLimit: number, uploadLimit: number, storageAvailable: boolean, policy: { __typename?: 'DownloaderPolicy', enabled: boolean, deleteFiles: boolean, afterIngest: boolean, capacityEnabled: boolean, minFreeGb: number, capacityOrder: CapacityCleanupOrder } } };

export type DownloaderTransferPreferencesDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type DownloaderTransferPreferencesDocumentQuery = { __typename?: 'Query', downloaderTransferPreferences?: { __typename?: 'DownloaderTransferPreferences', queueingEnabled?: boolean | null, maxActiveDownloads?: number | null, maxActiveUploads?: number | null, maxActiveTorrents?: number | null, dontCountSlowTorrents?: boolean | null, slowTorrentDlRateThreshold?: number | null, slowTorrentUlRateThreshold?: number | null, slowTorrentInactiveTimer?: number | null, maxRatioEnabled?: boolean | null, maxRatio?: number | null, maxRatioAction?: number | null, maxSeedingTimeEnabled?: boolean | null, maxSeedingTime?: number | null, maxInactiveSeedingTimeEnabled?: boolean | null, maxInactiveSeedingTime?: number | null, shareLimitMode?: string | null } | null };

export type UpdateDownloaderTransferPreferencesDocumentMutationVariables = Exact<{
  input: DownloaderTransferPreferencesInput;
}>;


export type UpdateDownloaderTransferPreferencesDocumentMutation = { __typename?: 'Mutation', updateDownloaderTransferPreferences: { __typename?: 'DownloaderTransferPreferences', queueingEnabled?: boolean | null, maxActiveDownloads?: number | null, maxActiveUploads?: number | null, maxActiveTorrents?: number | null, dontCountSlowTorrents?: boolean | null, slowTorrentDlRateThreshold?: number | null, slowTorrentUlRateThreshold?: number | null, slowTorrentInactiveTimer?: number | null, maxRatioEnabled?: boolean | null, maxRatio?: number | null, maxRatioAction?: number | null, maxSeedingTimeEnabled?: boolean | null, maxSeedingTime?: number | null, maxInactiveSeedingTimeEnabled?: boolean | null, maxInactiveSeedingTime?: number | null, shareLimitMode?: string | null } };

export type TorrentPiecesDocumentQueryVariables = Exact<{
  hash: Scalars['String']['input'];
}>;


export type TorrentPiecesDocumentQuery = { __typename?: 'Query', torrentPieces: { __typename?: 'TorrentPieceMap', hash: string, total: number, observedAt: string, buckets: Array<{ __typename?: 'TorrentPieceBucket', start: number, count: number, missing: number, downloading: number, downloaded: number }> } };

export type TorrentFileBlockFieldsFragment = { __typename?: 'TorrentFileBlock', reason: string, targetHash: string, targetPath: string, otherHash: string, otherName: string, otherPath: string } & { ' $fragmentName'?: 'TorrentFileBlockFieldsFragment' };

export type TaskFilmFieldsFragment = { __typename?: 'TaskFilm', endpoint: string, sceneId: string, code: string, title: string, date: string, studio: string, performers: Array<string>, imageUrl: string, url: string, durationSeconds?: number | null, confirmationDigest: string } & { ' $fragmentName'?: 'TaskFilmFieldsFragment' };

export type TaskFilmSourcesQueryVariables = Exact<{ [key: string]: never; }>;


export type TaskFilmSourcesQuery = { __typename?: 'Query', taskFilmSources: Array<{ __typename?: 'TaskFilmSource', name: string, endpoint: string }> };

export type TaskFilmCandidatesQueryVariables = Exact<{
  input: TaskFilmSearchInput;
}>;


export type TaskFilmCandidatesQuery = { __typename?: 'Query', taskFilmCandidates: Array<(
    { __typename?: 'TaskFilm' }
    & { ' $fragmentRefs'?: { 'TaskFilmFieldsFragment': TaskFilmFieldsFragment } }
  )> };

export type ConfirmedTaskFilmQueryVariables = Exact<{
  endpoint: Scalars['String']['input'];
  sceneId: Scalars['ID']['input'];
}>;


export type ConfirmedTaskFilmQuery = { __typename?: 'Query', taskFilm: (
    { __typename?: 'TaskFilm' }
    & { ' $fragmentRefs'?: { 'TaskFilmFieldsFragment': TaskFilmFieldsFragment } }
  ) };

export type CreateFilmTaskMutationVariables = Exact<{
  input: CreateFilmTaskInput;
}>;


export type CreateFilmTaskMutation = { __typename?: 'Mutation', createFilmTask: { __typename?: 'Task', id: string, code: string, stage: TaskStage, stageStatus: TaskStageStatus } };

export type HomeIndexerSummaryQueryVariables = Exact<{
  hours?: Scalars['Int']['input'];
}>;


export type HomeIndexerSummaryQuery = { __typename?: 'Query', homeIndexerSummary: { __typename?: 'HomeIndexerSummary', revision: string, total: number, hours: number, statisticsErrorCode: string, statistics?: { __typename?: 'IndexerExecutionStatistics', windowStartedAt: string, windowEndedAt: string, searches: number, successRate?: number | null, averageElapsedMs?: number | null, records: number } | null } };

export type HomePageDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type HomePageDocumentQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', stash: { __typename?: 'StashSettings', url: string } }, homeOverview: { __typename?: 'HomeTaskSnapshot', sequence: number, streamId: string, total: number, attention: number, active: number, waiting: number, completedLast24Hours: number, attentionTasks: Array<(
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'HomeTaskFragment': HomeTaskFragment } }
    )>, activeTasks: Array<(
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'HomeTaskFragment': HomeTaskFragment } }
    )>, recentTasks: Array<(
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'HomeTaskFragment': HomeTaskFragment } }
    )> } };

export type HomeTaskFragment = (
  { __typename?: 'TaskSummary' }
  & { ' $fragmentRefs'?: { 'TaskListSummaryFragment': TaskListSummaryFragment } }
) & { ' $fragmentName'?: 'HomeTaskFragment' };

export type HomeSubscriptionSummaryQueryVariables = Exact<{ [key: string]: never; }>;


export type HomeSubscriptionSummaryQuery = { __typename?: 'Query', homeSubscriptionSummary: { __typename?: 'HomeSubscriptionSummary', total: number, attention: number, unchecked: number, lastCheckedAt?: string | null, attentionPerformerIds: Array<string> } };

export type HomeSubscriptionChecksQueryVariables = Exact<{ [key: string]: never; }>;


export type HomeSubscriptionChecksQuery = { __typename?: 'Query', homeSubscriptionChecks: { __typename?: 'HomeSubscriptionChecks', enabled: boolean, nextRunAt?: string | null, activeCount: number, latestScheduled?: (
      { __typename?: 'HomeSubscriptionCheckRun' }
      & { ' $fragmentRefs'?: { 'HomeSubscriptionCheckRunFieldsFragment': HomeSubscriptionCheckRunFieldsFragment } }
    ) | null, latestFinishedScheduled?: (
      { __typename?: 'HomeSubscriptionCheckRun' }
      & { ' $fragmentRefs'?: { 'HomeSubscriptionCheckRunFieldsFragment': HomeSubscriptionCheckRunFieldsFragment } }
    ) | null, statistics: { __typename?: 'HomeSubscriptionCheckStatistics', runCount: number, succeededCount: number, failedCount: number, skippedCount: number }, activeRuns: Array<(
      { __typename?: 'HomeSubscriptionCheckRun' }
      & { ' $fragmentRefs'?: { 'HomeSubscriptionCheckRunFieldsFragment': HomeSubscriptionCheckRunFieldsFragment } }
    )>, recentRuns: Array<(
      { __typename?: 'HomeSubscriptionCheckRun' }
      & { ' $fragmentRefs'?: { 'HomeSubscriptionCheckRunFieldsFragment': HomeSubscriptionCheckRunFieldsFragment } }
    )> } };

export type HomeSubscriptionCheckRunFieldsFragment = { __typename?: 'HomeSubscriptionCheckRun', id: string, trigger: SubscriptionCheckTrigger, scope: SubscriptionCheckScope, status: SubscriptionCheckStatus, startedAt: string, finishedAt?: string | null, totalCount: number, completedCount: number, succeededCount: number, failedCount: number, skippedCount: number, currentPerformers: Array<{ __typename?: 'HomeCheckPerformer', performerId: string, name: string }> } & { ' $fragmentName'?: 'HomeSubscriptionCheckRunFieldsFragment' };

export type HomeServiceStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type HomeServiceStatusQuery = { __typename?: 'Query', settingsStatus: { __typename?: 'SettingsStatus', stash: { __typename?: 'ServiceStatus', configured: boolean, ready: boolean }, qbittorrent: { __typename?: 'ServiceStatus', configured: boolean, ready: boolean }, ingest: { __typename?: 'IngestStatus', configured: boolean }, stashStats: { __typename?: 'StashStats', version?: string | null, sceneCount?: number | null, pendingMojiScanCount: number, okAt?: string | null, lastError?: string | null } } };

export type IndexerCacheStatusFieldsFragment = { __typename?: 'IndexerCacheStatus', revision: string, enabled: boolean, ttlSeconds: number, emptyTtlSeconds: number, maxSizeMb: number, entries: number, usedBytes: number, activeRequests: number, activeWaiters: number } & { ' $fragmentName'?: 'IndexerCacheStatusFieldsFragment' };

export type IndexerCacheStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type IndexerCacheStatusQuery = { __typename?: 'Query', indexerCacheStatus: (
    { __typename?: 'IndexerCacheStatus' }
    & { ' $fragmentRefs'?: { 'IndexerCacheStatusFieldsFragment': IndexerCacheStatusFieldsFragment } }
  ) };

export type ClearIndexerSearchCacheMutationVariables = Exact<{
  instanceId?: InputMaybe<Scalars['ID']['input']>;
}>;


export type ClearIndexerSearchCacheMutation = { __typename?: 'Mutation', clearIndexerSearchCache: (
    { __typename?: 'IndexerCacheStatus' }
    & { ' $fragmentRefs'?: { 'IndexerCacheStatusFieldsFragment': IndexerCacheStatusFieldsFragment } }
  ) };

export type UpdateIndexerSearchCacheMutationVariables = Exact<{
  expectedRevision: Scalars['String']['input'];
  input: IndexerSearchCachePatchInput;
}>;


export type UpdateIndexerSearchCacheMutation = { __typename?: 'Mutation', updateIndexerSearchCache: (
    { __typename?: 'IndexerCacheStatus' }
    & { ' $fragmentRefs'?: { 'IndexerCacheStatusFieldsFragment': IndexerCacheStatusFieldsFragment } }
  ) };

export type TestIndexerMutationVariables = Exact<{
  input: TestIndexerInput;
}>;


export type TestIndexerMutation = { __typename?: 'Mutation', testIndexer: { __typename?: 'IndexerCheckReport', id: string, instanceId: string, kind?: IndexerSourceKind | null, configRevision: string, ruleRevision: string, startedAt: string, finishedAt: string, results: number, partial: boolean, truncated: boolean, stages: Array<{ __typename?: 'IndexerCheckStage', name: IndexerCheckStageName, state: IndexerCheckStageState, errorCode: string, elapsedMs: number }> } };

export type IndexerCheckActivitySubscriptionVariables = Exact<{
  clientId: Scalars['ID']['input'];
}>;


export type IndexerCheckActivitySubscription = { __typename?: 'Subscription', indexerCheckActivity: Array<{ __typename?: 'IndexerCheckActivity', requestId: string, instanceId: string, state: IndexerCheckActivityState }> };

export type IndexerDefinitionPolicyFieldsFragment = { __typename?: 'IndexerDefinitionPolicy', revision: string, source: string, schemaVersion: number, checkIntervalHours: number, autoUpdate: boolean } & { ' $fragmentName'?: 'IndexerDefinitionPolicyFieldsFragment' };

export type IndexerDefinitionPolicyQueryVariables = Exact<{ [key: string]: never; }>;


export type IndexerDefinitionPolicyQuery = { __typename?: 'Query', indexerDefinitionPolicy: (
    { __typename?: 'IndexerDefinitionPolicy' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionPolicyFieldsFragment': IndexerDefinitionPolicyFieldsFragment } }
  ) };

export type UpdateIndexerDefinitionPolicyMutationVariables = Exact<{
  expectedRevision: Scalars['String']['input'];
  input: IndexerDefinitionPolicyPatchInput;
}>;


export type UpdateIndexerDefinitionPolicyMutation = { __typename?: 'Mutation', updateIndexerDefinitionPolicy: (
    { __typename?: 'IndexerDefinitionPolicy' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionPolicyFieldsFragment': IndexerDefinitionPolicyFieldsFragment } }
  ) };

export type IndexerDefinitionJobFieldsFragment = { __typename?: 'IndexerDefinitionJob', id: string, kind: IndexerDefinitionJobKind, state: IndexerDefinitionJobState, targetRevision: string, expectedActiveRevision: string, downloadedBytes: number, errorCode: string, correlationId: string, startedAt: string, finishedAt?: string | null, revision: number } & { ' $fragmentName'?: 'IndexerDefinitionJobFieldsFragment' };

export type IndexerDefinitionStatusFieldsFragment = { __typename?: 'IndexerDefinitionStatus', streamId: string, activeRevision: string, previousRevision: string, availableRevision: string, revision: number, available: boolean, lastCheckedAt?: string | null, checkErrorCode: string, errorCode: string, installed: Array<{ __typename?: 'IndexerDefinitionManifest', revision: string, schemaVersion: number, engineVersion: string, definitionCount: number, installedAt: string }>, job?: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) | null } & { ' $fragmentName'?: 'IndexerDefinitionStatusFieldsFragment' };

export type IndexerDefinitionStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type IndexerDefinitionStatusQuery = { __typename?: 'Query', indexerDefinitionStatus: (
    { __typename?: 'IndexerDefinitionStatus' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionStatusFieldsFragment': IndexerDefinitionStatusFieldsFragment } }
  ) };

export type IndexerDefinitionUpdateQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type IndexerDefinitionUpdateQuery = { __typename?: 'Query', indexerDefinitionUpdate?: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) | null };

export type CheckIndexerDefinitionUpdateMutationVariables = Exact<{ [key: string]: never; }>;


export type CheckIndexerDefinitionUpdateMutation = { __typename?: 'Mutation', checkIndexerDefinitionUpdate: (
    { __typename?: 'IndexerDefinitionStatus' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionStatusFieldsFragment': IndexerDefinitionStatusFieldsFragment } }
  ) };

export type InstallIndexerDefinitionsMutationVariables = Exact<{
  input: IndexerDefinitionChangeInput;
}>;


export type InstallIndexerDefinitionsMutation = { __typename?: 'Mutation', installIndexerDefinitions: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) };

export type UpdateIndexerDefinitionsMutationVariables = Exact<{
  input: IndexerDefinitionChangeInput;
}>;


export type UpdateIndexerDefinitionsMutation = { __typename?: 'Mutation', updateIndexerDefinitions: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) };

export type RollbackIndexerDefinitionsMutationVariables = Exact<{
  input: IndexerDefinitionChangeInput;
}>;


export type RollbackIndexerDefinitionsMutation = { __typename?: 'Mutation', rollbackIndexerDefinitions: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) };

export type RepairIndexerDefinitionsMutationVariables = Exact<{
  input: IndexerDefinitionChangeInput;
}>;


export type RepairIndexerDefinitionsMutation = { __typename?: 'Mutation', repairIndexerDefinitions: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) };

export type CancelIndexerDefinitionUpdateMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type CancelIndexerDefinitionUpdateMutation = { __typename?: 'Mutation', cancelIndexerDefinitionUpdate: (
    { __typename?: 'IndexerDefinitionJob' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionJobFieldsFragment': IndexerDefinitionJobFieldsFragment } }
  ) };

export type IndexerDefinitionEventsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type IndexerDefinitionEventsSubscription = { __typename?: 'Subscription', indexerDefinitionEvents: (
    { __typename?: 'IndexerDefinitionStatus' }
    & { ' $fragmentRefs'?: { 'IndexerDefinitionStatusFieldsFragment': IndexerDefinitionStatusFieldsFragment } }
  ) };

export type IndexerEventsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type IndexerEventsSubscription = { __typename?: 'Subscription', indexerEvents: { __typename?: 'IndexerEvent', streamId: string, sequence: number, kind: IndexerEventKind } };

export type IndexerLoginResultFragment = { __typename?: 'IndexerLoginReport', id: string, instanceId: string, configRevision: string, ruleRevision: string, state: IndexerLoginState, expiresAt: string, challenge?: { __typename?: 'IndexerLoginChallenge', id: string, type: string, prompt: string, imageData?: string | null } | null } & { ' $fragmentName'?: 'IndexerLoginResultFragment' };

export type BeginIndexerLoginMutationVariables = Exact<{
  input: IndexerLoginInput;
}>;


export type BeginIndexerLoginMutation = { __typename?: 'Mutation', beginIndexerLogin: (
    { __typename?: 'IndexerLoginReport' }
    & { ' $fragmentRefs'?: { 'IndexerLoginResultFragment': IndexerLoginResultFragment } }
  ) };

export type AnswerIndexerChallengeMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: IndexerLoginInput;
  answer: Scalars['String']['input'];
}>;


export type AnswerIndexerChallengeMutation = { __typename?: 'Mutation', answerIndexerChallenge: (
    { __typename?: 'IndexerLoginReport' }
    & { ' $fragmentRefs'?: { 'IndexerLoginResultFragment': IndexerLoginResultFragment } }
  ) };

export type CancelIndexerLoginMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: IndexerLoginInput;
}>;


export type CancelIndexerLoginMutation = { __typename?: 'Mutation', cancelIndexerLogin: boolean };

export type IndexerLoginQueryVariables = Exact<{
  input: IndexerLoginInput;
}>;


export type IndexerLoginQuery = { __typename?: 'Query', indexerLogin?: (
    { __typename?: 'IndexerLoginReport' }
    & { ' $fragmentRefs'?: { 'IndexerLoginResultFragment': IndexerLoginResultFragment } }
  ) | null };

export type IndexerSettingFieldsFragment = { __typename?: 'IndexerSetting', name: string, type: string, label: string, secret: boolean, configured: boolean, value?: { __typename?: 'IndexerSettingValue', string?: string | null, boolean?: boolean | null, number?: number | null } | null, defaultValue?: { __typename?: 'IndexerSettingValue', string?: string | null, boolean?: boolean | null, number?: number | null } | null, options: Array<{ __typename?: 'IndexerSettingOption', value: string, label: string }> } & { ' $fragmentName'?: 'IndexerSettingFieldsFragment' };

export type IndexerInstanceFieldsFragment = { __typename?: 'IndexerInstance', connectionRevision: string, siteUrl: string, description: string, privacy: string, language: string, loginSupported: boolean, id: string, kind: IndexerSourceKind, name: string, enabled: boolean, definitionId: string, baseUrl: string, trustedOrigins: Array<string>, ruleDigest: string, errorCode: string, modes: Array<string>, recent: { __typename?: 'IndexerRecentExecutions', count: number, failures: number, latestFailed: boolean }, health: { __typename?: 'IndexerHealth', search?: (
      { __typename?: 'IndexerObservation' }
      & { ' $fragmentRefs'?: { 'IndexerObservationFieldsFragment': IndexerObservationFieldsFragment } }
    ) | null, fetch?: (
      { __typename?: 'IndexerObservation' }
      & { ' $fragmentRefs'?: { 'IndexerObservationFieldsFragment': IndexerObservationFieldsFragment } }
    ) | null }, settings: Array<(
    { __typename?: 'IndexerSetting' }
    & { ' $fragmentRefs'?: { 'IndexerSettingFieldsFragment': IndexerSettingFieldsFragment } }
  )> } & { ' $fragmentName'?: 'IndexerInstanceFieldsFragment' };

export type IndexerInstancesFieldsFragment = { __typename?: 'IndexerInstances', jackettCatalogUpdatedAt?: string | null, jackettCatalogStale: boolean, healthErrorCode: string, revision: string, ruleRevision: string, ruleErrorCode: string, catalogErrorCode: string, jackettEnabled: boolean, order: Array<string>, items: Array<(
    { __typename?: 'IndexerInstance' }
    & { ' $fragmentRefs'?: { 'IndexerInstanceFieldsFragment': IndexerInstanceFieldsFragment } }
  )> } & { ' $fragmentName'?: 'IndexerInstancesFieldsFragment' };

export type IndexerDefinitionsQueryVariables = Exact<{
  input?: InputMaybe<IndexerDefinitionFilterInput>;
}>;


export type IndexerDefinitionsQuery = { __typename?: 'Query', indexerDefinitions: { __typename?: 'IndexerDefinitionPage', revision: string, totalCount: number, offset: number, limit: number, items: Array<{ __typename?: 'IndexerDefinition', id: string, name: string, description: string, language: string, privacy: string, loginSupported: boolean, digest: string, links: Array<string>, categories: Array<string>, modes: Array<string>, warnings: Array<string>, settings: Array<(
        { __typename?: 'IndexerSetting' }
        & { ' $fragmentRefs'?: { 'IndexerSettingFieldsFragment': IndexerSettingFieldsFragment } }
      )> }> } };

export type IndexerInstancesQueryVariables = Exact<{ [key: string]: never; }>;


export type IndexerInstancesQuery = { __typename?: 'Query', indexerInstances: (
    { __typename?: 'IndexerInstances' }
    & { ' $fragmentRefs'?: { 'IndexerInstancesFieldsFragment': IndexerInstancesFieldsFragment } }
  ) };

export type AddBuiltinIndexerMutationVariables = Exact<{
  expectedRevision: Scalars['String']['input'];
  input: BuiltinIndexerInput;
}>;


export type AddBuiltinIndexerMutation = { __typename?: 'Mutation', addBuiltinIndexer: { __typename?: 'BuiltinIndexerResult', revision: string, instance: (
      { __typename?: 'IndexerInstance' }
      & { ' $fragmentRefs'?: { 'IndexerInstanceFieldsFragment': IndexerInstanceFieldsFragment } }
    ) } };

export type UpdateBuiltinIndexerMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  expectedRevision: Scalars['String']['input'];
  input: BuiltinIndexerPatchInput;
}>;


export type UpdateBuiltinIndexerMutation = { __typename?: 'Mutation', updateBuiltinIndexer: { __typename?: 'BuiltinIndexerResult', revision: string, instance: (
      { __typename?: 'IndexerInstance' }
      & { ' $fragmentRefs'?: { 'IndexerInstanceFieldsFragment': IndexerInstanceFieldsFragment } }
    ) } };

export type RemoveBuiltinIndexerMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  expectedRevision: Scalars['String']['input'];
}>;


export type RemoveBuiltinIndexerMutation = { __typename?: 'Mutation', removeBuiltinIndexer: (
    { __typename?: 'IndexerInstances' }
    & { ' $fragmentRefs'?: { 'IndexerInstancesFieldsFragment': IndexerInstancesFieldsFragment } }
  ) };

export type SetIndexerEnabledMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  expectedRevision: Scalars['String']['input'];
  enabled: Scalars['Boolean']['input'];
}>;


export type SetIndexerEnabledMutation = { __typename?: 'Mutation', setIndexerEnabled: (
    { __typename?: 'IndexerInstances' }
    & { ' $fragmentRefs'?: { 'IndexerInstancesFieldsFragment': IndexerInstancesFieldsFragment } }
  ) };

export type ReorderIndexersMutationVariables = Exact<{
  expectedRevision: Scalars['String']['input'];
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type ReorderIndexersMutation = { __typename?: 'Mutation', reorderIndexers: (
    { __typename?: 'IndexerInstances' }
    & { ' $fragmentRefs'?: { 'IndexerInstancesFieldsFragment': IndexerInstancesFieldsFragment } }
  ) };

export type RefreshJackettIndexersMutationVariables = Exact<{ [key: string]: never; }>;


export type RefreshJackettIndexersMutation = { __typename?: 'Mutation', refreshJackettIndexers: (
    { __typename?: 'IndexerInstances' }
    & { ' $fragmentRefs'?: { 'IndexerInstancesFieldsFragment': IndexerInstancesFieldsFragment } }
  ) };

export type IndexerObservationFieldsFragment = { __typename?: 'IndexerObservation', startedAt: string, finishedAt: string, errorCode: string, correlationId: string, retryAt?: string | null } & { ' $fragmentName'?: 'IndexerObservationFieldsFragment' };

export type IndexerDiagnosticsQueryVariables = Exact<{
  input: IndexerDiagnosticFilterInput;
}>;


export type IndexerDiagnosticsQuery = { __typename?: 'Query', indexerDiagnostics: { __typename?: 'IndexerDiagnosticPage', total: number, hasMore: boolean, sites: Array<{ __typename?: 'IndexerDiagnosticSite', id: string, name: string }>, items: Array<{ __typename?: 'IndexerDiagnostic', executed: boolean, elapsedKnown: boolean, id: string, instanceId: string, name: string, operation: string, trigger: string, taskId: string, code: string, searchId: string, resourceId: string, configRevision: string, bundleRevision: string, startedAt: string, finishedAt: string, mode: string, categories: Array<number>, limit: number, offset: number, errorCode: string, correlationId: string, retryAt?: string | null, results: number, elapsedMs: number, cacheHit: boolean, partial: boolean, truncated: boolean, issueCount: number, httpStatus: number }> } };

export type IndexerNetworkSettingsFieldsFragment = { __typename?: 'IndexerNetworkSettings', flareSolverrMaxTimeoutMs: number, revision: string, requestTimeoutSeconds: number, siteTimeoutSeconds: number, proxyEnabled: boolean, proxyUrl: string, proxyUsername: string, proxyPasswordConfigured: boolean, flareSolverrEnabled: boolean, flareSolverrUrl: string } & { ' $fragmentName'?: 'IndexerNetworkSettingsFieldsFragment' };

export type IndexerNetworkSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type IndexerNetworkSettingsQuery = { __typename?: 'Query', indexerNetworkSettings: (
    { __typename?: 'IndexerNetworkSettings' }
    & { ' $fragmentRefs'?: { 'IndexerNetworkSettingsFieldsFragment': IndexerNetworkSettingsFieldsFragment } }
  ) };

export type UpdateIndexerNetworkMutationVariables = Exact<{
  expectedRevision: Scalars['String']['input'];
  input: IndexerNetworkPatchInput;
}>;


export type UpdateIndexerNetworkMutation = { __typename?: 'Mutation', updateIndexerNetwork: (
    { __typename?: 'IndexerNetworkSettings' }
    & { ' $fragmentRefs'?: { 'IndexerNetworkSettingsFieldsFragment': IndexerNetworkSettingsFieldsFragment } }
  ) };

export type LocalSearchQueryVariables = Exact<{
  query: Scalars['String']['input'];
  source: LocalSearchSource;
  page: Scalars['Int']['input'];
  pageSize: Scalars['Int']['input'];
}>;


export type LocalSearchQuery = { __typename?: 'Query', localSearch?: { __typename?: 'LocalSearchPage', total: number, issues: Array<string>, page: number, pageSize: number, items: Array<{ __typename?: 'LocalSearchItem', id: string, identities: Array<string>, code?: string | null, date?: string | null, performers: Array<string>, taskHref?: string | null, torrentHref?: string | null, torrentName?: string | null, associationConflict: boolean, stashHref?: string | null, reviewKey?: string | null, reviewStatus?: string | null, upcomingKey?: string | null, upcomingState?: string | null, subscribed?: boolean | null, title: string, detail: string, image?: string | null, href: string, external: boolean, state?: string | null, progress?: number | null, task?: { __typename?: 'TaskSummary', id: string, version: string, revision: number, stage: TaskStage, stageStatus: TaskStageStatus, sourcingNextCheckAt?: string | null, stashIngestPhase?: string | null } | null }> } | null };

export type LogEventsDocumentSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type LogEventsDocumentSubscription = { __typename?: 'Subscription', logEvents: { __typename?: 'LogEvent', sequence: number, entry: { __typename?: 'LogEntry', sequence: number, time: string, level: LogLevel, message: string } } };

export type InterfaceSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type InterfaceSettingsQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', system: { __typename?: 'SystemSettings', language: string, developerMode: boolean, effectiveTimezone: string, systemTimezone: string } } };

export type DatabasePerformanceDocumentSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type DatabasePerformanceDocumentSubscription = { __typename?: 'Subscription', databasePerformance: { __typename?: 'DatabasePerformanceSnapshot', startedAt: string, sampledAt: string, intervalSeconds: number, lastError: string, databases: Array<{ __typename?: 'DatabasePerformance', role: string, databaseBytes: number, walBytes: number, freeBytes: number, writeAttempts: number, writeErrors: number, busyRetries: number, queueRejected: number, queueCanceled: number, queued: number, queueCapacity: number, writesPerSecond: number, averageWaitMilliseconds: number, averageExecutionMilliseconds: number, totalWaitMilliseconds: number, totalExecutionMilliseconds: number, reader: { __typename?: 'DatabasePoolMetrics', open: number, inUse: number, idle: number, limit: number, waitCount: number, waitMilliseconds: number }, writer: { __typename?: 'DatabasePoolMetrics', open: number, inUse: number, idle: number, limit: number, waitCount: number, waitMilliseconds: number } }> } };

export type PerformerSubscriptionEventsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type PerformerSubscriptionEventsSubscription = { __typename?: 'Subscription', performerSubscriptionEvents: { __typename?: 'PerformerSubscriptionEvent', sequence: number, type: PerformerSubscriptionEventType, performerId: string, state?: { __typename?: 'SubscribedPerformer', lastCheckedAt?: string | null, lastError?: string | null, reviewReleaseCount: number, pendingReleaseCount: number, processedReleaseCount: number, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, recentReleases: Array<{ __typename?: 'SubscriptionRelease', key: string, title: string, code?: string | null, date?: string | null, seenAt: string }> } | null } };

export type ReleaseReviewsQueryVariables = Exact<{
  input: ReleaseReviewQueryInput;
}>;


export type ReleaseReviewsQuery = { __typename?: 'Query', releaseReviews: { __typename?: 'ReleaseReviewConnection', totalCount: number, pendingCount: number, failedCount: number, historyCount: number, page: number, pageSize: number, totalPages: number, performers: Array<{ __typename?: 'ReleaseReviewPerformer', id: string, name: string }>, items: Array<{ __typename?: 'ReleaseReview', key: string, code: string, title: string, date?: string | null, url?: string | null, imageUrl?: string | null, source: string, vr: boolean, status: ReleaseReviewStatus, reasonCode: string, error?: string | null, failureCode?: string | null, taskId?: string | null, seenAt: string, updatedAt: string, performerNames: Array<string>, performers: Array<{ __typename?: 'ReleaseReviewPerformer', id: string, name: string }>, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> }> } };

export type ReleaseReviewSummaryQueryVariables = Exact<{ [key: string]: never; }>;


export type ReleaseReviewSummaryQuery = { __typename?: 'Query', releaseReviews: { __typename?: 'ReleaseReviewConnection', pendingCount: number, failedCount: number, performers: Array<{ __typename?: 'ReleaseReviewPerformer', id: string, pendingCount: number }> } };

export type ProcessReleaseReviewsMutationVariables = Exact<{
  input: ProcessReleaseReviewsInput;
}>;


export type ProcessReleaseReviewsMutation = { __typename?: 'Mutation', processReleaseReviews: { __typename?: 'ReleaseReviewPayload', succeededCount: number, skippedCount: number, failedCount: number, results: Array<{ __typename?: 'ReleaseReviewResult', key: string, outcome: string, reasonCode: string, release?: { __typename?: 'ReleaseReview', key: string, status: ReleaseReviewStatus, error?: string | null, taskId?: string | null } | null }> } };

export type ReleaseWorkSummaryQueryVariables = Exact<{ [key: string]: never; }>;


export type ReleaseWorkSummaryQuery = { __typename?: 'Query', releaseWorkSummary: { __typename?: 'ReleaseWorkSummary', pendingCount: number, upcomingCount?: number | null } };

export type DiscoverConfigDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type DiscoverConfigDocumentQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', automation: { __typename?: 'AutomationSettings', torrentSelection: { __typename?: 'TorrentSelectionSettings', version: number, activeGroup: string, rules: Array<{ __typename?: 'ResourceRule', id: string, name: string, conditions: Array<{ __typename?: 'ResourceCondition', scope: string, value: string, minimum: string, maximum: string }> }>, groups: Array<{ __typename?: 'ResourceRuleGroup', id: string, name: string, fallback: boolean, require: Array<string>, exclude: Array<string>, tiers: Array<{ __typename?: 'ResourceRuleTier', id: string, name: string, rules: Array<string> }> }> } } } };

export type PerformersConfigDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type PerformersConfigDocumentQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', stash: { __typename?: 'StashSettings', url: string } } };

export type DiscoverScenesDocumentQueryVariables = Exact<{
  input: DiscoverScenesInput;
}>;


export type DiscoverScenesDocumentQuery = { __typename?: 'Query', discoverScenes: { __typename?: 'DiscoverSceneConnection', fallbackCount: number, searchedQuery: string, items: Array<{ __typename?: 'DiscoveredScene', key: string, taskId?: string | null, inLibrary?: boolean | null, stashSceneUrl?: string | null, upcomingState?: string | null, reviewStatus?: string | null, sceneId: string, stashBoxEndpoint: string, stashBoxName: string, title: string, durationSeconds?: number | null, code?: string | null, date?: string | null, studioName?: string | null, imageUrl?: string | null, url?: string | null, performerNames: Array<string>, derivedQuery: string }>, usedStashBox?: { __typename?: 'MatchedStashBox', name: string, endpoint: string, performerId: string, performerName: string } | null } };

export type ServiceStatusEventsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type ServiceStatusEventsSubscription = { __typename?: 'Subscription', serviceStatusEvents: { __typename?: 'ServiceStatusEvent', sequence: number, services: Array<ExternalService>, observedAt: string } };

export type ServiceConnectionSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type ServiceConnectionSettingsQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', stash: { __typename?: 'StashSettings', configured: boolean, url: string, apiKeyConfigured: boolean, apiKey: string }, jackett: { __typename?: 'JackettSettings', configured: boolean, url: string, apiKeyConfigured: boolean, apiKey: string, passwordConfigured: boolean, password: string }, qbittorrent: { __typename?: 'QBittorrentSettings', configured: boolean, url: string, username: string, usernameConfigured: boolean, passwordConfigured: boolean, password: string, defaultSavePath: string, category: string, tags: string } } };

export type ServiceConnectionStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type ServiceConnectionStatusQuery = { __typename?: 'Query', settingsStatus: { __typename?: 'SettingsStatus', stash: { __typename?: 'ServiceStatus', configured: boolean, ready: boolean }, jackett: { __typename?: 'ServiceStatus', configured: boolean, ready: boolean }, qbittorrent: { __typename?: 'ServiceStatus', configured: boolean, ready: boolean }, stashStats: { __typename?: 'StashStats', lastError?: string | null, okAt?: string | null }, jackettStats: { __typename?: 'JackettStats', lastError?: string | null, okAt?: string | null }, qbittorrentStats: { __typename?: 'QBittorrentStats', lastError?: string | null, okAt?: string | null } } };

export type LibraryDeliverySettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type LibraryDeliverySettingsQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', delivery: { __typename?: 'IngestSettings', keepSubtitles: boolean, generateTranscodes: boolean, downloads: { __typename?: 'DownloadsIngestSettings', qbRoot: string, mojiRoot: string }, library: { __typename?: 'LibraryIngestSettings', mojiRoot: string, stashRoot: string }, transfer: { __typename?: 'TransferIngestSettings', action: string } }, qbittorrent: { __typename?: 'QBittorrentSettings', defaultSavePath: string } }, settingsStatus: { __typename?: 'SettingsStatus', stashLibrariesLoadError?: string | null, stashLibraries: Array<{ __typename?: 'StashLibrary', path: string }> } };

export type SettingsPolicySectionQueryVariables = Exact<{ [key: string]: never; }>;


export type SettingsPolicySectionQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', policies: { __typename?: 'AutomationSettings', taskProcessingFrequency: TaskProcessingFrequency, sourcingRetryIntervalHours: number, stashBoxEndpoints: Array<string>, subscriptionReleasePolicy: { __typename?: 'SubscriptionReleasePolicy', soloBehavior: SubscriptionReleaseBehavior, groupBehavior: SubscriptionReleaseBehavior, compilationBehavior: SubscriptionReleaseBehavior, vrBehavior: SubscriptionReleaseBehavior, maxGroupPerformerCount: number, releaseDateRange: SubscriptionReleaseDateRange, reviewOutOfRange: boolean }, torrentSelection: { __typename?: 'TorrentSelectionSettings', version: number, activeGroup: string, rules: Array<{ __typename?: 'ResourceRule', id: string, name: string, conditions: Array<{ __typename?: 'ResourceCondition', scope: string, value: string, minimum: string, maximum: string }> }>, groups: Array<{ __typename?: 'ResourceRuleGroup', id: string, name: string, fallback: boolean, require: Array<string>, exclude: Array<string>, tiers: Array<{ __typename?: 'ResourceRuleTier', id: string, name: string, rules: Array<string> }> }> } } }, settingsStatus: { __typename?: 'SettingsStatus', metadataSources: { __typename?: 'StashBoxStatus', stashBoxesLoaded: boolean, stashBoxesLoadError?: string | null, stashBoxes: Array<{ __typename?: 'StashBoxEndpoint', name: string, endpoint: string, apiKeyConfigured: boolean, maxRequestsPerMinute: number }> } } };

export type SystemSettingsTabQueryVariables = Exact<{ [key: string]: never; }>;


export type SystemSettingsTabQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', system: { __typename?: 'SystemSettings', language: string, timezone: string, effectiveTimezone: string, systemTimezone: string, developerMode: boolean, taskDeletePolicy: TaskDeletePolicy, imageCache: { __typename?: 'ImageCacheSettings', enabled: boolean, maxSizeMb: number, retentionDays: number }, stashBoxDataCache: { __typename?: 'StashBoxDataCacheSettings', ttlHours: number } } }, settingsStatus: { __typename?: 'SettingsStatus', imageCache: { __typename?: 'ImageCacheStatus', usedBytes: number, entryCount: number, cacheDirectory: string, lastCleanupAt?: string | null, lastError?: string | null }, stashBoxDataCache: { __typename?: 'StashBoxDataCacheStatus', usedBytes: number, sceneCount: number, performerCount: number, snapshotCount: number, databasePath: string, lastCleanupAt?: string | null, lastError?: string | null } } };

export type AboutSettingsTabQueryVariables = Exact<{ [key: string]: never; }>;


export type AboutSettingsTabQuery = { __typename?: 'Query', version: string };

export type TaskDeletionSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type TaskDeletionSettingsQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', system: { __typename?: 'SystemSettings', taskDeletePolicy: TaskDeletePolicy } } };

export type TestServiceConnectionMutationVariables = Exact<{
  input: TestServiceConnectionInput;
}>;


export type TestServiceConnectionMutation = { __typename?: 'Mutation', testServiceConnection: { __typename?: 'ServiceConnectionTestResult', code: ServiceConnectionTestCode } };

export type ClearImageCacheDocumentMutationVariables = Exact<{ [key: string]: never; }>;


export type ClearImageCacheDocumentMutation = { __typename?: 'Mutation', clearImageCache: { __typename?: 'ImageCacheStatus', usedBytes: number, entryCount: number, cacheDirectory: string, lastCleanupAt?: string | null, lastError?: string | null } };

export type ClearStashBoxDataCacheDocumentMutationVariables = Exact<{ [key: string]: never; }>;


export type ClearStashBoxDataCacheDocumentMutation = { __typename?: 'Mutation', clearStashBoxDataCache: { __typename?: 'StashBoxDataCacheStatus', usedBytes: number, sceneCount: number, performerCount: number, snapshotCount: number, databasePath: string, lastCleanupAt?: string | null, lastError?: string | null } };

export type RefreshStashBoxesMutationVariables = Exact<{ [key: string]: never; }>;


export type RefreshStashBoxesMutation = { __typename?: 'Mutation', refreshStashBoxes: { __typename?: 'Settings', automation: { __typename?: 'AutomationSettings', sourcingRetryIntervalHours: number, stashBoxEndpoints: Array<string> } } };

export type LogsDocumentQueryVariables = Exact<{
  limit?: InputMaybe<Scalars['Int']['input']>;
  minLevel?: InputMaybe<LogLevel>;
}>;


export type LogsDocumentQuery = { __typename?: 'Query', logs: Array<{ __typename?: 'LogEntry', sequence: number, time: string, level: LogLevel, message: string }> };

export type PatchSettingsMutationVariables = Exact<{
  input: SettingsPatchInput;
}>;


export type PatchSettingsMutation = { __typename?: 'Mutation', patchSettings: { __typename?: 'Settings', system: { __typename?: 'SystemSettings', language: string, developerMode: boolean } } };

export type TaskReviewQueryVariables = Exact<{
  days: Scalars['Int']['input'];
}>;


export type TaskReviewQuery = { __typename?: 'Query', taskReview: { __typename?: 'TaskReview', rangeStartedAt: string, rangeEndedAt: string, timezone: string, deliveredCount: number, deliveredBytes: number, subscriptionCompleted: number, subscriptionAutomatic: number, days: Array<{ __typename?: 'TaskReviewDay', date: string, manual: number, search: number, subscription: number, bytes: number }>, durations: { __typename?: 'TaskDurationReview', total?: { __typename?: 'DurationStat', sampleCount: number, medianSeconds: number, p90Seconds: number } | null, sourcing?: { __typename?: 'DurationStat', sampleCount: number, medianSeconds: number, p90Seconds: number } | null, downloading?: { __typename?: 'DurationStat', sampleCount: number, medianSeconds: number, p90Seconds: number } | null, delivering?: { __typename?: 'DurationStat', sampleCount: number, medianSeconds: number, p90Seconds: number } | null }, blockedReasons: Array<{ __typename?: 'TaskBlockedReason', stage: string, code: string, count: number }>, waiting: { __typename?: 'TaskWaitingReview', count: number, underDay: number, underWeek: number, underMonth: number, overMonth: number } } };

export type SubscriptionReviewQueryVariables = Exact<{
  days: Scalars['Int']['input'];
}>;


export type SubscriptionReviewQuery = { __typename?: 'Query', subscriptionReview: { __typename?: 'SubscriptionReview', rangeStartedAt: string, rangeEndedAt: string, discovered: number, autoQueued: number, sentToReview: number, policySkipped: number, undecided: number, reviewApproved: number, reviewRejected: number, checkRuns: number, checkSucceeded: number, checkFailed: number, checkSkipped: number, checkCoverageStartedAt?: string | null } };

export type LibraryGrowthQueryVariables = Exact<{
  days: Scalars['Int']['input'];
}>;


export type LibraryGrowthQuery = { __typename?: 'Query', libraryGrowth: { __typename?: 'LibraryGrowth', rangeStartedAt: string, rangeEndedAt: string, firstSampledOn?: string | null, samples: Array<{ __typename?: 'LibrarySample', date: string, sceneCount: number, scenesBytes: number, scenesDurationSeconds: number, performerCount: number }> } };

export type IndexerReviewQueryVariables = Exact<{
  days: Scalars['Int']['input'];
}>;


export type IndexerReviewQuery = { __typename?: 'Query', indexerReview: { __typename?: 'IndexerReview', windowStartedAt: string, windowEndedAt: string, statisticsErrorCode: string, sites: Array<{ __typename?: 'IndexerSiteReview', instanceId: string, name: string, searches: number, successRate?: number | null, averageElapsedMs?: number | null }> } };

export type SubscriptionCheckFieldsFragment = { __typename?: 'SubscriptionCheckRun', id: string, trigger: SubscriptionCheckTrigger, scope: SubscriptionCheckScope, status: SubscriptionCheckStatus, startedAt: string, finishedAt?: string | null, error?: string | null, totalCount: number, completedCount: number, succeededCount: number, failedCount: number, skippedCount: number, items: Array<{ __typename?: 'SubscriptionCheckItem', performerId: string, name: string, status: SubscriptionCheckStatus, error?: string | null, startedAt?: string | null, finishedAt?: string | null, details?: { __typename?: 'SubscriptionCheckDetails', phase: string, catalogStatus: string, catalogErrorCode: string, catalogSource: string, catalogMode: string, catalogStopReason: string, catalogPages: number, catalogPagesWithResults: number, catalogScenes: number, catalogReleases: number, newCount: number, knownCount: number, upcomingCount: number, inLibraryCount: number, queuedCount: number, reviewCount: number, skippedCount: number, creationFailedCount: number, retryTotal: number, retryAttempted: number, retrySucceeded: number, retryFailed: number, retryDeferred: number, omittedResults: number, results: Array<{ __typename?: 'SubscriptionCheckReleaseResult', key: string, code: string, title: string, phase: string, outcome: string, reasonCode: string, errorCode: string, error: string, taskId?: string | null, nextRetryAt?: string | null }> } | null }> } & { ' $fragmentName'?: 'SubscriptionCheckFieldsFragment' };

export type SubscriptionCheckActivityQueryVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type SubscriptionCheckActivityQuery = { __typename?: 'Query', subscriptionCheckActivity: { __typename?: 'SubscriptionCheckActivity', activeCount: number, allRunId?: string | null, performers: Array<{ __typename?: 'PerformerCheckActivity', performerId: string, runId: string, status: SubscriptionCheckStatus }> } };

export type SubscriptionCheckDetailQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type SubscriptionCheckDetailQuery = { __typename?: 'Query', subscriptionCheck?: (
    { __typename?: 'SubscriptionCheckRun' }
    & { ' $fragmentRefs'?: { 'SubscriptionCheckFieldsFragment': SubscriptionCheckFieldsFragment } }
  ) | null };

export type StartSubscriptionCheckMutationVariables = Exact<{
  ids?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type StartSubscriptionCheckMutation = { __typename?: 'Mutation', startSubscriptionCheck: { __typename?: 'SubscriptionCheckRun', id: string } };

export type PerformerActivityQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type PerformerActivityQuery = { __typename?: 'Query', performerActivity: { __typename?: 'PerformerActivity', id: string, evaluationStatus: ActivityEvaluationStatus, value?: number | null, rank?: number | null, lowerBound: boolean, observedAt?: string | null, lastSuccessAt?: string | null, nextCheckAt?: string | null } };

export type SubscriptionCheckHistoryQueryVariables = Exact<{ [key: string]: never; }>;


export type SubscriptionCheckHistoryQuery = { __typename?: 'Query', subscriptionCheckHistory: Array<(
    { __typename?: 'HomeSubscriptionCheckRun' }
    & { ' $fragmentRefs'?: { 'HomeSubscriptionCheckRunFieldsFragment': HomeSubscriptionCheckRunFieldsFragment } }
  )> };

export type StashPerformersQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
}>;


export type StashPerformersQuery = { __typename?: 'Query', stashPerformers: { __typename?: 'StashPerformerConnection', page: number, pageSize: number, totalCount: number, totalPages: number, hasPrevPage: boolean, hasNextPage: boolean, items: Array<{ __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }> } };

export type PerformerWorkspaceQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  page?: InputMaybe<Scalars['Int']['input']>;
  pageSize?: InputMaybe<Scalars['Int']['input']>;
  options?: InputMaybe<PerformerListOptions>;
}>;


export type PerformerWorkspaceQuery = { __typename?: 'Query', performerWorkspace: { __typename?: 'PerformerWorkspaceSnapshot', activities: Array<{ __typename?: 'PerformerActivity', id: string, value?: number | null, rank?: number | null, lowerBound: boolean, evaluationStatus: ActivityEvaluationStatus, observedAt?: string | null }>, filterCounts?: { __typename?: 'PerformerFilterCounts', total: number, subscribed: number, favorite: number, review?: number | null, error: number } | null, performers: { __typename?: 'StashPerformerConnection', page: number, pageSize: number, totalCount: number, totalPages: number, hasPrevPage: boolean, hasNextPage: boolean, items: Array<{ __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }> }, subscribedPerformers: Array<{ __typename?: 'SubscribedPerformer', lastCheckedAt?: string | null, lastError?: string | null, reviewReleaseCount: number, pendingReleaseCount: number, processedReleaseCount: number, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, recentReleases: Array<{ __typename?: 'SubscriptionRelease', key: string, title: string, code?: string | null, date?: string | null, seenAt: string }> }> } };

export type StashPerformerProfileQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type StashPerformerProfileQuery = { __typename?: 'Query', stashPerformerProfile: { __typename?: 'StashPerformerProfile', disambiguation?: string | null, birthdate?: string | null, ethnicity?: string | null, country?: string | null, eyeColor?: string | null, heightCm?: number | null, rating100?: number | null, urls: Array<string>, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean } } };

export type StashPerformerDetailQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type StashPerformerDetailQuery = { __typename?: 'Query', stashPerformerDetail: { __typename?: 'StashPerformerDetail', disambiguation?: string | null, birthdate?: string | null, ethnicity?: string | null, country?: string | null, eyeColor?: string | null, heightCm?: number | null, rating100?: number | null, urls: Array<string>, totalSceneCount: number, stashSceneCount: number, stashBoxSceneCount: number, dedupedSceneCount: number, activeTaskCount: number, sceneStatsComplete: boolean, sceneStatsStale: boolean, latestRelease?: { __typename?: 'PerformerLatestRelease', code: string, title: string, date: string } | null, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, matchedStashBox?: { __typename?: 'MatchedStashBox', name: string, endpoint: string, performerId: string, performerName: string } | null } };

export type StashPerformerScenesQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  input: StashPerformerScenesInput;
}>;


export type StashPerformerScenesQuery = { __typename?: 'Query', stashPerformerScenes: { __typename?: 'StashPerformerSceneConnection', page: number, pageSize: number, totalCount: number, totalPages?: number | null, hasPrevPage: boolean, hasNextPage: boolean, stashSceneCount: number, stashBoxCount: number, dedupedCount: number, totalCountExact: boolean, stashBoxRemoteCount: number, stashBoxLoadedCount: number, cacheComplete: boolean, cacheUpdatedAt?: string | null, cacheStale: boolean, items: Array<{ __typename?: 'StashPerformerScene', key: string, primarySource: SceneSource, sourceSceneId: string, title?: string | null, code?: string | null, date?: string | null, studioName?: string | null, performerCount: number, tagCount: number, imageUrl?: string | null, url?: string | null, inLibrary: boolean, stashSceneUrl?: string | null, matchedStashSceneId?: string | null, hasStashSource: boolean, hasStashBoxSource: boolean, stashBoxSceneId?: string | null, stashBoxEndpoint?: string | null, sourceLabels: Array<string>, upcomingState?: string | null, reviewStatus?: ReleaseReviewStatus | null, performers: Array<{ __typename?: 'PerformerScenePerson', id: string, name: string }>, tags: Array<{ __typename?: 'PerformerSceneTag', id: string, name: string }>, stashIds: Array<{ __typename?: 'StashSceneID', endpoint: string, stashId: string }>, mojiTask?: { __typename?: 'PerformerSceneTask', id: string, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, progress: number } | null }> } };

export type RefreshStashPerformerScenesMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: StashPerformerScenesInput;
}>;


export type RefreshStashPerformerScenesMutation = { __typename?: 'Mutation', refreshStashPerformerScenes: { __typename?: 'StashPerformerSceneConnection', page: number, pageSize: number, totalCount: number, totalPages?: number | null, hasPrevPage: boolean, hasNextPage: boolean, stashSceneCount: number, stashBoxCount: number, dedupedCount: number, totalCountExact: boolean, stashBoxRemoteCount: number, stashBoxLoadedCount: number, cacheComplete: boolean, cacheUpdatedAt?: string | null, cacheStale: boolean, items: Array<{ __typename?: 'StashPerformerScene', key: string }> } };

export type SubscribedPerformersQueryVariables = Exact<{ [key: string]: never; }>;


export type SubscribedPerformersQuery = { __typename?: 'Query', subscribedPerformers: Array<{ __typename?: 'SubscribedPerformer', lastCheckedAt?: string | null, lastError?: string | null, reviewReleaseCount: number, pendingReleaseCount: number, processedReleaseCount: number, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, recentReleases: Array<{ __typename?: 'SubscriptionRelease', key: string, title: string, code?: string | null, date?: string | null, seenAt: string }> }> };

export type SubscribePerformerMutationVariables = Exact<{
  stashPerformerID: Scalars['ID']['input'];
}>;


export type SubscribePerformerMutation = { __typename?: 'Mutation', subscribePerformer: { __typename?: 'SubscribedPerformer', lastCheckedAt?: string | null, lastError?: string | null, reviewReleaseCount: number, pendingReleaseCount: number, processedReleaseCount: number, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, recentReleases: Array<{ __typename?: 'SubscriptionRelease', key: string, title: string, code?: string | null, date?: string | null, seenAt: string }> } };

export type UnsubscribePerformerMutationVariables = Exact<{
  stashPerformerID: Scalars['ID']['input'];
}>;


export type UnsubscribePerformerMutation = { __typename?: 'Mutation', unsubscribePerformer: boolean };

export type SubscribePerformersMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type SubscribePerformersMutation = { __typename?: 'Mutation', subscribePerformers: (
    { __typename?: 'PerformerBatchPayload' }
    & { ' $fragmentRefs'?: { 'PerformerBatchFieldsFragment': PerformerBatchFieldsFragment } }
  ) };

export type UnsubscribePerformersMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type UnsubscribePerformersMutation = { __typename?: 'Mutation', unsubscribePerformers: (
    { __typename?: 'PerformerBatchPayload' }
    & { ' $fragmentRefs'?: { 'PerformerBatchFieldsFragment': PerformerBatchFieldsFragment } }
  ) };

export type PerformerBatchFieldsFragment = { __typename?: 'PerformerBatchPayload', batchId: string, summary: { __typename?: 'PerformerBatchSummary', requestedCount: number, succeededCount: number, skippedCount: number, failedCount: number }, results: Array<{ __typename?: 'PerformerBatchResult', performerId: string, status: PerformerBatchStatus, reasonCode: string, performer?: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean } | null, state?: { __typename?: 'SubscribedPerformer', lastCheckedAt?: string | null, lastError?: string | null, reviewReleaseCount: number, pendingReleaseCount: number, processedReleaseCount: number, performer: { __typename?: 'StashPerformer', id: string, name: string, aliasList: Array<string>, favorite: boolean, imagePath?: string | null, sceneCount: number, subscribed: boolean }, recentReleases: Array<{ __typename?: 'SubscriptionRelease', key: string, title: string, code?: string | null, date?: string | null, seenAt: string }> } | null }> } & { ' $fragmentName'?: 'PerformerBatchFieldsFragment' };

export type QueuePerformerScenesMutationVariables = Exact<{
  input: QueuePerformerScenesInput;
}>;


export type QueuePerformerScenesMutation = { __typename?: 'Mutation', queuePerformerScenes: { __typename?: 'QueuePerformerScenesPayload', queuedTasks: Array<{ __typename?: 'Task', id: string, source: TaskSource, stage: TaskStage, stageStatus: TaskStageStatus, code: string, createdAt: string }>, results: Array<{ __typename?: 'QueuePerformerSceneResult', key: string, status: QueuePerformerSceneStatus, reasonCode: string, resolvedCode?: string | null, task?: { __typename?: 'Task', id: string, stage: TaskStage, stageStatus: TaskStageStatus } | null }>, summary: { __typename?: 'QueuePerformerScenesSummary', requestedCount: number, queuedCount: number, skippedCount: number, failedCount: number } } };

export type TaskEventsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type TaskEventsSubscription = { __typename?: 'Subscription', taskEvents: { __typename?: 'TaskEvent', sequence: number, streamId: string, type: TaskEventType, taskId: string, listChanged: boolean, task?: (
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'TaskListSummaryFragment': TaskListSummaryFragment } }
    ) | null, dashboardStats?: { __typename?: 'DashboardStats', total: number, active: number, completed: number, downloading: number, pendingScans: number, failed: number, attention: number, waiting: number } | null } };

export type TaskListSummaryFragment = { __typename?: 'TaskSummary', id: string, version: string, revision: number, source: TaskSource, code: string, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, stageErrorCode?: string | null, stageErrorMessage?: string | null, torrentName?: string | null, filmTitle?: string | null, performerNames: Array<string>, progress: number, qbittorrentState?: string | null, stallSeconds: number, stallCounting: boolean, deadScore: number, deadReasons: Array<string>, stashIngestPhase?: string | null, stashSceneId?: string | null, stashSceneUrl?: string | null, sourcingNextCheckAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingCompletedAt?: string | null, downloadCompletedAt?: string | null, ingestCompletedAt?: string | null, lastProgressAt?: string | null, createdAt: string, updatedAt: string, releaseDate?: string | null, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> } & { ' $fragmentName'?: 'TaskListSummaryFragment' };

export type TasksWorkspaceQueryVariables = Exact<{
  input: TaskPageInput;
}>;


export type TasksWorkspaceQuery = { __typename?: 'Query', taskPage: { __typename?: 'TaskPage', totalCount: number, page: number, pageSize: number, totalPages: number, sequence: number, streamId: string, items: Array<(
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'TaskListSummaryFragment': TaskListSummaryFragment } }
    )>, filterCounts?: { __typename?: 'TaskFilterCounts', total: number, active: number, waiting: number, completed: number, attention: number } | null, stats: { __typename?: 'DashboardStats', total: number, active: number, completed: number, downloading: number, pendingScans: number, failed: number, attention: number, waiting: number } }, settings: { __typename?: 'Settings', system: { __typename?: 'SystemSettings', taskDeletePolicy: TaskDeletePolicy } } };

export type TaskSelectionSummariesQueryVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type TaskSelectionSummariesQuery = { __typename?: 'Query', taskSelection: { __typename?: 'TaskPage', sequence: number, streamId: string, items: Array<(
      { __typename?: 'TaskSummary' }
      & { ' $fragmentRefs'?: { 'TaskListSummaryFragment': TaskListSummaryFragment } }
    )> } };

export type TaskAttentionQueueQueryVariables = Exact<{ [key: string]: never; }>;


export type TaskAttentionQueueQuery = { __typename?: 'Query', taskAttentionQueue: { __typename?: 'TaskAttentionQueue', sequence: number, streamId: string, items: Array<{ __typename?: 'TaskSummary', id: string, version: string, revision: number, source: TaskSource, code: string, stage: TaskStage, stageStatus: TaskStageStatus, progress: number, createdAt: string, updatedAt: string }> } };

export type TaskDetailDocumentQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TaskDetailDocumentQuery = { __typename?: 'Query', taskDetailSnapshot: { __typename?: 'TaskDetailSnapshot', sequence: number, streamId: string, task?: { __typename?: 'Task', version: string, revision: number, sourcingMode: string, id: string, source: TaskSource, code: string, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, stageErrorCode?: string | null, stageErrorMessage?: string | null, torrentUrl: string, torrentName?: string | null, progress: number, qbittorrentState?: string | null, stallSeconds: number, stallCounting: boolean, deadScore: number, deadReasons: Array<string>, contentPath?: string | null, torrentHash?: string | null, savePath?: string | null, category?: string | null, tags?: string | null, downloadCompletedAt?: string | null, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, mojiSourcePath?: string | null, transferAction?: string | null, mojiTransferPath?: string | null, transferError?: string | null, stashIngestPhase?: string | null, stashGenerateJobId?: string | null, stashIdentifyJobId?: string | null, stashSceneIds: Array<string>, stashSceneUrl?: string | null, stashScanJobId?: string | null, stashScanPath?: string | null, stashScanError?: string | null, stashScanHint?: string | null, stashScanStartedAt?: string | null, createdAt: string, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null, film: { __typename?: 'TaskFilm', endpoint: string, sceneId: string, code: string, title: string, date: string, studio: string, performers: Array<string>, imageUrl: string, url: string, durationSeconds?: number | null, confirmationDigest: string }, files: Array<{ __typename?: 'TaskFile', index: number, path: string, size: number, kind: string, part: number, selected: boolean, reason: string }>, candidate: { __typename?: 'DownloadCandidate', title: string, tracker: string, infoHash: string, link: string, magnetUri: string, size: number, seeders: number, peers: number }, selectionReport?: { __typename?: 'ResourceSelectionReport', reportId?: string | null, canSelect?: boolean | null, groupName?: string | null, end: string, partial: boolean, evaluations: Array<{ __typename?: 'ResourceSelectionCandidate', candidateId?: string | null, recommended?: boolean | null, unavailableReason?: string | null, selected: boolean, tierName: string, title: string, size?: number | null, seeders?: number | null, status: string, reasons: Array<string>, excludedRules: Array<string> }> } | null, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> } | null } };

export type DeleteTaskDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  deleteStashScene?: Scalars['Boolean']['input'];
}>;


export type DeleteTaskDocumentMutation = { __typename?: 'Mutation', deleteTask: { __typename?: 'Task', id: string, source: TaskSource, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, code: string, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null } };

export type RetryTaskDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type RetryTaskDocumentMutation = { __typename?: 'Mutation', retryTask: { __typename?: 'Task', id: string, source: TaskSource, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, stageErrorCode?: string | null, stageErrorMessage?: string | null, code: string, progress: number, qbittorrentState?: string | null, stallSeconds: number, stallCounting: boolean, deadScore: number, deadReasons: Array<string>, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null, files: Array<{ __typename?: 'TaskFile', index: number, path: string, size: number, kind: string, part: number, selected: boolean, reason: string }> } };

export type RetryTasksDocumentMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type RetryTasksDocumentMutation = { __typename?: 'Mutation', retryTasks: { __typename?: 'TaskBatchPayload', batchId: string, summary: { __typename?: 'TaskBatchSummary', requestedCount: number, succeededCount: number, skippedCount: number, failedCount: number }, results: Array<{ __typename?: 'TaskBatchResult', taskId: string, status: TaskBatchStatus, reasonCode: string, task?: { __typename?: 'Task', id: string, source: TaskSource, code: string, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, progress: number, qbittorrentState?: string | null, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null } | null }> } };

export type DeleteTasksDocumentMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
  deleteStashScene?: Scalars['Boolean']['input'];
}>;


export type DeleteTasksDocumentMutation = { __typename?: 'Mutation', deleteTasks: { __typename?: 'TaskBatchPayload', batchId: string, summary: { __typename?: 'TaskBatchSummary', requestedCount: number, succeededCount: number, skippedCount: number, failedCount: number }, results: Array<{ __typename?: 'TaskBatchResult', taskId: string, status: TaskBatchStatus, reasonCode: string, task?: { __typename?: 'Task', id: string, code: string, stage: TaskStage, stageStatus: TaskStageStatus, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null } | null }> } };

export type ResolveBlockedSourcingTaskDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: ResolveBlockedSourcingTaskInput;
}>;


export type ResolveBlockedSourcingTaskDocumentMutation = { __typename?: 'Mutation', resolveBlockedSourcingTask: { __typename?: 'Task', id: string, revision: number, sourcingMode: string, source: TaskSource, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, stageErrorCode?: string | null, stageErrorMessage?: string | null, code: string, torrentUrl: string, torrentHash?: string | null, progress: number, qbittorrentState?: string | null, stallSeconds: number, stallCounting: boolean, deadScore: number, deadReasons: Array<string>, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null, files: Array<{ __typename?: 'TaskFile', index: number, path: string, size: number, kind: string, part: number, selected: boolean, reason: string }>, candidate: { __typename?: 'DownloadCandidate', title: string, tracker: string, infoHash: string, size: number, seeders: number, peers: number } } };

export type ResolveTaskFilesDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  videoIndices: Array<Scalars['Int']['input']> | Scalars['Int']['input'];
}>;


export type ResolveTaskFilesDocumentMutation = { __typename?: 'Mutation', resolveTaskFiles: { __typename?: 'Task', id: string, stage: TaskStage, stageStatus: TaskStageStatus, stageErrorCode?: string | null, stageErrorMessage?: string | null, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null, files: Array<{ __typename?: 'TaskFile', index: number, path: string, size: number, kind: string, part: number, selected: boolean, reason: string }> } };

export type TaskStashScenesDocumentQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TaskStashScenesDocumentQuery = { __typename?: 'Query', taskStashScenes: Array<{ __typename?: 'TaskStashScene', id: string, title: string, code: string, date: string, studio: string, performers: Array<string>, imageUrl?: string | null, url?: string | null }> };

export type RestartTaskSourcingDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type RestartTaskSourcingDocumentMutation = { __typename?: 'Mutation', restartTaskSourcing: { __typename?: 'Task', id: string, source: TaskSource, code: string, stage: TaskStage, stageStatus: TaskStageStatus, stageLabel: string, stageStatusLabel: string, stageErrorCode?: string | null, stageErrorMessage?: string | null, torrentUrl: string, torrentName?: string | null, progress: number, qbittorrentState?: string | null, stallSeconds: number, stallCounting: boolean, deadScore: number, deadReasons: Array<string>, contentPath?: string | null, torrentHash?: string | null, savePath?: string | null, category?: string | null, tags?: string | null, downloadCompletedAt?: string | null, sourcingCompletedAt?: string | null, ingestCompletedAt?: string | null, mojiSourcePath?: string | null, transferAction?: string | null, mojiTransferPath?: string | null, transferError?: string | null, stashIngestPhase?: string | null, stashGenerateJobId?: string | null, stashIdentifyJobId?: string | null, stashSceneIds: Array<string>, stashSceneUrl?: string | null, stashScanJobId?: string | null, stashScanPath?: string | null, stashScanError?: string | null, stashScanHint?: string | null, stashScanStartedAt?: string | null, createdAt: string, updatedAt: string, lastProgressAt?: string | null, sourcingLastCheckedAt?: string | null, sourcingNextCheckAt?: string | null, files: Array<{ __typename?: 'TaskFile', index: number, path: string, size: number, kind: string, part: number, selected: boolean, reason: string }>, candidate: { __typename?: 'DownloadCandidate', title: string, tracker: string, infoHash: string, link: string, magnetUri: string, size: number, seeders: number, peers: number }, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> } };

export type SelectTaskReportCandidateMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  reportId: Scalars['ID']['input'];
  candidateId: Scalars['ID']['input'];
  expectedRevision: Scalars['Long']['input'];
}>;


export type SelectTaskReportCandidateMutation = { __typename?: 'Mutation', selectTaskReportCandidate: { __typename?: 'Task', id: string, revision: number, stage: TaskStage, stageStatus: TaskStageStatus } };

export type TorrentSearchFieldsFragment = { __typename?: 'TorrentSearch', id: string, state: TorrentSearchState, revision: number, keywords: string, taskId?: string | null, filterInstanceIds: Array<string>, filterInstanceId?: string | null, candidateQuery: string, createdAt: string, updatedAt: string, expiresAt: string, finishedAt?: string | null, cancelRequested: boolean, partial: boolean, truncated: boolean, errorCode?: string | null, correlationId: string, total: number, offset: number, limit: number, sites: Array<{ __typename?: 'TorrentSearchSite', instanceId: string, name: string, kind?: IndexerSourceKind | null, state: TorrentSearchSiteState, candidateCount: number, results: number, cacheHit: boolean, fetchedAt?: string | null, elapsedMs: number, partial: boolean, truncated: boolean, errorCode?: string | null, correlationId?: string | null, retryAt?: string | null }>, candidates: Array<{ __typename?: 'TorrentSearchCandidate', id: string, instanceId: string, instanceName: string, kind: IndexerSourceKind, title: string, detailsUrl?: string | null, infoHash?: string | null, size?: number | null, seeders?: number | null, peers?: number | null, publishedAt?: string | null, categories: Array<number> }> } & { ' $fragmentName'?: 'TorrentSearchFieldsFragment' };

export type TorrentSearchQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  offset?: InputMaybe<Scalars['Int']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  sortBy?: InputMaybe<TorrentSearchSort>;
  instanceId?: InputMaybe<Scalars['ID']['input']>;
  candidateQuery?: InputMaybe<Scalars['String']['input']>;
  instanceIds?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type TorrentSearchQuery = { __typename?: 'Query', torrentSearch: (
    { __typename?: 'TorrentSearch' }
    & { ' $fragmentRefs'?: { 'TorrentSearchFieldsFragment': TorrentSearchFieldsFragment } }
  ) };

export type StartTorrentSearchMutationVariables = Exact<{
  input: StartTorrentSearchInput;
}>;


export type StartTorrentSearchMutation = { __typename?: 'Mutation', startTorrentSearch: (
    { __typename?: 'TorrentSearch', id: string }
    & { ' $fragmentRefs'?: { 'TorrentSearchFieldsFragment': TorrentSearchFieldsFragment } }
  ) };

export type CancelTorrentSearchMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type CancelTorrentSearchMutation = { __typename?: 'Mutation', cancelTorrentSearch: (
    { __typename?: 'TorrentSearch', id: string }
    & { ' $fragmentRefs'?: { 'TorrentSearchFieldsFragment': TorrentSearchFieldsFragment } }
  ) };

export type TorrentSearchEventsSubscriptionVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TorrentSearchEventsSubscription = { __typename?: 'Subscription', torrentSearchEvents: { __typename?: 'TorrentSearchEvent', streamId: string, sequence: number, searchId: string } };

export type PreviewTorrentSelectionMutationVariables = Exact<{
  input: PreviewTorrentSelectionInput;
}>;


export type PreviewTorrentSelectionMutation = { __typename?: 'Mutation', previewTorrentSelection: { __typename?: 'TorrentSelectionPreview', searchId: string, searchRevision: number, total: number, offset: number, limit: number, partial: boolean, evaluations: Array<{ __typename?: 'ResourceEvaluation', evidenceOmitted: number, groupName: string, tierName: string, candidateId?: string | null, title: string, status: string, preferred: boolean, reasons: Array<string>, unknownRules: Array<string>, evidence: Array<{ __typename?: 'ResourceEvidence', attribute: string, value: string, source: string, text: string }> }>, candidates: Array<{ __typename?: 'TorrentSearchCandidate', id: string, instanceId: string, instanceName: string, kind: IndexerSourceKind, title: string, detailsUrl?: string | null, infoHash?: string | null, size?: number | null, seeders?: number | null, peers?: number | null, publishedAt?: string | null, categories: Array<number> }> } };

export type ResolveTaskSourcingCandidateMutationVariables = Exact<{
  input: ResolveTaskSourcingCandidateInput;
}>;


export type ResolveTaskSourcingCandidateMutation = { __typename?: 'Mutation', resolveTaskSourcingCandidate: { __typename?: 'Task', id: string, code: string, stage: TaskStage, stageStatus: TaskStageStatus, revision: number, version: string, sourcingNextCheckAt?: string | null, stageErrorCode?: string | null, stageErrorMessage?: string | null, updatedAt: string } };

export type PrepareTorrentDownloadMutationVariables = Exact<{
  input: PrepareTorrentDownloadInput;
}>;


export type PrepareTorrentDownloadMutation = { __typename?: 'Mutation', prepareTorrentDownload: { __typename?: 'PreparedTorrentDownload', kind: PreparedTorrentDownloadKind, downloadUrl: string, expiresAt: string } };

export type ResourceRuleGroupsQueryVariables = Exact<{ [key: string]: never; }>;


export type ResourceRuleGroupsQuery = { __typename?: 'Query', settings: { __typename?: 'Settings', policies: { __typename?: 'AutomationSettings', torrentSelection: { __typename?: 'TorrentSelectionSettings', activeGroup: string, groups: Array<{ __typename?: 'ResourceRuleGroup', id: string, name: string }> } } } };

export type TrendingPageFieldsFragment = { __typename?: 'TrendingSceneConnection', batchId: string, page: number, totalPages: number, items: Array<{ __typename?: 'DiscoveredScene', key: string, taskId?: string | null, inLibrary?: boolean | null, stashSceneUrl?: string | null, upcomingState?: string | null, reviewStatus?: string | null, sceneId: string, stashBoxEndpoint: string, stashBoxName: string, title: string, durationSeconds?: number | null, code?: string | null, date?: string | null, studioName?: string | null, imageUrl?: string | null, url?: string | null, performerNames: Array<string>, derivedQuery: string }> } & { ' $fragmentName'?: 'TrendingPageFieldsFragment' };

export type TrendingScenesQueryVariables = Exact<{
  input: TrendingScenesInput;
}>;


export type TrendingScenesQuery = { __typename?: 'Query', trendingScenes: (
    { __typename?: 'TrendingSceneConnection' }
    & { ' $fragmentRefs'?: { 'TrendingPageFieldsFragment': TrendingPageFieldsFragment } }
  ) };

export type UpcomingReleasesQueryVariables = Exact<{
  input: UpcomingReleaseQueryInput;
}>;


export type UpcomingReleasesQuery = { __typename?: 'Query', upcomingReleases: { __typename?: 'UpcomingReleaseConnection', totalCount: number, page: number, pageSize: number, totalPages: number, subscribedCount: number, timezone: string, today: string, performers: Array<{ __typename?: 'UpcomingPerformer', id: string, name: string }>, items: Array<{ __typename?: 'UpcomingRelease', key: string, code: string, title: string, date: string, imageUrl: string, sourceUrl: string, state: string, decision: string, errorCode: string, metadataCheckedAt: string, performerNames: Array<string>, performers: Array<{ __typename?: 'UpcomingPerformer', id: string, name: string }>, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> }> } };

export type RefreshUpcomingReleaseMutationVariables = Exact<{
  key: Scalars['ID']['input'];
}>;


export type RefreshUpcomingReleaseMutation = { __typename?: 'Mutation', refreshUpcomingRelease: { __typename?: 'UpcomingRelease', key: string, code: string, title: string, date: string, imageUrl: string, sourceUrl: string, state: string, decision: string, errorCode: string, metadataCheckedAt: string, performerNames: Array<string>, performers: Array<{ __typename?: 'UpcomingPerformer', id: string, name: string }>, performerLinks: Array<{ __typename?: 'PerformerLink', name: string, stashPerformerId?: string | null }> } };

export const AccessKeyFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}}]} as unknown as DocumentNode<AccessKeyFieldsFragment, unknown>;
export const AccessSettingsFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"authenticationEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"username"}},{"kind":"Field","name":{"kind":"Name","value":"allowedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeys"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}}]} as unknown as DocumentNode<AccessSettingsFieldsFragment, unknown>;
export const TorrentFileBlockFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentFileBlockFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentFileBlock"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"reason"}},{"kind":"Field","name":{"kind":"Name","value":"targetHash"}},{"kind":"Field","name":{"kind":"Name","value":"targetPath"}},{"kind":"Field","name":{"kind":"Name","value":"otherHash"}},{"kind":"Field","name":{"kind":"Name","value":"otherName"}},{"kind":"Field","name":{"kind":"Name","value":"otherPath"}}]}}]} as unknown as DocumentNode<TorrentFileBlockFieldsFragment, unknown>;
export const TaskFilmFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskFilmFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskFilm"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studio"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"confirmationDigest"}}]}}]} as unknown as DocumentNode<TaskFilmFieldsFragment, unknown>;
export const TaskListSummaryFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}}]} as unknown as DocumentNode<TaskListSummaryFragment, unknown>;
export const HomeTaskFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"HomeTask"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskListSummary"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}}]} as unknown as DocumentNode<HomeTaskFragment, unknown>;
export const HomeSubscriptionCheckRunFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"HomeSubscriptionCheckRun"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"completedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"currentPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]} as unknown as DocumentNode<HomeSubscriptionCheckRunFieldsFragment, unknown>;
export const IndexerCacheStatusFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerCacheStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerCacheStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"ttlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"emptyTtlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"maxSizeMb"}},{"kind":"Field","name":{"kind":"Name","value":"entries"}},{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"activeRequests"}},{"kind":"Field","name":{"kind":"Name","value":"activeWaiters"}}]}}]} as unknown as DocumentNode<IndexerCacheStatusFieldsFragment, unknown>;
export const IndexerDefinitionPolicyFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionPolicyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionPolicy"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"checkIntervalHours"}},{"kind":"Field","name":{"kind":"Name","value":"autoUpdate"}}]}}]} as unknown as DocumentNode<IndexerDefinitionPolicyFieldsFragment, unknown>;
export const IndexerDefinitionJobFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<IndexerDefinitionJobFieldsFragment, unknown>;
export const IndexerDefinitionStatusFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"activeRevision"}},{"kind":"Field","name":{"kind":"Name","value":"previousRevision"}},{"kind":"Field","name":{"kind":"Name","value":"availableRevision"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"available"}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"checkErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"installed"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"engineVersion"}},{"kind":"Field","name":{"kind":"Name","value":"definitionCount"}},{"kind":"Field","name":{"kind":"Name","value":"installedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"job"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<IndexerDefinitionStatusFieldsFragment, unknown>;
export const IndexerLoginResultFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerLoginResult"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginReport"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"challenge"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"prompt"}},{"kind":"Field","name":{"kind":"Name","value":"imageData"}}]}}]}}]} as unknown as DocumentNode<IndexerLoginResultFragment, unknown>;
export const IndexerObservationFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}}]} as unknown as DocumentNode<IndexerObservationFieldsFragment, unknown>;
export const IndexerSettingFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}}]} as unknown as DocumentNode<IndexerSettingFieldsFragment, unknown>;
export const IndexerInstanceFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}}]} as unknown as DocumentNode<IndexerInstanceFieldsFragment, unknown>;
export const IndexerInstancesFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}}]} as unknown as DocumentNode<IndexerInstancesFieldsFragment, unknown>;
export const IndexerNetworkSettingsFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerNetworkSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerNetworkSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"flareSolverrMaxTimeoutMs"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"requestTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"siteTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"proxyEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUrl"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUsername"}},{"kind":"Field","name":{"kind":"Name","value":"proxyPasswordConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrUrl"}}]}}]} as unknown as DocumentNode<IndexerNetworkSettingsFieldsFragment, unknown>;
export const SubscriptionCheckFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"SubscriptionCheckFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"SubscriptionCheckRun"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"completedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"details"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"catalogStatus"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogSource"}},{"kind":"Field","name":{"kind":"Name","value":"catalogMode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogStopReason"}},{"kind":"Field","name":{"kind":"Name","value":"catalogPages"}},{"kind":"Field","name":{"kind":"Name","value":"catalogPagesWithResults"}},{"kind":"Field","name":{"kind":"Name","value":"catalogScenes"}},{"kind":"Field","name":{"kind":"Name","value":"catalogReleases"}},{"kind":"Field","name":{"kind":"Name","value":"newCount"}},{"kind":"Field","name":{"kind":"Name","value":"knownCount"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingCount"}},{"kind":"Field","name":{"kind":"Name","value":"inLibraryCount"}},{"kind":"Field","name":{"kind":"Name","value":"queuedCount"}},{"kind":"Field","name":{"kind":"Name","value":"reviewCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"creationFailedCount"}},{"kind":"Field","name":{"kind":"Name","value":"retryTotal"}},{"kind":"Field","name":{"kind":"Name","value":"retryAttempted"}},{"kind":"Field","name":{"kind":"Name","value":"retrySucceeded"}},{"kind":"Field","name":{"kind":"Name","value":"retryFailed"}},{"kind":"Field","name":{"kind":"Name","value":"retryDeferred"}},{"kind":"Field","name":{"kind":"Name","value":"omittedResults"}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"outcome"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"nextRetryAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SubscriptionCheckFieldsFragment, unknown>;
export const PerformerBatchFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"PerformerBatchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"PerformerBatchPayload"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"state"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<PerformerBatchFieldsFragment, unknown>;
export const TorrentSearchFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentSearchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSearch"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"keywords"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceIds"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceId"}},{"kind":"Field","name":{"kind":"Name","value":"candidateQuery"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cancelRequested"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"candidateCount"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"cacheHit"}},{"kind":"Field","name":{"kind":"Name","value":"fetchedAt"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidates"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceName"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detailsUrl"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"publishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}}]}}]}}]} as unknown as DocumentNode<TorrentSearchFieldsFragment, unknown>;
export const TrendingPageFieldsFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TrendingPageFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TrendingSceneConnection"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"inLibrary"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingState"}},{"kind":"Field","name":{"kind":"Name","value":"reviewStatus"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoint"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxName"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studioName"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"derivedQuery"}}]}}]}}]} as unknown as DocumentNode<TrendingPageFieldsFragment, unknown>;
export const AccessSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"AccessSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"accessSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessSettingsFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"authenticationEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"username"}},{"kind":"Field","name":{"kind":"Name","value":"allowedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeys"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}}]} as unknown as DocumentNode<AccessSettingsQuery, AccessSettingsQueryVariables>;
export const UpdateAccountCredentialsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateAccountCredentials"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateAccountCredentialsInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateAccountCredentials"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessSettingsFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"authenticationEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"username"}},{"kind":"Field","name":{"kind":"Name","value":"allowedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeys"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}}]} as unknown as DocumentNode<UpdateAccountCredentialsMutation, UpdateAccountCredentialsMutationVariables>;
export const UpdateAccessOriginsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateAccessOrigins"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"origins"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateAccessOrigins"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"origins"},"value":{"kind":"Variable","name":{"kind":"Name","value":"origins"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessSettingsFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"authenticationEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"username"}},{"kind":"Field","name":{"kind":"Name","value":"allowedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeys"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}}]} as unknown as DocumentNode<UpdateAccessOriginsMutation, UpdateAccessOriginsMutationVariables>;
export const CreateApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateAPIKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"name"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createAPIKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"name"},"value":{"kind":"Variable","name":{"kind":"Name","value":"name"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"apiKey"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}}]} as unknown as DocumentNode<CreateApiKeyMutation, CreateApiKeyMutationVariables>;
export const RenameApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RenameAPIKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"name"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"renameAPIKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"name"},"value":{"kind":"Variable","name":{"kind":"Name","value":"name"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"AccessKeyFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"AccessKeyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"AccessAPIKey"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"maskedKey"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}}]}}]} as unknown as DocumentNode<RenameApiKeyMutation, RenameApiKeyMutationVariables>;
export const DeleteApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteAPIKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteAPIKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteApiKeyMutation, DeleteApiKeyMutationVariables>;
export const DownloaderDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DownloaderDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"offset"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}},"defaultValue":{"kind":"IntValue","value":"0"}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"limit"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}},"defaultValue":{"kind":"IntValue","value":"50"}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"search"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"taskId"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"attentionOnly"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}},"defaultValue":{"kind":"BooleanValue","value":false}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"sort"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSort"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"direction"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"SortDirection"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"downloader"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"offset"},"value":{"kind":"Variable","name":{"kind":"Name","value":"offset"}}},{"kind":"Argument","name":{"kind":"Name","value":"limit"},"value":{"kind":"Variable","name":{"kind":"Name","value":"limit"}}},{"kind":"Argument","name":{"kind":"Name","value":"search"},"value":{"kind":"Variable","name":{"kind":"Name","value":"search"}}},{"kind":"Argument","name":{"kind":"Name","value":"taskId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"taskId"}}},{"kind":"Argument","name":{"kind":"Name","value":"attentionOnly"},"value":{"kind":"Variable","name":{"kind":"Name","value":"attentionOnly"}}},{"kind":"Argument","name":{"kind":"Name","value":"sort"},"value":{"kind":"Variable","name":{"kind":"Name","value":"sort"}}},{"kind":"Argument","name":{"kind":"Name","value":"direction"},"value":{"kind":"Variable","name":{"kind":"Name","value":"direction"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"checkedAt"}},{"kind":"Field","name":{"kind":"Name","value":"connected"}},{"kind":"Field","name":{"kind":"Name","value":"stale"}},{"kind":"Field","name":{"kind":"Name","value":"storageAvailable"}},{"kind":"Field","name":{"kind":"Name","value":"cleanup"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}},{"kind":"Field","name":{"kind":"Name","value":"fileBlock"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentFileBlockFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"freeSpace"}},{"kind":"Field","name":{"kind":"Name","value":"downloadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"uploadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"downloadLimit"}},{"kind":"Field","name":{"kind":"Name","value":"uploadLimit"}},{"kind":"Field","name":{"kind":"Name","value":"connectionStatus"}},{"kind":"Field","name":{"kind":"Name","value":"dhtNodes"}},{"kind":"Field","name":{"kind":"Name","value":"completedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"remainingBytes"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"attentionCount"}},{"kind":"Field","name":{"kind":"Name","value":"policy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"deleteFiles"}},{"kind":"Field","name":{"kind":"Name","value":"afterIngest"}},{"kind":"Field","name":{"kind":"Name","value":"capacityEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"minFreeGb"}},{"kind":"Field","name":{"kind":"Name","value":"capacityOrder"}}]}},{"kind":"Field","name":{"kind":"Name","value":"torrents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hash"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"present"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"taskCode"}},{"kind":"Field","name":{"kind":"Name","value":"associationConflict"}},{"kind":"Field","name":{"kind":"Name","value":"managementTagMissing"}},{"kind":"Field","name":{"kind":"Name","value":"taskCompleted"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"canDeleteFiles"}},{"kind":"Field","name":{"kind":"Name","value":"fileBlock"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentFileBlockFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"downloadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"uploadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"completedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"downloaded"}},{"kind":"Field","name":{"kind":"Name","value":"uploaded"}},{"kind":"Field","name":{"kind":"Name","value":"ratio"}},{"kind":"Field","name":{"kind":"Name","value":"seedingSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"eta"}},{"kind":"Field","name":{"kind":"Name","value":"seeds"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"seedsTotal"}},{"kind":"Field","name":{"kind":"Name","value":"peersTotal"}},{"kind":"Field","name":{"kind":"Name","value":"activeSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"lastSeenCompleteAt"}},{"kind":"Field","name":{"kind":"Name","value":"availability"}},{"kind":"Field","name":{"kind":"Name","value":"savePath"}},{"kind":"Field","name":{"kind":"Name","value":"category"}},{"kind":"Field","name":{"kind":"Name","value":"tags"}},{"kind":"Field","name":{"kind":"Name","value":"lastSeenAt"}},{"kind":"Field","name":{"kind":"Name","value":"removedAt"}},{"kind":"Field","name":{"kind":"Name","value":"removalReason"}},{"kind":"Field","name":{"kind":"Name","value":"cleanupError"}},{"kind":"Field","name":{"kind":"Name","value":"needsAttention"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentFileBlockFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentFileBlock"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"reason"}},{"kind":"Field","name":{"kind":"Name","value":"targetHash"}},{"kind":"Field","name":{"kind":"Name","value":"targetPath"}},{"kind":"Field","name":{"kind":"Name","value":"otherHash"}},{"kind":"Field","name":{"kind":"Name","value":"otherName"}},{"kind":"Field","name":{"kind":"Name","value":"otherPath"}}]}}]} as unknown as DocumentNode<DownloaderDocumentQuery, DownloaderDocumentQueryVariables>;
export const RefreshDownloaderDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RefreshDownloaderDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"refreshDownloader"}}]}}]} as unknown as DocumentNode<RefreshDownloaderDocumentMutation, RefreshDownloaderDocumentMutationVariables>;
export const UpdateDownloaderPolicyDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateDownloaderPolicyDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"DownloaderPolicyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateDownloaderPolicy"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"deleteFiles"}},{"kind":"Field","name":{"kind":"Name","value":"afterIngest"}},{"kind":"Field","name":{"kind":"Name","value":"capacityEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"minFreeGb"}},{"kind":"Field","name":{"kind":"Name","value":"capacityOrder"}}]}}]}}]} as unknown as DocumentNode<UpdateDownloaderPolicyDocumentMutation, UpdateDownloaderPolicyDocumentMutationVariables>;
export const ControlTorrentDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ControlTorrentDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"hash"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"action"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentAction"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"controlTorrent"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"hash"},"value":{"kind":"Variable","name":{"kind":"Name","value":"hash"}}},{"kind":"Argument","name":{"kind":"Name","value":"action"},"value":{"kind":"Variable","name":{"kind":"Name","value":"action"}}}]}]}}]} as unknown as DocumentNode<ControlTorrentDocumentMutation, ControlTorrentDocumentMutationVariables>;
export const SetDownloaderSpeedLimitDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SetDownloaderSpeedLimitDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"upload"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"kibPerSecond"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setDownloaderSpeedLimit"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"upload"},"value":{"kind":"Variable","name":{"kind":"Name","value":"upload"}}},{"kind":"Argument","name":{"kind":"Name","value":"kibPerSecond"},"value":{"kind":"Variable","name":{"kind":"Name","value":"kibPerSecond"}}}]}]}}]} as unknown as DocumentNode<SetDownloaderSpeedLimitDocumentMutation, SetDownloaderSpeedLimitDocumentMutationVariables>;
export const DownloaderSummaryDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DownloaderSummaryDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"downloader"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"checkedAt"}},{"kind":"Field","name":{"kind":"Name","value":"connected"}},{"kind":"Field","name":{"kind":"Name","value":"stale"}},{"kind":"Field","name":{"kind":"Name","value":"storageAvailable"}},{"kind":"Field","name":{"kind":"Name","value":"cleanup"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}},{"kind":"Field","name":{"kind":"Name","value":"fileBlock"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentFileBlockFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"freeSpace"}},{"kind":"Field","name":{"kind":"Name","value":"downloadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"uploadSpeed"}},{"kind":"Field","name":{"kind":"Name","value":"completedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"remainingBytes"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"attentionCount"}},{"kind":"Field","name":{"kind":"Name","value":"connectionStatus"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentFileBlockFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentFileBlock"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"reason"}},{"kind":"Field","name":{"kind":"Name","value":"targetHash"}},{"kind":"Field","name":{"kind":"Name","value":"targetPath"}},{"kind":"Field","name":{"kind":"Name","value":"otherHash"}},{"kind":"Field","name":{"kind":"Name","value":"otherName"}},{"kind":"Field","name":{"kind":"Name","value":"otherPath"}}]}}]} as unknown as DocumentNode<DownloaderSummaryDocumentQuery, DownloaderSummaryDocumentQueryVariables>;
export const DownloaderSettingsDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DownloaderSettingsDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"downloader"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stale"}},{"kind":"Field","name":{"kind":"Name","value":"downloadLimit"}},{"kind":"Field","name":{"kind":"Name","value":"uploadLimit"}},{"kind":"Field","name":{"kind":"Name","value":"storageAvailable"}},{"kind":"Field","name":{"kind":"Name","value":"policy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"deleteFiles"}},{"kind":"Field","name":{"kind":"Name","value":"afterIngest"}},{"kind":"Field","name":{"kind":"Name","value":"capacityEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"minFreeGb"}},{"kind":"Field","name":{"kind":"Name","value":"capacityOrder"}}]}}]}}]}}]} as unknown as DocumentNode<DownloaderSettingsDocumentQuery, DownloaderSettingsDocumentQueryVariables>;
export const DownloaderTransferPreferencesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DownloaderTransferPreferencesDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"downloaderTransferPreferences"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"queueingEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveDownloads"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveUploads"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveTorrents"}},{"kind":"Field","name":{"kind":"Name","value":"dontCountSlowTorrents"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentDlRateThreshold"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentUlRateThreshold"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentInactiveTimer"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatioEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatio"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatioAction"}},{"kind":"Field","name":{"kind":"Name","value":"maxSeedingTimeEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxSeedingTime"}},{"kind":"Field","name":{"kind":"Name","value":"maxInactiveSeedingTimeEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxInactiveSeedingTime"}},{"kind":"Field","name":{"kind":"Name","value":"shareLimitMode"}}]}}]}}]} as unknown as DocumentNode<DownloaderTransferPreferencesDocumentQuery, DownloaderTransferPreferencesDocumentQueryVariables>;
export const UpdateDownloaderTransferPreferencesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateDownloaderTransferPreferencesDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"DownloaderTransferPreferencesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateDownloaderTransferPreferences"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"queueingEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveDownloads"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveUploads"}},{"kind":"Field","name":{"kind":"Name","value":"maxActiveTorrents"}},{"kind":"Field","name":{"kind":"Name","value":"dontCountSlowTorrents"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentDlRateThreshold"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentUlRateThreshold"}},{"kind":"Field","name":{"kind":"Name","value":"slowTorrentInactiveTimer"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatioEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatio"}},{"kind":"Field","name":{"kind":"Name","value":"maxRatioAction"}},{"kind":"Field","name":{"kind":"Name","value":"maxSeedingTimeEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxSeedingTime"}},{"kind":"Field","name":{"kind":"Name","value":"maxInactiveSeedingTimeEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxInactiveSeedingTime"}},{"kind":"Field","name":{"kind":"Name","value":"shareLimitMode"}}]}}]}}]} as unknown as DocumentNode<UpdateDownloaderTransferPreferencesDocumentMutation, UpdateDownloaderTransferPreferencesDocumentMutationVariables>;
export const TorrentPiecesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TorrentPiecesDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"hash"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"torrentPieces"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"hash"},"value":{"kind":"Variable","name":{"kind":"Name","value":"hash"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hash"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"observedAt"}},{"kind":"Field","name":{"kind":"Name","value":"buckets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"missing"}},{"kind":"Field","name":{"kind":"Name","value":"downloading"}},{"kind":"Field","name":{"kind":"Name","value":"downloaded"}}]}}]}}]}}]} as unknown as DocumentNode<TorrentPiecesDocumentQuery, TorrentPiecesDocumentQueryVariables>;
export const TaskFilmSourcesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskFilmSources"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskFilmSources"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"endpoint"}}]}}]}}]} as unknown as DocumentNode<TaskFilmSourcesQuery, TaskFilmSourcesQueryVariables>;
export const TaskFilmCandidatesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskFilmCandidates"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TaskFilmSearchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskFilmCandidates"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskFilmFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskFilmFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskFilm"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studio"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"confirmationDigest"}}]}}]} as unknown as DocumentNode<TaskFilmCandidatesQuery, TaskFilmCandidatesQueryVariables>;
export const ConfirmedTaskFilmDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ConfirmedTaskFilm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"endpoint"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"sceneId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskFilm"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"endpoint"},"value":{"kind":"Variable","name":{"kind":"Name","value":"endpoint"}}},{"kind":"Argument","name":{"kind":"Name","value":"sceneId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"sceneId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskFilmFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskFilmFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskFilm"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studio"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"confirmationDigest"}}]}}]} as unknown as DocumentNode<ConfirmedTaskFilmQuery, ConfirmedTaskFilmQueryVariables>;
export const CreateFilmTaskDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateFilmTask"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateFilmTaskInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createFilmTask"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}}]}}]}}]} as unknown as DocumentNode<CreateFilmTaskMutation, CreateFilmTaskMutationVariables>;
export const HomeIndexerSummaryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HomeIndexerSummary"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"hours"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},"defaultValue":{"kind":"IntValue","value":"72"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"homeIndexerSummary"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"hours"},"value":{"kind":"Variable","name":{"kind":"Name","value":"hours"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"statisticsErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"statistics"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"windowStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"windowEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"searches"}},{"kind":"Field","name":{"kind":"Name","value":"successRate"}},{"kind":"Field","name":{"kind":"Name","value":"averageElapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"records"}}]}}]}}]}}]} as unknown as DocumentNode<HomeIndexerSummaryQuery, HomeIndexerSummaryQueryVariables>;
export const HomePageDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HomePageDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stash"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"homeOverview"},"name":{"kind":"Name","value":"homeTaskSnapshot"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"attention"}},{"kind":"Field","name":{"kind":"Name","value":"active"}},{"kind":"Field","name":{"kind":"Name","value":"waiting"}},{"kind":"Field","name":{"kind":"Name","value":"completedLast24Hours"}},{"kind":"Field","name":{"kind":"Name","value":"attentionTasks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeTask"}}]}},{"kind":"Field","name":{"kind":"Name","value":"activeTasks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeTask"}}]}},{"kind":"Field","name":{"kind":"Name","value":"recentTasks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeTask"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"HomeTask"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskListSummary"}}]}}]} as unknown as DocumentNode<HomePageDocumentQuery, HomePageDocumentQueryVariables>;
export const HomeSubscriptionSummaryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HomeSubscriptionSummary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"homeSubscriptionSummary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"attention"}},{"kind":"Field","name":{"kind":"Name","value":"unchecked"}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"attentionPerformerIds"}}]}}]}}]} as unknown as DocumentNode<HomeSubscriptionSummaryQuery, HomeSubscriptionSummaryQueryVariables>;
export const HomeSubscriptionChecksDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HomeSubscriptionChecks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"homeSubscriptionChecks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"nextRunAt"}},{"kind":"Field","name":{"kind":"Name","value":"activeCount"}},{"kind":"Field","name":{"kind":"Name","value":"latestScheduled"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"latestFinishedScheduled"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"statistics"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"runCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"activeRuns"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"recentRuns"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"HomeSubscriptionCheckRun"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"completedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"currentPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]} as unknown as DocumentNode<HomeSubscriptionChecksQuery, HomeSubscriptionChecksQueryVariables>;
export const HomeServiceStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HomeServiceStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settingsStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stash"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"ready"}}]}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"ready"}}]}},{"kind":"Field","name":{"kind":"Name","value":"ingest"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingMojiScanCount"}},{"kind":"Field","name":{"kind":"Name","value":"okAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}}]}}]}}]}}]} as unknown as DocumentNode<HomeServiceStatusQuery, HomeServiceStatusQueryVariables>;
export const IndexerCacheStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerCacheStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerCacheStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerCacheStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerCacheStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerCacheStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"ttlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"emptyTtlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"maxSizeMb"}},{"kind":"Field","name":{"kind":"Name","value":"entries"}},{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"activeRequests"}},{"kind":"Field","name":{"kind":"Name","value":"activeWaiters"}}]}}]} as unknown as DocumentNode<IndexerCacheStatusQuery, IndexerCacheStatusQueryVariables>;
export const ClearIndexerSearchCacheDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ClearIndexerSearchCache"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"instanceId"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"clearIndexerSearchCache"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"instanceId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"instanceId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerCacheStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerCacheStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerCacheStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"ttlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"emptyTtlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"maxSizeMb"}},{"kind":"Field","name":{"kind":"Name","value":"entries"}},{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"activeRequests"}},{"kind":"Field","name":{"kind":"Name","value":"activeWaiters"}}]}}]} as unknown as DocumentNode<ClearIndexerSearchCacheMutation, ClearIndexerSearchCacheMutationVariables>;
export const UpdateIndexerSearchCacheDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIndexerSearchCache"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSearchCachePatchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIndexerSearchCache"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerCacheStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerCacheStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerCacheStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"ttlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"emptyTtlSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"maxSizeMb"}},{"kind":"Field","name":{"kind":"Name","value":"entries"}},{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"activeRequests"}},{"kind":"Field","name":{"kind":"Name","value":"activeWaiters"}}]}}]} as unknown as DocumentNode<UpdateIndexerSearchCacheMutation, UpdateIndexerSearchCacheMutationVariables>;
export const TestIndexerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"TestIndexer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TestIndexerInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"testIndexer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"stages"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}}]}}]}}]}}]} as unknown as DocumentNode<TestIndexerMutation, TestIndexerMutationVariables>;
export const IndexerCheckActivityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"IndexerCheckActivity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"clientId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerCheckActivity"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"clientId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"clientId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"state"}}]}}]}}]} as unknown as DocumentNode<IndexerCheckActivitySubscription, IndexerCheckActivitySubscriptionVariables>;
export const IndexerDefinitionPolicyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerDefinitionPolicy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDefinitionPolicy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionPolicyFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionPolicyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionPolicy"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"checkIntervalHours"}},{"kind":"Field","name":{"kind":"Name","value":"autoUpdate"}}]}}]} as unknown as DocumentNode<IndexerDefinitionPolicyQuery, IndexerDefinitionPolicyQueryVariables>;
export const UpdateIndexerDefinitionPolicyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIndexerDefinitionPolicy"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionPolicyPatchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIndexerDefinitionPolicy"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionPolicyFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionPolicyFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionPolicy"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"checkIntervalHours"}},{"kind":"Field","name":{"kind":"Name","value":"autoUpdate"}}]}}]} as unknown as DocumentNode<UpdateIndexerDefinitionPolicyMutation, UpdateIndexerDefinitionPolicyMutationVariables>;
export const IndexerDefinitionStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerDefinitionStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDefinitionStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"activeRevision"}},{"kind":"Field","name":{"kind":"Name","value":"previousRevision"}},{"kind":"Field","name":{"kind":"Name","value":"availableRevision"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"available"}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"checkErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"installed"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"engineVersion"}},{"kind":"Field","name":{"kind":"Name","value":"definitionCount"}},{"kind":"Field","name":{"kind":"Name","value":"installedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"job"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}}]} as unknown as DocumentNode<IndexerDefinitionStatusQuery, IndexerDefinitionStatusQueryVariables>;
export const IndexerDefinitionUpdateDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerDefinitionUpdate"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDefinitionUpdate"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<IndexerDefinitionUpdateQuery, IndexerDefinitionUpdateQueryVariables>;
export const CheckIndexerDefinitionUpdateDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CheckIndexerDefinitionUpdate"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"checkIndexerDefinitionUpdate"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"activeRevision"}},{"kind":"Field","name":{"kind":"Name","value":"previousRevision"}},{"kind":"Field","name":{"kind":"Name","value":"availableRevision"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"available"}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"checkErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"installed"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"engineVersion"}},{"kind":"Field","name":{"kind":"Name","value":"definitionCount"}},{"kind":"Field","name":{"kind":"Name","value":"installedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"job"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}}]} as unknown as DocumentNode<CheckIndexerDefinitionUpdateMutation, CheckIndexerDefinitionUpdateMutationVariables>;
export const InstallIndexerDefinitionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"InstallIndexerDefinitions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionChangeInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"installIndexerDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<InstallIndexerDefinitionsMutation, InstallIndexerDefinitionsMutationVariables>;
export const UpdateIndexerDefinitionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIndexerDefinitions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionChangeInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIndexerDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<UpdateIndexerDefinitionsMutation, UpdateIndexerDefinitionsMutationVariables>;
export const RollbackIndexerDefinitionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RollbackIndexerDefinitions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionChangeInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"rollbackIndexerDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<RollbackIndexerDefinitionsMutation, RollbackIndexerDefinitionsMutationVariables>;
export const RepairIndexerDefinitionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RepairIndexerDefinitions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionChangeInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"repairIndexerDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<RepairIndexerDefinitionsMutation, RepairIndexerDefinitionsMutationVariables>;
export const CancelIndexerDefinitionUpdateDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CancelIndexerDefinitionUpdate"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cancelIndexerDefinitionUpdate"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}}]} as unknown as DocumentNode<CancelIndexerDefinitionUpdateMutation, CancelIndexerDefinitionUpdateMutationVariables>;
export const IndexerDefinitionEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"IndexerDefinitionEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDefinitionEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionJobFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionJob"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"targetRevision"}},{"kind":"Field","name":{"kind":"Name","value":"expectedActiveRevision"}},{"kind":"Field","name":{"kind":"Name","value":"downloadedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerDefinitionStatusFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionStatus"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"activeRevision"}},{"kind":"Field","name":{"kind":"Name","value":"previousRevision"}},{"kind":"Field","name":{"kind":"Name","value":"availableRevision"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"available"}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"checkErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"installed"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"schemaVersion"}},{"kind":"Field","name":{"kind":"Name","value":"engineVersion"}},{"kind":"Field","name":{"kind":"Name","value":"definitionCount"}},{"kind":"Field","name":{"kind":"Name","value":"installedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"job"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerDefinitionJobFields"}}]}}]}}]} as unknown as DocumentNode<IndexerDefinitionEventsSubscription, IndexerDefinitionEventsSubscriptionVariables>;
export const IndexerEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"IndexerEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}}]}}]}}]} as unknown as DocumentNode<IndexerEventsSubscription, IndexerEventsSubscriptionVariables>;
export const BeginIndexerLoginDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"BeginIndexerLogin"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"beginIndexerLogin"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerLoginResult"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerLoginResult"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginReport"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"challenge"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"prompt"}},{"kind":"Field","name":{"kind":"Name","value":"imageData"}}]}}]}}]} as unknown as DocumentNode<BeginIndexerLoginMutation, BeginIndexerLoginMutationVariables>;
export const AnswerIndexerChallengeDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"AnswerIndexerChallenge"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginInput"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"answer"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"answerIndexerChallenge"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}},{"kind":"Argument","name":{"kind":"Name","value":"answer"},"value":{"kind":"Variable","name":{"kind":"Name","value":"answer"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerLoginResult"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerLoginResult"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginReport"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"challenge"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"prompt"}},{"kind":"Field","name":{"kind":"Name","value":"imageData"}}]}}]}}]} as unknown as DocumentNode<AnswerIndexerChallengeMutation, AnswerIndexerChallengeMutationVariables>;
export const CancelIndexerLoginDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CancelIndexerLogin"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cancelIndexerLogin"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<CancelIndexerLoginMutation, CancelIndexerLoginMutationVariables>;
export const IndexerLoginDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerLogin"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerLogin"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerLoginResult"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerLoginResult"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerLoginReport"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"challenge"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"prompt"}},{"kind":"Field","name":{"kind":"Name","value":"imageData"}}]}}]}}]} as unknown as DocumentNode<IndexerLoginQuery, IndexerLoginQueryVariables>;
export const IndexerDefinitionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerDefinitions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDefinitionFilterInput"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"digest"}},{"kind":"Field","name":{"kind":"Name","value":"links"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"warnings"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}}]} as unknown as DocumentNode<IndexerDefinitionsQuery, IndexerDefinitionsQueryVariables>;
export const IndexerInstancesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerInstances"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerInstances"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstancesFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]} as unknown as DocumentNode<IndexerInstancesQuery, IndexerInstancesQueryVariables>;
export const AddBuiltinIndexerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"AddBuiltinIndexer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"BuiltinIndexerInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"addBuiltinIndexer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"instance"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}}]} as unknown as DocumentNode<AddBuiltinIndexerMutation, AddBuiltinIndexerMutationVariables>;
export const UpdateBuiltinIndexerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateBuiltinIndexer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"BuiltinIndexerPatchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateBuiltinIndexer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"instance"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}}]} as unknown as DocumentNode<UpdateBuiltinIndexerMutation, UpdateBuiltinIndexerMutationVariables>;
export const RemoveBuiltinIndexerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RemoveBuiltinIndexer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"removeBuiltinIndexer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstancesFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]} as unknown as DocumentNode<RemoveBuiltinIndexerMutation, RemoveBuiltinIndexerMutationVariables>;
export const SetIndexerEnabledDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SetIndexerEnabled"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"enabled"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setIndexerEnabled"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"enabled"},"value":{"kind":"Variable","name":{"kind":"Name","value":"enabled"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstancesFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]} as unknown as DocumentNode<SetIndexerEnabledMutation, SetIndexerEnabledMutationVariables>;
export const ReorderIndexersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ReorderIndexers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"reorderIndexers"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstancesFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]} as unknown as DocumentNode<ReorderIndexersMutation, ReorderIndexersMutationVariables>;
export const RefreshJackettIndexersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RefreshJackettIndexers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"refreshJackettIndexers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstancesFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerObservationFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerObservation"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerSettingFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerSetting"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"label"}},{"kind":"Field","name":{"kind":"Name","value":"secret"}},{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"value"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"defaultValue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"string"}},{"kind":"Field","name":{"kind":"Name","value":"boolean"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"label"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstanceFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstance"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"recent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"failures"}},{"kind":"Field","name":{"kind":"Name","value":"latestFailed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"health"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"search"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fetch"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerObservationFields"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"connectionRevision"}},{"kind":"Field","name":{"kind":"Name","value":"siteUrl"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"privacy"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"loginSupported"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"definitionId"}},{"kind":"Field","name":{"kind":"Name","value":"baseUrl"}},{"kind":"Field","name":{"kind":"Name","value":"trustedOrigins"}},{"kind":"Field","name":{"kind":"Name","value":"ruleDigest"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"modes"}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerSettingFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerInstancesFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerInstances"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"jackettCatalogStale"}},{"kind":"Field","name":{"kind":"Name","value":"healthErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"ruleErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"jackettEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"order"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerInstanceFields"}}]}}]}}]} as unknown as DocumentNode<RefreshJackettIndexersMutation, RefreshJackettIndexersMutationVariables>;
export const IndexerDiagnosticsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerDiagnostics"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerDiagnosticFilterInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerDiagnostics"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"hasMore"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"executed"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedKnown"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"operation"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"searchId"}},{"kind":"Field","name":{"kind":"Name","value":"resourceId"}},{"kind":"Field","name":{"kind":"Name","value":"configRevision"}},{"kind":"Field","name":{"kind":"Name","value":"bundleRevision"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"mode"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"cacheHit"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"issueCount"}},{"kind":"Field","name":{"kind":"Name","value":"httpStatus"}}]}}]}}]}}]} as unknown as DocumentNode<IndexerDiagnosticsQuery, IndexerDiagnosticsQueryVariables>;
export const IndexerNetworkSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerNetworkSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerNetworkSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerNetworkSettingsFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerNetworkSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerNetworkSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"flareSolverrMaxTimeoutMs"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"requestTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"siteTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"proxyEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUrl"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUsername"}},{"kind":"Field","name":{"kind":"Name","value":"proxyPasswordConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrUrl"}}]}}]} as unknown as DocumentNode<IndexerNetworkSettingsQuery, IndexerNetworkSettingsQueryVariables>;
export const UpdateIndexerNetworkDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIndexerNetwork"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerNetworkPatchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIndexerNetwork"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"IndexerNetworkSettingsFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"IndexerNetworkSettingsFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"IndexerNetworkSettings"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"flareSolverrMaxTimeoutMs"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"requestTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"siteTimeoutSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"proxyEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUrl"}},{"kind":"Field","name":{"kind":"Name","value":"proxyUsername"}},{"kind":"Field","name":{"kind":"Name","value":"proxyPasswordConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrEnabled"}},{"kind":"Field","name":{"kind":"Name","value":"flareSolverrUrl"}}]}}]} as unknown as DocumentNode<UpdateIndexerNetworkMutation, UpdateIndexerNetworkMutationVariables>;
export const LocalSearchDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"LocalSearch"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"source"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"LocalSearchSource"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"page"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"localSearch"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"source"},"value":{"kind":"Variable","name":{"kind":"Name","value":"source"}}},{"kind":"Argument","name":{"kind":"Name","value":"page"},"value":{"kind":"Variable","name":{"kind":"Name","value":"page"}}},{"kind":"Argument","name":{"kind":"Name","value":"pageSize"},"value":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"issues"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"identities"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"taskHref"}},{"kind":"Field","name":{"kind":"Name","value":"torrentHref"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"associationConflict"}},{"kind":"Field","name":{"kind":"Name","value":"stashHref"}},{"kind":"Field","name":{"kind":"Name","value":"reviewKey"}},{"kind":"Field","name":{"kind":"Name","value":"reviewStatus"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingKey"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingState"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detail"}},{"kind":"Field","name":{"kind":"Name","value":"image"}},{"kind":"Field","name":{"kind":"Name","value":"href"}},{"kind":"Field","name":{"kind":"Name","value":"external"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"task"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}}]}}]}}]}}]}}]} as unknown as DocumentNode<LocalSearchQuery, LocalSearchQueryVariables>;
export const LogEventsDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"LogEventsDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"logEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"entry"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"time"}},{"kind":"Field","name":{"kind":"Name","value":"level"}},{"kind":"Field","name":{"kind":"Name","value":"message"}}]}}]}}]}}]} as unknown as DocumentNode<LogEventsDocumentSubscription, LogEventsDocumentSubscriptionVariables>;
export const InterfaceSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"InterfaceSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"system"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"developerMode"}},{"kind":"Field","name":{"kind":"Name","value":"effectiveTimezone"}},{"kind":"Field","name":{"kind":"Name","value":"systemTimezone"}}]}}]}}]}}]} as unknown as DocumentNode<InterfaceSettingsQuery, InterfaceSettingsQueryVariables>;
export const DatabasePerformanceDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"DatabasePerformanceDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"databasePerformance"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sampledAt"}},{"kind":"Field","name":{"kind":"Name","value":"intervalSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"databases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"databaseBytes"}},{"kind":"Field","name":{"kind":"Name","value":"walBytes"}},{"kind":"Field","name":{"kind":"Name","value":"freeBytes"}},{"kind":"Field","name":{"kind":"Name","value":"writeAttempts"}},{"kind":"Field","name":{"kind":"Name","value":"writeErrors"}},{"kind":"Field","name":{"kind":"Name","value":"busyRetries"}},{"kind":"Field","name":{"kind":"Name","value":"queueRejected"}},{"kind":"Field","name":{"kind":"Name","value":"queueCanceled"}},{"kind":"Field","name":{"kind":"Name","value":"queued"}},{"kind":"Field","name":{"kind":"Name","value":"queueCapacity"}},{"kind":"Field","name":{"kind":"Name","value":"writesPerSecond"}},{"kind":"Field","name":{"kind":"Name","value":"averageWaitMilliseconds"}},{"kind":"Field","name":{"kind":"Name","value":"averageExecutionMilliseconds"}},{"kind":"Field","name":{"kind":"Name","value":"totalWaitMilliseconds"}},{"kind":"Field","name":{"kind":"Name","value":"totalExecutionMilliseconds"}},{"kind":"Field","name":{"kind":"Name","value":"reader"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"open"}},{"kind":"Field","name":{"kind":"Name","value":"inUse"}},{"kind":"Field","name":{"kind":"Name","value":"idle"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"waitCount"}},{"kind":"Field","name":{"kind":"Name","value":"waitMilliseconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"writer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"open"}},{"kind":"Field","name":{"kind":"Name","value":"inUse"}},{"kind":"Field","name":{"kind":"Name","value":"idle"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"waitCount"}},{"kind":"Field","name":{"kind":"Name","value":"waitMilliseconds"}}]}}]}}]}}]}}]} as unknown as DocumentNode<DatabasePerformanceDocumentSubscription, DatabasePerformanceDocumentSubscriptionVariables>;
export const PerformerSubscriptionEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"PerformerSubscriptionEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerSubscriptionEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"state"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<PerformerSubscriptionEventsSubscription, PerformerSubscriptionEventsSubscriptionVariables>;
export const ReleaseReviewsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ReleaseReviews"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ReleaseReviewQueryInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"releaseReviews"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"historyCount"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"vr"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"failureCode"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<ReleaseReviewsQuery, ReleaseReviewsQueryVariables>;
export const ReleaseReviewSummaryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ReleaseReviewSummary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"releaseReviews"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"pageSize"},"value":{"kind":"IntValue","value":"1"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"pendingCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"pendingCount"}}]}}]}}]}}]} as unknown as DocumentNode<ReleaseReviewSummaryQuery, ReleaseReviewSummaryQueryVariables>;
export const ProcessReleaseReviewsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ProcessReleaseReviews"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ProcessReleaseReviewsInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"processReleaseReviews"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"outcome"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"release"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<ProcessReleaseReviewsMutation, ProcessReleaseReviewsMutationVariables>;
export const ReleaseWorkSummaryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ReleaseWorkSummary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"releaseWorkSummary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"pendingCount"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingCount"}}]}}]}}]} as unknown as DocumentNode<ReleaseWorkSummaryQuery, ReleaseWorkSummaryQueryVariables>;
export const DiscoverConfigDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DiscoverConfigDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"automation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"torrentSelection"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"activeGroup"}},{"kind":"Field","name":{"kind":"Name","value":"rules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"conditions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"minimum"}},{"kind":"Field","name":{"kind":"Name","value":"maximum"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"groups"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"fallback"}},{"kind":"Field","name":{"kind":"Name","value":"require"}},{"kind":"Field","name":{"kind":"Name","value":"exclude"}},{"kind":"Field","name":{"kind":"Name","value":"tiers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"rules"}}]}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<DiscoverConfigDocumentQuery, DiscoverConfigDocumentQueryVariables>;
export const PerformersConfigDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"PerformersConfigDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stash"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]}}]} as unknown as DocumentNode<PerformersConfigDocumentQuery, PerformersConfigDocumentQueryVariables>;
export const DiscoverScenesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DiscoverScenesDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"DiscoverScenesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"discoverScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"inLibrary"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingState"}},{"kind":"Field","name":{"kind":"Name","value":"reviewStatus"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoint"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxName"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studioName"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"derivedQuery"}}]}},{"kind":"Field","name":{"kind":"Name","value":"usedStashBox"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"performerName"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fallbackCount"}},{"kind":"Field","name":{"kind":"Name","value":"searchedQuery"}}]}}]}}]} as unknown as DocumentNode<DiscoverScenesDocumentQuery, DiscoverScenesDocumentQueryVariables>;
export const ServiceStatusEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"ServiceStatusEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"serviceStatusEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"services"}},{"kind":"Field","name":{"kind":"Name","value":"observedAt"}}]}}]}}]} as unknown as DocumentNode<ServiceStatusEventsSubscription, ServiceStatusEventsSubscriptionVariables>;
export const ServiceConnectionSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ServiceConnectionSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stash"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeyConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"apiKey"}}]}},{"kind":"Field","name":{"kind":"Name","value":"jackett"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeyConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"apiKey"}},{"kind":"Field","name":{"kind":"Name","value":"passwordConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"password"}}]}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"username"}},{"kind":"Field","name":{"kind":"Name","value":"usernameConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"passwordConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"password"}},{"kind":"Field","name":{"kind":"Name","value":"defaultSavePath"}},{"kind":"Field","name":{"kind":"Name","value":"category"}},{"kind":"Field","name":{"kind":"Name","value":"tags"}}]}}]}}]}}]} as unknown as DocumentNode<ServiceConnectionSettingsQuery, ServiceConnectionSettingsQueryVariables>;
export const ServiceConnectionStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ServiceConnectionStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settingsStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stash"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"ready"}}]}},{"kind":"Field","name":{"kind":"Name","value":"jackett"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"ready"}}]}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"configured"}},{"kind":"Field","name":{"kind":"Name","value":"ready"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"okAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"jackettStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"okAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"okAt"}}]}}]}}]}}]} as unknown as DocumentNode<ServiceConnectionStatusQuery, ServiceConnectionStatusQueryVariables>;
export const LibraryDeliverySettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"LibraryDeliverySettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"delivery"},"name":{"kind":"Name","value":"ingest"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"keepSubtitles"}},{"kind":"Field","name":{"kind":"Name","value":"generateTranscodes"}},{"kind":"Field","name":{"kind":"Name","value":"downloads"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"qbRoot"}},{"kind":"Field","name":{"kind":"Name","value":"mojiRoot"}}]}},{"kind":"Field","name":{"kind":"Name","value":"library"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"mojiRoot"}},{"kind":"Field","name":{"kind":"Name","value":"stashRoot"}}]}},{"kind":"Field","name":{"kind":"Name","value":"transfer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"action"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"defaultSavePath"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"settingsStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashLibraries"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"path"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashLibrariesLoadError"}}]}}]}}]} as unknown as DocumentNode<LibraryDeliverySettingsQuery, LibraryDeliverySettingsQueryVariables>;
export const SettingsPolicySectionDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SettingsPolicySection"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"policies"},"name":{"kind":"Name","value":"automation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskProcessingFrequency"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingRetryIntervalHours"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoints"}},{"kind":"Field","name":{"kind":"Name","value":"subscriptionReleasePolicy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"soloBehavior"}},{"kind":"Field","name":{"kind":"Name","value":"groupBehavior"}},{"kind":"Field","name":{"kind":"Name","value":"compilationBehavior"}},{"kind":"Field","name":{"kind":"Name","value":"vrBehavior"}},{"kind":"Field","name":{"kind":"Name","value":"maxGroupPerformerCount"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDateRange"}},{"kind":"Field","name":{"kind":"Name","value":"reviewOutOfRange"}}]}},{"kind":"Field","name":{"kind":"Name","value":"torrentSelection"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"activeGroup"}},{"kind":"Field","name":{"kind":"Name","value":"rules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"conditions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"minimum"}},{"kind":"Field","name":{"kind":"Name","value":"maximum"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"groups"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"fallback"}},{"kind":"Field","name":{"kind":"Name","value":"require"}},{"kind":"Field","name":{"kind":"Name","value":"exclude"}},{"kind":"Field","name":{"kind":"Name","value":"tiers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"rules"}}]}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"settingsStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"metadataSources"},"name":{"kind":"Name","value":"stashBox"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashBoxes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeyConfigured"}},{"kind":"Field","name":{"kind":"Name","value":"maxRequestsPerMinute"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxesLoaded"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxesLoadError"}}]}}]}}]}}]} as unknown as DocumentNode<SettingsPolicySectionQuery, SettingsPolicySectionQueryVariables>;
export const SystemSettingsTabDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SystemSettingsTab"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"system"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"timezone"}},{"kind":"Field","name":{"kind":"Name","value":"effectiveTimezone"}},{"kind":"Field","name":{"kind":"Name","value":"systemTimezone"}},{"kind":"Field","name":{"kind":"Name","value":"developerMode"}},{"kind":"Field","name":{"kind":"Name","value":"taskDeletePolicy"}},{"kind":"Field","name":{"kind":"Name","value":"imageCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"maxSizeMb"}},{"kind":"Field","name":{"kind":"Name","value":"retentionDays"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxDataCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"ttlHours"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"settingsStatus"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"imageCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"entryCount"}},{"kind":"Field","name":{"kind":"Name","value":"cacheDirectory"}},{"kind":"Field","name":{"kind":"Name","value":"lastCleanupAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxDataCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"performerCount"}},{"kind":"Field","name":{"kind":"Name","value":"snapshotCount"}},{"kind":"Field","name":{"kind":"Name","value":"databasePath"}},{"kind":"Field","name":{"kind":"Name","value":"lastCleanupAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}}]}}]}}]}}]} as unknown as DocumentNode<SystemSettingsTabQuery, SystemSettingsTabQueryVariables>;
export const AboutSettingsTabDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"AboutSettingsTab"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"version"}}]}}]} as unknown as DocumentNode<AboutSettingsTabQuery, AboutSettingsTabQueryVariables>;
export const TaskDeletionSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskDeletionSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"system"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskDeletePolicy"}}]}}]}}]}}]} as unknown as DocumentNode<TaskDeletionSettingsQuery, TaskDeletionSettingsQueryVariables>;
export const TestServiceConnectionDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"TestServiceConnection"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TestServiceConnectionInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"testServiceConnection"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"code"}}]}}]}}]} as unknown as DocumentNode<TestServiceConnectionMutation, TestServiceConnectionMutationVariables>;
export const ClearImageCacheDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ClearImageCacheDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"clearImageCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"entryCount"}},{"kind":"Field","name":{"kind":"Name","value":"cacheDirectory"}},{"kind":"Field","name":{"kind":"Name","value":"lastCleanupAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}}]}}]}}]} as unknown as DocumentNode<ClearImageCacheDocumentMutation, ClearImageCacheDocumentMutationVariables>;
export const ClearStashBoxDataCacheDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ClearStashBoxDataCacheDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"clearStashBoxDataCache"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"usedBytes"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"performerCount"}},{"kind":"Field","name":{"kind":"Name","value":"snapshotCount"}},{"kind":"Field","name":{"kind":"Name","value":"databasePath"}},{"kind":"Field","name":{"kind":"Name","value":"lastCleanupAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}}]}}]}}]} as unknown as DocumentNode<ClearStashBoxDataCacheDocumentMutation, ClearStashBoxDataCacheDocumentMutationVariables>;
export const RefreshStashBoxesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RefreshStashBoxes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"refreshStashBoxes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"automation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sourcingRetryIntervalHours"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoints"}}]}}]}}]}}]} as unknown as DocumentNode<RefreshStashBoxesMutation, RefreshStashBoxesMutationVariables>;
export const LogsDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"LogsDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"limit"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"minLevel"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"LogLevel"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"logs"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"limit"},"value":{"kind":"Variable","name":{"kind":"Name","value":"limit"}}},{"kind":"Argument","name":{"kind":"Name","value":"minLevel"},"value":{"kind":"Variable","name":{"kind":"Name","value":"minLevel"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"time"}},{"kind":"Field","name":{"kind":"Name","value":"level"}},{"kind":"Field","name":{"kind":"Name","value":"message"}}]}}]}}]} as unknown as DocumentNode<LogsDocumentQuery, LogsDocumentQueryVariables>;
export const PatchSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"PatchSettings"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SettingsPatchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"patchSettings"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"system"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"developerMode"}}]}}]}}]}}]} as unknown as DocumentNode<PatchSettingsMutation, PatchSettingsMutationVariables>;
export const TaskReviewDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskReview"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"days"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskReview"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"days"},"value":{"kind":"Variable","name":{"kind":"Name","value":"days"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"rangeStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"rangeEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"timezone"}},{"kind":"Field","name":{"kind":"Name","value":"days"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"manual"}},{"kind":"Field","name":{"kind":"Name","value":"search"}},{"kind":"Field","name":{"kind":"Name","value":"subscription"}},{"kind":"Field","name":{"kind":"Name","value":"bytes"}}]}},{"kind":"Field","name":{"kind":"Name","value":"deliveredCount"}},{"kind":"Field","name":{"kind":"Name","value":"deliveredBytes"}},{"kind":"Field","name":{"kind":"Name","value":"durations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sampleCount"}},{"kind":"Field","name":{"kind":"Name","value":"medianSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"p90Seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"sourcing"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sampleCount"}},{"kind":"Field","name":{"kind":"Name","value":"medianSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"p90Seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"downloading"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sampleCount"}},{"kind":"Field","name":{"kind":"Name","value":"medianSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"p90Seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"delivering"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sampleCount"}},{"kind":"Field","name":{"kind":"Name","value":"medianSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"p90Seconds"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"subscriptionCompleted"}},{"kind":"Field","name":{"kind":"Name","value":"subscriptionAutomatic"}},{"kind":"Field","name":{"kind":"Name","value":"blockedReasons"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"count"}}]}},{"kind":"Field","name":{"kind":"Name","value":"waiting"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"underDay"}},{"kind":"Field","name":{"kind":"Name","value":"underWeek"}},{"kind":"Field","name":{"kind":"Name","value":"underMonth"}},{"kind":"Field","name":{"kind":"Name","value":"overMonth"}}]}}]}}]}}]} as unknown as DocumentNode<TaskReviewQuery, TaskReviewQueryVariables>;
export const SubscriptionReviewDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubscriptionReview"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"days"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscriptionReview"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"days"},"value":{"kind":"Variable","name":{"kind":"Name","value":"days"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"rangeStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"rangeEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"discovered"}},{"kind":"Field","name":{"kind":"Name","value":"autoQueued"}},{"kind":"Field","name":{"kind":"Name","value":"sentToReview"}},{"kind":"Field","name":{"kind":"Name","value":"policySkipped"}},{"kind":"Field","name":{"kind":"Name","value":"undecided"}},{"kind":"Field","name":{"kind":"Name","value":"reviewApproved"}},{"kind":"Field","name":{"kind":"Name","value":"reviewRejected"}},{"kind":"Field","name":{"kind":"Name","value":"checkRuns"}},{"kind":"Field","name":{"kind":"Name","value":"checkSucceeded"}},{"kind":"Field","name":{"kind":"Name","value":"checkFailed"}},{"kind":"Field","name":{"kind":"Name","value":"checkSkipped"}},{"kind":"Field","name":{"kind":"Name","value":"checkCoverageStartedAt"}}]}}]}}]} as unknown as DocumentNode<SubscriptionReviewQuery, SubscriptionReviewQueryVariables>;
export const LibraryGrowthDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"LibraryGrowth"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"days"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"libraryGrowth"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"days"},"value":{"kind":"Variable","name":{"kind":"Name","value":"days"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"rangeStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"rangeEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"firstSampledOn"}},{"kind":"Field","name":{"kind":"Name","value":"samples"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"scenesBytes"}},{"kind":"Field","name":{"kind":"Name","value":"scenesDurationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"performerCount"}}]}}]}}]}}]} as unknown as DocumentNode<LibraryGrowthQuery, LibraryGrowthQueryVariables>;
export const IndexerReviewDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IndexerReview"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"days"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"indexerReview"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"days"},"value":{"kind":"Variable","name":{"kind":"Name","value":"days"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"windowStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"windowEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"statisticsErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"searches"}},{"kind":"Field","name":{"kind":"Name","value":"successRate"}},{"kind":"Field","name":{"kind":"Name","value":"averageElapsedMs"}}]}}]}}]}}]} as unknown as DocumentNode<IndexerReviewQuery, IndexerReviewQueryVariables>;
export const SubscriptionCheckActivityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubscriptionCheckActivity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscriptionCheckActivity"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"activeCount"}},{"kind":"Field","name":{"kind":"Name","value":"allRunId"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"runId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}}]}}]}}]}}]} as unknown as DocumentNode<SubscriptionCheckActivityQuery, SubscriptionCheckActivityQueryVariables>;
export const SubscriptionCheckDetailDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubscriptionCheckDetail"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscriptionCheck"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"SubscriptionCheckFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"SubscriptionCheckFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"SubscriptionCheckRun"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"completedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"details"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"catalogStatus"}},{"kind":"Field","name":{"kind":"Name","value":"catalogErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogSource"}},{"kind":"Field","name":{"kind":"Name","value":"catalogMode"}},{"kind":"Field","name":{"kind":"Name","value":"catalogStopReason"}},{"kind":"Field","name":{"kind":"Name","value":"catalogPages"}},{"kind":"Field","name":{"kind":"Name","value":"catalogPagesWithResults"}},{"kind":"Field","name":{"kind":"Name","value":"catalogScenes"}},{"kind":"Field","name":{"kind":"Name","value":"catalogReleases"}},{"kind":"Field","name":{"kind":"Name","value":"newCount"}},{"kind":"Field","name":{"kind":"Name","value":"knownCount"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingCount"}},{"kind":"Field","name":{"kind":"Name","value":"inLibraryCount"}},{"kind":"Field","name":{"kind":"Name","value":"queuedCount"}},{"kind":"Field","name":{"kind":"Name","value":"reviewCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"creationFailedCount"}},{"kind":"Field","name":{"kind":"Name","value":"retryTotal"}},{"kind":"Field","name":{"kind":"Name","value":"retryAttempted"}},{"kind":"Field","name":{"kind":"Name","value":"retrySucceeded"}},{"kind":"Field","name":{"kind":"Name","value":"retryFailed"}},{"kind":"Field","name":{"kind":"Name","value":"retryDeferred"}},{"kind":"Field","name":{"kind":"Name","value":"omittedResults"}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"phase"}},{"kind":"Field","name":{"kind":"Name","value":"outcome"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"error"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"nextRetryAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SubscriptionCheckDetailQuery, SubscriptionCheckDetailQueryVariables>;
export const StartSubscriptionCheckDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"StartSubscriptionCheck"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startSubscriptionCheck"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<StartSubscriptionCheckMutation, StartSubscriptionCheckMutationVariables>;
export const PerformerActivityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"PerformerActivity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerActivity"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"evaluationStatus"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"rank"}},{"kind":"Field","name":{"kind":"Name","value":"lowerBound"}},{"kind":"Field","name":{"kind":"Name","value":"observedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastSuccessAt"}},{"kind":"Field","name":{"kind":"Name","value":"nextCheckAt"}}]}}]}}]} as unknown as DocumentNode<PerformerActivityQuery, PerformerActivityQueryVariables>;
export const SubscriptionCheckHistoryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubscriptionCheckHistory"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscriptionCheckHistory"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"HomeSubscriptionCheckRunFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"HomeSubscriptionCheckRun"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"trigger"}},{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"completedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"currentPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]} as unknown as DocumentNode<SubscriptionCheckHistoryQuery, SubscriptionCheckHistoryQueryVariables>;
export const StashPerformersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"StashPerformers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"search"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"page"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashPerformers"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"search"},"value":{"kind":"Variable","name":{"kind":"Name","value":"search"}}},{"kind":"Argument","name":{"kind":"Name","value":"page"},"value":{"kind":"Variable","name":{"kind":"Name","value":"page"}}},{"kind":"Argument","name":{"kind":"Name","value":"pageSize"},"value":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"hasPrevPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}}]}}]}}]} as unknown as DocumentNode<StashPerformersQuery, StashPerformersQueryVariables>;
export const PerformerWorkspaceDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"PerformerWorkspace"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"search"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"page"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"options"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"PerformerListOptions"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerWorkspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"search"},"value":{"kind":"Variable","name":{"kind":"Name","value":"search"}}},{"kind":"Argument","name":{"kind":"Name","value":"page"},"value":{"kind":"Variable","name":{"kind":"Name","value":"page"}}},{"kind":"Argument","name":{"kind":"Name","value":"pageSize"},"value":{"kind":"Variable","name":{"kind":"Name","value":"pageSize"}}},{"kind":"Argument","name":{"kind":"Name","value":"options"},"value":{"kind":"Variable","name":{"kind":"Name","value":"options"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"activities"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"rank"}},{"kind":"Field","name":{"kind":"Name","value":"lowerBound"}},{"kind":"Field","name":{"kind":"Name","value":"evaluationStatus"}},{"kind":"Field","name":{"kind":"Name","value":"observedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"filterCounts"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"review"}},{"kind":"Field","name":{"kind":"Name","value":"error"}}]}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"hasPrevPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}}]}},{"kind":"Field","name":{"kind":"Name","value":"subscribedPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<PerformerWorkspaceQuery, PerformerWorkspaceQueryVariables>;
export const StashPerformerProfileDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"StashPerformerProfile"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashPerformerProfile"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"disambiguation"}},{"kind":"Field","name":{"kind":"Name","value":"birthdate"}},{"kind":"Field","name":{"kind":"Name","value":"ethnicity"}},{"kind":"Field","name":{"kind":"Name","value":"country"}},{"kind":"Field","name":{"kind":"Name","value":"eyeColor"}},{"kind":"Field","name":{"kind":"Name","value":"heightCm"}},{"kind":"Field","name":{"kind":"Name","value":"rating100"}},{"kind":"Field","name":{"kind":"Name","value":"urls"}}]}}]}}]} as unknown as DocumentNode<StashPerformerProfileQuery, StashPerformerProfileQueryVariables>;
export const StashPerformerDetailDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"StashPerformerDetail"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashPerformerDetail"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"latestRelease"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}}]}},{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"disambiguation"}},{"kind":"Field","name":{"kind":"Name","value":"birthdate"}},{"kind":"Field","name":{"kind":"Name","value":"ethnicity"}},{"kind":"Field","name":{"kind":"Name","value":"country"}},{"kind":"Field","name":{"kind":"Name","value":"eyeColor"}},{"kind":"Field","name":{"kind":"Name","value":"heightCm"}},{"kind":"Field","name":{"kind":"Name","value":"rating100"}},{"kind":"Field","name":{"kind":"Name","value":"urls"}},{"kind":"Field","name":{"kind":"Name","value":"matchedStashBox"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"performerName"}}]}},{"kind":"Field","name":{"kind":"Name","value":"totalSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"dedupedSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"activeTaskCount"}},{"kind":"Field","name":{"kind":"Name","value":"sceneStatsComplete"}},{"kind":"Field","name":{"kind":"Name","value":"sceneStatsStale"}}]}}]}}]} as unknown as DocumentNode<StashPerformerDetailQuery, StashPerformerDetailQueryVariables>;
export const StashPerformerScenesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"StashPerformerScenes"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"StashPerformerScenesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stashPerformerScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"primarySource"}},{"kind":"Field","name":{"kind":"Name","value":"sourceSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studioName"}},{"kind":"Field","name":{"kind":"Name","value":"performerCount"}},{"kind":"Field","name":{"kind":"Name","value":"tagCount"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"inLibrary"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"matchedStashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"hasStashSource"}},{"kind":"Field","name":{"kind":"Name","value":"hasStashBoxSource"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoint"}},{"kind":"Field","name":{"kind":"Name","value":"sourceLabels"}},{"kind":"Field","name":{"kind":"Name","value":"stashIds"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"stashId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"upcomingState"}},{"kind":"Field","name":{"kind":"Name","value":"reviewStatus"}},{"kind":"Field","name":{"kind":"Name","value":"mojiTask"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"hasPrevPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxCount"}},{"kind":"Field","name":{"kind":"Name","value":"dedupedCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalCountExact"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxRemoteCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxLoadedCount"}},{"kind":"Field","name":{"kind":"Name","value":"cacheComplete"}},{"kind":"Field","name":{"kind":"Name","value":"cacheUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cacheStale"}}]}}]}}]} as unknown as DocumentNode<StashPerformerScenesQuery, StashPerformerScenesQueryVariables>;
export const RefreshStashPerformerScenesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RefreshStashPerformerScenes"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"StashPerformerScenesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"refreshStashPerformerScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}}]}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"hasPrevPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxCount"}},{"kind":"Field","name":{"kind":"Name","value":"dedupedCount"}},{"kind":"Field","name":{"kind":"Name","value":"totalCountExact"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxRemoteCount"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxLoadedCount"}},{"kind":"Field","name":{"kind":"Name","value":"cacheComplete"}},{"kind":"Field","name":{"kind":"Name","value":"cacheUpdatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cacheStale"}}]}}]}}]} as unknown as DocumentNode<RefreshStashPerformerScenesMutation, RefreshStashPerformerScenesMutationVariables>;
export const SubscribedPerformersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubscribedPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscribedPerformers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]} as unknown as DocumentNode<SubscribedPerformersQuery, SubscribedPerformersQueryVariables>;
export const SubscribePerformerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SubscribePerformer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"stashPerformerID"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscribePerformer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"stashPerformerID"},"value":{"kind":"Variable","name":{"kind":"Name","value":"stashPerformerID"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]} as unknown as DocumentNode<SubscribePerformerMutation, SubscribePerformerMutationVariables>;
export const UnsubscribePerformerDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnsubscribePerformer"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"stashPerformerID"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unsubscribePerformer"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"stashPerformerID"},"value":{"kind":"Variable","name":{"kind":"Name","value":"stashPerformerID"}}}]}]}}]} as unknown as DocumentNode<UnsubscribePerformerMutation, UnsubscribePerformerMutationVariables>;
export const SubscribePerformersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SubscribePerformers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"subscribePerformers"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"PerformerBatchFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"PerformerBatchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"PerformerBatchPayload"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"state"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SubscribePerformersMutation, SubscribePerformersMutationVariables>;
export const UnsubscribePerformersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnsubscribePerformers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unsubscribePerformers"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"PerformerBatchFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"PerformerBatchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"PerformerBatchPayload"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performerId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"state"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"performer"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"aliasList"}},{"kind":"Field","name":{"kind":"Name","value":"favorite"}},{"kind":"Field","name":{"kind":"Name","value":"imagePath"}},{"kind":"Field","name":{"kind":"Name","value":"sceneCount"}},{"kind":"Field","name":{"kind":"Name","value":"subscribed"}}]}},{"kind":"Field","name":{"kind":"Name","value":"lastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"reviewReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"pendingReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"processedReleaseCount"}},{"kind":"Field","name":{"kind":"Name","value":"recentReleases"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"seenAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<UnsubscribePerformersMutation, UnsubscribePerformersMutationVariables>;
export const QueuePerformerScenesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"QueuePerformerScenes"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"QueuePerformerScenesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"queuePerformerScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"queuedTasks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"resolvedCode"}},{"kind":"Field","name":{"kind":"Name","value":"task"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"queuedCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}}]}}]}}]} as unknown as DocumentNode<QueuePerformerScenesMutation, QueuePerformerScenesMutationVariables>;
export const TaskEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"TaskEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"listChanged"}},{"kind":"Field","alias":{"kind":"Name","value":"task"},"name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskListSummary"}}]}},{"kind":"Field","name":{"kind":"Name","value":"dashboardStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"active"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"downloading"}},{"kind":"Field","name":{"kind":"Name","value":"pendingScans"}},{"kind":"Field","name":{"kind":"Name","value":"failed"}},{"kind":"Field","name":{"kind":"Name","value":"attention"}},{"kind":"Field","name":{"kind":"Name","value":"waiting"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}}]} as unknown as DocumentNode<TaskEventsSubscription, TaskEventsSubscriptionVariables>;
export const TasksWorkspaceDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TasksWorkspace"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TaskPageInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskPage"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskListSummary"}}]}},{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"filterCounts"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"active"}},{"kind":"Field","name":{"kind":"Name","value":"waiting"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"attention"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"active"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"downloading"}},{"kind":"Field","name":{"kind":"Name","value":"pendingScans"}},{"kind":"Field","name":{"kind":"Name","value":"failed"}},{"kind":"Field","name":{"kind":"Name","value":"attention"}},{"kind":"Field","name":{"kind":"Name","value":"waiting"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"system"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskDeletePolicy"}}]}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}}]} as unknown as DocumentNode<TasksWorkspaceQuery, TasksWorkspaceQueryVariables>;
export const TaskSelectionSummariesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskSelectionSummaries"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"taskSelection"},"name":{"kind":"Name","value":"taskPage"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}},{"kind":"ObjectField","name":{"kind":"Name","value":"pageSize"},"value":{"kind":"IntValue","value":"100"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TaskListSummary"}}]}},{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TaskListSummary"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TaskSummary"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"filmTitle"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"releaseDate"}}]}}]} as unknown as DocumentNode<TaskSelectionSummariesQuery, TaskSelectionSummariesQueryVariables>;
export const TaskAttentionQueueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskAttentionQueue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskAttentionQueue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}}]}}]}}]} as unknown as DocumentNode<TaskAttentionQueueQuery, TaskAttentionQueueQueryVariables>;
export const TaskDetailDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskDetailDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskDetailSnapshot"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"task"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingMode"}},{"kind":"Field","name":{"kind":"Name","value":"film"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endpoint"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studio"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"confirmationDigest"}}]}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"index"}},{"kind":"Field","name":{"kind":"Name","value":"path"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"part"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidate"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"tracker"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"link"}},{"kind":"Field","name":{"kind":"Name","value":"magnetUri"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}}]}},{"kind":"Field","name":{"kind":"Name","value":"torrentUrl"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"selectionReport"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"reportId"}},{"kind":"Field","name":{"kind":"Name","value":"canSelect"}},{"kind":"Field","name":{"kind":"Name","value":"groupName"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"evaluations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"candidateId"}},{"kind":"Field","name":{"kind":"Name","value":"recommended"}},{"kind":"Field","name":{"kind":"Name","value":"unavailableReason"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"tierName"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasons"}},{"kind":"Field","name":{"kind":"Name","value":"excludedRules"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"contentPath"}},{"kind":"Field","name":{"kind":"Name","value":"torrentHash"}},{"kind":"Field","name":{"kind":"Name","value":"savePath"}},{"kind":"Field","name":{"kind":"Name","value":"category"}},{"kind":"Field","name":{"kind":"Name","value":"tags"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"mojiSourcePath"}},{"kind":"Field","name":{"kind":"Name","value":"transferAction"}},{"kind":"Field","name":{"kind":"Name","value":"mojiTransferPath"}},{"kind":"Field","name":{"kind":"Name","value":"transferError"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashGenerateJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashIdentifyJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneIds"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashScanJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanPath"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanError"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanHint"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]}}]} as unknown as DocumentNode<TaskDetailDocumentQuery, TaskDetailDocumentQueryVariables>;
export const DeleteTaskDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteTaskDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"deleteStashScene"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteTask"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"deleteStashScene"},"value":{"kind":"Variable","name":{"kind":"Name","value":"deleteStashScene"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]} as unknown as DocumentNode<DeleteTaskDocumentMutation, DeleteTaskDocumentMutationVariables>;
export const RetryTaskDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RetryTaskDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"retryTask"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"index"}},{"kind":"Field","name":{"kind":"Name","value":"path"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"part"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]} as unknown as DocumentNode<RetryTaskDocumentMutation, RetryTaskDocumentMutationVariables>;
export const RetryTasksDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RetryTasksDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"retryTasks"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"task"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<RetryTasksDocumentMutation, RetryTasksDocumentMutationVariables>;
export const DeleteTasksDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteTasksDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ids"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"deleteStashScene"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteTasks"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ids"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ids"}}},{"kind":"Argument","name":{"kind":"Name","value":"deleteStashScene"},"value":{"kind":"Variable","name":{"kind":"Name","value":"deleteStashScene"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestedCount"}},{"kind":"Field","name":{"kind":"Name","value":"succeededCount"}},{"kind":"Field","name":{"kind":"Name","value":"skippedCount"}},{"kind":"Field","name":{"kind":"Name","value":"failedCount"}}]}},{"kind":"Field","name":{"kind":"Name","value":"results"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"reasonCode"}},{"kind":"Field","name":{"kind":"Name","value":"task"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<DeleteTasksDocumentMutation, DeleteTasksDocumentMutationVariables>;
export const ResolveBlockedSourcingTaskDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ResolveBlockedSourcingTaskDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ResolveBlockedSourcingTaskInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"resolveBlockedSourcingTask"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingMode"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"index"}},{"kind":"Field","name":{"kind":"Name","value":"path"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"part"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"candidate"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"tracker"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}}]}},{"kind":"Field","name":{"kind":"Name","value":"torrentUrl"}},{"kind":"Field","name":{"kind":"Name","value":"torrentHash"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]} as unknown as DocumentNode<ResolveBlockedSourcingTaskDocumentMutation, ResolveBlockedSourcingTaskDocumentMutationVariables>;
export const ResolveTaskFilesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ResolveTaskFilesDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"videoIndices"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"resolveTaskFiles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"videoIndices"},"value":{"kind":"Variable","name":{"kind":"Name","value":"videoIndices"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"index"}},{"kind":"Field","name":{"kind":"Name","value":"path"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"part"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]} as unknown as DocumentNode<ResolveTaskFilesDocumentMutation, ResolveTaskFilesDocumentMutationVariables>;
export const TaskStashScenesDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TaskStashScenesDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"taskStashScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studio"}},{"kind":"Field","name":{"kind":"Name","value":"performers"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]} as unknown as DocumentNode<TaskStashScenesDocumentQuery, TaskStashScenesDocumentQueryVariables>;
export const RestartTaskSourcingDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RestartTaskSourcingDocument"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"restartTaskSourcing"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"stageLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatusLabel"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"index"}},{"kind":"Field","name":{"kind":"Name","value":"path"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"part"}},{"kind":"Field","name":{"kind":"Name","value":"selected"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidate"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"tracker"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"link"}},{"kind":"Field","name":{"kind":"Name","value":"magnetUri"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}}]}},{"kind":"Field","name":{"kind":"Name","value":"torrentUrl"}},{"kind":"Field","name":{"kind":"Name","value":"torrentName"}},{"kind":"Field","name":{"kind":"Name","value":"progress"}},{"kind":"Field","name":{"kind":"Name","value":"qbittorrentState"}},{"kind":"Field","name":{"kind":"Name","value":"stallSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"stallCounting"}},{"kind":"Field","name":{"kind":"Name","value":"deadScore"}},{"kind":"Field","name":{"kind":"Name","value":"deadReasons"}},{"kind":"Field","name":{"kind":"Name","value":"contentPath"}},{"kind":"Field","name":{"kind":"Name","value":"torrentHash"}},{"kind":"Field","name":{"kind":"Name","value":"savePath"}},{"kind":"Field","name":{"kind":"Name","value":"category"}},{"kind":"Field","name":{"kind":"Name","value":"tags"}},{"kind":"Field","name":{"kind":"Name","value":"downloadCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"ingestCompletedAt"}},{"kind":"Field","name":{"kind":"Name","value":"mojiSourcePath"}},{"kind":"Field","name":{"kind":"Name","value":"transferAction"}},{"kind":"Field","name":{"kind":"Name","value":"mojiTransferPath"}},{"kind":"Field","name":{"kind":"Name","value":"transferError"}},{"kind":"Field","name":{"kind":"Name","value":"stashIngestPhase"}},{"kind":"Field","name":{"kind":"Name","value":"stashGenerateJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashIdentifyJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneIds"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"stashScanJobId"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanPath"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanError"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanHint"}},{"kind":"Field","name":{"kind":"Name","value":"stashScanStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastProgressAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingLastCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}}]}}]}}]} as unknown as DocumentNode<RestartTaskSourcingDocumentMutation, RestartTaskSourcingDocumentMutationVariables>;
export const SelectTaskReportCandidateDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SelectTaskReportCandidate"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"reportId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"candidateId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Long"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectTaskReportCandidate"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"reportId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"reportId"}}},{"kind":"Argument","name":{"kind":"Name","value":"candidateId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"candidateId"}}},{"kind":"Argument","name":{"kind":"Name","value":"expectedRevision"},"value":{"kind":"Variable","name":{"kind":"Name","value":"expectedRevision"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}}]}}]}}]} as unknown as DocumentNode<SelectTaskReportCandidateMutation, SelectTaskReportCandidateMutationVariables>;
export const TorrentSearchDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TorrentSearch"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"offset"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"limit"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"sortBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSearchSort"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"instanceId"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"candidateQuery"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"instanceIds"}},"type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"torrentSearch"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"offset"},"value":{"kind":"Variable","name":{"kind":"Name","value":"offset"}}},{"kind":"Argument","name":{"kind":"Name","value":"limit"},"value":{"kind":"Variable","name":{"kind":"Name","value":"limit"}}},{"kind":"Argument","name":{"kind":"Name","value":"sortBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"sortBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"instanceId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"instanceId"}}},{"kind":"Argument","name":{"kind":"Name","value":"candidateQuery"},"value":{"kind":"Variable","name":{"kind":"Name","value":"candidateQuery"}}},{"kind":"Argument","name":{"kind":"Name","value":"instanceIds"},"value":{"kind":"Variable","name":{"kind":"Name","value":"instanceIds"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentSearchFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentSearchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSearch"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"keywords"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceIds"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceId"}},{"kind":"Field","name":{"kind":"Name","value":"candidateQuery"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cancelRequested"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"candidateCount"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"cacheHit"}},{"kind":"Field","name":{"kind":"Name","value":"fetchedAt"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidates"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceName"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detailsUrl"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"publishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}}]}}]}}]} as unknown as DocumentNode<TorrentSearchQuery, TorrentSearchQueryVariables>;
export const StartTorrentSearchDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"StartTorrentSearch"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"StartTorrentSearchInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startTorrentSearch"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentSearchFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentSearchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSearch"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"keywords"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceIds"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceId"}},{"kind":"Field","name":{"kind":"Name","value":"candidateQuery"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cancelRequested"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"candidateCount"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"cacheHit"}},{"kind":"Field","name":{"kind":"Name","value":"fetchedAt"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidates"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceName"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detailsUrl"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"publishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}}]}}]}}]} as unknown as DocumentNode<StartTorrentSearchMutation, StartTorrentSearchMutationVariables>;
export const CancelTorrentSearchDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CancelTorrentSearch"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cancelTorrentSearch"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"FragmentSpread","name":{"kind":"Name","value":"TorrentSearchFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TorrentSearchFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TorrentSearch"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"keywords"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceIds"}},{"kind":"Field","name":{"kind":"Name","value":"filterInstanceId"}},{"kind":"Field","name":{"kind":"Name","value":"candidateQuery"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"finishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"cancelRequested"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"sites"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"candidateCount"}},{"kind":"Field","name":{"kind":"Name","value":"results"}},{"kind":"Field","name":{"kind":"Name","value":"cacheHit"}},{"kind":"Field","name":{"kind":"Name","value":"fetchedAt"}},{"kind":"Field","name":{"kind":"Name","value":"elapsedMs"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"truncated"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"correlationId"}},{"kind":"Field","name":{"kind":"Name","value":"retryAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidates"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceName"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detailsUrl"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"publishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}}]}}]}}]} as unknown as DocumentNode<CancelTorrentSearchMutation, CancelTorrentSearchMutationVariables>;
export const TorrentSearchEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"subscription","name":{"kind":"Name","value":"TorrentSearchEvents"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"torrentSearchEvents"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"streamId"}},{"kind":"Field","name":{"kind":"Name","value":"sequence"}},{"kind":"Field","name":{"kind":"Name","value":"searchId"}}]}}]}}]} as unknown as DocumentNode<TorrentSearchEventsSubscription, TorrentSearchEventsSubscriptionVariables>;
export const PreviewTorrentSelectionDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"PreviewTorrentSelection"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"PreviewTorrentSelectionInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"previewTorrentSelection"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"searchId"}},{"kind":"Field","name":{"kind":"Name","value":"searchRevision"}},{"kind":"Field","name":{"kind":"Name","value":"total"}},{"kind":"Field","name":{"kind":"Name","value":"offset"}},{"kind":"Field","name":{"kind":"Name","value":"limit"}},{"kind":"Field","name":{"kind":"Name","value":"partial"}},{"kind":"Field","name":{"kind":"Name","value":"evaluations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"evidenceOmitted"}},{"kind":"Field","name":{"kind":"Name","value":"groupName"}},{"kind":"Field","name":{"kind":"Name","value":"tierName"}},{"kind":"Field","name":{"kind":"Name","value":"candidateId"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"preferred"}},{"kind":"Field","name":{"kind":"Name","value":"reasons"}},{"kind":"Field","name":{"kind":"Name","value":"unknownRules"}},{"kind":"Field","name":{"kind":"Name","value":"evidence"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"attribute"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"text"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"candidates"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"instanceId"}},{"kind":"Field","name":{"kind":"Name","value":"instanceName"}},{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"detailsUrl"}},{"kind":"Field","name":{"kind":"Name","value":"infoHash"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"seeders"}},{"kind":"Field","name":{"kind":"Name","value":"peers"}},{"kind":"Field","name":{"kind":"Name","value":"publishedAt"}},{"kind":"Field","name":{"kind":"Name","value":"categories"}}]}}]}}]}}]} as unknown as DocumentNode<PreviewTorrentSelectionMutation, PreviewTorrentSelectionMutationVariables>;
export const ResolveTaskSourcingCandidateDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ResolveTaskSourcingCandidate"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ResolveTaskSourcingCandidateInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"resolveTaskSourcingCandidate"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"stage"}},{"kind":"Field","name":{"kind":"Name","value":"stageStatus"}},{"kind":"Field","name":{"kind":"Name","value":"revision"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"sourcingNextCheckAt"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorCode"}},{"kind":"Field","name":{"kind":"Name","value":"stageErrorMessage"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}}]} as unknown as DocumentNode<ResolveTaskSourcingCandidateMutation, ResolveTaskSourcingCandidateMutationVariables>;
export const PrepareTorrentDownloadDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"PrepareTorrentDownload"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"PrepareTorrentDownloadInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"prepareTorrentDownload"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"kind"}},{"kind":"Field","name":{"kind":"Name","value":"downloadUrl"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]} as unknown as DocumentNode<PrepareTorrentDownloadMutation, PrepareTorrentDownloadMutationVariables>;
export const ResourceRuleGroupsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ResourceRuleGroups"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"settings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"policies"},"name":{"kind":"Name","value":"automation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"torrentSelection"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"activeGroup"}},{"kind":"Field","name":{"kind":"Name","value":"groups"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<ResourceRuleGroupsQuery, ResourceRuleGroupsQueryVariables>;
export const TrendingScenesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"TrendingScenes"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TrendingScenesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"trendingScenes"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"FragmentSpread","name":{"kind":"Name","value":"TrendingPageFields"}}]}}]}},{"kind":"FragmentDefinition","name":{"kind":"Name","value":"TrendingPageFields"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"TrendingSceneConnection"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"batchId"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"taskId"}},{"kind":"Field","name":{"kind":"Name","value":"inLibrary"}},{"kind":"Field","name":{"kind":"Name","value":"stashSceneUrl"}},{"kind":"Field","name":{"kind":"Name","value":"upcomingState"}},{"kind":"Field","name":{"kind":"Name","value":"reviewStatus"}},{"kind":"Field","name":{"kind":"Name","value":"sceneId"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxEndpoint"}},{"kind":"Field","name":{"kind":"Name","value":"stashBoxName"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"durationSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"studioName"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"derivedQuery"}}]}}]}}]} as unknown as DocumentNode<TrendingScenesQuery, TrendingScenesQueryVariables>;
export const UpcomingReleasesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UpcomingReleases"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpcomingReleaseQueryInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"upcomingReleases"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"totalCount"}},{"kind":"Field","name":{"kind":"Name","value":"page"}},{"kind":"Field","name":{"kind":"Name","value":"pageSize"}},{"kind":"Field","name":{"kind":"Name","value":"totalPages"}},{"kind":"Field","name":{"kind":"Name","value":"subscribedCount"}},{"kind":"Field","name":{"kind":"Name","value":"timezone"}},{"kind":"Field","name":{"kind":"Name","value":"today"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"items"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourceUrl"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"decision"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"metadataCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<UpcomingReleasesQuery, UpcomingReleasesQueryVariables>;
export const RefreshUpcomingReleaseDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RefreshUpcomingRelease"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"key"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"refreshUpcomingRelease"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"key"},"value":{"kind":"Variable","name":{"kind":"Name","value":"key"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"code"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"imageUrl"}},{"kind":"Field","name":{"kind":"Name","value":"sourceUrl"}},{"kind":"Field","name":{"kind":"Name","value":"state"}},{"kind":"Field","name":{"kind":"Name","value":"decision"}},{"kind":"Field","name":{"kind":"Name","value":"errorCode"}},{"kind":"Field","name":{"kind":"Name","value":"metadataCheckedAt"}},{"kind":"Field","name":{"kind":"Name","value":"performerNames"}},{"kind":"Field","name":{"kind":"Name","value":"performers"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"performerLinks"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"stashPerformerId"}}]}}]}}]}}]} as unknown as DocumentNode<RefreshUpcomingReleaseMutation, RefreshUpcomingReleaseMutationVariables>;