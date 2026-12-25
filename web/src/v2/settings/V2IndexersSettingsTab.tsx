import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBinoculars,
  faBroom,
  faCheck,
  faClockRotateLeft,
  faDownload,
  faGripVertical,
  faMagnifyingGlass,
  faPlus,
  faRightToBracket,
  faRotate,
  faRotateLeft,
  faRotateRight,
  faTrashCan,
  faWrench,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useClient, useMutation } from "urql";
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog";
import { LoadingContent } from "../../components/common/LoadingContent";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { IndexerDiagnosticsDrawer } from "../../components/indexers/IndexerDiagnosticsDrawer";
import { IndexerPrivacyBadge } from "../../components/indexers/IndexerPrivacyBadge";
import { Drawer } from "../../components/layout/Drawer";
import { IndexerCatalog } from "../../components/settings/IndexerCatalog";
import { IndexerConnectionButton } from "../../components/settings/IndexerConnectionButton";
import { IndexerLoginDialog } from "../../components/settings/IndexerLoginDialog";
import { IndexerManagementProvider } from "../../components/settings/IndexerManagementProvider";
import {
  IndexerSiteEditor,
  type SiteEditorDefinition,
} from "../../components/settings/IndexerSiteEditor";
import type { SettingsObject } from "../../components/settings/settingsAutosave";
import { SettingsSubpanel } from "../../components/settings/SettingsPanels";
import {
  FieldLabel,
  parseNumericInput,
  SecretInput,
  SettingsError,
  SettingsLoading,
  SettingsReloadDrawer,
} from "../../components/settings/SettingsTabCommon";
import { useSettingsAutosave } from "../../components/settings/useSettingsAutosave";
import { useFragment } from "../../graphql/generated/fragment-masking";
import {
  IndexerCacheStatusDocument,
  IndexerCacheStatusFieldsFragmentDoc,
  IndexerSourceKind,
  ServiceConnectionSettingsDocument,
  ServiceConnectionTestCode,
  SettingsConnectionService,
  TestServiceConnectionDocument,
  UpdateIndexerSearchCacheDocument,
  type IndexerCacheStatusFieldsFragment,
  type IndexerDefinitionPolicyFieldsFragment,
  type IndexerDefinitionPolicyPatchInput,
  type IndexerNetworkPatchInput,
  type IndexerNetworkSettingsFieldsFragment,
  type IndexerSearchCachePatchInput,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useIndexerCache } from "../../hooks/useIndexerCache";
import { useIndexerConnections } from "../../hooks/useIndexerConnections";
import { useIndexerDefinitionPolicy } from "../../hooks/useIndexerDefinitionPolicy";
import {
  useIndexerLibrary,
  useIndexerManagement,
  type IndexerSite,
} from "../../hooks/useIndexerManagement";
import { useIndexerNetwork } from "../../hooks/useIndexerNetwork";
import { useIndexerReorder } from "../../hooks/useIndexerReorder";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDateTime } from "../../utils";
import { V2StatusBadge } from "../components/V2StatusBadge";
import {
  V2SettingsCard,
  V2SettingsMetricStrip,
  V2SettingsRow,
  V2SettingsSaveBadge,
  V2SettingsSegmented,
  V2SettingsSwitch,
  V2SettingsUnitInput,
} from "./V2SettingsPrimitives";

type SourceFilter = "all" | "builtin" | "jackett";

