// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n/i18n";
import type { DashboardTask } from "../../utils";
import { TaskCard } from "./TaskCard";
import { TaskTimeline } from "./TaskTimeline";

const baseTask = {
  id: "stall-card",
  source: "MANUAL",
  code: "STALL-100",
  stage: "DOWNLOADING",
  stageStatus: "RUNNING",
  progress: 0.4,
  createdAt: "2026-10-18T01:00:00Z",
  updatedAt: "2026-10-19T02:00:00Z"
} as DashboardTask;

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("task stall duration display", () => {
  it("hides stall duration below 60 seconds and shows formatted duration at or above 60 seconds", () => {
    const { rerender, container } = render(<TaskCard task={{ ...baseTask, stallSeconds: 59, stallCounting: false }} onOpen={vi.fn()} />);
    expect(container.querySelector(".task-status-progress__stall")).toBeNull();

    rerender(<TaskCard task={{ ...baseTask, stallSeconds: 3720, stallCounting: false }} onOpen={vi.fn()} />);
    expect(screen.getByText("Stalled 1h 2m")).toBeTruthy();
  });

  it("increments stall duration on minute clock ticks only when counting", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-20T00:00:00Z"));
    const { rerender, unmount } = render(<TaskCard task={{ ...baseTask, version: "v1", stallSeconds: 60, stallCounting: true }} onOpen={vi.fn()} />);
    expect(screen.getByText("Stalled 1m")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("Stalled 2m")).toBeTruthy();

    rerender(<TaskCard task={{ ...baseTask, version: "v2", stallSeconds: 120, stallCounting: false }} onOpen={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByText("Stalled 2m")).toBeTruthy();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders stall duration in task detail timeline download step", () => {
    render(
      <TaskTimeline
        steps={[
          { key: "sourcing", label: "Sourcing", detail: "", state: "done", tone: "tone-success" },
          { key: "downloading", label: "Downloading", detail: "", state: "current", tone: "tone-info" },
          { key: "pending_ingest", label: "Ingest", detail: "", state: "upcoming", tone: "tone-neutral" }
        ]}
        downloadProgress={{ percent: 40, label: "Download progress 40%", active: false, stallSeconds: 9000, stallCounting: true, deadScore: 82, deadReasons: ["STALLED", "NO_SEEDS"], version: "v1" }}
      />
    );
    expect(screen.getByText("Stalled 2h 30m")).toBeTruthy();
    expect(screen.getByText("Dead score 82")).toBeTruthy();
    expect(screen.getByText(/No download progress · No active seeds/)).toBeTruthy();
  });

  it("hides dead score below 30 on task cards and emphasizes high scores at or above 60", () => {
    const { rerender, container } = render(
      <TaskCard task={{ ...baseTask, deadScore: 29, deadReasons: ["NO_SEEDS"] }} onOpen={vi.fn()} />
    );
    expect(container.querySelector(".task-dead-score")).toBeNull();

    rerender(<TaskCard task={{ ...baseTask, deadScore: 45, deadReasons: ["STALLED", "SEEDS_UNREACHABLE"] }} onOpen={vi.fn()} />);
    const medium = container.querySelector(".task-dead-score");
    expect(medium?.textContent).toBe("Dead score 45");
    expect(medium?.classList.contains("is-high")).toBe(false);
    expect(medium?.getAttribute("title")).toBe("No download progress · Seeds unreachable");

    rerender(<TaskCard task={{ ...baseTask, deadScore: 82, deadReasons: ["META_STALLED", "NO_SEEDS"] }} onOpen={vi.fn()} />);
    const high = container.querySelector(".task-dead-score");
    expect(high?.textContent).toBe("Dead score 82");
    expect(high?.classList.contains("is-high")).toBe(true);
    expect(high?.getAttribute("title")).toBe("Metadata unavailable · No active seeds");
  });
});
