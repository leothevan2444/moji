// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n/i18n";
import type { DashboardTask } from "../utils";
import { TaskStage, TaskStageStatus } from "../graphql/generated/graphql";
import { TasksPage } from "./TasksPage";

const task = {
  id: "task-1",
  source: "MANUAL",
  code: "TASK-1",
  stage: "DOWNLOADING",
  stageStatus: "RUNNING",
  stageLabel: "Downloading",
  stageStatusLabel: "Running",
  progress: 0.25,
  createdAt: "2026-07-14T00:00:00Z",
  updatedAt: "2026-07-14T00:00:00Z"
} as DashboardTask;

function renderPage(overrides: Partial<React.ComponentProps<typeof TasksPage>> = {}) {
  const callbacks = {
    onSearchChange: vi.fn(), onStatusChange: vi.fn(), onSortChange: vi.fn(), onDirectionChange:vi.fn(), onToggleGroup: vi.fn(),
    onRefresh: vi.fn(), onOpenQueue: vi.fn(), onOpenTask: vi.fn(), onRetryTask: vi.fn(),
    onResolveTask: vi.fn(), onDeleteTask: vi.fn(), onToggleTaskSelection: vi.fn(), onSelectVisibleTasks: vi.fn(),
    onClearTaskSelection: vi.fn(), onBatchRetry: vi.fn(), onBatchDelete: vi.fn()
  };
  render(<TasksPage
    tasks={[task]}
    taskSearch=""
    taskStatus="all"
    taskSort="createdAt"
    taskGroupOpen={{ attention: true, active: true, waiting: true, completed: true }}
    pendingTaskRetryId={null}
    pendingTaskDeleteId={null}
    selectedTaskIds={[]}
    batchPending={false}
    refreshing={false}
    {...callbacks}
    {...overrides}
  />);
  return callbacks;
}

