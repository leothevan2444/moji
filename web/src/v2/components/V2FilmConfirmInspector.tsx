import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronRight, faPlus, faTriangleExclamation, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useClient } from "urql";
import type { ResourceChoice } from "../../components/discovery/FilmTaskConfirmation";
import {
  formatFilmSourceLabel,
  useFilmCandidateSearch,
} from "../../components/discovery/useFilmCandidateSearch";
import {
  CreateFilmTaskDocument,
  type TaskFilmFieldsFragment,
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { isCodeVr } from "../utils/upcomingGrouping";
import { V2StatusBadge } from "./V2StatusBadge";

export interface V2FilmConfirmInspectorProps {
  readonly resource: ResourceChoice;
  readonly onClose: () => void;
  readonly onCreated: (taskId: string) => void;
}

export function V2FilmConfirmInspector({
  resource,
  onClose,
  onCreated,
}: Readonly<V2FilmConfirmInspectorProps>) {
  const { t } = useTranslation();
  const client = useClient();
  const [keywords, setKeywords] = useState("");
  const [resourceUrl, setResourceUrl] = useState(resource.resourceUrl ?? "");
  const [selected, setSelected] = useState<TaskFilmFieldsFragment | null>(null);
  const initialLookup = useRef(false);
  const submitting = useRef(false);

  const {
    sources,
    endpoint,
    setEndpoint,
    sourcesFetching,
    sourcesError,
    retrySources,
    items,
    busy,
    error,
    attempted,
    reset: resetSearch,
    runGuarded,
    searchCandidates,
    confirmCandidate,
  } = useFilmCandidateSearch({
    initialEndpoint: resource.endpoint ?? "",
    fallbackEndpoint: resource.endpoint ?? "",
  });

  const fixedFilm = Boolean(resource.endpoint && resource.sceneId);
  const fixedResource = Boolean(resource.searchId);
  const isResource = !fixedFilm;

  useEffect(() => {
    initialLookup.current = false;
    setSelected(null);
    setResourceUrl(resource.resourceUrl ?? "");
    setKeywords("");
  }, [resource]);

  const reset = () => {
    resetSearch();
    setSelected(null);
  };

  const search = async (automatic = false) => {
    if (!endpoint || sourcesFetching) return;
    setSelected(null);
    await searchCandidates({
      keywords: automatic ? undefined : keywords,
      endpoint: endpoint || undefined,
      searchId: resource.searchId,
      candidateId: resource.candidateId,
      resourceUrl: isResource && !fixedResource ? resourceUrl : undefined,
    });
  };

  const choose = async (item: { endpoint: string; sceneId: string }) => {
    setSelected(null);
    const confirmed = await confirmCandidate(item.endpoint, item.sceneId);
    if (confirmed) setSelected(confirmed);
  };

  useEffect(() => {
    if (initialLookup.current) return;
    if (resource.endpoint && resource.sceneId) {
      initialLookup.current = true;
      void choose({ endpoint: resource.endpoint, sceneId: resource.sceneId });
    } else if ((resource.searchId || resource.resourceUrl) && endpoint && !sourcesFetching) {
      initialLookup.current = true;
      void search(true);
    }
  }, [endpoint, sourcesFetching, resource]);

  const confirm = async () => {
    if (!selected || busy || submitting.current) return;
    submitting.current = true;
    try {
      const result = await runGuarded(async () => {
        const response = await client
          .mutation(CreateFilmTaskDocument, {
            input: {
              endpoint: selected.endpoint,
              sceneId: selected.sceneId,
              confirmationDigest: selected.confirmationDigest,
              searchId: resource.searchId,
              candidateId: resource.candidateId,
              resourceUrl:
                isResource && !fixedResource ? resourceUrl || undefined : undefined,
              resourceConfirmed: isResource,
            },
          })
          .toPromise();
        if (response.error) throw response.error;
        return response.data?.createFilmTask.id ?? null;
      });
      if (result.completed && result.value) {
        onCreated(result.value);
      }
    } finally {
      submitting.current = false;
    }
  };

  const hasCodeMismatch = Boolean(
    selected &&
      isResource &&
      resource.title &&
      !resource.title.toUpperCase().includes(selected.code.toUpperCase()),
  );

  return (
    <aside className="v2-inspector" aria-label={t("filmCreation.title")}>
      <div className="v2-inspector__header">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>
            {t(resource.resourceOnly ? "filmCreation.resourceEntry" : "filmCreation.title")}
          </div>
          <div style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
            {selected
              ? t("v2.discover.stepConfirm")
              : t("v2.discover.stepMatch")}
          </div>
        </div>
        <button
          type="button"
          className="v2-btn v2-btn--ghost v2-btn--sm"
          disabled={submitting.current}
          aria-label={t("v2.tasks.closeInspector")}
          onClick={() => {
            if (!submitting.current) onClose();
          }}
        >
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
        </button>
      </div>

      <div className="v2-inspector__body">
        {resource.title && !selected ? (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--v2-recessed)",
              border: "1px solid var(--v2-rule)",
              fontSize: 12,
              wordBreak: "break-word",
            }}
          >
            {resource.sourceName ? (
              <div style={{ fontSize: 11, color: "var(--v2-secondary)", marginBottom: 2 }}>
                {resource.sourceName}
              </div>
            ) : null}
            <div>{resource.title}</div>
          </div>
        ) : null}

        {!selected && !(fixedFilm && busy) ? (
          <form
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
            onSubmit={(event) => {
              event.preventDefault();
              void search(resource.resourceOnly);
            }}
          >
            {isResource && !fixedResource ? (
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                <span style={{ color: "var(--v2-secondary)" }}>{t("filmCreation.resourceUrl")}</span>
                <input
                  className="v2-input v2-mono"
                  value={resourceUrl}
                  disabled={busy}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="magnet:?xt=urn:btih:..."
                  onChange={(event) => {
                    setResourceUrl(event.target.value);
                    reset();
                  }}
                />
              </label>
            ) : null}

            {!resource.resourceOnly ? (
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                <span style={{ color: "var(--v2-secondary)" }}>{t("filmCreation.keywords")}</span>
                <input
                  className="v2-input"
                  value={keywords}
                  disabled={busy}
                  onChange={(event) => setKeywords(event.target.value)}
                />
              </label>
            ) : null}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select
                className="v2-select"
                style={{ flex: 1, minWidth: 150 }}
                aria-label={t("filmCreation.source")}
                value={endpoint}
                disabled={busy || sourcesFetching || !sources.length}
                onChange={(event) => {
                  setEndpoint(event.target.value);
                  reset();
                }}
              >
                {sources.map((src) => (
                  <option key={src.endpoint} value={src.endpoint}>
                    {src.name || src.endpoint}
                  </option>
                ))}
              </select>

              {isResource && !fixedResource ? (
                <button
                  type={resource.resourceOnly ? "submit" : "button"}
                  className="v2-btn v2-btn--primary"
                  disabled={busy || !resourceUrl.trim() || !endpoint || sourcesFetching}
                  onClick={resource.resourceOnly ? undefined : () => void search(true)}
                >
                  {t("filmCreation.match")}
                </button>
              ) : null}

              {!resource.resourceOnly ? (
                <button
                  type="submit"
                  className="v2-btn v2-btn--primary"
                  disabled={busy || !keywords.trim() || !endpoint || sourcesFetching}
                >
                  {t("filmCreation.search")}
                </button>
              ) : null}
            </div>
          </form>
        ) : null}

        {busy || sourcesFetching ? (
          <div style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("filmCreation.loading")}</div>
        ) : null}

        {error ? (
          <div
            role="alert"
            style={{
              padding: 10,
              borderRadius: 6,
              background: "var(--v2-danger-wash)",
              border: "1px solid var(--v2-danger-border)",
              color: "var(--v2-danger)",
              fontSize: 12,
            }}
          >
            {error}
          </div>
        ) : null}

        {sourcesError ? (
          <div role="alert" style={{ fontSize: 12, color: "var(--v2-danger)" }}>
            <span>{describeQueryError(sourcesError)} </span>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => retrySources({ requestPolicy: "network-only" })}
            >
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        {!busy && !sourcesFetching && !error && !sourcesError && !selected && !items.length ? (
          <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>
            {t(
              !sources.length
                ? "filmCreation.noSources"
                : attempted
                  ? "filmCreation.noResults"
                  : isResource
                    ? "filmCreation.startResource"
                    : "filmCreation.startFilm",
            )}
          </p>
        ) : null}

        {!selected && !busy && items.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {items.map((item) => (
              <button
                key={`${item.endpoint}/${item.sceneId}`}
                type="button"
                disabled={!item.code.trim() || (isResource && !fixedResource && !resourceUrl.trim())}
                onClick={() => void choose(item)}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 6,
                  border: "1px solid var(--v2-rule)",
                  background: "var(--v2-canvas)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  <div style={{ fontWeight: 600 }}>
                    <span className="v2-mono">{item.code}</span> · {item.title}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                    {item.date || "—"} · {item.studio || "—"}
                    {item.performers.length ? ` · ${item.performers.join(" / ")}` : ""}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                    {formatFilmSourceLabel(item.endpoint, sources)}
                  </div>
                </div>
                <FontAwesomeIcon icon={faChevronRight} style={{ color: "var(--v2-ash)" }} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : null}

        {selected && !busy ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="v2-media-card__cover" style={{ borderRadius: 6, border: "1px solid var(--v2-rule)" }}>
              {selected.imageUrl ? (
                <img
                  className="v2-media-card__img"
                  src={selected.imageUrl}
                  alt={selected.title}
                  data-nsfw="true"
                />
              ) : (
                <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
              )}
              {isCodeVr(selected.code) ? (
                <div className="v2-media-card__overlay-br">
                  <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                </div>
              ) : null}
            </div>

            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span className="v2-mono" style={{ fontSize: 14, fontWeight: 600 }}>
                  {selected.code}
                </span>
                <V2StatusBadge
                  label={isResource ? t("filmCreation.specifiedResource") : t("filmCreation.automatic")}
                  tone="accent"
                />
              </div>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                {selected.title}
              </h3>
            </div>

            <dl className="v2-kv-grid">
              <div className="v2-kv-item">
                <dt>{t("releaseReview.metadata.releaseDate")}</dt>
                <dd className="v2-mono">{selected.date || "—"}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("filmCreation.source")}</dt>
                <dd>{formatFilmSourceLabel(selected.endpoint, sources)}</dd>
              </div>
              <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                <dt>{t("releaseReview.metadata.performers")}</dt>
                <dd>{selected.performers.length ? selected.performers.join(" / ") : "—"}</dd>
              </div>
              <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                <dt>{t("v2.discover.sourcingMode")}</dt>
                <dd style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                  {isResource
                    ? resource.title || resourceUrl || t("filmCreation.selectedResource")
                    : t("filmCreation.automaticSourcing")}
                </dd>
              </div>
            </dl>

            {hasCodeMismatch ? (
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--v2-warning-wash)",
                  border: "1px solid var(--v2-warning-border)",
                  color: "var(--v2-warning)",
                  fontSize: 12,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                }}
              >
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} aria-hidden="true" />
                <span>{t("filmCreation.resourceMismatch")}</span>
              </div>
            ) : null}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 8,
                paddingTop: 10,
                borderTop: "1px solid var(--v2-rule)",
              }}
            >
              <button
                type="button"
                className="v2-btn"
                disabled={busy}
                onClick={() => setSelected(null)}
              >
                {t("filmCreation.chooseAnother")}
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--primary"
                disabled={busy}
                onClick={() => void confirm()}
              >
                <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                <span>{t("filmCreation.create")}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
