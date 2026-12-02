import { useLayoutEffect, useRef, useState } from "react";
import {
  useTrendingScenes,
  type TrendingScene,
} from "../../hooks/useTrendingScenes";
import { useSearchParams, Link } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faDownload,
  faChevronDown,
  faArrowRight,
  faVideo,
  faCircleCheck,
} from "@fortawesome/free-solid-svg-icons";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { TaskFilmSourcesDocument } from "../../graphql/generated/graphql";
import { formatDurationSeconds } from "../../utils/formatters";
import { LoadingContent } from "../common/LoadingContent";
import { SceneArtwork } from "../common/SceneArtwork";
import "../../styles/discovery-browse.scss";

const MIN_CARD_WIDTH = 132;
const MAX_CARD_WIDTH = 236;
const CARD_GAP = 12;
const MAX_COLUMNS = 6;

// Retain the current column count until cards reach a size boundary.
function columnsForWidth(width: number, previous: number | null) {
  const cardWidth = (columns: number) =>
    (width - CARD_GAP * (columns - 1)) / columns;
  let columns =
    previous ??
    Math.min(
      MAX_COLUMNS,
      Math.max(1, Math.ceil((width + CARD_GAP) / (MAX_CARD_WIDTH + CARD_GAP))),
    );
  while (columns > 1 && cardWidth(columns) < MIN_CARD_WIDTH) columns--;
  while (
    columns < MAX_COLUMNS &&
    cardWidth(columns) > MAX_CARD_WIDTH &&
    cardWidth(columns + 1) >= MIN_CARD_WIDTH
  )
    columns++;
  return columns;
}

type Scene = TrendingScene;
export function TrendingScenes({
  onDownload,
}: {
  onDownload: (scene: Scene) => void;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [sources, retrySources] = useFreshQuery({
    query: TaskFilmSourcesDocument,
  });
  const options = sources.data?.taskFilmSources ?? [];
  const endpoint =
    options.find((source) => source.endpoint === params.get("trendingSource"))
      ?.endpoint ?? options[0]?.endpoint;
  return (
    <section className="section-band trending" aria-labelledby="trending-title">
      <div className="band-head">
        <h2 id="trending-title">{t("trending.title")}</h2>
        {options.length > 0 ? (
          <div className="discovery-browse__controls">
            <select
              className="workspace-toolbar__filter"
              aria-label={t("trending.source")}
              value={endpoint}
              onChange={(event) =>
                setParams((previous) => {
                  const next = new URLSearchParams(previous);
                  next.set("trendingSource", event.target.value);
                  return next;
                })
              }
            >
              {options.map((source) => (
                <option key={source.endpoint} value={source.endpoint}>
                  {source.name || new URL(source.endpoint).host}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {sources.fetching ? (
        <LoadingContent loading>{null}</LoadingContent>
      ) : sources.error ? (
        <div className="empty-card" role="alert">
          <p>{t("trending.failed")}</p>
          <button
            type="button"
            onClick={() => retrySources({ requestPolicy: "network-only" })}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : endpoint ? (
        <TrendingScenesContent
          key={endpoint}
          endpoint={endpoint}
          onDownload={onDownload}
        />
      ) : (
        <div className="empty-card">
          <p>{t("trending.noSources")}</p>
        </div>
      )}
    </section>
  );
}

function TrendingScenesContent({
  endpoint,
  onDownload,
}: {
  endpoint: string;
  onDownload: (scene: Scene) => void;
}) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number | null>(null);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = (width: number) => {
      if (width > 0) setColumns((previous) => columnsForWidth(width, previous));
    };
    const style = getComputedStyle(container);
    measure(
      container.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight),
    );
    const observer = new ResizeObserver(([entry]) =>
      measure(entry.contentRect.width),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  const visibleColumns = columns ?? 2;
  const {
    data,
    items,
    loading,
    loadingMore,
    error,
    moreError,
    hasMore,
    retry,
    loadMore,
  } = useTrendingScenes(endpoint, visibleColumns);
  return (
    <div ref={containerRef} className="trending-body">
      {error ? (
        <div className="empty-card" role="alert">
          <p>{t("trending.failed")}</p>
          <button type="button" onClick={retry}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      <LoadingContent loading={loading}>
        <div
          className="trending-grid"
          data-columns={visibleColumns}
          style={{
            gridTemplateColumns: `repeat(${visibleColumns}, minmax(0, 1fr))`,
            gap: CARD_GAP,
          }}
        >
          {items.map((scene) => (
            <article className="trending-card" key={scene.key}>
              <div className="trending-card__art">
                <SceneArtwork src={scene.imageUrl} alt="" />
              </div>
              <div className="trending-card__corner">
                {scene.inLibrary ? (
                  <span
                    className="trending-card__state"
                    role="img"
                    aria-label={t("performerUi.inLibrary")}
                    title={t("performerUi.sceneInLibrary")}
                  >
                    <FontAwesomeIcon icon={faCircleCheck} aria-hidden="true" />
                  </span>
                ) : scene.taskId ? (
                  <Link
                    className="trending-card__action"
                    to={`/tasks/${encodeURIComponent(scene.taskId)}`}
                    aria-label={t("trending.viewTask")}
                    title={t("trending.viewTask")}
                  >
                    <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="trending-card__action"
                    disabled={!scene.code}
                    aria-label={t("trending.download")}
                    title={t("trending.download")}
                    onClick={() => onDownload(scene)}
                  >
                    <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="trending-card__copy">
                <p className="trending-card__title" title={scene.title}>
                  {scene.title || t("performerUi.noTitle")}
                </p>
                <p
                  className="trending-card__cast"
                  title={scene.performerNames.join(" / ")}
                >
                  {scene.performerNames.join(" / ")}
                </p>
                <div className="trending-card__identity">
                  <strong title={scene.code ?? undefined}>
                    {scene.code || t("performerUi.noTitle")}
                  </strong>
                  {scene.studioName ? (
                    <span
                      className="trending-card__studio"
                      title={scene.studioName}
                    >
                      <FontAwesomeIcon icon={faVideo} aria-hidden="true" />
                      <span>{scene.studioName}</span>
                    </span>
                  ) : null}
                </div>
                <div className="trending-card__details">
                  <time>{scene.date || t("performerUi.noDate")}</time>
                  <span>{formatDurationSeconds(scene.durationSeconds)}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
        {data && !data.items.length ? (
          <div className="empty-card">
            <p>{t("trending.empty")}</p>
          </div>
        ) : null}
      </LoadingContent>
      {!loading && hasMore ? (
        <div className="trending-more">
          {moreError ? (
            <p role="alert">{t("trending.loadMoreFailed")}</p>
          ) : null}
          <button
            type="button"
            className={`ghost-button trending-more__button${loadingMore ? " data-loading" : ""}`}
            aria-label={t(moreError ? "common.retry" : "trending.loadMore")}
            title={t(moreError ? "common.retry" : "trending.loadMore")}
            aria-busy={loadingMore}
            disabled={loadingMore}
            onClick={loadMore}
          >
            <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
