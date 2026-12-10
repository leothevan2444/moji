// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "./AuthGate";
import { AUTH_REQUIRED_EVENT } from "../../services/auth";

vi.mock("../../i18n/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("account access", () => {
  it("waits for session validation before mounting business data", async () => {
    let resolve!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise(value => { resolve = value; }));
    render(<AuthGate><p>private data</p></AuthGate>);
    expect(screen.queryByText("private data")).toBeNull();
    await act(async () => resolve(new Response(JSON.stringify({ required: false, authenticated: true }))));
    expect(screen.getByText("private data")).toBeTruthy();
    act(() => window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT)));
    expect(screen.queryByText("private data")).toBeNull();
    expect(screen.getByLabelText("access.username")).toBeTruthy();
  });

  it("reports failed login and sends credentials only to the login endpoint", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ required: true, authenticated: false }))).mockResolvedValueOnce(new Response(JSON.stringify({error:"INVALID_CREDENTIALS"}), { status: 401 }));
    render(<AuthGate><p>private data</p></AuthGate>);
    fireEvent.change(await screen.findByLabelText("access.username"), { target: { value: "owner" } });
    fireEvent.change(screen.getByLabelText("access.password"), { target: { value: "bad-password" } });
    fireEvent.click(screen.getByRole("button", { name: "access.login" }));
    await screen.findByRole("alert");
    expect(screen.getByText("access.invalidCredentials")).toBeTruthy();
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/login", expect.objectContaining({ method: "POST", body: JSON.stringify({ username: "owner", password: "bad-password" }) }));
    expect(screen.queryByText("private data")).toBeNull();
  });

  it("keeps connection failure visible and supports retry", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(new Response(JSON.stringify({ required: false, authenticated: true })));
    render(<AuthGate><p>private data</p></AuthGate>);
    await screen.findByText("access.unavailable");
    fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
    await waitFor(() => expect(screen.getByText("private data")).toBeTruthy());
  });
  it("does not label a proxy rejection as incorrect credentials", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({required:true,authenticated:false}))).mockResolvedValueOnce(new Response(JSON.stringify({error:"ORIGIN_NOT_ALLOWED"}),{status:403}));
    render(<AuthGate><p>private data</p></AuthGate>);
    fireEvent.change(await screen.findByLabelText("access.username"),{target:{value:"owner"}});
    fireEvent.change(screen.getByLabelText("access.password"),{target:{value:"correct-password"}});
    fireEvent.click(screen.getByRole("button",{name:"access.login"}));
    expect(await screen.findByText("access.originDenied")).toBeTruthy();
    expect(screen.queryByText("access.invalidCredentials")).toBeNull();
    expect((screen.getByLabelText("access.password") as HTMLInputElement).value).toBe("correct-password");
  });
  it("reveals the password without losing the entered value", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({required:true,authenticated:false})));
    render(<AuthGate><p>private data</p></AuthGate>);
    const password=await screen.findByLabelText("access.password") as HTMLInputElement;
    fireEvent.change(password,{target:{value:"my-password"}});
    expect(password.type).toBe("password");
    fireEvent.click(screen.getByRole("button",{name:"settings.showSecret"}));
    expect(password.type).toBe("text");expect(password.value).toBe("my-password");
  });

});
