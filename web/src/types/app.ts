/**
 * Application-level type definitions shared across components.
 */

export type DrawerKey = "search" | "upcoming" | "subscription-history" | "performance" | "stats" | "settings" | "help" | "task" | "task-resolution" | "task-selection-report" | "task-queue" | "review-queue" | "task-batch-result" | "performer-batch-result" | "performer-batch-confirm" | "subscription-check" | "discovery" | "torrents" | "confirm" | "indexer-login" | "indexer-diagnostics" | null;

export type ToastTone = "tone-success" | "tone-danger" | "tone-info";
export type ToastPhase = "entering" | "leaving";
export type ToastItem = {
  id: number;
  tone: ToastTone;
  message: string;
  phase: ToastPhase;
  /** Override the default lifetime (ms) for the progress bar animation. */
  lifetimeMs?: number;
};

export type SettingsTab = "indexers" | "stash" | "tasks" | "downloader" | "system" | "logs" | "about";

export type TaskStatusFilter = "all" | "running" | "completed" | "failed" | "waiting";
export type SortDirection = "asc" | "desc";
export type TaskSortKey = "title" | "createdAt" | "releaseDate" | "progress" | "stalledDuration" | "deadScore";
