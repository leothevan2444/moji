// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n/i18n";
import type { DashboardTask } from "../../utils";
import { TaskMediaUpload } from "./TaskMediaUpload";

const mockTask = {
  id: "task-up-1",
  code: "OFJE-657",
  stage: "DOWNLOADING",
  stageStatus: "RUNNING",
  torrentHash: "oldhash",
  revision: 3
} as DashboardTask;

describe("TaskMediaUpload", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.restoreAllMocks();
  });

  afterEach(cleanup);

  it("classifies videos and subtitles, lets users reorder multi-part videos, and uploads in chunks", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/media-uploads") && init?.method === "POST") {
        return new Response(JSON.stringify({
          sessionId: "sess-1",
          taskId: "task-up-1",
          expectedRevision: 3,
          chunkSize: 1024 * 1024,
          createdAt: "2026-12-18T00:00:00Z",
          updatedAt: "2026-12-18T00:00:00Z",
          files: []
        }), { status: 201 });
      }
      if (url.includes("/files/") && init?.method === "PUT") {
        return new Response(JSON.stringify({ completed: true }), { status: 200 });
      }
      if (url.endsWith("/commit") && init?.method === "POST") {
        return new Response(JSON.stringify({
          id: "task-up-1",
          stage: "TRANSFERRING",
          stageStatus: "PENDING",
          revision: 4,
          sourcingMode: "USER_SELECTED",
          restartPending: false
        }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const onUploaded = vi.fn();
    const onNotify = vi.fn();
    render(<TaskMediaUpload task={mockTask} onUploaded={onUploaded} onNotify={onNotify} />);

    expect(screen.getByRole("note").textContent).toContain("existing qBittorrent torrent");

    const fileInput = screen.getByLabelText("Select video and subtitle files") as HTMLInputElement;
    const part2 = new File(["part2"], "cd2.mp4", { type: "video/mp4" });
    const part1 = new File(["part1"], "cd1.mp4", { type: "video/mp4" });
    const sub = new File(["sub"], "OFJE-657.srt", { type: "application/x-subrip" });
    const junk = new File(["txt"], "readme.txt", { type: "text/plain" });

    fireEvent.change(fileInput, { target: { files: [part2, part1, sub, junk] } });

    expect(screen.getByRole("alert").textContent).toContain("readme.txt");
    expect(screen.getByText("Movie videos (2)")).toBeTruthy();
    expect(screen.getByText("External subtitles (1)")).toBeTruthy();

    // Move cd2.mp4 above cd1.mp4.
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Move cd2.mp4 up" }));
    await user.click(screen.getByRole("button", { name: "Upload and start ingest" }));

    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1));

    const createCall = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith("/media-uploads") && init?.method === "POST");
    expect(createCall).toBeTruthy();
    const body = JSON.parse(String(createCall?.[1]?.body));
    expect(body.expectedRevision).toBe(3);
    expect(body.files.map((f: { name: string; role: string; partOrder: number }) => [f.name, f.role, f.partOrder])).toEqual([
      ["cd2.mp4", "MAIN", 1],
      ["cd1.mp4", "MAIN", 2],
      ["OFJE-657.srt", "SUBTITLE", 0]
    ]);
    expect(onNotify).toHaveBeenCalledWith("tone-success", expect.stringContaining("OFJE-657"));
  });

  it("cancels an active upload session and requests DELETE cleanup", async () => {
    let rejectPut!: (reason?: unknown) => void;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/media-uploads") && init?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify({
          sessionId: "sess-cancel",
          taskId: "task-up-1",
          expectedRevision: 3,
          chunkSize: 1024 * 1024,
          createdAt: "2026-12-18T00:00:00Z",
          updatedAt: "2026-12-18T00:00:00Z",
          files: []
        }), { status: 201 }));
      }
      if (url.includes("/files/") && init?.method === "PUT") {
        return new Promise<Response>((_, reject) => {
          rejectPut = reject;
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        });
      }
      if (init?.method === "DELETE") {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const onUploaded = vi.fn();
    render(<TaskMediaUpload task={mockTask} onUploaded={onUploaded} />);

    const fileInput = screen.getByLabelText("Select video and subtitle files");
    fireEvent.change(fileInput, { target: { files: [new File(["video"], "movie.mkv")] } });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Upload and start ingest" }));
    const cancelBtn = await screen.findByRole("button", { name: "Cancel upload" });
    await user.click(cancelBtn);

    await waitFor(() => {
      const deleteCalls = fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith("/sess-cancel") && init?.method === "DELETE");
      expect(deleteCalls).toHaveLength(1);
    });
    expect(onUploaded).not.toHaveBeenCalled();
    void rejectPut;
  });
});
