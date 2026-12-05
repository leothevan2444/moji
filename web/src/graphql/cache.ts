import { gql } from "@urql/core";
import { cacheExchange } from "@urql/exchange-graphcache";
import type { Cache, Data, KeyingConfig, UpdatesConfig } from "@urql/exchange-graphcache";

const PERFORMER_SUBSCRIBED_FRAGMENT = gql`
  fragment PerformerSubscribedCacheValue on StashPerformer {
    subscribed
  }
`;

const PERFORMER_SCENE_TASK_FRAGMENT = gql`
  fragment PerformerSceneTaskEventValue on PerformerSceneTask {
    id
    stage
    stageStatus
    stageLabel
    stageStatusLabel
    progress
  }
`;

type Entity = Data & { __typename: string; };

function existingLinks(cache: Cache, fieldName: string): string[] | null {
  const value = cache.resolve("Query", fieldName);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;
}

const subscriptionParents = ["Query", "PerformerWorkspaceSnapshot:singleton"];

function subscriptionLinks(cache: Cache, parent: string): string[] | null {
  const value = cache.resolve(parent, "subscribedPerformers");
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;
}

function linkTask(cache: Cache, task: Entity | null | undefined, prepend = false) {
  if (!task || task.__typename === "TaskSummary") return;
  const taskKey = cache.keyOfEntity(task);
  const links = existingLinks(cache, "tasks");
  if (!taskKey || !links) return;
  const next = links.filter((key) => key !== taskKey);
  cache.link("Query", "tasks", prepend ? [taskKey, ...next] : links.includes(taskKey) ? links : [taskKey, ...links]);
}

function unlinkTask(cache: Cache, id: string, preserveReceipt = false) {
  const taskKey = cache.keyOfEntity({ __typename: "Task", id });
  const links = existingLinks(cache, "tasks");
  if (taskKey && links) cache.link("Query", "tasks", links.filter((key) => key !== taskKey));
  cache.link("Query", "task", { id }, null);
  const detail = cache.resolve("Query", "taskDetailSnapshot", { id });
  if (typeof detail === "string") cache.link(detail, "task", null);
  // Mutation results share this normalized entity. Invalidating it here would
  // also erase the successful deletion receipt before the caller can read it.
  if (taskKey && !preserveReceipt) cache.invalidate(taskKey);
}

function updatePerformerSceneTask(cache: Cache, task: any) {
  if (!task?.id) return;
  cache.writeFragment(PERFORMER_SCENE_TASK_FRAGMENT, {
    __typename: "PerformerSceneTask",
    id: task.id,
    stage: task.stage,
    stageStatus: task.stageStatus,
    stageLabel: task.stageLabel,
    stageStatusLabel: task.stageStatusLabel,
    progress: task.progress
  });
}

function invalidatePerformerSceneQueries(cache: Cache, taskId: string, code?: string) {
  const pages = cache.inspectFields("Query").filter(field => field.fieldName === "stashPerformerScenes");
  const affected = new Set<string>();
  for (const field of pages) {
    const page = cache.resolve("Query", field.fieldName, field.arguments ?? {});
    if (typeof page !== "string") continue;
    const scenes = cache.resolve(page, "items");
    if (!Array.isArray(scenes)) continue;
    const matches = scenes.some(scene => {
      if (typeof scene !== "string") return false;
      const task = cache.resolve(scene, "mojiTask");
      if (typeof task === "string" && cache.resolve(task, "id") === taskId) return true;
      const sceneCode = cache.resolve(scene, "code");
      return Boolean(code && typeof sceneCode === "string" && sceneCode.toUpperCase() === code.toUpperCase());
    });
    if (matches && typeof field.arguments?.id === "string") affected.add(field.arguments.id);
  }
  for (const field of pages) {
    if (typeof field.arguments?.id === "string" && affected.has(field.arguments.id)) cache.invalidate("Query", field.fieldName, field.arguments ?? {});
  }
}

function invalidatePerformerDetailQueries(cache: Cache) {
  for (const field of cache.inspectFields("Query")) {
    if (field.fieldName === "stashPerformerDetail") cache.invalidate("Query", field.fieldName, field.arguments ?? {});
  }
}

function subscribedPerformerID(cache: Cache, link: string): string | null {
  const performerLink = cache.resolve(link, "performer");
  if (typeof performerLink !== "string") return null;
  const id = cache.resolve(performerLink, "id");
  return typeof id === "string" ? id : null;
}

