import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronRight,
  faFilm,
  faMagnifyingGlass
} from "@fortawesome/free-solid-svg-icons";
import type { TaskFilmFieldsFragment } from "../../graphql/generated/graphql";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { SceneArtwork } from "../common/SceneArtwork";
import { Drawer } from "../layout/Drawer";
import { FilmSourceError, StashBoxSourceSelect } from "./FilmSourceControls";
import { useFilmCandidateSearch } from "./useFilmCandidateSearch";

export function SelectionTargetPicker({
  keywords,
  value,
  onChange
}: {
  keywords: string;
  value: TaskFilmFieldsFragment | null;
  onChange: (value: TaskFilmFieldsFragment | null) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(keywords);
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
    reset,
    cancelPending,
    searchCandidates,
    confirmCandidate
  } = useFilmCandidateSearch({ pause: !open });

  const close = () => {
    cancelPending();
    setOpen(false);
  };

  const start = () => {
    setDraft(value?.code || keywords);
    setEndpoint(value?.endpoint ?? "");
    reset();
    setOpen(true);
  };

  const search = async () => {
    if (busy || !draft.trim() || !endpoint || sourcesFetching) return;
    await searchCandidates({ keywords: draft.trim(), endpoint });
  };

  const choose = async (item: TaskFilmFieldsFragment) => {
    if (busy) return;
    const confirmed = await confirmCandidate(item.endpoint, item.sceneId);
    if (confirmed) {
      onChange(confirmed);
      close();
    }
  };

  return (
    <div className="resource-selection-target">
      <button
        type="button"
        className="ghost-button"
        title={
          value
            ? `${t("discoveryWorkspace.changeFilm")} · ${value.title}`
            : t("discoveryWorkspace.chooseFilm")
        }
        onClick={start}
      >
        <FontAwesomeIcon icon={faFilm} />
        {value ? value.code : t("discoveryWorkspace.chooseFilm")}
      </button>
      {open
        ? createPortal(
            <Drawer
              visibleDrawer="confirm"
              className="drawer--film-creation"
              closing={false}
              title={t("discoveryWorkspace.targetTitle")}
              onClose={close}
            >
              <div className="film-confirmation">
                <form
                  className="film-confirmation__entry"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void search();
                  }}
                >
                  <label>
                    {t("filmCreation.keywords")}
                    <input
                      value={draft}
                      disabled={busy}
                      maxLength={512}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        reset();
                      }}
                    />
                  </label>
                  <div className="film-confirmation__search-row">
                    <StashBoxSourceSelect
                      endpoint={endpoint}
                      disabled={busy || sourcesFetching || !sources.length}
                      sources={sources}
                      onChange={(next) => {
                        setEndpoint(next);
                        reset();
                      }}
                    />
                    <button
                      type="submit"
                      disabled={busy || sourcesFetching || !draft.trim() || !endpoint}
                    >
                      <FontAwesomeIcon icon={faMagnifyingGlass} />
                      {t("filmCreation.search")}
                    </button>
                  </div>
                </form>
                <p className="film-confirmation__hint">
                  {t("discoveryWorkspace.previewOnly")}
                </p>
                {busy || sourcesFetching ? (
                  <LoadingIndicator variant="section" label={t("common.loading")} />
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
                {!sourcesFetching && !sourcesError && !sources.length ? (
                  <p className="film-confirmation__hint">
                    {t("filmCreation.noSources")}
                  </p>
                ) : null}
                {!busy && !error && attempted && !items.length ? (
                  <p className="film-confirmation__hint">
                    {t("filmCreation.noResults")}
                  </p>
                ) : null}
                {!busy
                  ? items.map((item) => (
                      <button
                        type="button"
                        className="ghost-button preview-film-choice"
                        key={`${item.endpoint}/${item.sceneId}`}
                        onClick={() => void choose(item)}
                      >
                        <span className="preview-film-choice__art">
                          <SceneArtwork src={item.imageUrl} alt="" />
                        </span>
                        <span className="preview-film-choice__copy">
                          <strong>
                            {item.code} · {item.title}
                          </strong>
                          <small>
                            {[
                              item.date,
                              item.studio,
                              item.performers.join(" / ")
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </span>
                        <FontAwesomeIcon icon={faChevronRight} />
                      </button>
                    ))
                  : null}
              </div>
            </Drawer>,
            document.body
          )
        : null}
    </div>
  );
}
