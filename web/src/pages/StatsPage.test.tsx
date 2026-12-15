// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, Provider } from "urql";
import { map, pipe } from "wonka";
import i18n from "../i18n/i18n";
import { Component as StatsRoute } from "../app/routes/StatsRoute";
import { StatsPage, type StatsPageProps } from "./StatsPage";
import type {
  IndexerReview,
  LibraryGrowth,
  SubscriptionReview,
  TaskReview
} from "../graphql/generated/graphql";

const taskReviewData: TaskReview = {
  rangeStartedAt: "2026-01-01T00:00:00Z",
  rangeEndedAt: "2026-01-30T12:00:00Z",
  timezone: "Asia/Shanghai",
  days: [
    { date: "2026-01-29", manual: 1, search: 0, subscription: 2, bytes: 3_000_000_000 },
    { date: "2026-01-30", manual: 0, search: 1, subscription: 1, bytes: 2_000_000_000 }
  ],
  deliveredCount: 5,
  deliveredBytes: 5_000_000_000,
  durations: {
    total: { sampleCount: 5, medianSeconds: 7200, p90Seconds: 18000 },
    sourcing: { sampleCount: 5, medianSeconds: 1800, p90Seconds: 5400 },
    downloading: { sampleCount: 5, medianSeconds: 3600, p90Seconds: 7200 },
    delivering: { sampleCount: 5, medianSeconds: 600, p90Seconds: 1200 }
  },
  subscriptionCompleted: 4,
  subscriptionAutomatic: 3,
  blockedReasons: [{ stage: "SCANNING", code: "STASH_IDENTIFY_FAILED", count: 2 }],
  waiting: { count: 3, underDay: 1, underWeek: 1, underMonth: 1, overMonth: 0 }
};

const subscriptionReviewData: SubscriptionReview = {
  rangeStartedAt: "2026-01-01T00:00:00Z",
  rangeEndedAt: "2026-01-30T12:00:00Z",
  discovered: 10,
  autoQueued: 5,
  sentToReview: 3,
  policySkipped: 2,
  undecided: 0,
  reviewApproved: 2,
  reviewRejected: 1,
  checkRuns: 6,
  checkSucceeded: 20,
  checkFailed: 1,
  checkSkipped: 2,
  checkCoverageStartedAt: "2026-01-05T00:00:00Z"
};

const libraryGrowthData: LibraryGrowth = {
  rangeStartedAt: "2026-01-01T00:00:00Z",
  rangeEndedAt: "2026-01-30T12:00:00Z",
  firstSampledOn: "2026-01-10",
  samples: [
    { date: "2026-01-10", sceneCount: 100, scenesBytes: 200_000_000_000, scenesDurationSeconds: 36000, performerCount: 20 },
    { date: "2026-01-30", sceneCount: 108, scenesBytes: 220_000_000_000, scenesDurationSeconds: 39600, performerCount: 22 }
  ]
};

const indexerReviewData: IndexerReview = {
  windowStartedAt: "2026-01-16T12:00:00Z",
  windowEndedAt: "2026-01-30T12:00:00Z",
  statisticsErrorCode: "",
  sites: [
    { instanceId: "builtin-one", name: "Sukebei", searches: 24, successRate: 95.8, averageElapsedMs: 1400 },
    { instanceId: "builtin-two", name: "Idle", searches: 0, successRate: null, averageElapsedMs: null }
  ]
};