function replaceSubscribedPerformers(cache: Cache, performers: Entity[]) {
  const links = performers.filter(item => (item.performer as { subscribed?: boolean; } | undefined)?.subscribed !== false).map((item) => cache.keyOfEntity(item)).filter((key): key is string => Boolean(key));
  for (const parent of subscriptionParents) {
    if (subscriptionLinks(cache, parent)) cache.link(parent, "subscribedPerformers", links);
  }
  invalidatePerformerListOptions(cache);
}

function invalidatePerformerListOptions(cache: Cache) {
  for (const field of cache.inspectFields("Query")) {
    if (field.fieldName !== "performerWorkspace") continue;
    const options = field.arguments?.options as { filter?: string; sort?: string; } | undefined;
    if ((options?.filter && options.filter !== "ALL") || (options?.sort && options.sort !== "DEFAULT")) {
      cache.invalidate("Query", field.fieldName, field.arguments ?? {});
    }
  }
}

function upsertSubscribedPerformer(cache: Cache, performer: Entity | null | undefined) {
  if (!performer) return;
  const actor = performer.performer as { id?: string; subscribed?: boolean; } | undefined;
  if (actor?.subscribed === false && actor.id) { removeSubscribedPerformer(cache, actor.id); return; }
  const key = cache.keyOfEntity(performer);
  if (!key) return;
  for (const parent of subscriptionParents) {
    const links = subscriptionLinks(cache, parent);
    if (links) cache.link(parent, "subscribedPerformers", [key, ...links.filter((item) => item !== key)]);
  }
  invalidatePerformerListOptions(cache);
}

function removeSubscribedPerformer(cache: Cache, id: string) {
  for (const parent of subscriptionParents) {
    const links = subscriptionLinks(cache, parent);
    if (links) cache.link(parent, "subscribedPerformers", links.filter((link) => subscribedPerformerID(cache, link) !== id));
  }
  cache.writeFragment(PERFORMER_SUBSCRIBED_FRAGMENT, { __typename: "StashPerformer", id, subscribed: false });
  invalidatePerformerListOptions(cache);
}

function applyPerformerBatch(cache: Cache, payload: any, action: "subscribe" | "unsubscribe" | "refresh") {
  for (const item of payload?.results ?? []) {
    if (item?.status !== "SUCCEEDED") continue;
    if (action === "unsubscribe") removeSubscribedPerformer(cache, item.performerId);
    else upsertSubscribedPerformer(cache, item.state);
  }
}

function linkQueuedSceneTasks(cache: Cache, payload: any) {
  for (const item of payload?.results ?? []) {
    if (!item?.key || !item?.task) continue;
    const sceneKey = cache.keyOfEntity({ __typename: "StashPerformerScene", key: item.key });
    const taskKey = cache.keyOfEntity(item.task);
    if (sceneKey && taskKey) cache.link(sceneKey, "mojiTask", taskKey);
    linkTask(cache, item.task, true);
  }
  if (payload?.results?.some((item: any) => item?.status === "QUEUED")) invalidatePerformerDetailQueries(cache);
}

function applyTaskBatch(cache: Cache, payload: any, deleting = false) {
  for (const item of payload?.results ?? []) {
    if (item?.status !== "SUCCEEDED") continue;
    if (deleting) unlinkTask(cache, item.taskId, true);
    else linkTask(cache, item.task);
  }
}

const singleton = () => "singleton";