/* ── Subpage 1: 站点管理 (sites) ─────────────────────────────────────── */
function V2IndexerSitesPanel() {
  const { t, i18n } = useTranslation();
  const management = useIndexerManagement();
  const [, setSearch] = useSearchParams();
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [diagnostics, setDiagnostics] = useState<{ id?: string; name?: string } | null>(null);
  const [loginId, setLoginId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editor, setEditor] = useState<{
    site?: IndexerSite;
    definition: SiteEditorDefinition;
    revision: string;
  } | null>(null);
  const [removing, setRemoving] = useState<IndexerSite | null>(null);

  const { sites } = management;
  const checks = useIndexerConnections(
    management.snapshot?.revision ?? "",
    "sites",
    Object.fromEntries(sites.map((site) => [site.id, site.connectionRevision])),
  );
  const busy = management.busy || management.loading;

  const isFiltered = Boolean(query.trim()) || sourceFilter !== "all";
  const move = (from: number, to: number) => {
    if (busy || isFiltered || from < 0 || from === to || to < 0 || to >= sites.length) return;
    const ids = sites.map((site) => site.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    void management.reorder(ids);
  };
  const reorder = useIndexerReorder<HTMLTableSectionElement>(
    sites.map((site) => site.id),
    move,
    busy || isFiltered,
  );

  const counts = useMemo(() => {
    let builtin = 0;
    let jackett = 0;
    for (const s of sites) {
      if (s.kind === IndexerSourceKind.Builtin) builtin++;
      else jackett++;
    }
    return { all: sites.length, builtin, jackett };
  }, [sites]);

  const visibleSites = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sites.filter((site) => {
      if (sourceFilter === "builtin" && site.kind !== IndexerSourceKind.Builtin) return false;
      if (sourceFilter === "jackett" && site.kind !== IndexerSourceKind.Jackett) return false;
      if (!q) return true;
      return (
        site.name.toLowerCase().includes(q) ||
        site.siteUrl.toLowerCase().includes(q) ||
        (site.description || "").toLowerCase().includes(q)
      );
    });
  }, [sites, sourceFilter, query]);

  if (management.loading && !management.snapshot) {
    return <SettingsLoading title={t("indexers.sites")} />;
  }
  if (!management.snapshot) {
    return (
      <SettingsError
        title={t("indexers.sites")}
        error={management.error}
        onRetry={management.refresh}
      />
    );
  }
  const { snapshot } = management;

  const add = () => {
    if (snapshot.ruleRevision) {
      setAdding(true);
    } else {
      setSearch((current) => {
        const next = new URLSearchParams(current);
        next.set("panel", "definitions");
        return next;
      });
    }
  };

  const historyStatus = (site: IndexerSite) =>
    t(
      !site.recent.count
        ? "indexerHistoryStatus.empty"
        : site.recent.latestFailed
          ? "indexerHistoryStatus.latestFailed"
          : "indexerHistoryStatus.summary",
      { count: site.recent.count, failures: site.recent.failures },
    );

  const renderHealthCell = (site: IndexerSite) => {
    const res = checks.results[site.id];
    if (res?.state === "passed") {
      return <V2StatusBadge label={t("indexers.connectionPassed")} tone="success" />;
    }
    if (res?.state === "failed") {
      const detail =
        res.errorCode && i18n.exists(`indexerErrors.${res.errorCode}`)
          ? t(`indexerErrors.${res.errorCode}`)
          : res.error || t("indexers.connectionFailed");
      return (
        <span className="v2-site-health" title={detail}>
          <V2StatusBadge label={t("indexers.connectionFailed")} tone="danger" />
        </span>
      );
    }
    if (res?.state === "running" || res?.state === "pending" || res?.state === "queued") {
      return <V2StatusBadge label={t("indexers.connectionRunning")} tone="info" />;
    }
    if (!site.enabled) {
      return <V2StatusBadge label={t("v2.settings.siteDisabled")} tone="neutral" />;
    }
    if (site.recent.latestFailed) {
      return (
        <div className="v2-site-health">
          <V2StatusBadge label={t("indexers.needsAttention")} tone="warning" />
          <span className="v2-mono v2-site-health__meta">
            {t("v2.settings.siteRecentFailures", {
              failures: site.recent.failures,
              count: site.recent.count,
            })}
          </span>
        </div>
      );
    }
    if (site.recent.count > 0) {
      return (
        <div className="v2-site-health">
          <V2StatusBadge label={t("v2.settings.siteHealthy")} tone="success" />
          {site.recent.failures > 0 ? (
            <span className="v2-mono v2-site-health__meta">
              {t("v2.settings.siteRecentFailures", {
                failures: site.recent.failures,
                count: site.recent.count,
              })}
            </span>
          ) : null}
        </div>
      );
    }
    return <span className="v2-mono v2-site-health__meta">{t("v2.settings.siteNoHistory")}</span>;
  };

  return (
    <div className="v2-sstack">
      {/* Top Action & Filter Toolbar */}
      <div className="v2-stoolbar">
        <div className="v2-stoolbar__left">
          <div className="v2-stoolbar__search">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="v2-stoolbar__search-icon"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              placeholder={t("v2.settings.filterSitesPlaceholder")}
              aria-label={t("v2.settings.filterSitesPlaceholder")}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <V2SettingsSegmented<SourceFilter>
            value={sourceFilter}
            ariaLabel={t("v2.settings.colSource")}
            options={[
              { value: "all", label: t("v2.settings.sourceAll", { count: counts.all }) },
              { value: "builtin", label: t("v2.settings.sourceBuiltin", { count: counts.builtin }) },
              { value: "jackett", label: t("v2.settings.sourceJackett", { count: counts.jackett }) },
            ]}
            onChange={setSourceFilter}
          />
        </div>
        <div className="v2-stoolbar__right">
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            onClick={() => setDiagnostics({})}
          >
            <FontAwesomeIcon icon={faClockRotateLeft} aria-hidden="true" />
            <span>{t("indexerDiagnostics.title")}</span>
          </button>
          <IndexerConnectionButton
            result={checks.all}
            all
            disabled={busy || Boolean(checks.all) || !sites.length}
            onClick={() => void checks.run(sites.map((site) => site.id), true)}
          />
          {snapshot.jackettEnabled ? (
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={busy}
              onClick={() => void management.refreshJackett()}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("indexers.refreshExternal")}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="v2-btn v2-btn--primary v2-btn--sm"
            disabled={busy}
            onClick={add}
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            <span>{t(snapshot.ruleRevision ? "indexers.addSite" : "indexers.installFirst")}</span>
          </button>
        </div>
      </div>

      {management.error ? (
        <div role="alert" className="v2-salert v2-salert--danger">
          <span>{describeQueryError(management.error)}</span>
          <button type="button" className="v2-btn v2-btn--sm" onClick={management.refresh}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      {snapshot.catalogErrorCode ? (
        <div className="v2-salert v2-salert--warning">
          {t(`indexerErrors.${snapshot.catalogErrorCode}`, {
            defaultValue: t("indexers.catalogFailed"),
          })}
        </div>
      ) : null}
      {snapshot.healthErrorCode ? (
        <div role="status" className="v2-salert v2-salert--warning">
          {t("indexerHealth.unavailable")}
        </div>
      ) : null}

      {/* Drag-Reorderable Priority Site Table */}
      <section className="v2-scard">
        <LoadingContent variant="section" loading={management.loading}>
          {visibleSites.length === 0 ? (
            <div className="v2-sempty">
              {sites.length === 0 ? t("indexers.empty") : t("indexers.noMatch")}
            </div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table v2-stable-sites" aria-busy={busy}>
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>{t("v2.settings.colOrder")}</th>
                    <th>{t("v2.settings.colSiteAddress")}</th>
                    <th style={{ width: 92 }}>{t("v2.settings.colSource")}</th>
                    <th style={{ width: 72 }}>{t("v2.settings.colEnabled")}</th>
                    <th style={{ width: 170 }}>{t("v2.settings.colHealth")}</th>
                    <th style={{ width: 250, textAlign: "right" }}>{t("v2.settings.colActions")}</th>
                  </tr>
                </thead>
                <tbody ref={reorder.list}>
                  {visibleSites.map((site) => {
                    const orderIdx = sites.findIndex((s) => s.id === site.id) + 1;
                    const rowClass = [
                      reorder.dragged === site.id ? "is-dragging" : "",
                      reorder.over === site.id ? "is-drop-target" : "",
                      site.recent.latestFailed && site.enabled ? "is-attention" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");
                    const isBuiltin = site.kind === IndexerSourceKind.Builtin;
                    return (
                      <tr
                        key={site.id}
                        className={rowClass}
                        data-indexer-id={site.id}
                        {...(isFiltered ? {} : reorder.row(site.id))}
                      >
                        <td>
                          <div className="v2-site-order">
                            <button
                              type="button"
                              className="v2-site-drag"
                              disabled={busy || isFiltered}
                              aria-disabled={busy || isFiltered}
                              aria-keyshortcuts="ArrowUp ArrowDown"
                              aria-description={t("indexers.dragHint")}
                              title={t("indexers.dragHint")}
                              aria-label={t("indexers.drag", { name: site.name })}
                              {...(isFiltered ? {} : reorder.handle(site.id))}
                            >
                              <FontAwesomeIcon icon={faGripVertical} aria-hidden="true" />
                            </button>
                            <span className="v2-mono">{orderIdx}</span>
                          </div>
                        </td>
                        <td>
                          <div className="v2-site-identity">
                            <div className="v2-site-identity__top">
                              <strong className={site.enabled ? undefined : "is-muted"}>
                                {/^https?:\/\//i.test(site.siteUrl) ? (
                                  <a
                                    href={site.siteUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    draggable={false}
                                  >
                                    {site.name}
                                  </a>
                                ) : (
                                  site.name
                                )}
                              </strong>
                              {site.language ? (
                                <span className="indexer-language">{site.language}</span>
                              ) : null}
                              <IndexerPrivacyBadge privacy={site.privacy} />
                            </div>
                            <div className="v2-mono v2-site-identity__url" title={site.siteUrl}>
                              {site.siteUrl}
                            </div>
                          </div>
                        </td>
                        <td>
                          <V2StatusBadge
                            label={t(isBuiltin ? "indexers.builtin" : "indexers.external")}
                            tone={isBuiltin ? "neutral" : "accent"}
                          />
                        </td>
                        <td>
                          <V2SettingsSwitch
                            checked={site.enabled}
                            disabled={busy}
                            label={t("indexers.enableSite", { name: site.name })}
                            onChange={(enabled) => void management.setEnabled(site.id, enabled)}
                          />
                        </td>
                        <td>{renderHealthCell(site)}</td>
                        <td style={{ textAlign: "right" }}>
                          <div className="v2-site-actions">
                            {isBuiltin && site.loginSupported ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--primary v2-btn--sm"
                                title={t("indexerLogin.title")}
                                disabled={busy}
                                onClick={() => setLoginId(site.id)}
                              >
                                <FontAwesomeIcon icon={faRightToBracket} aria-hidden="true" />
                                <span>{t("indexerLogin.title")}</span>
                              </button>
                            ) : null}
                            <IndexerConnectionButton
                              result={checks.results[site.id]}
                              disabled={busy || checks.isTesting(site.id)}
                              jackett={!isBuiltin}
                              onClick={() => void checks.run([site.id])}
                            />
                            {isBuiltin ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--sm"
                                title={t("indexers.configure")}
                                disabled={busy}
                                onClick={() =>
                                  setEditor({
                                    site,
                                    definition: {
                                      id: site.definitionId,
                                      name: site.name,
                                      links: [site.siteUrl],
                                      settings: site.settings,
                                    },
                                    revision: snapshot.revision,
                                  })
                                }
                              >
                                <FontAwesomeIcon icon={faWrench} aria-hidden="true" />
                                <span>{t("indexers.edit")}</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="v2-btn v2-btn--sm"
                              title={historyStatus(site)}
                              aria-label={t("indexerDiagnostics.title")}
                              onClick={() => setDiagnostics({ id: site.id, name: site.name })}
                            >
                              <FontAwesomeIcon
                                icon={faClockRotateLeft}
                                className={
                                  site.recent.latestFailed
                                    ? "indexer-history-icon--failed"
                                    : site.recent.failures
                                      ? "indexer-history-icon--warning"
                                      : undefined
                                }
                                aria-hidden="true"
                              />
                              <span>{t("indexers.history")}</span>
                            </button>
                            {isBuiltin ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--danger v2-btn--sm v2-btn--icon"
                                title={t("indexers.remove")}
                                aria-label={t("indexers.remove")}
                                disabled={busy}
                                onClick={() => setRemoving(site)}
                              >
                                <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </LoadingContent>
        <footer className="v2-scard__footer">
          <span>{t("v2.settings.sitesOrderHint")}</span>
          <span className="v2-mono">{t("v2.settings.autosaveReady")}</span>
        </footer>
      </section>

      {diagnostics ? (
        <IndexerDiagnosticsDrawer
          instanceId={diagnostics.id}
          name={diagnostics.name}
          onClose={() => setDiagnostics(null)}
        />
      ) : null}
      {loginId && sites.some((site) => site.id === loginId) ? (
        <IndexerLoginDialog
          input={{ instanceId: loginId, expectedRevision: snapshot.revision }}
          name={sites.find((site) => site.id === loginId)!.name}
          onClose={() => setLoginId(null)}
        />
      ) : null}
      {adding ? (
        <IndexerCatalog
          sites={sites}
          busy={busy}
          mutationError={management.error}
          onQuickAdd={(definition) =>
            management.save(null, snapshot.revision, {
              definitionId: definition.id,
              name: definition.name,
              enabled: true,
            })
          }
          onClose={() => setAdding(false)}
          onSelect={(definition) => {
            setAdding(false);
            setEditor({ definition, revision: snapshot.revision });
          }}
        />
      ) : null}
      {editor ? (
        <IndexerSiteEditor
          connectionPending={Boolean(editor.site && checks.isTesting(editor.site.id))}
          key={editor.site?.id ?? editor.definition.id}
          {...editor}
          busy={busy}
          error={management.error}
          onSave={management.save}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {removing
        ? createPortal(
            <Drawer
              visibleDrawer="confirm"
              closing={false}
              title={t("indexers.remove")}
              onClose={() => {
                if (!busy) setRemoving(null);
              }}
              footer={
                <button
                  type="button"
                  className="v2-btn v2-btn--danger"
                  disabled={busy}
                  onClick={async () => {
                    if (await management.remove(removing.id)) setRemoving(null);
                  }}
                >
                  {t("indexers.remove")}
                </button>
              }
            >
              <p>{t("indexers.removeHelp", { name: removing.name })}</p>
              {management.error ? <p role="alert">{describeQueryError(management.error)}</p> : null}
            </Drawer>,
            document.body,
          )
        : null}
    </div>
  );
}

/* ── Subpage 2: 定义库 (definitions) ─────────────────────────────────── */
const defPolicyDraft = (snapshot: IndexerDefinitionPolicyFieldsFragment) => ({
  checkIntervalHours: String(snapshot.checkIntervalHours),
  autoUpdate: snapshot.autoUpdate,
});

function V2IndexerDefinitionPolicyCard({
  snapshot,
  policy,
}: {
  snapshot: IndexerDefinitionPolicyFieldsFragment;
  policy: ReturnType<typeof useIndexerDefinitionPolicy>;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const persist = async (patch: SettingsObject, revision?: string) => {
    if (!revision) throw new Error(t("settings.autosave.noAcknowledgement"));
    const input: IndexerDefinitionPolicyPatchInput = {};
    if ("autoUpdate" in patch) {
      if (typeof patch.autoUpdate !== "boolean") throw new Error(t("settings.autosave.invalid"));
      input.autoUpdate = patch.autoUpdate;
    }
    if ("checkIntervalHours" in patch) {
      const value = patch.checkIntervalHours;
      if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 168) {
        throw new Error(t("settings.autosave.invalid"));
      }
      input.checkIntervalHours = value;
    }
    return policy.update(input, revision);
  };
  const form = useSettingsAutosave(
    "indexers:definition-policy",
    defPolicyDraft(snapshot),
    (value) => ({
      checkIntervalHours: parseNumericInput(value.checkIntervalHours),
      autoUpdate: value.autoUpdate,
    }),
    { persist, sourceRevision: snapshot.revision, onSaved: policy.refreshSilently },
  );
  const reload = async () => {
    const current = await policy.reload();
    return form.discard(defPolicyDraft(current), current.revision);
  };

  return (
    <V2SettingsCard
      title={t("indexerPolicy.title")}
      description={t("indexerPolicy.scope")}
      right={<V2SettingsSaveBadge state={form.state} error={form.error} retry={form.retry} />}
    >
      <div className="v2-srows">
        <V2SettingsRow
          title={t("indexerPolicy.interval")}
          htmlFor={inputId}
          control={
            <div style={{ width: 176 }}>
              <V2SettingsUnitInput
                id={inputId}
                value={form.value.checkIntervalHours}
                unit={t("v2.settings.unitHours")}
                min={1}
                max={168}
                step={1}
                onChange={(next) =>
                  form.setValue((prev) => ({ ...prev, checkIntervalHours: next }))
                }
              />
            </div>
          }
        />
        <V2SettingsRow
          title={t("indexerPolicy.autoUpdate")}
          description={t("indexerPolicy.scope")}
          control={
            <V2SettingsSwitch
              checked={form.value.autoUpdate}
              label={t("indexerPolicy.autoUpdate")}
              onChange={(autoUpdate) => form.setValue((prev) => ({ ...prev, autoUpdate }))}
            />
          }
        />
      </div>
      <SettingsReloadDrawer
        showTrigger={form.state === "error"}
        saving={form.state === "saving"}
        onReload={reload}
      />
    </V2SettingsCard>
  );
}

function V2IndexerLibraryPanel() {
  useAppTimezone();
  const { t } = useTranslation();
  const library = useIndexerLibrary();
  const policy = useIndexerDefinitionPolicy();
  const [confirm, setConfirm] = useState<{
    activeRevision: string;
    previousRevision: string;
  } | null>(null);

  if (library.loading && !library.status) {
    return <SettingsLoading title={t("indexers.library")} />;
  }
  if (!library.status) {
    return (
      <SettingsError
        title={t("indexers.library")}
        error={library.error}
        onRetry={library.refresh}
      />
    );
  }
  const { status, job, active, busy, run } = library;
  const manifest = status.installed.find((item) => item.revision === status.activeRevision);
  const hasUpdate = Boolean(
    status.availableRevision && status.availableRevision !== status.activeRevision,
  );

  return (
    <div className="v2-sstack">
      <V2SettingsCard
        title={t("indexers.library")}
        description={
          status.activeRevision
            ? status.available
              ? t("indexers.libraryReady", { count: manifest?.definitionCount ?? "—" })
              : t("indexers.libraryDamaged")
            : t("indexers.libraryMissing")
        }
        right={
          <div className="v2-sactions">
            {!status.activeRevision ? (
              <button
                type="button"
                className="v2-btn v2-btn--primary v2-btn--sm"
                disabled={busy || active}
                onClick={() => void run("INSTALL")}
              >
                <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                <span>{t("indexers.install")}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={busy || active}
                  onClick={() => void run("CHECK")}
                >
                  <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                  <span>{t("indexers.check")}</span>
                </button>
                {hasUpdate ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary v2-btn--sm"
                    disabled={busy || active}
                    onClick={() => void run("UPDATE")}
                  >
                    <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                    <span>{t("indexers.update")}</span>
                  </button>
                ) : null}
                {status.previousRevision ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={busy || active}
                    onClick={() =>
                      setConfirm({
                        activeRevision: status.activeRevision,
                        previousRevision: status.previousRevision!,
                      })
                    }
                  >
                    <FontAwesomeIcon icon={faRotateLeft} aria-hidden="true" />
                    <span>{t("indexers.rollback")}</span>
                  </button>
                ) : null}
                {!status.available ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={busy || active}
                    onClick={() => void run("REPAIR")}
                  >
                    <FontAwesomeIcon icon={faWrench} aria-hidden="true" />
                    <span>{t("indexers.repair")}</span>
                  </button>
                ) : null}
              </>
            )}
          </div>
        }
      >
        {library.error ? (
          <div role="alert" className="v2-salert v2-salert--danger v2-salert--inset">
            <span>{describeQueryError(library.error)}</span>
            <button type="button" className="v2-btn v2-btn--sm" onClick={library.refresh}>
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        <V2SettingsMetricStrip
          columns={3}
          items={[
            {
              label: t("v2.settings.installedDefsMetric"),
              value: manifest?.definitionCount ?? "—",
            },
            {
              label: t("v2.settings.lastCheckMetric"),
              value: status.lastCheckedAt ? formatDateTime(status.lastCheckedAt, "compact") : "—",
              sub: hasUpdate ? (
                <span style={{ color: "var(--v2-success)" }}>
                  {t("v2.settings.availableUpdate", {
                    rev: status.availableRevision?.slice(0, 12) ?? "",
                  })}
                </span>
              ) : null,
            },
            {
              label: t("v2.settings.currentHashMetric"),
              value: (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span>{status.activeRevision ? status.activeRevision.slice(0, 12) : "—"}</span>
                  {status.activeRevision ? (
                    <V2StatusBadge
                      label={t(
                        status.available
                          ? "v2.settings.libraryVerified"
                          : "v2.settings.libraryUnavailable",
                      )}
                      tone={status.available ? "success" : "danger"}
                    />
                  ) : null}
                </span>
              ),
            },
          ]}
        />

        {status.checkErrorCode ? (
          <div role="alert" className="v2-salert v2-salert--danger v2-salert--inset">
            {t(`indexerErrors.${status.checkErrorCode}`, {
              defaultValue: t("indexers.checkFailed"),
            })}
          </div>
        ) : null}

        {job ? (
          <div className="v2-sjob" role={active ? "status" : undefined} aria-live="polite">
            <div className="v2-sjob__head">
              <div className="v2-sjob__title">
                <span className={`v2-dot ${job.errorCode ? "v2-dot--danger" : "v2-dot--accent"}`} />
                <strong>{t(`indexers.jobs.${job.state}`)}</strong>
                {job.state === "DOWNLOADING" ? (
                  <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                    {t("indexers.downloaded", {
                      size: (job.downloadedBytes / 1048576).toFixed(1),
                    })}
                  </span>
                ) : null}
              </div>
              {active ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={busy || job.state === "ACTIVATING"}
                  onClick={() => void run("CANCEL")}
                >
                  <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                  <span>{t("indexers.cancelJob")}</span>
                </button>
              ) : null}
            </div>
            {job.errorCode ? (
              <div style={{ color: "var(--v2-danger)", fontSize: 12 }}>
                {t(`indexerErrors.${job.errorCode}`, {
                  defaultValue: t("indexers.actionFailed"),
                })}
                {job.correlationId ? (
                  <span className="v2-mono" style={{ marginLeft: 8, opacity: 0.8 }}>
                    {job.correlationId}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {status.activeRevision ? (
          <details className="v2-sdetails">
            <summary>
              <span>{t("indexers.details")}</span>
              <span className="v2-mono" style={{ color: "var(--v2-secondary)", fontSize: 12 }}>
                {manifest?.schemaVersion ? `Schema v${manifest.schemaVersion}` : "—"}
              </span>
            </summary>
            <div className="v2-sdetails__grid">
              <div className="v2-sdetails__box">
                <span className="v2-sdetails__label">{t("indexers.schemaVersion")}</span>
                <strong className="v2-mono">{manifest?.schemaVersion ?? "—"}</strong>
              </div>
              <div className="v2-sdetails__box">
                <span className="v2-sdetails__label">{t("indexers.currentVersion")}</span>
                <strong className="v2-mono">{status.activeRevision.slice(0, 16)}</strong>
              </div>
              <div className="v2-sdetails__box">
                <span className="v2-sdetails__label">{t("v2.settings.rollbackSnapshot")}</span>
                <strong className="v2-mono">
                  {status.previousRevision ? status.previousRevision.slice(0, 16) : "—"}
                </strong>
              </div>
            </div>
          </details>
        ) : null}
      </V2SettingsCard>

      {policy.error ? (
        <div role="alert" className="v2-salert v2-salert--danger">
          <span>{describeQueryError(policy.error)}</span>
          <button type="button" className="v2-btn v2-btn--sm" onClick={policy.refresh}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      {policy.snapshot ? (
        <V2IndexerDefinitionPolicyCard snapshot={policy.snapshot} policy={policy} />
      ) : policy.loading ? (
        <LoadingIndicator variant="section" label={t("common.loading")} />
      ) : null}

      {confirm ? (
        <Drawer
          visibleDrawer="confirm"
          closing={false}
          title={t("indexers.rollback")}
          onClose={() => setConfirm(null)}
          footer={
            <button
              type="button"
              className="v2-btn v2-btn--primary"
              onClick={() => {
                const reviewed = confirm;
                setConfirm(null);
                void run("ROLLBACK", reviewed);
              }}
            >
              {t("indexers.rollback")}
            </button>
          }
        >
          <p>{t("indexers.rollbackHelp")}</p>
          <code className="v2-mono">{confirm.previousRevision.slice(0, 12)}</code>
        </Drawer>
      ) : null}
    </div>
  );
}

/* ── Subpage 3: 外部索引器 (connection / Jackett) ─────────────────────── */
function V2IndexerExternalPanel() {
  useAppTimezone();
  const { t } = useTranslation();
  const management = useIndexerManagement();
  const [{ data, fetching, error }, refreshSettings] = useQuery({
    query: ServiceConnectionSettingsDocument,
  });
  const [{ fetching: testing }, testConnection] = useMutation(TestServiceConnectionDocument);
  const [testResult, setTestResult] = useState<{ revision: number; code: string } | null>(null);

  const initial = useMemo(
    () => ({
      url: data?.settings.jackett.url ?? "",
      apiKey: data?.settings.jackett.apiKey ?? "",
      password: data?.settings.jackett.password ?? "",
    }),
    [data],
  );
  const autosave = useSettingsAutosave(
    "jackett:connection",
    initial,
    (value) => ({
      indexers: {
        jackett: {
          url: value.url.trim(),
          api_key: value.apiKey.trim(),
          password: value.password.trim(),
        },
      },
    }),
    { onSaved: management.refresh },
  );
  const { value: form, setValue: setForm } = autosave;

  const draft = JSON.stringify(form);
  const currentDraft = useRef({ draft, revision: 0 });
  if (currentDraft.current.draft !== draft) {
    currentDraft.current = { draft, revision: currentDraft.current.revision + 1 };
  }

  useEffect(() => {
    if (!testResult) return;
    const timeout = window.setTimeout(() => setTestResult(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [testResult]);

  const runTest = async () => {
    const sent = currentDraft.current.revision;
    setTestResult(null);
    const result = await testConnection({
      input: {
        service: SettingsConnectionService.Jackett,
        url: form.url,
        apiKey: form.apiKey,
      },
    });
    if (currentDraft.current.revision === sent) {
      setTestResult({
        revision: sent,
        code: result.error ? "FAILED" : (result.data?.testServiceConnection.code ?? "FAILED"),
      });
    }
  };

  if (fetching && !data) return <SettingsLoading title={t("indexers.jackettConnection")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("indexers.jackettConnection")}
        error={error}
        onRetry={() => refreshSettings({ requestPolicy: "network-only" })}
      />
    );
  }

  const jackettEnabled = management.snapshot?.jackettEnabled ?? false;
  const jackettCount = management.sites.filter(
    (s) => s.kind === IndexerSourceKind.Jackett,
  ).length;
  const showTestResult = !testing && testResult?.revision === currentDraft.current.revision;

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <V2SettingsCard
        title={t("indexers.jackettConnection")}
        description={t("indexers.jackettPurpose")}
        right={
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {t("indexers.enable")}
            </span>
            <V2SettingsSwitch
              checked={jackettEnabled}
              disabled={management.busy || !management.snapshot}
              label={t("indexers.enable")}
              onChange={(enabled) => void management.setEnabled("jackett", enabled)}
            />
          </div>
        }
        footer={
          <div className="v2-scard__guide">
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--v2-ink)" }}>
                {t("indexers.jackettSites")}
              </div>
              <div style={{ fontSize: 12, color: "var(--v2-secondary)", marginTop: 2 }}>
                {t("indexers.jackettSitesHelp")}
              </div>
            </div>
            <Link to="/settings/indexers?panel=sites" className="v2-btn v2-btn--sm">
              <span>{t("indexers.manageSites")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
        }
      >
        {management.error ? (
          <div role="alert" className="v2-salert v2-salert--danger v2-salert--inset">
            <span>{describeQueryError(management.error)}</span>
            <button type="button" className="v2-btn v2-btn--sm" onClick={management.refresh}>
              {t("common.retry")}
            </button>
          </div>
        ) : null}
        {management.snapshot?.catalogErrorCode ? (
          <div role="status" className="v2-salert v2-salert--danger v2-salert--inset">
            {t(`indexerErrors.${management.snapshot.catalogErrorCode}`, {
              defaultValue: t("indexers.catalogFailed"),
            })}
          </div>
        ) : null}

        {jackettEnabled ? (
          <div className="v2-sstrip">
            <div className="v2-sstrip__info v2-mono">
              <span
                className={`v2-dot ${management.snapshot?.jackettCatalogStale ? "v2-dot--warning" : "v2-dot--success"}`}
              />
              <span>
                {management.snapshot?.jackettCatalogUpdatedAt
                  ? t("indexerRecordUi.catalogUpdated", {
                      time: formatDateTime(management.snapshot.jackettCatalogUpdatedAt, "compact"),
                    })
                  : t("indexerRecordUi.catalogUnknown")}
              </span>
              {management.snapshot?.jackettCatalogStale ? (
                <V2StatusBadge label={t("indexerRecordUi.catalogStale")} tone="warning" />
              ) : null}
              <span style={{ color: "var(--v2-secondary)" }}>
                · {t("v2.settings.syncedJackettCount", { count: jackettCount })}
              </span>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={management.busy}
              onClick={() => void management.refreshJackett()}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("v2.settings.syncCatalogNow")}</span>
            </button>
          </div>
        ) : null}

        <form className="v2-sform" onSubmit={(event) => event.preventDefault()}>
          <label className="v2-sfield">
            <span className="v2-sfield__label">{t("serviceConnection.url")}</span>
            <input
              className="v2-mono"
              value={form.url}
              placeholder="http://jackett:9117"
              onChange={(event) => setForm((cur) => ({ ...cur, url: event.target.value }))}
            />
          </label>
          <div className="v2-sgrid v2-sgrid--2">
            <label className="v2-sfield">
              <span className="v2-sfield__label">{t("serviceConnection.apiKey")}</span>
              <SecretInput
                value={form.apiKey}
                onChange={(apiKey) => setForm((cur) => ({ ...cur, apiKey }))}
              />
            </label>
            <label className="v2-sfield">
              <span className="v2-sfield__label">{t("serviceConnection.dashboardPassword")}</span>
              <SecretInput
                value={form.password}
                onChange={(password) => setForm((cur) => ({ ...cur, password }))}
              />
            </label>
          </div>
          <div className="v2-stest-row">
            <button
              type="button"
              className="v2-btn v2-btn--primary"
              aria-busy={testing}
              disabled={testing || !form.url.trim()}
              onClick={() => void runTest()}
            >
              {t(testing ? "serviceConnection.testing" : "serviceConnection.test")}
            </button>
            {showTestResult ? (
              <div
                className={`v2-stest-pill ${
                  testResult.code === ServiceConnectionTestCode.Ok ? "is-ok" : "is-fail"
                }`}
                role={testResult.code === ServiceConnectionTestCode.Ok ? "status" : "alert"}
              >
                <FontAwesomeIcon
                  icon={testResult.code === ServiceConnectionTestCode.Ok ? faCheck : faXmark}
                  aria-hidden="true"
                />
                <span>{t(`serviceConnection.results.${testResult.code}`)}</span>
              </div>
            ) : null}
            <div style={{ marginLeft: "auto" }}>
              <V2SettingsSaveBadge
                state={autosave.state}
                error={autosave.error}
                retry={autosave.retry}
              />
            </div>
          </div>
        </form>
      </V2SettingsCard>
    </LoadingContent>
  );
}

/* ── Subpage 4: 缓存与网络 (cache) ────────────────────────────────────── */
const cacheDraft = (value: IndexerCacheStatusFieldsFragment) => ({
  enabled: value.enabled,
  ttlSeconds: String(value.ttlSeconds),
  emptyTtlSeconds: String(value.emptyTtlSeconds),
  maxSizeMb: String(value.maxSizeMb),
});

function V2IndexerCacheCard({
  snapshot,
  cache,
}: {
  snapshot: IndexerCacheStatusFieldsFragment;
  cache: ReturnType<typeof useIndexerCache>;
}) {
  const { t } = useTranslation();
  const client = useClient();
  const management = useIndexerManagement();
  const [, update] = useMutation(UpdateIndexerSearchCacheDocument);
  const [scope, setScope] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);

  const persist = async (patch: SettingsObject, expectedRevision?: string) => {
    if (!expectedRevision) throw new Error(t("settings.autosave.noAcknowledgement"));
    const input: IndexerSearchCachePatchInput = {};
    if ("enabled" in patch) {
      if (typeof patch.enabled !== "boolean") throw new Error(t("settings.autosave.invalid"));
      input.enabled = patch.enabled;
    }
    for (const key of ["ttlSeconds", "emptyTtlSeconds", "maxSizeMb"] as const) {
      if (key in patch) {
        const value = patch[key];
        if (typeof value !== "number" || !Number.isInteger(value)) {
          throw new Error(t("settings.autosave.invalid"));
        }
        input[key] = value;
      }
    }
    const result = await update({ expectedRevision, input });
    if (result.error) throw result.error;
    if (!result.data?.updateIndexerSearchCache) {
      throw new Error(t("settings.autosave.noAcknowledgement"));
    }
    return useFragment(IndexerCacheStatusFieldsFragmentDoc, result.data.updateIndexerSearchCache)
      .revision;
  };

  const form = useSettingsAutosave(
    "indexers:cache",
    cacheDraft(snapshot),
    (value) => ({
      enabled: value.enabled,
      ttlSeconds: parseNumericInput(value.ttlSeconds),
      emptyTtlSeconds: parseNumericInput(value.emptyTtlSeconds),
      maxSizeMb: parseNumericInput(value.maxSizeMb),
    }),
    { persist, sourceRevision: snapshot.revision, onSaved: cache.refreshSilently },
  );

  const reload = async () => {
    const result = await client
      .query(IndexerCacheStatusDocument, {}, { requestPolicy: "network-only" })
      .toPromise();
    if (result.error) throw result.error;
    if (!result.data?.indexerCacheStatus) {
      throw new Error(t("settings.autosave.noAcknowledgement"));
    }
    const current = useFragment(IndexerCacheStatusFieldsFragmentDoc, result.data.indexerCacheStatus);
    return form.discard(cacheDraft(current), current.revision);
  };

  return (
    <V2SettingsCard
      title={t("indexerCache.title")}
      right={
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
          <V2SettingsSaveBadge state={form.state} error={form.error} retry={form.retry} />
          <V2SettingsSwitch
            checked={form.value.enabled}
            label={t("indexerCache.useCache")}
            onChange={(enabled) => form.setValue((v) => ({ ...v, enabled }))}
          />
        </div>
      }
      footer={
        <>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="v2-indexer-cache-scope" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {t("indexerCache.scope")}
            </label>
            <select
              id="v2-indexer-cache-scope"
              className="v2-select"
              value={scope}
              disabled={cache.clearing}
              onChange={(event) => setScope(event.target.value)}
            >
              <option value="">{t("indexerCache.all")}</option>
              {management.sites
                .filter((site) => site.kind === IndexerSourceKind.Builtin)
                .map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
            </select>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="v2-btn v2-btn--danger v2-btn--sm"
              disabled={cache.clearing}
              onClick={() => setConfirming(scope)}
            >
              <FontAwesomeIcon icon={faBroom} aria-hidden="true" />
              <span>{t("indexerCache.clear")}</span>
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm v2-btn--icon"
              aria-label={t("common.refresh")}
              title={t("common.refresh")}
              disabled={cache.fetching}
              onClick={cache.refresh}
            >
              <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" />
            </button>
          </div>
        </>
      }
    >
      {cache.error ? (
        <div role="alert" className="v2-salert v2-salert--danger v2-salert--inset">
          <span>{describeQueryError(cache.error)}</span>
          <button type="button" className="v2-btn v2-btn--sm" onClick={cache.refresh}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}

      <LoadingContent variant="section" loading={cache.fetching}>
        <V2SettingsMetricStrip
          columns={4}
          items={[
            { label: t("indexerCache.entries"), value: snapshot.entries },
            {
              label: t("indexerCache.usage"),
              value: `${formatBytes(snapshot.usedBytes)} / ${formatBytes(snapshot.maxSizeMb * 1048576)}`,
            },
            {
              label: t("indexerCache.activeRequests"),
              value: snapshot.activeRequests,
              accent: snapshot.activeRequests > 0,
            },
            { label: t("indexerCache.waiters"), value: snapshot.activeWaiters },
          ]}
        />
      </LoadingContent>

      <div className="v2-sform">
        <div className="v2-sgrid v2-sgrid--3">
          <div className="v2-sfield">
            <label htmlFor="v2-cache-maxSizeMb" className="v2-sfield__label">
              {t("indexerCache.capacity")}
            </label>
            <V2SettingsUnitInput
              id="v2-cache-maxSizeMb"
              value={form.value.maxSizeMb}
              unit={t("v2.settings.unitMiB")}
              min={1}
              max={256}
              step={1}
              onChange={(text) => form.setValue((v) => ({ ...v, maxSizeMb: text }))}
            />
          </div>
          <div className="v2-sfield">
            <label htmlFor="v2-cache-ttlSeconds" className="v2-sfield__label">
              {t("indexerCache.ttl")}
            </label>
            <V2SettingsUnitInput
              id="v2-cache-ttlSeconds"
              value={form.value.ttlSeconds}
              unit={t("v2.settings.unitSeconds")}
              min={1}
              max={3600}
              step={1}
              onChange={(text) => form.setValue((v) => ({ ...v, ttlSeconds: text }))}
            />
          </div>
          <div className="v2-sfield">
            <label htmlFor="v2-cache-emptyTtlSeconds" className="v2-sfield__label">
              {t("indexerCache.emptyTtl")}
            </label>
            <V2SettingsUnitInput
              id="v2-cache-emptyTtlSeconds"
              value={form.value.emptyTtlSeconds}
              unit={t("v2.settings.unitSeconds")}
              min={1}
              max={300}
              step={1}
              onChange={(text) => form.setValue((v) => ({ ...v, emptyTtlSeconds: text }))}
            />
          </div>
        </div>
        <SettingsReloadDrawer
          showTrigger={form.state === "error"}
          saving={form.state === "saving"}
          onReload={reload}
        />
      </div>

      {confirming !== null ? (
        <ConfirmationDialog
          title={t("indexerCache.clear")}
          confirmLabel={t("indexerCache.clear")}
          cancelLabel={t("common.close")}
          pending={cache.clearing}
          error={cache.error ? describeQueryError(cache.error) : null}
          onCancel={() => setConfirming(null)}
          onConfirm={() =>
            void cache.clear(confirming).then((ok) => {
              if (ok) setConfirming(null);
            })
          }
        >
          <p>{t("indexerCache.effect")}</p>
          <p>
            {confirming
              ? management.sites.find((site) => site.id === confirming)?.name
              : t("indexerCache.all")}
          </p>
        </ConfirmationDialog>
      ) : null}
    </V2SettingsCard>
  );
}

const networkDraft = (s: IndexerNetworkSettingsFieldsFragment) => ({
  proxyEnabled: s.proxyEnabled,
  proxyUrl: s.proxyUrl,
  proxyUsername: s.proxyUsername,
  proxyPassword: "",
  clearProxyPassword: false,
  flareSolverrMaxTimeoutMs: String(s.flareSolverrMaxTimeoutMs),
  flareSolverrEnabled: s.flareSolverrEnabled,
  flareSolverrUrl: s.flareSolverrUrl,
  requestTimeoutSeconds: String(s.requestTimeoutSeconds),
  siteTimeoutSeconds: String(s.siteTimeoutSeconds),
});

function V2IndexerNetworkCards({
  snapshot,
  network,
  onSaved,
}: {
  snapshot: IndexerNetworkSettingsFieldsFragment;
  network: ReturnType<typeof useIndexerNetwork>;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const persist = async (patch: SettingsObject, revision?: string) => {
    if (!revision) throw new Error(t("settings.autosave.noAcknowledgement"));
    const input: IndexerNetworkPatchInput = {};
    for (const key of ["proxyEnabled", "flareSolverrEnabled", "clearProxyPassword"] as const) {
      if (key in patch) {
        if (typeof patch[key] !== "boolean") throw new Error(t("settings.autosave.invalid"));
        input[key] = patch[key];
      }
    }
    for (const key of ["proxyUrl", "proxyUsername", "proxyPassword", "flareSolverrUrl"] as const) {
      if (key in patch) {
        if (typeof patch[key] !== "string") throw new Error(t("settings.autosave.invalid"));
        input[key] = patch[key];
      }
    }
    for (const key of [
      "flareSolverrMaxTimeoutMs",
      "requestTimeoutSeconds",
      "siteTimeoutSeconds",
    ] as const) {
      if (key in patch) {
        if (typeof patch[key] !== "number" || !Number.isInteger(patch[key])) {
          throw new Error(t("settings.autosave.invalid"));
        }
        input[key] = patch[key];
      }
    }
    return (await network.save(revision, input)).revision;
  };

  const form = useSettingsAutosave(
    "indexers:shared-network",
    networkDraft(snapshot),
    (value): SettingsObject => ({
      proxyEnabled: value.proxyEnabled,
      proxyUrl: value.proxyUrl,
      proxyUsername: value.proxyUsername,
      flareSolverrMaxTimeoutMs: parseNumericInput(value.flareSolverrMaxTimeoutMs),
      flareSolverrEnabled: value.flareSolverrEnabled,
      flareSolverrUrl: value.flareSolverrUrl,
      requestTimeoutSeconds: parseNumericInput(value.requestTimeoutSeconds),
      siteTimeoutSeconds: parseNumericInput(value.siteTimeoutSeconds),
      ...(value.clearProxyPassword
        ? { clearProxyPassword: true }
        : value.proxyPassword
          ? { proxyPassword: value.proxyPassword }
          : {}),
    }),
    {
      persist,
      sourceRevision: snapshot.revision,
      onSaved: () => {
        network.refreshSilently();
        onSaved();
      },
    },
  );
  const value = form.value;
  const change = <K extends keyof typeof value>(key: K, next: (typeof value)[K]) =>
    form.setValue((prev) => ({ ...prev, [key]: next }));
  const reload = async () => {
    const latest = await network.load();
    return form.discard(networkDraft(latest), latest.revision);
  };

  return (
    <>
      <V2SettingsCard
        title={t("indexerNetwork.proxy")}
        right={
          <div style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
            <V2SettingsSaveBadge state={form.state} error={form.error} retry={form.retry} />
            <V2SettingsSwitch
              checked={value.proxyEnabled}
              label={t("indexerNetwork.enableProxy")}
              onChange={(next) => change("proxyEnabled", next)}
            />
          </div>
        }
      >
        <div className="v2-sform">
          <div className="v2-sgrid v2-sgrid--3">
            <label className="v2-sfield">
              <span className="v2-sfield__label">{t("indexerNetwork.proxyUrl")}</span>
              <input
                type="url"
                className="v2-mono"
                value={value.proxyUrl}
                placeholder="http://127.0.0.1:7890"
                onChange={(e) => change("proxyUrl", e.target.value)}
              />
            </label>
            <label className="v2-sfield">
              <FieldLabel
                text={t("indexerNetwork.proxyUsername")}
                info={t("indexerNetwork.usernameInfo")}
              />
              <input
                autoComplete="off"
                className="v2-mono"
                value={value.proxyUsername}
                placeholder={t("indexerNetwork.usernamePlaceholder")}
                onChange={(e) => change("proxyUsername", e.target.value)}
              />
            </label>
            <div className="v2-sfield">
              <FieldLabel
                text={t("indexerNetwork.proxyPassword")}
                info={t("indexerNetwork.passwordInfo")}
              />
              <SecretInput
                disabled={value.clearProxyPassword}
                value={value.proxyPassword}
                placeholder={t(
                  value.clearProxyPassword
                    ? "indexerNetwork.passwordClearing"
                    : snapshot.proxyPasswordConfigured
                      ? "indexerNetwork.passwordSavedPlaceholder"
                      : "indexerNetwork.passwordPlaceholder",
                )}
                onChange={(next) => change("proxyPassword", next)}
              />
            </div>
          </div>
          {snapshot.proxyPasswordConfigured ? (
            <div>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={form.state === "saving"}
                onClick={() =>
                  form.setValue((v) => ({
                    ...v,
                    clearProxyPassword: !v.clearProxyPassword,
                    proxyPassword: "",
                  }))
                }
              >
                {t(
                  value.clearProxyPassword
                    ? "indexerNetwork.keepPassword"
                    : "indexerNetwork.clearPassword",
                )}
              </button>
            </div>
          ) : null}
        </div>
      </V2SettingsCard>

      {/* Bottom 2-Column Row: FlareSolverr + Connection Timeouts */}
      <div className="v2-sgrid v2-sgrid--2">
        <V2SettingsCard
          title="FlareSolverr"
          right={
            <V2SettingsSwitch
              checked={value.flareSolverrEnabled}
              label={t("indexerNetwork.enableSolver")}
              onChange={(next) => change("flareSolverrEnabled", next)}
            />
          }
        >
          <div className="v2-sform">
            <label className="v2-sfield">
              <span className="v2-sfield__label">{t("indexerNetwork.solverUrl")}</span>
              <input
                type="url"
                className="v2-mono"
                value={value.flareSolverrUrl}
                placeholder="http://flaresolverr:8191"
                onChange={(e) => change("flareSolverrUrl", e.target.value)}
              />
            </label>
            <div className="v2-sfield">
              <FieldLabel
                text={t("indexerNetwork.solverMaxTimeout")}
                info={t("indexerNetwork.solverMaxTimeoutInfo")}
              />
              <V2SettingsUnitInput
                value={value.flareSolverrMaxTimeoutMs}
                unit={t("v2.settings.unitMs")}
                min={1000}
                max={300000}
                step={1000}
                onChange={(next) => change("flareSolverrMaxTimeoutMs", next)}
              />
            </div>
          </div>
        </V2SettingsCard>

        <V2SettingsCard title={t("indexerNetwork.timeouts")}>
          <div className="v2-sform">
            <div className="v2-sfield">
              <FieldLabel
                text={t("indexerNetwork.requestTimeout")}
                info={t("indexerNetwork.requestTimeoutInfo")}
              />
              <V2SettingsUnitInput
                value={value.requestTimeoutSeconds}
                unit={t("v2.settings.unitSeconds")}
                min={1}
                max={120}
                step={1}
                onChange={(next) => change("requestTimeoutSeconds", next)}
              />
            </div>
            <div className="v2-sfield">
              <FieldLabel
                text={t("indexerNetwork.siteTimeout")}
                info={t("indexerNetwork.siteTimeoutInfo")}
              />
              <V2SettingsUnitInput
                value={value.siteTimeoutSeconds}
                unit={t("v2.settings.unitSeconds")}
                min={10}
                max={600}
                step={1}
                onChange={(next) => change("siteTimeoutSeconds", next)}
              />
            </div>
          </div>
        </V2SettingsCard>
      </div>

      {network.error ? (
        <div role="alert" className="v2-salert v2-salert--danger">
          <span>{describeQueryError(network.error)}</span>
          <button type="button" className="v2-btn v2-btn--sm" onClick={network.refresh}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      <SettingsReloadDrawer
        showTrigger={form.state === "error"}
        saving={form.state === "saving"}
        onReload={reload}
        triggerClassName="ghost-button"
        cancelLabel={t("indexers.keepEditing")}
        footerActions
      />
    </>
  );
}

function V2IndexerCacheAndNetworkPanel() {
  const { t } = useTranslation();
  const cache = useIndexerCache();
  const management = useIndexerManagement();
  const network = useIndexerNetwork();

  return (
    <div className="v2-sstack">
      {!cache.snapshot ? (
        cache.error ? (
          <SettingsError
            title={t("indexerCache.title")}
            error={cache.error}
            onRetry={cache.refresh}
          />
        ) : (
          <SettingsLoading title={t("indexerCache.title")} />
        )
      ) : (
        <V2IndexerCacheCard snapshot={cache.snapshot} cache={cache} />
      )}

      {!network.snapshot ? (
        network.error ? (
          <SettingsError
            title={t("indexerNetwork.title")}
            error={network.error}
            onRetry={network.refresh}
          />
        ) : (
          <SettingsLoading title={t("indexerNetwork.title")} />
        )
      ) : (
        <V2IndexerNetworkCards
          snapshot={network.snapshot}
          network={network}
          onSaved={management.refreshSilently}
        />
      )}
    </div>
  );
}

export default function V2IndexersSettingsTab() {
  return (
    <IndexerManagementProvider>
      <div className="v2-sstack">
        <SettingsSubpanel id="sites">
          <V2IndexerSitesPanel />
        </SettingsSubpanel>
        <SettingsSubpanel id="definitions">
          <V2IndexerLibraryPanel />
        </SettingsSubpanel>
        <SettingsSubpanel id="connection">
          <V2IndexerExternalPanel />
        </SettingsSubpanel>
        <SettingsSubpanel id="cache">
          <V2IndexerCacheAndNetworkPanel />
        </SettingsSubpanel>
      </div>
    </IndexerManagementProvider>
  );
}
