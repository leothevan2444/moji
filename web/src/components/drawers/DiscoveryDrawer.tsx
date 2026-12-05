import { DiscoveredSceneAction } from "../discovery/DiscoveredSceneAction";
import { SceneArtwork } from "../common/SceneArtwork";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { formatDurationSeconds } from "../../utils";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faUsers,
  faVideo,
  faClock,
} from "@fortawesome/free-solid-svg-icons";
import type { DiscoverScenesDocumentQuery } from "../../graphql/generated/graphql";
import { useTranslation } from "react-i18next";
import "../../styles/discovery-results.scss";
type DiscoverResult =
  DiscoverScenesDocumentQuery["discoverScenes"]["items"][number];
interface DiscoveryDrawerProps {
  query: string;
  searching: boolean;
  error: Error | null;
  discoverItems: DiscoverResult[];
  hasAnyResults: boolean;
  usedStashBoxName?: string | null;
  onChooseFilm: (result: DiscoverResult) => void;
  onTryIndexers: () => void;
}
export function DiscoveryDrawer({
  query,
  searching,
  error,
  discoverItems,
  hasAnyResults,
  usedStashBoxName,
  onChooseFilm,
  onTryIndexers,
}: DiscoveryDrawerProps) {
  const { t } = useTranslation();
  return (
    <>
      {error ? <p className="inline-error">{error.message}</p> : null}
      {searching ? (
        <LoadingIndicator label={t("common.loading")} />
      ) : !hasAnyResults ? (
        <div className="empty-card empty-card--wide">
          <h3>
            {t(
              query.trim()
                ? "discoverUi.result.noStash"
                : "discoverUi.result.enter",
            )}
          </h3>
          <p>
            {t(
              query.trim()
                ? "torrentSearch.tryDetail"
                : "discoverUi.result.enterDetail",
            )}
          </p>
          {query.trim() ? (
            <button
              type="button"
              className="ghost-button"
              onClick={onTryIndexers}
            >
              {t("torrentSearch.search")}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="discovery-films">
          {discoverItems.map((result) => (
            <article
              key={result.key}
              className="candidate-card performer-scene-card discovery-film"
            >
              <div className="discovery-film__art">
                <SceneArtwork src={result.imageUrl} alt={result.title} />
                <span
                  className="performer-scene-card__source-badge"
                  title={result.stashBoxEndpoint}
                >
                  {result.stashBoxName || usedStashBoxName || "StashBox"}
                </span>
              </div>
              <div className="discovery-film__copy">
                <div className="discovery-film__identity">
                  <h3 title={result.code || result.title}>
                    {result.code || t("performerUi.noTitle")}
                  </h3>
                  <time dateTime={result.date ?? undefined}>
                    {result.date || t("performerUi.noDate")}
                  </time>
                </div>
                <p className="discovery-film__title" title={result.title}>
                  {result.title || t("performerUi.noTitle")}
                </p>
                <p
                  className="discovery-film__studio"
                  title={result.studioName ?? undefined}
                >
                  <FontAwesomeIcon icon={faVideo} />
                  <span>
                    {result.studioName || t("performerUi.unknownStudio")}
                  </span>
                  {result.durationSeconds ? (
                    <span className="discovery-film__duration">
                      <FontAwesomeIcon icon={faClock} />
                      {formatDurationSeconds(result.durationSeconds)}
                    </span>
                  ) : null}
                </p>
                <p
                  className="discovery-film__cast"
                  title={result.performerNames.join(" / ")}
                >
                  <FontAwesomeIcon icon={faUsers} />
                  <span>{result.performerNames.join(" / ") || "—"}</span>
                </p>
                <div className="discovery-film__footer">
                  <DiscoveredSceneAction
                    compact={false}
                    scene={result}
                    onDownload={() => onChooseFilm(result)}
                  />
                  {result.url ? (
                    <a
                      className="icon-button"
                      href={result.url}
                      target="_blank"
                      rel="noreferrer"
                      title={t("discoverUi.result.original")}
                      aria-label={t("discoverUi.result.original")}
                    >
                      <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                    </a>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
