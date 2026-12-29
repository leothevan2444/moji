import { describe, expect, it } from "vitest";
import { parseTaskSearchParams } from "../app/searchParams";
import type { DashboardTask } from "./taskUtils";
import {
  attentionTasksHref,
  runningTasksHref,
  taskRowLabels,
  taskStageAndSubstate,
} from "./taskPresentation";

describe("v2RouteMap", () => {
  it("serializes running and attention task hrefs compatible with parseTaskSearchParams", () => {
    const runningUrl = new URL(runningTasksHref(), "http://moji.invalid");
    expect(parseTaskSearchParams(runningUrl.searchParams).status).toBe("running");

    const attentionUrl = new URL(attentionTasksHref(), "http://moji.invalid");
    expect(parseTaskSearchParams(attentionUrl.searchParams).status).toBe("failed");
  });

  it("avoids duplicate code and subtitle labels on task rows", () => {
    const base = { id: "t1", code: "SSIS-801", torrentName: "" } as DashboardTask;
    expect(taskRowLabels(base)).toEqual({ code: "SSIS-801", subtitle: null });
    expect(
      taskRowLabels({ ...base, torrentName: "ssis-801" } as DashboardTask),
    ).toEqual({ code: "SSIS-801", subtitle: null });
    expect(
      taskRowLabels({ ...base, torrentName: "[FHD] SSIS-801.mp4" } as DashboardTask),
    ).toEqual({ code: "SSIS-801", subtitle: "[FHD] SSIS-801.mp4" });
  });

  it("maps task stage to the 4 colored buckets and optional gray substate", () => {
    const tr = (key: string) => key;

    expect(
      taskStageAndSubstate(
        { id: "c1", stage: "COMPLETED", stageStatus: "DONE", qbittorrentState: "uploading" } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.completed",
      stageTone: "success",
      substateLabel: null,
    });

    expect(
      taskStageAndSubstate(
        { id: "c2", stage: "COMPLETED", stageStatus: "DONE", qbittorrentState: "missing" } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.completed",
      stageTone: "success",
      substateLabel: "downloader.states.missing",
    });

    expect(
      taskStageAndSubstate(
        { id: "a1", stage: "DOWNLOADING", stageStatus: "RUNNING", qbittorrentState: "downloading" } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.running",
      stageTone: "accent",
      substateLabel: "downloader.states.downloading",
    });

    expect(
      taskStageAndSubstate(
        { id: "a2", stage: "TRANSFERRING", stageStatus: "RUNNING", qbittorrentState: "" } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.running",
      stageTone: "accent",
      substateLabel: null,
    });

    expect(
      taskStageAndSubstate(
        {
          id: "w1",
          stage: "SOURCING",
          stageStatus: "PENDING",
          sourcingNextCheckAt: "2026-12-22T01:00:00Z",
          qbittorrentState: "",
        } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.waiting",
      stageTone: "warning",
      substateLabel: null,
    });

    expect(
      taskStageAndSubstate(
        { id: "f1", stage: "DOWNLOADING", stageStatus: "BLOCKED", qbittorrentState: "stalledDL" } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.failed",
      stageTone: "danger",
      substateLabel: "downloader.states.stalledDL",
    });

    expect(
      taskStageAndSubstate(
        {
          id: "f2",
          stage: "DOWNLOADING",
          stageStatus: "BLOCKED",
          stageErrorCode: "TORRENT_MISSING",
          qbittorrentState: "missing",
        } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.failed",
      stageTone: "danger",
      substateLabel: "downloader.states.missing",
    });

    expect(
      taskStageAndSubstate(
        {
          id: "f3",
          stage: "SOURCING",
          stageStatus: "BLOCKED",
          stageErrorCode: "NO_CANDIDATE",
        } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.failed",
      stageTone: "danger",
      substateLabel: "taskModel.failure.noCandidate",
    });

    expect(
      taskStageAndSubstate(
        {
          id: "f4",
          stage: "SCANNING",
          stageStatus: "BLOCKED",
          stageErrorCode: "STASH_INGEST_INCOMPLETE",
        } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.failed",
      stageTone: "danger",
      substateLabel: "workbench.issues.STASH_INGEST_INCOMPLETE",
    });

    expect(
      taskStageAndSubstate(
        {
          id: "f5",
          stage: "SOURCING",
          stageStatus: "BLOCKED",
        } as DashboardTask,
        tr,
      ),
    ).toEqual({
      stageLabel: "tasks.filters.failed",
      stageTone: "danger",
      substateLabel: "taskModel.failure.blocked",
    });
  });
});