export const graphcacheKeys: KeyingConfig = {
  // IDs from different local sources may overlap; each search page owns its rows.
  LocalSearchPage: () => null,
  LocalSearchItem: () => null,
  // Each paged search snapshot owns its revision and candidate page.
  TorrentSearch: () => null,
  TorrentSearchSite: () => null,
  TorrentSearchEvent: () => null,
  TorrentSelectionPreview: () => null,
  TorrentSelectionPreviewMeta: () => null,
  TaskFile: () => null,
  Settings: singleton,
  StashSettings: singleton,
  IngestSettings: singleton,
  DownloadsIngestSettings: singleton,
  LibraryIngestSettings: singleton,
  TransferIngestSettings: singleton,
  JackettSettings: singleton,
  QBittorrentSettings: singleton,
  AutomationSettings: singleton,
  SubscriptionReleasePolicy: singleton,
  TorrentSelectionSettings: singleton,
  SystemSettings: singleton,
  ImageCacheSettings: singleton,
  SettingsStatus: singleton,
  IngestStatus: singleton,
  StashStats: singleton,
  JackettStats: singleton,
  QBittorrentStats: singleton,
  AutomationStatus: singleton,
  StashBoxStatus: singleton,
  ImageCacheStatus: singleton,
  IndexerDefinitionStatus: singleton,
  IndexerDefinitionManifest: data => typeof data.revision === "string" ? data.revision : null,
  IndexerInstances: singleton,
  IndexerDefinitionPage: () => null,
  IndexerDefinition: data => typeof data.id === "string" && typeof data.digest === "string" ? `${data.id}:${data.digest}` : null,
  IndexerSetting: () => null,
  IndexerSettingValue: () => null,
  IndexerSettingOption: () => null,
  BuiltinIndexerResult: () => null,
  DashboardStats: singleton,
  HomeOverview: singleton,
  HomeTaskSnapshot: singleton,
  TaskPage: () => null,
  TaskDetailSnapshot: () => null,
  TaskAttentionQueue: () => null,
  SubscriptionCheckActivity: () => null,
  PerformerCheckActivity: () => null,
  HomeSubscriptionChecks: singleton,
  HomeCheckPerformer: () => null,
  SubscriptionCheckItem: () => null,
  HomeSubscriptionSummary: singleton,
  PerformerWorkspaceSnapshot: singleton,
  StashPerformerScene: (data) => typeof data.key === "string" ? data.key : null,
  DiscoveredScene: (data) => typeof data.key === "string" ? data.key : null,
  ReleaseReview: (data) => typeof data.key === "string" ? data.key : null,
  TrendingSceneConnection: () => null,
  TaskFilmSource: data => typeof data.endpoint === "string" ? data.endpoint : null,
  ReleaseReviewConnection: () => null,
  ReleaseWorkSummary: singleton,
 UpcomingRelease: (data) => typeof data.key === "string" ? data.key : null,
 UpcomingReleaseConnection: () => null,
 UpcomingPerformer: (data) => typeof data.id === "string" ? data.id : null,
  ReleaseReviewResult: () => null,
  ReleaseReviewPayload: () => null,
  ReleaseReviewPerformer: (data) => typeof data.id === "string" ? data.id : null,
  SubscriptionRelease: (data) => typeof data.key === "string" ? data.key : null,
  QueuePerformerSceneResult: (data) => typeof data.key === "string" ? data.key : null,
  SubscribedPerformer: (data) => {
    const performer = data.performer as { id?: unknown; } | undefined;
    return typeof performer?.id === "string" ? performer.id : null;
  },
  StashPerformerProfile: (data) => {
    const performer = data.performer as { id?: unknown; } | undefined;
    return typeof performer?.id === "string" ? performer.id : null;
  },
  StashPerformerDetail: (data) => {
    const performer = data.performer as { id?: unknown; } | undefined;
    return typeof performer?.id === "string" ? performer.id : null;
  },
  PerformerLatestRelease: () => null,
  MatchedStashBox: (data) => typeof data.endpoint === "string" && typeof data.performerId === "string" ? `${data.endpoint}:${data.performerId}` : null,
  StashSceneID: (data) => typeof data.endpoint === "string" && typeof data.stashId === "string" ? `${data.endpoint}:${data.stashId}` : null,
  StashBoxEndpoint: (data) => typeof data.endpoint === "string" ? data.endpoint : null,
  StashLibrary: (data) => typeof data.path === "string" ? data.path : null,
  LogEntry: (data) => typeof data.sequence === "number" ? String(data.sequence) : null
};

