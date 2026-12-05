import { describe, expect, it, vi } from "vitest";
import { graphcacheKeys, graphcacheUpdates } from "./cache";
import { createClient, fetchExchange, gql } from "@urql/core";
import { cacheExchange } from "@urql/exchange-graphcache";

it("keeps overlapping aggregate search IDs isolated across sources and queries", async () => {
  const query = gql`query SearchCache($query: String!, $source: LocalSearchSource!) {
    localSearch(query: $query, source: $source) { total page pageSize items { id title href } }
  }`;
  const client = createClient({
    url: "http://moji.test/graphql",
    preferGetMethod: false,
    exchanges: [cacheExchange({ keys: graphcacheKeys }), fetchExchange],
    fetch: vi.fn(async (_url, options) => {
      const { variables } = JSON.parse(options!.body as string);
      return new Response(JSON.stringify({ data: { localSearch: {
        __typename: "LocalSearchPage", total: 1, page: 1, pageSize: 12,
        items: [{ __typename: "LocalSearchItem", id: "1", title: `${variables.source}:${variables.query}`, href: `/${variables.source}/1` }],
      } } }), { headers: { "Content-Type": "application/json" } });
    }),
  });
  for (const source of ["SCENES", "PERFORMERS"]) {
    const response = await client.query(query, { source, query: "Demo" }).toPromise();
    expect(response.error).toBeUndefined();
  }
  await client.query(query, { source: "SCENES", query: "Other" }).toPromise();
  for (const source of ["SCENES", "PERFORMERS"]) {
    const result = await client.query(query, { source, query: "Demo" }, { requestPolicy: "cache-only" }).toPromise();
    expect(result.data.localSearch.items[0].title).toBe(`${source}:Demo`);
  }
});

it.each(["single", "batch"])("preserves the %s deletion receipt while removing the task from cached reads", async (mode) => {
  const task = { __typename: "Task", id: "deleted", code: "DEMO-123" };
  const client = createClient({
    url: "http://moji.test/graphql",
    preferGetMethod: false,
    exchanges: [cacheExchange({ keys: graphcacheKeys, updates: graphcacheUpdates }), fetchExchange],
    fetch: vi.fn(async (_url, options) => {
      const { query } = JSON.parse(options!.body as string);
      const receipt = mode === "single" ? { deleteTask: task } : {
        deleteTasks: { __typename: "TaskBatchPayload", batchId: "batch", results: [
          { __typename: "TaskBatchResult", taskId: task.id, status: "SUCCEEDED", task }
        ] }
      };
      return new Response(JSON.stringify({ data: query.includes("mutation") ? receipt : {
        tasks: [task], task, taskDetailSnapshot: { __typename: "TaskDetailSnapshot", sequence: 1, streamId: "test", task }
      } }), {
        headers: { "Content-Type": "application/json" }
      });
    })
  });
  const query = gql`query CachedTasks {
    tasks { id code } task(id: "deleted") { id code }
    taskDetailSnapshot(id: "deleted") { sequence streamId task { id code } }
  }`;
  expect((await client.query(query, {}).toPromise()).error).toBeUndefined();
  const mutation = mode === "single"
    ? gql`mutation DeleteTask { deleteTask(id: "deleted") { id code } }`
    : gql`mutation DeleteTasks { deleteTasks(ids: ["deleted"]) { batchId results { taskId status task { id code } } } }`;
  const result = await client.mutation(mutation, {}).toPromise();
  expect(result.error).toBeUndefined();
  const deleted = mode === "single" ? result.data?.deleteTask : result.data?.deleteTasks.results[0].task;
  expect(deleted).toMatchObject({ id: "deleted", code: "DEMO-123" });
  const cached = await client.query(gql`query RemainingTasks { tasks { id code } }`, {}, { requestPolicy: "cache-only" }).toPromise();
  expect(cached.data?.tasks).toEqual([]);
  // Without a schema, Graphcache may require revalidation when a field that
  // was non-null becomes null. It must never return the deleted detail.
  const detail = await client.query(query, {}, { requestPolicy: "cache-only" }).toPromise();
  expect(detail.data?.task ?? null).toBeNull();
  expect(detail.data?.taskDetailSnapshot.task ?? null).toBeNull();
});

function fakeCache(initial: Record<string, unknown> = {}, inspectedFields: Array<{ fieldName: string; arguments?: Record<string, unknown>; }> = []) {
  const fields = new Map(Object.entries(initial));
  const links = vi.fn((entity: string, field: string, value: unknown) => fields.set(`${entity}.${field}`, value));
  const cache = {
    keyOfEntity(entity: any) {
      if (typeof entity === "string") return entity;
      if (entity.__typename === "StashPerformerScene") return `StashPerformerScene:${entity.key}`;
      if (entity.__typename === "SubscribedPerformer") return `SubscribedPerformer:${entity.performer.id}`;
      return entity.id ? `${entity.__typename}:${entity.id}` : null;
    },
    resolve(entity: string, field: string) { return fields.get(`${entity}.${field}`) ?? null; },
    link: links,
    invalidate: vi.fn(),
    writeFragment: vi.fn(),
    inspectFields: vi.fn(() => inspectedFields)
  };
  return { cache: cache as any, fields, links };
}

