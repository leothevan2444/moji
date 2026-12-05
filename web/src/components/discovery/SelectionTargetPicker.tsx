import { createPortal } from "react-dom";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { SceneArtwork } from "../common/SceneArtwork";
import { Drawer } from "../layout/Drawer";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useEffect, useRef, useState } from "react";
import { useClient } from "urql";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFilm,
  faMagnifyingGlass,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import {
  TaskFilmSourcesDocument,
  TaskFilmCandidatesDocument,
  ConfirmedTaskFilmDocument,
  TaskFilmFieldsFragmentDoc,
  type TaskFilmFieldsFragment,
} from "../../graphql/generated/graphql";
import { useFragment } from "../../graphql/generated";
import { describeQueryError } from "../../services/queryError";

export function SelectionTargetPicker({
  keywords,
  value,
  onChange,
}: {
  keywords: string;
  value: TaskFilmFieldsFragment | null;
  onChange: (value: TaskFilmFieldsFragment | null) => void;
}) {
  const { t } = useTranslation();
  const client = useClient();
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState(keywords),
    [selectedEndpoint, setEndpoint] = useState("");
  const [sources, retrySources] = useFreshQuery({
    query: TaskFilmSourcesDocument,
    pause: !open,
  });
  const options = sources.data?.taskFilmSources ?? [];
  const endpoint =
    options.find((source) => source.endpoint === selectedEndpoint)?.endpoint ??
    options[0]?.endpoint ??
    "";
  const [items, setItems] = useState<TaskFilmFieldsFragment[]>([]),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [attempted, setAttempted] = useState(false);
  const ticket = useRef(0);
  useEffect(
    () => () => {
      ticket.current++;
    },
    [],
  );
  const reset = () => {
    setItems([]);
    setError(null);
    setAttempted(false);
  };
  const close = () => {
    ticket.current++;
    setOpen(false);
    setBusy(false);
  };
  const start = () => {
    setDraft(value?.code || keywords);
    setEndpoint(value?.endpoint ?? "");
    reset();
    setOpen(true);
  };
  const search = async () => {
    if (busy || !draft.trim() || !endpoint || sources.fetching) return;
    const current = ++ticket.current;
    setBusy(true);
    setError(null);
    setItems([]);
    setAttempted(true);
    try {
      const response = await client
        .query(
          TaskFilmCandidatesDocument,
          { input: { keywords: draft.trim(), endpoint } },
          { requestPolicy: "network-only" },
        )
        .toPromise();
      if (response.error) throw response.error;
      if (current === ticket.current)
        setItems(
          (response.data?.taskFilmCandidates ?? []).map((item) =>
            useFragment(TaskFilmFieldsFragmentDoc, item),
          ),
        );
    } catch (failure) {
      if (current === ticket.current) setError(describeQueryError(failure));
    } finally {
      if (current === ticket.current) setBusy(false);
    }
  };
  const choose = async (item: TaskFilmFieldsFragment) => {
    if (busy) return;
    const current = ++ticket.current;
    setBusy(true);
    setError(null);
    try {
      const response = await client
        .query(
          ConfirmedTaskFilmDocument,
          { endpoint: item.endpoint, sceneId: item.sceneId },
          { requestPolicy: "network-only" },
        )
        .toPromise();
      if (response.error) throw response.error;
      if (current === ticket.current && response.data) {
        onChange(
          useFragment(TaskFilmFieldsFragmentDoc, response.data.taskFilm),
        );
        close();
      }
    } catch (failure) {
      if (current === ticket.current) setError(describeQueryError(failure));
    } finally {
      if (current === ticket.current) setBusy(false);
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
                    <label>
                      {t("filmCreation.source")}
                      <select
                        value={endpoint}
                        disabled={busy || sources.fetching || !options.length}
                        onChange={(event) => {
                          setEndpoint(event.target.value);
                          reset();
                        }}
                      >
                        {options.map((source) => (
                          <option key={source.endpoint} value={source.endpoint}>
                            {source.name || new URL(source.endpoint).host}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="submit"
                      disabled={
                        busy || sources.fetching || !draft.trim() || !endpoint
                      }
                    >
                      <FontAwesomeIcon icon={faMagnifyingGlass} />
                      {t("filmCreation.search")}
                    </button>
                  </div>
                </form>
                <p className="film-confirmation__hint">
                  {t("discoveryWorkspace.previewOnly")}
                </p>
                {busy || sources.fetching ? (
                  <LoadingIndicator
                    variant="section"
                    label={t("common.loading")}
                  />
                ) : null}
                {error ? (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                ) : null}
                {sources.error ? (
                  <p className="inline-error" role="alert">
                    {describeQueryError(sources.error)}{" "}
                    <button
                      type="button"
                      onClick={() =>
                        retrySources({ requestPolicy: "network-only" })
                      }
                    >
                      {t("common.retry")}
                    </button>
                  </p>
                ) : null}
                {!sources.fetching && !sources.error && !options.length ? (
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
                              item.performers.join(" / "),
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
            document.body,
          )
        : null}
    </div>
  );
}