function setup(overrides: Partial<StatsPageProps> = {}) {
  const props: StatsPageProps = {
    days: 30,
    onChangeDays: vi.fn(),
    taskReview: { data: taskReviewData, fetching: false, error: null, onRetry: vi.fn() },
    subscriptionReview: { data: subscriptionReviewData, fetching: false, error: null, onRetry: vi.fn() },
    libraryGrowth: { data: libraryGrowthData, fetching: false, error: null, onRetry: vi.fn() },
    indexerReview: { data: indexerReviewData, fetching: false, error: null, onRetry: vi.fn() },
    ...overrides
  };
  const view = render(
    <MemoryRouter>
      <StatsPage {...props} />
    </MemoryRouter>
  );
  return { ...props, ...view };
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

describe("StatsPage", () => {
  it("writes the selected range into the URL through StatsRoute", async () => {
    const client = createClient({
      url: "/graphql",
      exchanges: [
        () => ops$ =>
          pipe(
            ops$,
            map((op: any) => {
              const name = op.query.definitions.find((d: any) => d.kind === "OperationDefinition")?.name?.value;
              const data =
                name === "TaskReview"
                  ? { taskReview: taskReviewData }
                  : name === "SubscriptionReview"
                    ? { subscriptionReview: subscriptionReviewData }
                    : name === "LibraryGrowth"
                      ? { libraryGrowth: libraryGrowthData }
                      : { indexerReview: indexerReviewData };
              return { operation: op, data, stale: false, hasNext: false };
            })
          )
      ]
    });
    const router = createMemoryRouter([{ path: "/stats", element: <StatsRoute /> }], {
      initialEntries: ["/stats"]
    });
    render(
      <Provider value={client}>
        <RouterProvider router={router} />
      </Provider>
    );

    const group = await screen.findByRole("group", { name: "Review window" });
    expect(within(group).getByRole("button", { name: "30 days" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.setup().click(within(group).getByRole("button", { name: "7 days" }));
    expect(router.state.location.search).toBe("?range=7");
    await userEvent.setup().click(within(group).getByRole("button", { name: "90 days" }));
    expect(router.state.location.search).toBe("?range=90");
  });

  it("isolates one failed section and retries only that section", async () => {
    const onRetrySub = vi.fn();
    setup({
      subscriptionReview: {
        data: null,
        fetching: false,
        error: "Subscription stats unavailable",
        onRetry: onRetrySub
      }
    });

    expect(screen.getByText("Subscription stats unavailable")).toBeTruthy();
    expect(screen.getByText("Delivered scenes")).toBeTruthy();
    expect(screen.getByText("Sukebei")).toBeTruthy();

    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetrySub).toHaveBeenCalledOnce();
  });

  it("renders dashes and empty-state notes instead of fabricated zeroes", () => {
    setup({
      taskReview: {
        data: {
          ...taskReviewData,
          deliveredCount: 0,
          deliveredBytes: 0,
          days: [{ date: "2026-01-30", manual: 0, search: 0, subscription: 0, bytes: 0 }],
          durations: { total: null, sourcing: null, downloading: null, delivering: null },
          subscriptionCompleted: 0,
          subscriptionAutomatic: 0,
          blockedReasons: [],
          waiting: { count: 0, underDay: 0, underWeek: 0, underMonth: 0, overMonth: 0 }
        },
        fetching: false,
        error: null,
        onRetry: vi.fn()
      },
      libraryGrowth: {
        data: { ...libraryGrowthData, firstSampledOn: null, samples: [] },
        fetching: false,
        error: null,
        onRetry: vi.fn()
      }
    });

    expect(screen.getByText("No delivered scenes in this window.")).toBeTruthy();
    expect(screen.getByText("No stage duration samples in this window.")).toBeTruthy();
    expect(screen.getByText("No tasks are currently blocked.")).toBeTruthy();
    expect(screen.getByText("No tasks are waiting for resources.")).toBeTruthy();
    expect(screen.getByText(/No library samples recorded yet/)).toBeTruthy();
    expect(screen.queryByRole("img", { name: /Library scene count/ })).toBeNull();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(4);
  });

  it("shows library start date and 14-day retention note for 30/90d indexer reviews", () => {
    const props = setup({ days: 30 });
    expect(screen.getByText("Recording since 2026-01-10.")).toBeTruthy();
    expect(screen.getByText(/retained for the last 14 days/)).toBeTruthy();
    expect(screen.getByText("+8")).toBeTruthy();

    props.rerender(
      <MemoryRouter>
        <StatsPage {...props} days={90} />
      </MemoryRouter>
    );
    expect(screen.getByText(/retained for the last 14 days/)).toBeTruthy();

    props.rerender(
      <MemoryRouter>
        <StatsPage {...props} days={7} />
      </MemoryRouter>
    );
    expect(screen.queryByText(/retained for the last 14 days/)).toBeNull();
  });

  it("renders all review charts using ECharts SVG renderer including single-point library growth", () => {
    setup({
      libraryGrowth: {
        data: {
          ...libraryGrowthData,
          samples: [libraryGrowthData.samples[0]]
        },
        fetching: false,
        error: null,
        onRetry: vi.fn()
      }
    });

    const chartLabels = [
      "Daily deliveries chart showing 5 delivered scenes.",
      "Stage durations",
      "Currently blocked",
      "Subscription decisions",
      "Waiting for resources",
      "Library scene count series across 1 sampled days."
    ];
    for (const label of chartLabels) {
      const container = screen.getByRole("img", { name: label });
      expect(container.querySelector("svg")).toBeTruthy();
    }
  });
});
