import { LoadingIndicator } from "../common/LoadingIndicator";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useEffect, useRef, useState } from "react";
import { useClient } from "urql";
import { useTranslation } from "react-i18next";
import { Drawer } from "../layout/Drawer";
import { SegmentedTab } from "../common/SegmentedTab";
import { SceneArtwork } from "../common/SceneArtwork";
import { useFragment } from "../../graphql/generated/fragment-masking";
import {
  TaskFilmSourcesDocument,
  TaskFilmCandidatesDocument,
  ConfirmedTaskFilmDocument,
  CreateFilmTaskDocument,
  TaskFilmFieldsFragmentDoc,
  type TaskFilmFieldsFragment,
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import "../../styles/film-confirmation.scss";

export type ResourceChoice = {
  searchId?: string;
  candidateId?: string;
  title?: string;
  sourceName?: string;
  resourceUrl?: string;
  endpoint?: string;
  sceneId?: string;
};
export function FilmTaskConfirmation({
  resource,
  onClose,
  onCreated,
}: {
  resource: ResourceChoice;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const client = useClient();
  const [mode, setMode] = useState<"film" | "resource">(
    resource.searchId || resource.resourceUrl ? "resource" : "film",
  );
  const [keywords, setKeywords] = useState("");
  const [selectedEndpoint, setEndpoint] = useState(resource.endpoint ?? "");
  const [sourceQuery, refreshSources] = useFreshQuery({
    query: TaskFilmSourcesDocument,
  });
  const sources = sourceQuery.data?.taskFilmSources ?? [];
  const endpoint =
    sources.find((source) => source.endpoint === selectedEndpoint)?.endpoint ??
    sources[0]?.endpoint ??
    resource.endpoint ??
    "";
  const [resourceUrl, setResourceUrl] = useState(resource.resourceUrl ?? "");
  const [items, setItems] = useState<TaskFilmFieldsFragment[]>([]);
  const [selected, setSelected] = useState<TaskFilmFieldsFragment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const generation = useRef(0);
  const initialLookup = useRef(false);
  const submitting = useRef(false);
  const fixedFilm = Boolean(resource.endpoint && resource.sceneId),
    fixedResource = Boolean(resource.searchId);
  const isResource = mode === "resource";
  useEffect(
    () => () => {
      generation.current++;
      initialLookup.current = false;
    },
    [],
  );
  const reset = () => {
    setItems([]);
    setSelected(null);
    setAttempted(false);
    setError(null);
    setAcknowledged(false);
  };
  const search = async (automatic = false) => {
    if (!endpoint || sourceQuery.fetching) return;
    const version = ++generation.current;
    setBusy(true);
    setError(null);
    setSelected(null);
    setItems([]);
    setAttempted(true);
    setAcknowledged(false);
    try {
      const response = await client
        .query(
          TaskFilmCandidatesDocument,
          {
            input: {
              keywords: automatic ? undefined : keywords,
              endpoint: endpoint || undefined,
              searchId: resource.searchId,
              candidateId: resource.candidateId,
              resourceUrl:
                isResource && !fixedResource ? resourceUrl : undefined,
            },
          },
          { requestPolicy: "network-only" },
        )
        .toPromise();
      if (response.error) throw response.error;
      if (version !== generation.current) return;
      setItems(
        (response.data?.taskFilmCandidates ?? []).map((item) =>
          useFragment(TaskFilmFieldsFragmentDoc, item),
        ),
      );
    } catch (e) {
      if (version === generation.current) setError(describeQueryError(e));
    } finally {
      if (version === generation.current) setBusy(false);
    }
  };
  const choose = async (item: { endpoint: string; sceneId: string }) => {
    const version = ++generation.current;
    setBusy(true);
    setError(null);
    setSelected(null);
    setAcknowledged(false);
    try {
      const response = await client
        .query(
          ConfirmedTaskFilmDocument,
          { endpoint: item.endpoint, sceneId: item.sceneId },
          { requestPolicy: "network-only" },
        )
        .toPromise();
      if (response.error) throw response.error;
      if (version !== generation.current) return;
      if (response.data)
        setSelected(
          useFragment(TaskFilmFieldsFragmentDoc, response.data.taskFilm),
        );
    } catch (e) {
      if (version === generation.current) setError(describeQueryError(e));
    } finally {
      if (version === generation.current) setBusy(false);
    }
  };
  useEffect(() => {
    if (initialLookup.current) return;
    if (resource.endpoint && resource.sceneId) {
      initialLookup.current = true;
      void choose({ endpoint: resource.endpoint, sceneId: resource.sceneId });
    } else if (
      (resource.searchId || resource.resourceUrl) &&
      endpoint &&
      !sourceQuery.fetching
    ) {
      initialLookup.current = true;
      void search(true);
    }
  }, [endpoint, sourceQuery.fetching]);
  const confirm = async () => {
    if (
      !selected ||
      busy ||
      submitting.current ||
      (isResource && !acknowledged)
    )
      return;
    submitting.current = true;
    const version = generation.current;
    setBusy(true);
    setError(null);
    try {
      const response = await client
        .mutation(CreateFilmTaskDocument, {
          input: {
            endpoint: selected.endpoint,
            sceneId: selected.sceneId,
            confirmationDigest: selected.confirmationDigest,
            searchId: resource.searchId,
            candidateId: resource.candidateId,
            resourceUrl:
              isResource && !fixedResource
                ? resourceUrl || undefined
                : undefined,
            resourceConfirmed: isResource && acknowledged,
          },
        })
        .toPromise();
      if (response.error) throw response.error;
      if (version === generation.current && response.data?.createFilmTask.id)
        onCreated(response.data.createFilmTask.id);
    } catch (e) {
      if (version === generation.current) setError(describeQueryError(e));
    } finally {
      if (version === generation.current) setBusy(false);
      submitting.current = false;
    }
  };
  return (
    <Drawer
      visibleDrawer="confirm"
      closing={false}
      title={t("filmCreation.title")}
      onClose={() => {
        if (!submitting.current) onClose();
      }}
      closeDisabled={submitting.current}
    >
      <div className="film-confirmation">
        {!selected && !fixedFilm && !fixedResource ? (
          <fieldset disabled={busy} className="film-confirmation__mode">
            <SegmentedTab
              value={mode}
              options={[
                { value: "film", label: t("filmCreation.byFilm") },
                { value: "resource", label: t("filmCreation.byResource") },
              ]}
              onChange={(value) => {
                if (busy) return;
                setMode(value);
                reset();
              }}
              ariaLabel={t("filmCreation.mode")}
            />
          </fieldset>
        ) : null}
        {!selected && resource.title ? (
          <p className="film-confirmation__resource">{resource.title}</p>
        ) : null}
        {!selected && isResource && !fixedResource ? (
          <label>
            {t("filmCreation.resourceUrl")}
            <div className="film-confirmation__link">
              <input
                value={resourceUrl}
                disabled={busy}
                onChange={(e) => {
                  setResourceUrl(e.target.value);
                  reset();
                }}
              />
              <button
                type="button"
                className="ghost-button"
                disabled={
                  busy ||
                  !resourceUrl.trim() ||
                  !endpoint ||
                  sourceQuery.fetching
                }
                onClick={() => void search(true)}
              >
                {t("filmCreation.match")}
              </button>
            </div>
          </label>
        ) : null}
        {!selected && !(fixedFilm && busy) ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <label>
              {t("filmCreation.keywords")}
              <input
                value={keywords}
                disabled={busy}
                onChange={(e) => setKeywords(e.target.value)}
              />
            </label>
            <div className="film-confirmation__search-row">
              <select
                aria-label={t("filmCreation.source")}
                value={endpoint}
                disabled={busy || sourceQuery.fetching || !sources.length}
                onChange={(e) => {
                  setEndpoint(e.target.value);
                  reset();
                }}
              >
                {sources.map((source) => (
                  <option key={source.endpoint} value={source.endpoint}>
                    {source.name || new URL(source.endpoint).host}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={
                  busy || !keywords.trim() || !endpoint || sourceQuery.fetching
                }
              >
                {t("filmCreation.search")}
              </button>
            </div>
          </form>
        ) : null}
        {busy || sourceQuery.fetching ? (
          <LoadingIndicator
            variant="section"
            label={t("filmCreation.loading")}
          />
        ) : null}
        {error ? (
          <p className="inline-error" role="alert">
            {error}
          </p>
        ) : null}
        {sourceQuery.error ? (
          <p className="inline-error" role="alert">
            {describeQueryError(sourceQuery.error)}{" "}
            <button
              type="button"
              onClick={() => refreshSources({ requestPolicy: "network-only" })}
            >
              {t("common.retry")}
            </button>
          </p>
        ) : null}
        {!busy &&
        !sourceQuery.fetching &&
        !error &&
        !sourceQuery.error &&
        !selected &&
        !items.length ? (
          <p className="film-confirmation__hint">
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
        {!selected && !busy
          ? items.map((item) => (
              <button
                type="button"
                className="ghost-button film-confirmation__candidate"
                key={`${item.endpoint}/${item.sceneId}`}
                disabled={
                  !item.code.trim() ||
                  (isResource && !fixedResource && !resourceUrl.trim())
                }
                onClick={() => void choose(item)}
              >
                <strong>
                  {item.code} · {item.title}
                </strong>
                <span>
                  {item.date} · {item.studio} · {item.performers.join(" / ")}
                </span>
                <small>
                  {sources.find((source) => source.endpoint === item.endpoint)
                    ?.name || new URL(item.endpoint).host}
                </small>
              </button>
            ))
          : null}
        {selected && !busy ? (
          <article className="film-confirmation__film">
            <h3 title={selected.title}>
              {selected.code} · {selected.title}
            </h3>
            <div className="film-confirmation__summary">
              <div className="film-confirmation__art">
                <SceneArtwork src={selected.imageUrl} alt="" />
              </div>
              <div>
                <p>
                  {selected.date} · {selected.studio}
                </p>
                <p>{selected.performers.join(" / ")}</p>
                <p className="film-confirmation__hint">
                  {sources.find(
                    (source) => source.endpoint === selected.endpoint,
                  )?.name || new URL(selected.endpoint).host}
                </p>
                <p className="film-confirmation__hint">
                  {t(
                    isResource
                      ? "filmCreation.selectedResource"
                      : "filmCreation.automaticSourcing",
                  )}
                </p>
              </div>
            </div>
            {isResource ? (
              <p className="film-confirmation__resource">
                <strong>{t("filmCreation.resource")}</strong>
                <br />
                {resource.title || t("filmCreation.providedLink")}
                {resource.sourceName ? ` · ${resource.sourceName}` : ""}
              </p>
            ) : null}
            {isResource &&
            resource.title &&
            !resource.title
              .toUpperCase()
              .includes(selected.code.toUpperCase()) ? (
              <p className="inline-error">
                {t("filmCreation.resourceMismatch")}
              </p>
            ) : null}
            {isResource ? (
              <label>
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                />
                {t("filmCreation.confirmResource")}
              </label>
            ) : null}
            <div className="inline-actions">
              <button
                type="button"
                disabled={isResource && !acknowledged}
                onClick={() => void confirm()}
              >
                {t("filmCreation.create")}
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  setSelected(null);
                  setAcknowledged(false);
                }}
              >
                {t("filmCreation.chooseAnother")}
              </button>
            </div>
          </article>
        ) : null}
      </div>
    </Drawer>
  );
}