const updates = graphcacheUpdates as any;

describe("graphcache configuration", () => {
  it("keeps cached tasks when the deletion returns no success receipt", () => {
    const { cache, fields } = fakeCache({ "Query.tasks": ["Task:task-1"] });
    updates.Mutation.deleteTask({ deleteTask: null }, { id: "task-1" }, cache);
    updates.Mutation.deleteTasks({ deleteTasks: { results: [{ status: "FAILED", taskId: "task-1" }] } }, {}, cache);
    expect(fields.get("Query.tasks")).toEqual(["Task:task-1"]);
    expect(cache.invalidate).not.toHaveBeenCalled();
    expect(cache.link).not.toHaveBeenCalled();
  });
  it("keeps the restarted task in the list and invalidates cached Stash scenes", () => {
    const { cache, fields } = fakeCache({ "Query.tasks": ["Task:task-1"] }, [
      { fieldName: "taskStashScenes", arguments: { id: "task-1" } }
    ]);
    updates.Mutation.restartTaskSourcing({ restartTaskSourcing: { __typename: "Task", id: "task-1", stage: "SOURCING" } }, {}, cache);
    expect(fields.get("Query.tasks")).toEqual(["Task:task-1"]);
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "taskStashScenes", { id: "task-1" });
  });
  it("uses stable singleton and composite keys", () => {
    expect(graphcacheKeys.Settings?.({} as any)).toBe("singleton");
    expect(graphcacheKeys.StashPerformerScene?.({ key: "scene-1" } as any)).toBe("scene-1");
    expect(graphcacheKeys.MatchedStashBox?.({ endpoint: "https://stashbox", performerId: "p1" } as any)).toBe("https://stashbox:p1");
  });

  it("inserts and removes tasks from the shared root list", () => {
    const { cache, fields } = fakeCache({ "Query.tasks": ["Task:old"] });
    updates.Subscription.taskEvents({ taskEvents: { type: "CREATED", taskId: "new", task: { __typename: "Task", id: "new" } } }, {}, cache);
    expect(fields.get("Query.tasks")).toEqual(["Task:new", "Task:old"]);

    updates.Subscription.taskEvents({ taskEvents: { type: "DELETED", taskId: "old", task: null } }, {}, cache);
    expect(fields.get("Query.tasks")).toEqual(["Task:new"]);
    expect(cache.invalidate).toHaveBeenCalledWith("Task:old");
  });

  it("updates performer scene task summaries and invalidates scene queries when membership can change", () => {
    const { cache } = fakeCache({ "Query.tasks": ["Task:task-1"], "Query.stashPerformerScenes":"Page:p1", "Page:p1.items":["Scene:a"], "Scene:a.code":"ABC-123" }, [
      { fieldName: "stashPerformerScenes", arguments: { id: "p1", input: { page: 1 } } },
      { fieldName: "stashPerformerDetail", arguments: { id: "p1" } },
      { fieldName: "tasks" }
    ]);
    updates.Subscription.taskEvents({ taskEvents: { type: "UPDATED", taskId: "task-1", task: { id: "task-1", stage: "DOWNLOADING", stageStatus: "RUNNING", stageLabel: "Downloading", stageStatusLabel: "Running", progress: 0.5 } } }, {}, cache);
    expect(cache.writeFragment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ __typename: "PerformerSceneTask", id: "task-1", progress: 0.5 }));
    expect(cache.invalidate).not.toHaveBeenCalledWith("Query", "stashPerformerScenes", expect.anything());

    updates.Subscription.taskEvents({ taskEvents: { type: "CREATED", taskId: "task-2", task: { __typename: "Task", id: "task-2", code:"ABC-123" } } }, {}, cache);
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "stashPerformerScenes", { id: "p1", input: { page: 1 } });
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "stashPerformerDetail", { id: "p1" });
    cache.invalidate.mockClear();
    updates.Subscription.taskEvents({ taskEvents: { type: "UPDATED", taskId: "task-1", task: { id: "task-1", stage: "COMPLETED" } } }, {}, cache);
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "stashPerformerDetail", { id: "p1" });
  });

  it("does not reload unrelated performer scene pages for task membership changes", () => {
    const { cache } = fakeCache({ "Query.stashPerformerScenes":"Page:p1", "Page:p1.items":["Scene:a"], "Scene:a.code":"ABC-123", "Scene:a.mojiTask":"PerformerSceneTask:linked", "PerformerSceneTask:linked.id":"linked" }, [
      {fieldName:"stashPerformerScenes",arguments:{id:"p1",input:{page:1}}},
    ]);
    updates.Subscription.taskEvents({ taskEvents:{type:"CREATED",taskId:"other",task:{id:"other",code:"OTHER-001"}} }, {}, cache);
    expect(cache.invalidate).not.toHaveBeenCalledWith("Query","stashPerformerScenes",expect.anything());
    updates.Subscription.taskEvents({ taskEvents:{type:"DELETED",taskId:"linked",task:null} }, {}, cache);
    expect(cache.invalidate).toHaveBeenCalledWith("Query","stashPerformerScenes",{id:"p1",input:{page:1}});
  });

  it("updates subscribed performer membership without broad query refreshes", () => {
    const { cache, fields } = fakeCache({ "Query.subscribedPerformers": [] });
    const performer = { __typename: "SubscribedPerformer", performer: { id: "p1" } };
    updates.Mutation.subscribePerformer({ subscribePerformer: performer }, {}, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual(["SubscribedPerformer:p1"]);

    fields.set("SubscribedPerformer:p1.performer", "StashPerformer:p1");
    fields.set("StashPerformer:p1.id", "p1");
    updates.Mutation.unsubscribePerformer({}, { stashPerformerID: "p1" }, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual([]);
    expect(cache.writeFragment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "p1", subscribed: false }));
  });

  it("does not add an unsubscribed actor to subscriptions after a manual check", () => {
    const { cache, fields } = fakeCache({ "Query.subscribedPerformers": ["SubscribedPerformer:p1"], "SubscribedPerformer:p1.performer": "StashPerformer:p1", "StashPerformer:p1.id": "p1" });
    updates.Subscription.performerSubscriptionEvents({ performerSubscriptionEvents: { type: "UPDATED", performerId: "p1", state: { __typename: "SubscribedPerformer", performer: { id: "p1", subscribed: false } } } }, {}, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual([]);
    expect(cache.writeFragment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "p1", subscribed: false }));
    updates.Mutation.refreshSubscriptionsNow({ refreshSubscriptionsNow: [{ __typename: "SubscribedPerformer", performer: { id: "p1", subscribed: false } }] }, {}, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual([]);
  });

  it("refreshes filtered and sorted performer pages after subscription changes", () => {
    const filtered = { options: { filter: "SUBSCRIBED", sort: "DEFAULT" } };
    const sorted = { options: { filter: "ALL", sort: "ACTIVITY" } };
    const { cache } = fakeCache({}, [
      { fieldName: "performerWorkspace", arguments: filtered },
      { fieldName: "performerWorkspace", arguments: sorted },
      { fieldName: "performerWorkspace", arguments: { options: { filter: "ALL", sort: "DEFAULT" } } }
    ]);
    updates.Mutation.subscribePerformer({ subscribePerformer: { __typename: "SubscribedPerformer", performer: { id: "p1" } } }, {}, cache);
    expect(cache.invalidate).toHaveBeenCalledTimes(2);
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "performerWorkspace", filtered);
    expect(cache.invalidate).toHaveBeenCalledWith("Query", "performerWorkspace", sorted);
  });

  it("applies performer subscription events idempotently", () => {
    const { cache, fields } = fakeCache({ "Query.subscribedPerformers": [] });
    const state = { __typename: "SubscribedPerformer", performer: { id: "p1" } };
    updates.Subscription.performerSubscriptionEvents({ performerSubscriptionEvents: { type: "CREATED", performerId: "p1", state } }, {}, cache);
    updates.Subscription.performerSubscriptionEvents({ performerSubscriptionEvents: { type: "UPDATED", performerId: "p1", state } }, {}, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual(["SubscribedPerformer:p1"]);

    fields.set("SubscribedPerformer:p1.performer", "StashPerformer:p1");
    fields.set("StashPerformer:p1.id", "p1");
    updates.Subscription.performerSubscriptionEvents({ performerSubscriptionEvents: { type: "DELETED", performerId: "p1", state: null } }, {}, cache);
    expect(fields.get("Query.subscribedPerformers")).toEqual([]);
  });

  it("updates performer workspace membership for batch mutations", () => {
    const parent = "PerformerWorkspaceSnapshot:singleton.subscribedPerformers";
    const { cache, fields } = fakeCache({ [parent]: [] });
    const state = { __typename: "SubscribedPerformer", performer: { id: "p1" } };
    updates.Mutation.subscribePerformers({ subscribePerformers: { results: [{ status: "SUCCEEDED", performerId: "p1", state }] } }, {}, cache);
    expect(fields.get(parent)).toEqual(["SubscribedPerformer:p1"]);

    fields.set("SubscribedPerformer:p1.performer", "StashPerformer:p1");
    fields.set("StashPerformer:p1.id", "p1");
    updates.Mutation.unsubscribePerformers({ unsubscribePerformers: { results: [{ status: "SUCCEEDED", performerId: "p1" }] } }, {}, cache);
    expect(fields.get(parent)).toEqual([]);
  });

  it("links queued scene results to normalized tasks", () => {
    const { cache, links } = fakeCache({ "Query.tasks": [] });
    updates.Mutation.queuePerformerScenes({
      queuePerformerScenes: {
        results: [{ key: "scene-1", task: { __typename: "Task", id: "task-1" } }]
      }
    }, {}, cache);
    expect(links).toHaveBeenCalledWith("StashPerformerScene:scene-1", "mojiTask", "Task:task-1");
    expect(links).toHaveBeenCalledWith("Query", "tasks", ["Task:task-1"]);
  });
});
