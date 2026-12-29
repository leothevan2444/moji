// @vitest-environment jsdom
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { createClient, fetchExchange, Provider } from "urql";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import i18n from "../../i18n/i18n";
import type { DashboardTask } from "../../utils/taskUtils";
import { TaskReplaceSource } from "./TaskReplaceSource";

function buildDownloadingTaskWithReport(): DashboardTask {
  return {
    id: "task-1",
    code: "ABCD-123",
    stage: "DOWNLOADING",
    stageStatus: "RUNNING",
    stageLabel: "Downloading",
    stageStatusLabel: "Running",
    source: "MANUAL",
    revision: 7,
    progress: 0.25,
    torrentHash: "a".repeat(40),
    torrentUrl: "",
    torrentName: "ABCD-123-first",
    stashSceneIds: [],
    files: [],
    selectionReport: {
      reportId: "rep-1",
      groupName: "Default",
      end: "PREFERRED",
      partial: false,
      canSelect: true,
      evaluations: [
        {
          candidateId: "cand-1",
          title: "ABCD-123-first",
          status: "ACCEPTABLE",
          tierName: "4K",
          reasons: ["TIER_MATCHED"],
          excludedRules: [],
          size: 2_000_000_000,
          seeders: 12,
          selected: true,
          recommended: true,
          unavailableReason: null,
        },
        {
          candidateId: "cand-2",
          title: "ABCD-123-alt",
          status: "ACCEPTABLE",
          tierName: "1080p",
          reasons: ["TIER_MATCHED"],
          excludedRules: [],
          size: 1_500_000_000,
          seeders: 8,
          selected: false,
          recommended: false,
          unavailableReason: null,
        },
      ],
    },
  } as unknown as DashboardTask;
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

describe("TaskReplaceSource with persisted selection report", () => {
  let server: Server | null = null;

  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  afterEach(async () => {
    cleanup();
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  it("renders report below manual submission with 'or' divider and enforces bidirectional busy exclusion", async () => {
    const busyEvents: boolean[] = [];
    const requests: Array<{ query: string; variables: Record<string, unknown> }> = [];
    let releaseResponse: ((payload: Record<string, unknown>) => void) | null = null;

    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "content-type");
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
      const raw = await readRequestBody(req);
      const parsed = JSON.parse(raw) as {
        query: string;
        variables: Record<string, unknown>;
      };
      requests.push(parsed);
      const payload = await new Promise<Record<string, unknown>>((resolve) => {
        releaseResponse = resolve;
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    });

    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;

    const client = createClient({
      url: `http://127.0.0.1:${port}/graphql`,
      exchanges: [fetchExchange],
    });

    const resolvedTasks: Array<{ id: string; stage: string; stageStatus: string }> = [];

    render(
      <Provider value={client}>
        <MemoryRouter>
          <I18nextProvider i18n={i18n}>
            <TaskReplaceSource
              task={buildDownloadingTaskWithReport()}
              onBusyChange={(busy) => busyEvents.push(busy)}
              onResolved={(t) => {
                resolvedTasks.push(t);
              }}
            />
          </I18nextProvider>
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByText(i18n.t("v2.common.or"))).toBeTruthy();
    expect(screen.getByText("ABCD-123-alt")).toBeTruthy();

    // 1. Manual magnet submit disables report candidate button until real HTTP request settles.
    const magnetInput = screen.getByPlaceholderText(
      i18n.t("taskUi.resolution.magnetPlaceholder"),
    );
    fireEvent.change(magnetInput, {
      target: {
        value: `magnet:?xt=urn:btih:${"b".repeat(40)}&dn=ABCD-123`,
      },
    });
    const chooseBtn = screen.getByRole("button", { name: i18n.t("reportChoice.choose") });
    expect(chooseBtn.hasAttribute("disabled")).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("taskUi.resolution.useMagnet") }),
    );

    await waitFor(() => {
      expect(requests).toHaveLength(1);
      expect(chooseBtn.hasAttribute("disabled")).toBe(true);
      expect(busyEvents.at(-1)).toBe(true);
    });

    await act(async () => {
      releaseResponse?.({
        data: {
          resolveBlockedSourcingTask: {
            __typename: "Task",
            id: "task-1",
            stage: "DOWNLOADING",
            stageStatus: "PENDING",
          },
        },
      });
      releaseResponse = null;
    });

    await waitFor(() => {
      expect(chooseBtn.hasAttribute("disabled")).toBe(false);
      expect(busyEvents.at(-1)).toBe(false);
      expect(resolvedTasks).toHaveLength(1);
    });

    // 2. Selecting a report candidate opens inline confirmation (no nested drawer-scrim)
    // and locks manual submission during the real HTTP mutation.
    fireEvent.click(chooseBtn);
    expect(document.querySelector(".drawer-scrim")).toBeNull();

    const confirmBtn = screen.getByRole("button", {
      name: i18n.t("reportChoice.replace"),
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(requests).toHaveLength(2);
      expect(magnetInput.hasAttribute("disabled")).toBe(true);
      expect(busyEvents.at(-1)).toBe(true);
    });
    expect(requests[1].variables).toEqual({
      id: "task-1",
      reportId: "rep-1",
      candidateId: "cand-2",
      expectedRevision: 7,
    });

    await act(async () => {
      releaseResponse?.({
        data: {
          selectTaskReportCandidate: {
            __typename: "Task",
            id: "task-1",
            revision: 8,
            stage: "DOWNLOADING",
            stageStatus: "PENDING",
          },
        },
      });
      releaseResponse = null;
    });

    await waitFor(() => {
      expect(busyEvents.at(-1)).toBe(false);
      expect(resolvedTasks).toHaveLength(2);
    });
  });
});
