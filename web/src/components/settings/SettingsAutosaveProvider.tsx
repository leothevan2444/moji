import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import type { SaveState, SettingsAutosave } from "./settingsAutosave";

export const SettingsAutosaveContext = createContext<Map<string, SettingsAutosave<unknown>> | null>(
  null,
);

export interface SettingsAutosaveRegistry {
  notifyRegistered: () => void;
  subscribeRegistry: (listener: () => void) => () => void;
}

export const SettingsAutosaveRegistryContext = createContext<SettingsAutosaveRegistry | null>(null);

export interface SettingsAutosaveAggregate {
  status: "idle" | "saving" | "saved" | "error";
  error: unknown;
  retryAll: () => void;
}

export function SettingsAutosaveProvider({ children }: PropsWithChildren) {
  const entries = useRef(new Map<string, SettingsAutosave<unknown>>());
  const registryListeners = useRef(new Set<() => void>());
  const registry = useRef<SettingsAutosaveRegistry>({
    notifyRegistered: () => {
      queueMicrotask(() => {
        registryListeners.current.forEach((listener) => listener());
      });
    },
    subscribeRegistry: (listener: () => void) => {
      registryListeners.current.add(listener);
      return () => {
        registryListeners.current.delete(listener);
      };
    },
  });

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (
        [...entries.current.values()].some((entry) =>
          ["pending", "saving", "error"].includes(entry.snapshot.state),
        )
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  // Queues own their timers and remain alive until outstanding work settles,
  // including when a tab or the settings route unmounts.
  return (
    <SettingsAutosaveRegistryContext.Provider value={registry.current}>
      <SettingsAutosaveContext.Provider value={entries.current}>
        {children}
      </SettingsAutosaveContext.Provider>
    </SettingsAutosaveRegistryContext.Provider>
  );
}

/**
 * Aggregates save states across all registered SettingsAutosave instances under
 * the nearest SettingsAutosaveProvider. Displays "saved" transiently for 2.5s
 * whenever an entry transitions into "saved" and no entry is busy or errored.
 */
export function useSettingsAutosaveAggregate(): SettingsAutosaveAggregate {
  const store = useContext(SettingsAutosaveContext);
  const registry = useContext(SettingsAutosaveRegistryContext);
  const [state, setState] = useState<{ status: "idle" | "saving" | "saved" | "error"; error: unknown }>({
    status: "idle",
    error: null,
  });
  const lastEntryStates = useRef(new Map<SettingsAutosave<unknown>, SaveState>());
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedVisibleUntil = useRef(0);

  const retryAll = useCallback(() => {
    if (!store) return;
    for (const entry of store.values()) {
      if (entry.snapshot.state === "error") entry.retry();
    }
  }, [store]);

  useEffect(() => {
    if (!store) return;
    const unsubs = new Map<SettingsAutosave<unknown>, () => void>();

    const evaluate = () => {
      let hasError = false;
      let firstError: unknown = null;
      let hasBusy = false;
      let newlySaved = false;

      for (const entry of store.values()) {
        const current = entry.snapshot.state;
        const previous = lastEntryStates.current.get(entry);
        lastEntryStates.current.set(entry, current);

        if (current === "error") {
          if (!hasError) {
            hasError = true;
            firstError = entry.snapshot.error;
          }
        } else if (current === "saving" || current === "pending") {
          hasBusy = true;
        } else if (current === "saved" && previous && previous !== "saved") {
          newlySaved = true;
        }
      }

      if (hasError) {
        if (savedTimer.current) {
          clearTimeout(savedTimer.current);
          savedTimer.current = null;
        }
        savedVisibleUntil.current = 0;
        setState({ status: "error", error: firstError });
        return;
      }

      if (hasBusy) {
        if (savedTimer.current) {
          clearTimeout(savedTimer.current);
          savedTimer.current = null;
        }
        savedVisibleUntil.current = 0;
        setState({ status: "saving", error: null });
        return;
      }

      if (newlySaved) {
        if (savedTimer.current) clearTimeout(savedTimer.current);
        savedVisibleUntil.current = Date.now() + 2600;
        setState({ status: "saved", error: null });
        savedTimer.current = setTimeout(() => {
          savedTimer.current = null;
          savedVisibleUntil.current = 0;
          setState((prev) => (prev.status === "saved" ? { status: "idle", error: null } : prev));
        }, 2600);
        return;
      }

      if (savedVisibleUntil.current > Date.now()) {
        setState({ status: "saved", error: null });
        return;
      }

      setState((prev) => (prev.status === "idle" ? prev : { status: "idle", error: null }));
    };

    const syncSubscriptions = () => {
      for (const entry of store.values()) {
        if (!unsubs.has(entry)) {
          lastEntryStates.current.set(entry, entry.snapshot.state);
          unsubs.set(entry, entry.subscribe(evaluate));
        }
      }
      evaluate();
    };

    syncSubscriptions();
    const unsubRegistry = registry?.subscribeRegistry(syncSubscriptions);
    return () => {
      unsubRegistry?.();
      for (const unsub of unsubs.values()) unsub();
      unsubs.clear();
      if (savedTimer.current) {
        clearTimeout(savedTimer.current);
        savedTimer.current = null;
      }
    };
  }, [store, registry]);

  return { ...state, retryAll };
}