export const graphcacheUpdates: UpdatesConfig = {
  Subscription: {
    indexerDefinitionEvents(result, _args, cache) {
      const event = result.indexerDefinitionEvents;
      if (!event || typeof event !== "object" || Array.isArray(event)) return;
      if (cache.resolve("IndexerInstances:singleton", "ruleRevision") !== event.activeRevision || (event.available && cache.resolve("IndexerInstances:singleton", "ruleErrorCode"))) {
        cache.invalidate("Query", "indexerInstances");
        for (const field of cache.inspectFields("Query")) if (field.fieldName === "indexerDefinitions") cache.invalidate("Query", field.fieldName, field.arguments ?? {});
      }
    },
    taskEvents(result: any, _args, cache) {
      const event = result.taskEvents;
      if (!event || event.type === "READY") return;
      // Inspect task links before deletion removes normalized entities.
      if (event.type === "CREATED" || event.type === "DELETED") invalidatePerformerSceneQueries(cache, event.taskId, event.task?.code);
      if (event.type === "DELETED") unlinkTask(cache, event.taskId);
      else {
        linkTask(cache, event.task, event.type === "CREATED");
        updatePerformerSceneTask(cache, event.task);
      }
      if (event.type === "CREATED" || event.type === "DELETED") {
        invalidatePerformerDetailQueries(cache);
        for (const field of cache.inspectFields("Query")) if (field.fieldName === "releaseReviews") cache.invalidate("Query", field.fieldName, field.arguments ?? {});
      }
      else if (event.listChanged !== false && event.task?.stage === "COMPLETED") invalidatePerformerDetailQueries(cache);
    },
    performerSubscriptionEvents(result: any, _args, cache) {
      const event = result.performerSubscriptionEvents;
      if (!event) return;
      if (event.type === "DELETED") removeSubscribedPerformer(cache, event.performerId);
      else upsertSubscribedPerformer(cache, event.state);
      for (const field of cache.inspectFields("Query")) if (field.fieldName === "releaseReviews") cache.invalidate("Query", field.fieldName, field.arguments ?? {});
    }
  },
  Mutation: {
    patchSettings(_result, _args, cache) { cache.invalidate("Query", "indexerInstances"); },
    addBuiltinIndexer(_result, _args, cache) { cache.invalidate("Query", "indexerInstances"); },
    updateBuiltinIndexer(_result, _args, cache) { cache.invalidate("Query", "indexerInstances"); },
    processReleaseReviews(_result, _args, cache) {
      for (const field of cache.inspectFields("Query")) {
        if (["releaseReviews", "releaseWorkSummary", "performerWorkspace", "subscribedPerformers"].includes(field.fieldName)) cache.invalidate("Query", field.fieldName, field.arguments ?? {});
      }
    },
    addTorrent(result: any, _args, cache) { linkTask(cache, result.addTorrent, true); },
    downloadMedia(result: any, _args, cache) { linkTask(cache, result.downloadMedia, true); },
    createFilmTask(result: any, _args, cache) { linkTask(cache, result.createFilmTask, true); },
    restartTaskSourcing(result: any, _args, cache) {
      linkTask(cache, result.restartTaskSourcing);
      for (const field of cache.inspectFields("Query")) {
        if (field.fieldName === "taskStashScenes") cache.invalidate("Query", field.fieldName, field.arguments ?? {});
      }
    },
    retryTask(result: any, _args, cache) { linkTask(cache, result.retryTask); },
    resolveTaskFiles(result: any, _args, cache) { linkTask(cache, result.resolveTaskFiles); },
    resolveBlockedSourcingTask(result: any, _args, cache) { linkTask(cache, result.resolveBlockedSourcingTask); },
    deleteTask(result: any, _args, cache) { if (result.deleteTask?.id) unlinkTask(cache, result.deleteTask.id, true); },
    retryTasks(result: any, _args, cache) { applyTaskBatch(cache, result.retryTasks); },
    processTaskIngest(result: any, _args, cache) { applyTaskBatch(cache, result.processTaskIngest); },
    deleteTasks(result: any, _args, cache) { applyTaskBatch(cache, result.deleteTasks, true); },
    subscribePerformer(result: any, _args, cache) { upsertSubscribedPerformer(cache, result.subscribePerformer); },
    unsubscribePerformer(_result: any, args: any, cache) { removeSubscribedPerformer(cache, args.stashPerformerID); },
    refreshSubscribedPerformer(result: any, _args, cache) { upsertSubscribedPerformer(cache, result.refreshSubscribedPerformer); },
    refreshSubscriptionsNow(result: any, _args, cache) { replaceSubscribedPerformers(cache, result.refreshSubscriptionsNow ?? []); },
    subscribePerformers(result: any, _args, cache) { applyPerformerBatch(cache, result.subscribePerformers, "subscribe"); },
    unsubscribePerformers(result: any, _args, cache) { applyPerformerBatch(cache, result.unsubscribePerformers, "unsubscribe"); },
    refreshSubscribedPerformers(result: any, _args, cache) { applyPerformerBatch(cache, result.refreshSubscribedPerformers, "refresh"); },
    queuePerformerScenes(result: any, _args, cache) { linkQueuedSceneTasks(cache, result.queuePerformerScenes); }
  }
};

export const graphcacheExchange = cacheExchange({
  keys: graphcacheKeys,
  updates: graphcacheUpdates
});
