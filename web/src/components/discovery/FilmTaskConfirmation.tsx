import { useEffect, useRef, useState } from "react";
import { useClient } from "urql";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronRight, faPlus } from "@fortawesome/free-solid-svg-icons";
import {
  CreateFilmTaskDocument,
  type TaskFilmFieldsFragment
} from "../../graphql/generated/graphql";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { SceneArtwork } from "../common/SceneArtwork";
import { Drawer } from "../layout/Drawer";
import { FilmSourceError, StashBoxSourceSelect } from "./FilmSourceControls";
import { formatFilmSourceLabel, useFilmCandidateSearch } from "./useFilmCandidateSearch";
import "../../styles/film-confirmation.scss";

export type ResourceChoice = {
  resourceOnly?: boolean;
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
  onCreated
}: {
  resource: ResourceChoice;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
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
    confirmCandidate
  } = useFilmCandidateSearch({
    initialEndpoint: resource.endpoint ?? "",
    fallbackEndpoint: resource.endpoint ?? ""
  });

  const fixedFilm = Boolean(resource.endpoint && resource.sceneId);
  const fixedResource = Boolean(resource.searchId);
  const isResource = !fixedFilm;

  useEffect(
    () => () => {
      initialLookup.current = false;
    },
    []
  );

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
      resourceUrl: isResource && !fixedResource ? resourceUrl : undefined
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
    } else if (
      (resource.searchId || resource.resourceUrl) &&
      endpoint &&
      !sourcesFetching
    ) {
      initialLookup.current = true;
      void search(true);
    }
  }, [endpoint, sourcesFetching]);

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
                isResource && !fixedResource
                  ? resourceUrl || undefined
                  : undefined,
              resourceConfirmed: isResource
            }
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

  return (
    <Drawer
      visibleDrawer="confirm"
      className="drawer--film-creation"
      closing={false}
      title={t(
        resource.resourceOnly
          ? "filmCreation.resourceEntry"
          : "filmCreation.title"
      )}
      onClose={() => {
        if (!submitting.current) onClose();
      }}
      closeDisabled={submitting.current}
      footer={
        selected ? (
          <div className="film-confirmation__actions">
            <button
              type="button"
              className="ghost-button"
              disabled={busy}
              onClick={() => {
                setSelected(null);
              }}
            >
              {t("filmCreation.chooseAnother")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void confirm()}
            >
              <FontAwesomeIcon icon={faPlus} />
              {t("filmCreation.create")}
            </button>
          </div>
        ) : null
      }
    >
      <div className="film-confirmation">
        {!selected && resource.title ? (
          <p className="film-confirmation__resource">{resource.title}</p>
        ) : null}
        {!selected && !(fixedFilm && busy) ? (
          <form
            className="film-confirmation__entry"
            onSubmit={(event) => {
              event.preventDefault();
              void search(resource.resourceOnly);
            }}
          >
            {isResource && !fixedResource ? (
              <label>
                {t("filmCreation.resourceUrl")}
                <input
                  value={resourceUrl}
                  disabled={busy}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setResourceUrl(event.target.value);
                    reset();
                  }}
                />
              </label>
            ) : null}
            {!resource.resourceOnly ? (
              <label>
                {t("filmCreation.keywords")}
                <input
                  value={keywords}
                  disabled={busy}
                  onChange={(event) => setKeywords(event.target.value)}
                />
              </label>
            ) : null}
            <div className="film-confirmation__search-row">
              <StashBoxSourceSelect
                ariaLabel={t("filmCreation.source")}
                endpoint={endpoint}
                disabled={busy || sourcesFetching || !sources.length}
                sources={sources}
                onChange={(next) => {
                  setEndpoint(next);
                  reset();
                }}
              />
              {isResource && !fixedResource ? (
                <button
                  type={resource.resourceOnly ? "submit" : "button"}
                  disabled={
                    busy ||
                    !resourceUrl.trim() ||
                    !endpoint ||
                    sourcesFetching
                  }
                  onClick={
                    resource.resourceOnly ? undefined : () => void search(true)
                  }
                >
                  {t("filmCreation.match")}
                </button>
              ) : null}
              {!resource.resourceOnly ? (
                <button
                  type="submit"
                  disabled={
                    busy ||
                    !keywords.trim() ||
                    !endpoint ||
                    sourcesFetching
                  }
                >
                  {t("filmCreation.search")}
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
        {busy || sourcesFetching ? (
          <LoadingIndicator variant="section" label={t("filmCreation.loading")} />
        ) : null}
        {error ? (
          <p className="inline-error" role="alert">
            {error}
          </p>
        ) : null}
        {sourcesError ? (
          <FilmSourceError
            error={sourcesError}
            onRetry={() => retrySources({ requestPolicy: "network-only" })}
          />
        ) : null}
        {!busy &&
        !sourcesFetching &&
        !error &&
        !sourcesError &&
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
                    : "filmCreation.startFilm"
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
                <FontAwesomeIcon
                  className="film-confirmation__candidate-arrow"
                  icon={faChevronRight}
                />
                <span>
                  {item.date} · {item.studio} · {item.performers.join(" / ")}
                </span>
                <small>{formatFilmSourceLabel(item.endpoint, sources)}</small>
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
                  {formatFilmSourceLabel(selected.endpoint, sources)}
                </p>
                <p className="film-confirmation__hint">
                  {isResource
                    ? resource.title || t("filmCreation.selectedResource")
                    : t("filmCreation.automaticSourcing")}
                </p>
                {isResource && !fixedResource && resourceUrl ? (
                  <div className="film-confirmation__provided-link">
                    <span>{t("filmCreation.resourceUrl")}</span>
                    <code title={resourceUrl}>{resourceUrl}</code>
                  </div>
                ) : null}
              </div>
            </div>
            {isResource &&
            resource.title &&
            !resource.title
              .toUpperCase()
              .includes(selected.code.toUpperCase()) ? (
              <p className="inline-error">
                {t("filmCreation.resourceMismatch")}
              </p>
            ) : null}
          </article>
        ) : null}
      </div>
    </Drawer>
  );
}
