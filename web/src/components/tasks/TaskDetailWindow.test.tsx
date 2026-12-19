// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { TaskDetail } from "./TaskDetail";
import type { DashboardTask } from "../../utils";
import i18n from "../../i18n/i18n";

const state = vi.hoisted(() => ({ restart: vi.fn(), remove: vi.fn(), retry: vi.fn(), refresh: vi.fn(), toast: vi.fn(), close: vi.fn(), mode: vi.fn(), error: undefined as Error | undefined }));
const task = { id: "task-184", code: "SNOS-184", stage: "SCANNING", stageStatus: "BLOCKED", stashSceneIds: [] } as unknown as DashboardTask;
vi.mock("../../hooks/useTaskDetail", () => ({ useTaskDetail: () => [{ data: { task }, error: state.error, fetching: false }, state.refresh] }));
vi.mock("../../hooks/useFreshQuery", () => ({ useFreshQuery: () => [{ data: { settings: { system: { taskDeletePolicy: "KEEP_ONLY" } } }, fetching: false }, vi.fn()] }));
vi.mock("../../hooks/useTaskMutations", () => ({ useTaskMutations: () => ({ restartTaskSourcing: state.restart, restartingTaskSourcing: false, deleteTask: state.remove, deletingTask: false, retryTask: state.retry }) }));
vi.mock("./TaskDetail", () => ({ TaskDetail: (props: ComponentProps<typeof TaskDetail>) => <>
  <button onClick={() => props.onRestartTask?.(props.task.id)}>Restart test task</button>
  <button onClick={() => props.onDeleteTask(props.task.id)}>Delete test task</button>
  <button onClick={() => props.onRetryTask(props.task.id)}>Retry test task</button>
</> }));
import { TaskDetailWindow } from "./TaskDetailWindow";

beforeEach(async () => { vi.clearAllMocks(); state.error = undefined; await i18n.changeLanguage("en"); });
afterEach(cleanup);
function setup() {
  return render(<MemoryRouter><TaskDetailWindow id={task.id} mode="details" onModeChange={state.mode} onClose={state.close} pushToast={state.toast} copyText={vi.fn()} /></MemoryRouter>);
}
it("requires reselection confirmation and returns to details after success", async () => {
  state.restart.mockResolvedValue({ data: { restartTaskSourcing: task } });
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Restart test task" }));
  expect(state.restart).not.toHaveBeenCalled();
  expect(screen.getByText(/without a backup/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete files and reselect torrent" }));
  await waitFor(() => expect(state.restart).toHaveBeenCalledExactlyOnceWith({ id: task.id }));
  expect(state.mode).toHaveBeenCalledWith("details");
  expect(state.toast).toHaveBeenCalledWith("tone-success", "SNOS-184 has been reset and queued for automatic torrent selection.");
  expect(state.close).not.toHaveBeenCalled();
});
it("keeps the confirmation open when reselection fails", async () => {
  state.restart.mockResolvedValue({ error: { graphQLErrors: [{ extensions: { code: "TASK_RESTART_CLEANUP_PENDING" } }] } });
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Restart test task" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete files and reselect torrent" }));
  await waitFor(() => expect(state.toast).toHaveBeenCalledWith("tone-danger", expect.stringContaining("Torrent reselection cleanup is incomplete")));
  expect(screen.getByRole("button", { name: "Delete files and reselect torrent" })).toBeTruthy();
  expect(state.close).not.toHaveBeenCalled();
});
it("confirms deletion and cannot request Stash removal without a scene association", async () => {
  state.remove.mockResolvedValue({ data: { deleteTask: task } });
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Delete test task" }));
  expect(state.remove).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox").hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
  await waitFor(() => expect(state.remove).toHaveBeenCalledWith({ id: task.id, deleteStashScene: false }));
  expect(state.close).toHaveBeenCalledOnce();
});
it("retains details and provides a read retry when refresh fails", async () => {
  state.error = new Error("temporary failure");
  setup();
  expect(screen.getByRole("button", { name: "Restart test task" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Retry$/ }));
  expect(state.refresh).toHaveBeenCalledWith({ requestPolicy: "network-only" });
});

it("keeps manual resource selection unavailable outside sourcing", () => {
  render(<MemoryRouter><TaskDetailWindow id={task.id} mode="resolve" onModeChange={state.mode} onClose={state.close} pushToast={state.toast} copyText={vi.fn()} /></MemoryRouter>);
  expect(screen.getByText("This task cannot be resolved manually")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("opens resolve and upload as stacked child dialogs and returns to details on close", () => {
  const { rerender } = render(<MemoryRouter><TaskDetailWindow id={task.id} mode="resolve" onModeChange={state.mode} onClose={state.close} pushToast={state.toast} copyText={vi.fn()} /></MemoryRouter>);
  expect(screen.getByRole("button", { name: "Restart test task", hidden: true })).toBeTruthy();
  const dialogs = screen.getAllByRole("dialog", { hidden: true });
  expect(dialogs).toHaveLength(2);
  const closeButtons = screen.getAllByRole("button", { name: "Close", hidden: true });
  fireEvent.click(closeButtons[closeButtons.length - 1]);
  expect(state.mode).toHaveBeenCalledWith("details");
  expect(state.close).not.toHaveBeenCalled();

  vi.clearAllMocks();
  rerender(<MemoryRouter><TaskDetailWindow id={task.id} mode="upload" onModeChange={state.mode} onClose={state.close} pushToast={state.toast} copyText={vi.fn()} /></MemoryRouter>);
  expect(screen.getByText("Movie upload is unavailable for this task")).toBeTruthy();
  expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(2);
  const uploadCloseButtons = screen.getAllByRole("button", { name: "Close", hidden: true });
  fireEvent.click(uploadCloseButtons[uploadCloseButtons.length - 1]);
  expect(state.mode).toHaveBeenCalledWith("details");
  expect(state.close).not.toHaveBeenCalled();
});
it("does not navigate when deletion completes after the window was unmounted", async () => {
  let finish!: (value: { data: { deleteTask: DashboardTask } }) => void;
  state.remove.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = setup();
  fireEvent.click(screen.getByRole("button", { name: "Delete test task" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
  view.unmount();
  await act(async () => { finish({ data: { deleteTask: task } }); });
  expect(state.close).not.toHaveBeenCalled();
  expect(state.toast).not.toHaveBeenCalled();
});