describe("TasksPage task controls", () => {
  beforeEach(async () => { localStorage.removeItem("moji:tasks-grouped"); await i18n.changeLanguage("en"); });
  afterEach(cleanup);

  it("replaces retained tasks with loading feedback instead of showing stale cards", () => {
    renderPage({ refreshing: true });
    expect(screen.queryByRole("button", { name: /TASK-1.*Open details/i })).toBeNull();
    expect(screen.getByRole("status", { name: "Loading page" })).toBeTruthy();
    expect(screen.queryByText("No tasks yet")).toBeNull();
  });

  it("matches the homepage rolling completion count using verified completion time", () => {
    const now = Date.now();
    const completed = (id: string, hours: number, stage = TaskStage.Completed) => ({ ...task, id, code: id, stage, stageStatus: TaskStageStatus.Done, ingestCompletedAt: new Date(now - hours * 3600000).toISOString() });
    renderPage({ taskStatus: "completed", completedWithin24Hours: true, tasks: [completed("RECENT", 1), completed("OLD", 25), { ...completed("NO-MILESTONE", 1), ingestCompletedAt: null }, completed("FUTURE", -1), completed("DOWNLOAD-ONLY", 1, TaskStage.PendingIngest)] });
    expect(screen.getByText("RECENT")).toBeTruthy();
    for (const label of ["OLD", "NO-MILESTONE", "FUTURE", "DOWNLOAD-ONLY"]) expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText(/Completed in the last 24 hours/)).toBeTruthy();
  });

  it("switches card activation from details to selection in multi-select mode", async () => {
    const user = userEvent.setup();
    const callbacks = renderPage();
    expect(screen.queryByLabelText("More actions for TASK-1")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Delete task: TASK-1" }));
    expect(callbacks.onDeleteTask).toHaveBeenCalledWith("task-1");
    expect(callbacks.onOpenTask).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /TASK-1.*Open details/i }));
    expect(callbacks.onOpenTask).toHaveBeenCalledWith("task-1");

    await user.click(screen.getByRole("button", { name: "Enter multi-select mode" }));
    expect(screen.getByRole("region", { name: "Selected task actions" }).textContent).toContain("0 selected");
    expect(screen.getByRole("checkbox", { name: "Select task: TASK-1" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Select task: TASK-1" }));
    expect(callbacks.onToggleTaskSelection).toHaveBeenCalledWith("task-1");
    expect(callbacks.onOpenTask).toHaveBeenCalledTimes(1);
  });

  it("offers refresh without a manual task-processing button", () => {
    renderPage();
    expect(screen.queryByText("Check tasks automatically every 60 seconds")).toBeNull();
    expect(screen.queryByText(/processing is paused/)).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh" }).classList.contains("workspace-toolbar__action")).toBe(true);
    expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull();
    expect(screen.queryByRole("button", { name: "More task actions" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Process.*ingest/ })).toBeNull();
  });

  it("shows pending ingest with other active tasks without a manual ingest action", async () => {
    renderPage({ taskStatus: "running", tasks: [{ ...task, stage: TaskStage.PendingIngest, stageStatus: TaskStageStatus.Pending }] });
    expect(screen.getByRole("button", { name: /TASK-1.*Open details/i })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "In progress" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Process ingest/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Enter multi-select mode" }));
    expect(screen.getByRole("region", { name: "Selected task actions" }).textContent).not.toContain("Ingest");
  });

  it("keeps waiting resources out of in-progress results and offers a dedicated category", () => {
    renderPage({ taskStatus: "running", tasks: [{ ...task, stage: TaskStage.Sourcing, stageStatus: TaskStageStatus.Pending, sourcingNextCheckAt: "2026-10-23T00:00:00Z" }] });
    expect(screen.queryByRole("button", { name: /TASK-1.*Open details/i })).toBeNull();
    const filters = within(screen.getByRole("toolbar", { name: "Filter tasks by status" }));
    expect(filters.getByRole("button", { name: "Waiting for resources 1" })).toBeTruthy();
    expect(filters.getByRole("button", { name: "In progress 0" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("combobox", { name: "Task category" })).toBeNull();
  });

  it("opens a queue for all attention tasks even when the list uses another category", async () => {
    const callbacks = renderPage({ taskStatus: "completed", tasks: [{ ...task, stageStatus: TaskStageStatus.Blocked }] });
    await userEvent.setup().click(screen.getByRole("button", { name: "Open task workbench (1 tasks)" }));
    expect(callbacks.onOpenQueue).toHaveBeenCalledTimes(1);
  });

  it("finds tasks by torrent name while displaying the code as their title", () => {
    renderPage({ taskSearch: "Release title", tasks: [{ ...task, torrentName: "Release title 1080p" }] });
    expect(screen.getByRole("button", { name: /TASK-1.*Open details/i })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Release title 1080p" })).toBeNull();
  });

  it("keeps counted filters independent of the selected category and the global workbench", async () => {
    const callbacks = renderPage({ taskStatus: "completed", taskSearch: "match", tasks: [
      {...task, id:"active", code:"MATCH-1"},
      {...task, id:"done", code:"MATCH-2", stage:TaskStage.Completed, stageStatus:TaskStageStatus.Done},
      {...task, id:"attention", code:"OTHER", stageStatus:TaskStageStatus.Blocked},
    ] });
    const filters = within(screen.getByRole("toolbar", {name:"Filter tasks by status"}));
    expect(filters.getByRole("button", {name:"All tasks 2"})).toBeTruthy();
    expect(filters.getByRole("button", {name:"In progress 1"})).toBeTruthy();
    const selected = filters.getByRole("button", {name:"Completed 1"});
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    await userEvent.setup().click(selected);
    expect(callbacks.onStatusChange).not.toHaveBeenCalled();
    await userEvent.setup().click(filters.getByRole("button", {name:"Needs attention 0"}));
    expect(callbacks.onStatusChange).toHaveBeenCalledWith("failed");
    expect(screen.getByRole("button", {name:"Open task workbench (1 tasks)"})).toBeTruthy();
  });

  it("uses server counts across all pages instead of counting the visible cards", () => {
    renderPage({serverPage:{page:2,pageSize:24,totalPages:5,totalCount:100,
      stats:{total:100,active:100,completed:0,attention:2,waiting:0},
      filterCounts:{total:100,active:98,completed:0,attention:2,waiting:0}}});
    const filters = within(screen.getByRole("toolbar", {name:"Filter tasks by status"}));
    expect(filters.getByRole("button", {name:"All tasks 100"})).toBeTruthy();
    expect(filters.getByRole("button", {name:"In progress 98"})).toBeTruthy();
  });

  it("shows unknown counts until the first server response rather than fake zeroes", () => {
    renderPage({tasks:[],serverPage:null,refreshing:true});
    const group=within(screen.getByRole("toolbar",{name:"Filter tasks by status"}));
    expect(group.getByRole("button",{name:"All tasks —"})).toBeTruthy();
    expect(group.queryByRole("button",{name:"All tasks 0"})).toBeNull();
  });

  it("uses separate sort controls and keeps grouping as a persisted browser preference", async () => {
    const callbacks=renderPage();const user=userEvent.setup();
    expect(screen.queryByRole("heading",{name:"In progress"})).toBeNull();
    await user.click(screen.getByRole("button",{name:"Creation time: Descending; switch to Ascending"}));
    expect(callbacks.onDirectionChange).toHaveBeenCalledWith("asc");
    await user.selectOptions(screen.getByRole("combobox",{name:"Task sort order"}),"releaseDate");
    expect(callbacks.onSortChange).toHaveBeenCalledWith("releaseDate");
    await user.click(screen.getByRole("button",{name:"Enable task grouping"}));
    expect(screen.getByRole("heading",{name:"In progress"})).toBeTruthy();
    expect(localStorage.getItem("moji:tasks-grouped")).toBe("true");
    cleanup();renderPage();
    expect(screen.getByRole("button",{name:"Disable task grouping"}).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button",{name:"Disable task grouping"}));
    expect(screen.queryByRole("heading",{name:"In progress"})).toBeNull();
  });

  it("supports sorting by stalled duration and keeps non-stalled tasks last", async () => {
    const callbacks = renderPage({
      taskSort: "stalledDuration",
      taskDirection: "desc",
      tasks: [
        { ...task, id: "zero", code: "ZERO-1", stallSeconds: 0, stallCounting: false },
        { ...task, id: "short", code: "SHORT-1", stallSeconds: 180, stallCounting: true },
        { ...task, id: "long", code: "LONG-1", stallSeconds: 7200, stallCounting: true }
      ]
    });
    const order = () => screen.getAllByRole("button", { name: /Open details/i }).map(el => el.textContent);
    expect(order()).toEqual(["LONG-1", "SHORT-1", "ZERO-1"]);
    await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Task sort order" }), "stalledDuration");
    expect(callbacks.onSortChange).toHaveBeenCalledWith("stalledDuration");
  });

  it("supports sorting by dead score while keeping stalled duration available", async () => {
    const callbacks = renderPage({
      taskSort: "deadScore",
      taskDirection: "desc",
      tasks: [
        { ...task, id: "zero", code: "ZERO-1", deadScore: 0, stallSeconds: 9999 },
        { ...task, id: "tie-short", code: "TIE-S", deadScore: 60, stallSeconds: 300 },
        { ...task, id: "tie-long", code: "TIE-L", deadScore: 60, stallSeconds: 3600 },
        { ...task, id: "highest", code: "HIGH-1", deadScore: 88, stallSeconds: 1800 }
      ]
    });
    const order = () => screen.getAllByRole("button", { name: /Open details/i }).map(el => el.textContent);
    expect(order()).toEqual(["HIGH-1", "TIE-L", "TIE-S", "ZERO-1"]);
    const select = screen.getByRole("combobox", { name: "Task sort order" });
    expect(within(select).getByRole("option", { name: "Stall duration" })).toBeTruthy();
    expect(within(select).getByRole("option", { name: "Dead score" })).toBeTruthy();
    await userEvent.setup().selectOptions(select, "deadScore");
    expect(callbacks.onSortChange).toHaveBeenCalledWith("deadScore");
  });

});
