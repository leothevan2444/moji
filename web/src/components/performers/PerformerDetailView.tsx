import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowUpRightFromSquare,
  faBell,
  faBinoculars,
  faClipboardQuestion,
  faHeart,
  faPlus,
  faRotate,
  faTags,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ToolbarSearch } from "../common/workspace-toolbar/ToolbarSearch";
import { ActivityLevelIcons } from "./ActivityLevelIcons";
import {
  activityDisplayStatus,
  activityRankForDisplay,
} from "./performerActivityStatus";
import type {
  PerformerSummary,
  StashPerformerDetail,
  StashPerformerEntry,
  StashPerformerSceneEntry,
  SubscribedPerformerEntry,
} from "./types";
import {
  LibraryFilter,
  type PerformerActivityQuery,
  SceneCastFilter,
  SceneSourceFilter,
  TaskStage,
  TaskStageStatus,
} from "../../graphql/generated/graphql";
import { performerCheckRun, type SubscriptionCheckActivityView } from "../../hooks/useSubscriptionChecks";
import {
  formatDateTime,
  formatRelative,
  formatRelativeDate,
  performerImageURL,
  performerInitials,
  progressPercent,
  safeHttpUrl,
  stashPerformerURL,
  taskPrimaryState,
} from "../../utils";
import { isCodeVr } from "../../utils/upcomingGrouping";
import { LoadingBar, LoadingState } from "../common/LoadingState";
import { WorkspacePagination } from "../common/WorkspacePagination";

function sceneSourceLabel(scene: StashPerformerSceneEntry, dualLabel: string): string {
  if (scene.hasStashSource && scene.hasStashBoxSource) return dualLabel;
  if (scene.hasStashBoxSource) return "StashBox";
  return "Stash";
}

export interface PerformerDetailViewProps {
  readonly performerDetail: StashPerformerDetail | null;
  readonly fallbackPerformer?: StashPerformerEntry | null;
  readonly performerSummary: PerformerSummary | null;
  readonly performerSubscription: SubscribedPerformerEntry | null;
  readonly performerActivity: PerformerActivityQuery["performerActivity"] | null;
  readonly performerActivityError: boolean;
  readonly checkActivity: SubscriptionCheckActivityView | null;
  readonly checksLoading: boolean;
  readonly checksError: string | null;
  readonly checkStarting: boolean;
  readonly stashBaseURL: string | null;
  readonly reviewCount: number;
  readonly pendingSubscription: boolean;
  readonly reloading: boolean;
  readonly scenes: readonly StashPerformerSceneEntry[];
  readonly scenePage: { page: number; totalCount: number; totalPages?: number | null } | null;
  readonly scenePageSize: number;
  readonly scenesLoading: boolean;
  readonly detailLoading: boolean;
  readonly detailError: string | null;
  readonly scenesError: string | null;
  readonly sceneSearch: string;
  readonly sourceFilter: SceneSourceFilter;
  readonly castFilter: SceneCastFilter;
  readonly libraryFilter: LibraryFilter;
  readonly selectedSceneKeys: readonly string[];
  readonly pendingSceneKeys: readonly string[];
  readonly queueingScenes: boolean;
  readonly onBack: () => void;
  readonly onReload: () => void;
  readonly onToggleSubscribe: () => void;
  readonly onCheckOne: () => void;
  readonly onSceneSearchChange: (value: string) => void;
  readonly onSourceChange: (value: SceneSourceFilter) => void;
  readonly onCastChange: (value: SceneCastFilter) => void;
  readonly onLibraryChange: (value: LibraryFilter) => void;
  readonly onScenePageChange: (page: number) => void;
  readonly onScenePageSizeChange: (pageSize: number) => void;
  readonly onToggleScene: (key: string) => void;
  readonly onSelectCurrentPage: (keys: string[]) => void;
  readonly onClearSelection: () => void;
  readonly onQueueSelected: () => void;
  readonly onQueueOne: (scene: StashPerformerSceneEntry) => void;
  readonly onOpenTask: (taskId: string) => void;
}

export function PerformerDetailView(props: Readonly<PerformerDetailViewProps>) {
  const { t } = useTranslation();
  const {
    performerDetail,
    fallbackPerformer = null,
    performerSummary,
    performerSubscription,
    performerActivity,
    performerActivityError,
    checkActivity,
    checksLoading,
    checksError,
    checkStarting,
    stashBaseURL,
    reviewCount,
    pendingSubscription,
    reloading,
    scenes,
    scenePage,
    scenePageSize,
    scenesLoading,
    detailLoading,
    detailError,
    scenesError,
    sceneSearch,
    sourceFilter,
    castFilter,
    libraryFilter,
    selectedSceneKeys,
    pendingSceneKeys,
    queueingScenes,
  } = props;

  const performer = performerDetail?.performer ?? fallbackPerformer;
  const checkRun = performer ? performerCheckRun(checkActivity, performer.id) : undefined;
  const displayedRank = activityRankForDisplay(performerActivity ?? undefined);
  const ratingStatus = activityDisplayStatus(
    performerActivity ?? undefined,
    performerActivityError,
    checkRun?.status,
  );
  const avatarUrl = performer ? performerImageURL(performer.imagePath, stashBaseURL) : null;
  const stashUrl = performer ? stashPerformerURL(performer.id, stashBaseURL) : null;
  const latestRelease = performerSummary?.latestRelease ?? null;
  const rankDescription = displayedRank
    ? t("performerActivity.rankLabel", { rank: displayedRank })
    : t(`performerActivity.details.${ratingStatus}`);
  const profileParts = performerDetail
    ? [
        performerDetail.birthdate,
        performerDetail.country,
        performerDetail.heightCm ? `${performerDetail.heightCm} cm` : null,
      ].filter(Boolean)
    : [];
  const lastCheckedRel = performerSubscription?.lastCheckedAt
    ? formatRelative(performerSubscription.lastCheckedAt)
    : null;
  const checkTooltip = t("v2.performers.checkNowTip", {
    last: lastCheckedRel ?? t("performerUi.neverChecked"),
  });

  const selectableCurrentPageKeys = scenes
    .filter(
      (scene) =>
        !scene.inLibrary &&
        !scene.mojiTask &&
        !scene.upcomingState &&
        !(scene.reviewStatus && scene.reviewStatus !== "RESOLVED") &&
        !pendingSceneKeys.includes(scene.key),
    )
    .map((scene) => scene.key);

  const checkDisabled =
    !performer ||
    pendingSubscription ||
    Boolean(checkRun || checkActivity?.allRunId || checkStarting || checksLoading || checksError);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <button type="button" className="v2-btn v2-btn--sm" onClick={props.onBack}>
          <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
          <span>{t("performerUi.back")}</span>
        </button>
        <button
          type="button"
          className="v2-btn v2-btn--sm"
          disabled={reloading}
          onClick={props.onReload}
        >
          <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
          <span>{t("common.refresh")}</span>
        </button>
      </div>

      {detailError ? (
        <div
          className="v2-panel"
          role="alert"
          style={{
            padding: "12px 16px",
            background: "var(--v2-danger-wash)",
            borderColor: "var(--v2-danger-border)",
            color: "var(--v2-danger)",
          }}
        >
          {detailError}
        </div>
      ) : null}

      {detailLoading && !performer ? (
        <div className="v2-panel">
          <LoadingState />
        </div>
      ) : performer ? (
        <section
          className="v2-panel v2-performer-hero"
          aria-busy={detailLoading}
          style={{
            padding: 18,
            display: "flex",
            gap: 18,
            alignItems: "flex-start",
            flexWrap: "wrap",
          }}
        >
          <LoadingBar active={detailLoading && Boolean(performer)} />
          <div className="v2-performer-hero__avatar">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={performer.name}
                data-nsfw="true"
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            ) : (
              <span className="v2-mono" style={{ fontSize: 18, color: "var(--v2-ash)" }}>
                {performerInitials(performer.name)}
              </span>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 260, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h2
                    className={`v2-performer-name v2-performer-name--hero${performer.favorite ? " is-favorite" : ""}`}
                    title={
                      performer.favorite
                        ? `${performer.name} · ${t("performerUi.favorite")}`
                        : performer.name
                    }
                  >
                    <span className="v2-performer-name__text">{performer.name}</span>
                    {performer.favorite ? (
                      <FontAwesomeIcon
                        icon={faHeart}
                        className="v2-performer-name__heart"
                        aria-label={t("performerUi.favorite")}
                      />
                    ) : null}
                  </h2>
                  <button
                    type="button"
                    className={`v2-performer-bell-inline${performer.subscribed ? " is-subscribed" : ""}`}
                    disabled={pendingSubscription}
                    aria-pressed={performer.subscribed}
                    aria-label={t(
                      performer.subscribed
                        ? "performerUi.removeSubscription"
                        : "performerUi.addSubscription",
                    )}
                    title={t(
                      performer.subscribed
                        ? "performerUi.removeSubscription"
                        : "performerUi.addSubscription",
                    )}
                    onClick={props.onToggleSubscribe}
                  >
                    <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                  </button>
                  <div className="v2-activity-flames">
                    <ActivityLevelIcons
                      rank={displayedRank}
                      label={rankDescription}
                      title={rankDescription}
                      crossedOut={displayedRank === 0}
                    />
                  </div>
                </div>

                {performer.aliasList.length ? (
                  <div style={{ fontSize: 12, color: "var(--v2-secondary)", marginTop: 4 }}>
                    {performer.aliasList.join(" / ")}
                  </div>
                ) : null}

                {performerDetail?.disambiguation || profileParts.length || latestRelease ? (
                  <div className="v2-performer-hero__facts">
                    {performerDetail?.disambiguation ? (
                      <span>{performerDetail.disambiguation}</span>
                    ) : null}
                    {profileParts.length ? (
                      <span className="v2-mono">{profileParts.join(" · ")}</span>
                    ) : null}
                    {latestRelease ? (
                      <span title={[latestRelease.title, t("performerActivity.latestSourceHelp")].join(" · ")}>
                        {t("performerUi.latest")}:{" "}
                        <strong className="v2-mono">
                          {latestRelease.code || latestRelease.title}
                        </strong>{" "}
                        · {formatRelativeDate(latestRelease.date)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={checkDisabled}
                  aria-busy={Boolean(checkRun || checkStarting)}
                  title={checkTooltip}
                  onClick={props.onCheckOne}
                >
                  <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                  <span>
                    {checkRun
                      ? t(`subscriptionChecks.itemStates.${checkRun.status}`)
                      : t("v2.performers.checkUpdates")}
                  </span>
                </button>
                {reviewCount > 0 ? (
                  <Link
                    className="v2-btn v2-btn--sm"
                    to={`/reviews?performer=${encodeURIComponent(performer.id)}`}
                    title={t("releaseReview.actorEntry", { count: reviewCount })}
                  >
                    <FontAwesomeIcon icon={faClipboardQuestion} aria-hidden="true" />
                    <span>{t("releaseReview.actorEntry", { count: reviewCount })}</span>
                  </Link>
                ) : null}
                {stashUrl ? (
                  <a
                    className="v2-btn v2-btn--sm"
                    href={stashUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("v2.performers.openInStash", { count: performer.sceneCount })}
                  >
                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                    <span className="v2-mono">
                      Stash · {performer.sceneCount} {t("v2.performers.scenesUnit")}
                    </span>
                  </a>
                ) : null}
              </div>
            </div>

            <dl
              className="v2-kv-grid"
              style={{
                gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
                paddingTop: 10,
                borderTop: "1px solid var(--v2-rule)",
              }}
            >
              <div className="v2-kv-item">
                <dt>{t("performerUi.preferredBox")}</dt>
                <dd>{performerSummary?.matchedStashBox?.name ?? "—"}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerActivity.value")}</dt>
                <dd className="v2-mono" title={rankDescription}>
                  {performerActivity?.value != null
                    ? `${performerActivity.lowerBound ? "≥ " : ""}${performerActivity.value.toFixed(2)}`
                    : t(`performerActivity.states.${ratingStatus}`)}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerActivity.nextCheck")}</dt>
                <dd className="v2-mono">
                  {performer.subscribed && performerActivity?.nextCheckAt
                    ? formatDateTime(performerActivity.nextCheckAt, "compact")
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerUi.inLibrary")}</dt>
                <dd className="v2-mono">
                  {performerSummary?.totalSceneCount != null
                    ? `${performer.sceneCount} / ${performerSummary.totalSceneCount}`
                    : performer.sceneCount}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerUi.checkStatus")}</dt>
                <dd
                  style={{
                    color: performerSubscription?.lastError ? "var(--v2-danger)" : undefined,
                  }}
                  title={performerSubscription?.lastError ?? undefined}
                >
                  {checkRun
                    ? t(`subscriptionChecks.itemStates.${checkRun.status}`)
                    : t(
                        performerSubscription?.lastError
                          ? "performerUi.failed"
                          : performer.subscribed
                            ? performerSubscription?.lastCheckedAt
                              ? "performerUi.normal"
                              : "performerUi.neverChecked"
                            : "performerUi.unsubscribed",
                      )}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      ) : null}

      <section className="v2-panel" aria-busy={scenesLoading}>
        <LoadingBar active={scenesLoading && scenes.length > 0} />
        <div className="v2-toolbar-row">
          <ToolbarSearch
            label={t("performerUi.sceneSearch")}
            value={sceneSearch}
            onChange={(value) => props.onSceneSearchChange(value)}
          />
          <select
            className="v2-select"
            aria-label={t("performerWorkspace.sourceFilter")}
            value={sourceFilter}
            onChange={(event) => props.onSourceChange(event.target.value as SceneSourceFilter)}
          >
            <option value={SceneSourceFilter.All}>{t("performerUi.allSources")}</option>
            <option value={SceneSourceFilter.Stash}>Stash</option>
            <option value={SceneSourceFilter.Stashbox}>StashBox</option>
          </select>
          <select
            className="v2-select"
            aria-label={t("performerWorkspace.castFilter")}
            value={castFilter}
            onChange={(event) => props.onCastChange(event.target.value as SceneCastFilter)}
          >
            <option value={SceneCastFilter.All}>{t("performerWorkspace.castAll")}</option>
            <option value={SceneCastFilter.Solo}>{t("performerWorkspace.castSolo")}</option>
            <option value={SceneCastFilter.Group}>{t("performerWorkspace.castGroup")}</option>
          </select>
          <select
            className="v2-select"
            aria-label={t("performerWorkspace.libraryFilter")}
            value={libraryFilter}
            onChange={(event) => props.onLibraryChange(event.target.value as LibraryFilter)}
          >
            <option value={LibraryFilter.All}>{t("performerUi.allStates")}</option>
            <option value={LibraryFilter.InLibrary}>{t("performerUi.inLibrary")}</option>
            <option value={LibraryFilter.NotInLibrary}>{t("performerUi.notInLibrary")}</option>
          </select>
          <button
            type="button"
            className="v2-btn"
            disabled={queueingScenes || selectableCurrentPageKeys.length === 0}
            onClick={() => props.onSelectCurrentPage(selectableCurrentPageKeys)}
          >
            {t("v2.common.selectPageCount", { count: selectableCurrentPageKeys.length })}
          </button>
        </div>

        {scenesError ? (
          <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
            {scenesError}
          </div>
        ) : null}

        {scenesLoading && scenes.length === 0 ? (
          <LoadingState />
        ) : scenes.length === 0 ? (
          <div style={{ padding: 28, color: "var(--v2-secondary)" }}>{t("upcoming.noMatch")}</div>
        ) : (
          <div style={{ padding: 16 }}>
            <div className="v2-media-grid">
              {scenes.map((scene) => {
                const hasReview = Boolean(scene.reviewStatus && scene.reviewStatus !== "RESOLVED");
                const pendingOne = pendingSceneKeys.includes(scene.key);
                const selectable =
                  !scene.inLibrary && !scene.mojiTask && !scene.upcomingState && !hasReview && !pendingOne;
                const isSelected = selectable && selectedSceneKeys.includes(scene.key);
                const vr = isCodeVr(scene.code);
                const upcomingLabel = t(
                  scene.upcomingState === "UNCONFIRMED"
                    ? "upcoming.unconfirmed"
                    : scene.upcomingState === "HANDOFF_PENDING"
                      ? "performerUi.releaseProcessing"
                      : "performerUi.upcoming",
                );
                const taskState = scene.mojiTask ? taskPrimaryState(scene.mojiTask) : null;
                const taskLabel =
                  scene.mojiTask && taskState
                    ? scene.mojiTask.stage === TaskStage.Downloading &&
                      scene.mojiTask.stageStatus !== TaskStageStatus.Blocked &&
                      scene.mojiTask.progress > 0
                      ? t("performerUi.downloadProgress", {
                          progress: progressPercent(scene.mojiTask.progress),
                        })
                      : taskState.label
                    : null;

                return (
                  <article
                    key={scene.key}
                    className={`v2-media-card${isSelected ? " is-selected" : ""}${
                      !selectable ? " is-disabled" : ""
                    }`}
                  >
                    <div
                      className="v2-media-card__cover"
                      style={{ cursor: selectable ? "pointer" : "default" }}
                      onClick={() => {
                        if (selectable) props.onToggleScene(scene.key);
                      }}
                    >
                      {scene.imageUrl ? (
                        <img
                          className="v2-media-card__img"
                          src={scene.imageUrl}
                          alt={scene.title || scene.code || ""}
                          loading="lazy"
                          data-nsfw="true"
                        />
                      ) : (
                        <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                      )}
                      <div className="v2-media-card__overlay-tl" onClick={(event) => event.stopPropagation()}>
                        <label className="v2-media-card__check">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!selectable || queueingScenes}
                            aria-label={t(
                              isSelected ? "performerUi.deselectName" : "performerUi.selectName",
                              { name: scene.code || scene.title || scene.sourceSceneId },
                            )}
                            onChange={() => props.onToggleScene(scene.key)}
                          />
                        </label>
                      </div>
                      <div className="v2-media-card__overlay-tr">
                        <span className="v2-media-card__pill">
                          {sceneSourceLabel(scene, t("performerUi.dualSource"))}
                        </span>
                      </div>
                      {vr ? (
                        <div className="v2-media-card__overlay-br">
                          <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                        </div>
                      ) : null}
                    </div>

                    <div className="v2-media-card__body">
                      <div className="v2-media-card__code-row">
                        <span className="v2-mono" style={{ fontWeight: 600 }}>
                          {scene.code || scene.sourceSceneId}
                        </span>
                        <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                          {scene.date || t("performerUi.noDate")}
                        </span>
                      </div>
                      <p className="v2-media-card__title" title={scene.title || ""}>
                        {scene.title || t("performerUi.noTitle")}
                      </p>
                      <div className="v2-scene-card__meta-row">
                        <span className="v2-scene-card__studio" title={scene.studioName || t("performerUi.unknownStudio")}>
                          {scene.studioName || t("performerUi.unknownStudio")}
                        </span>
                        <div className="v2-scene-card__counts">
                          <span
                            className="v2-scene-card__count v2-mono"
                            title={
                              scene.performers.length > 0
                                ? t("performerUi.cast", {
                                    names: scene.performers.map((item) => item.name).join("、"),
                                  })
                                : t("v2.performers.performerCountTip", { count: scene.performerCount })
                            }
                            aria-label={t("v2.performers.performerCountTip", { count: scene.performerCount })}
                          >
                            <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
                            <span>{scene.performerCount}</span>
                          </span>
                          <span
                            className="v2-scene-card__count v2-mono"
                            title={
                              scene.tags.length > 0
                                ? t("performerUi.tags", {
                                    names: scene.tags.map((item) => item.name).join("、"),
                                  })
                                : t("v2.performers.tagCountTip", { count: scene.tagCount })
                            }
                            aria-label={t("v2.performers.tagCountTip", { count: scene.tagCount })}
                          >
                            <FontAwesomeIcon icon={faTags} aria-hidden="true" />
                            <span>{scene.tagCount}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="v2-media-card__footer">
                      <div>
                        {scene.inLibrary ? (
                          (() => {
                            const safeLibraryUrl = safeHttpUrl(scene.stashSceneUrl);
                            return safeLibraryUrl ? (
                              <a
                                className="v2-scene-state v2-scene-state--interactive v2-scene-state--success"
                                href={safeLibraryUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t("v2.tasks.openInStash")}
                              >
                                <span className="v2-scene-state__dot" aria-hidden="true" />
                                <span>{t("performerUi.inLibrary")}</span>
                              </a>
                            ) : (
                              <span
                                className="v2-scene-state v2-scene-state--success"
                                title={t("performerUi.sceneInLibrary")}
                              >
                                <span className="v2-scene-state__dot" aria-hidden="true" />
                                <span>{t("performerUi.inLibrary")}</span>
                              </span>
                            );
                          })()
                        ) : scene.mojiTask && taskState && taskLabel ? (
                          <button
                            type="button"
                            className={`v2-scene-state v2-scene-state--interactive v2-scene-state--${
                              taskState.tone === "tone-danger"
                                ? "danger"
                                : taskState.tone === "tone-success"
                                  ? "success"
                                  : taskState.tone === "tone-warn"
                                    ? "warning"
                                    : "accent"
                            }`}
                            title={t("performerUi.taskTitle", {
                              stage: taskLabel,
                              status: scene.mojiTask.stageStatusLabel,
                            })}
                            onClick={() => props.onOpenTask(scene.mojiTask!.id)}
                          >
                            <span className="v2-scene-state__dot" aria-hidden="true" />
                            <span>{taskLabel}</span>
                          </button>
                        ) : scene.upcomingState ? (
                          <span
                            className={`v2-scene-state ${
                              scene.upcomingState === "UNCONFIRMED"
                                ? "v2-scene-state--warning"
                                : "v2-scene-state--info"
                            }`}
                          >
                            <span className="v2-scene-state__dot" aria-hidden="true" />
                            <span>{upcomingLabel}</span>
                          </span>
                        ) : hasReview ? (
                          <Link
                            className="v2-scene-state v2-scene-state--interactive v2-scene-state--warning"
                            to={`/reviews?film=${encodeURIComponent(scene.key)}`}
                            title={t(`releaseReview.states.${scene.reviewStatus}`)}
                          >
                            <span className="v2-scene-state__dot" aria-hidden="true" />
                            <span>{t(`releaseReview.states.${scene.reviewStatus}`)}</span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="v2-btn v2-btn--primary v2-btn--sm"
                            disabled={pendingOne || queueingScenes}
                            title={t("performerUi.createTask")}
                            onClick={() => props.onQueueOne(scene)}
                          >
                            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                            <span>{t(pendingOne ? "performerUi.creating" : "performerUi.createTask")}</span>
                          </button>
                        )}
                      </div>
                      {scene.url ? (
                        <a
                          className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                          href={scene.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t("performerUi.original")}
                          aria-label={t("performerUi.original")}
                        >
                          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <WorkspacePagination
        label={t("performerUi.detail")}
        page={scenePage?.page ?? 1}
        pageSize={scenePageSize}
        totalPages={scenePage?.totalPages ?? null}
        totalCount={scenePage?.totalCount ?? null}
        loading={scenesLoading}
        onPageChange={props.onScenePageChange}
        onPageSizeChange={props.onScenePageSizeChange}
      />

      {selectedSceneKeys.length > 0 ? (
        <div className="v2-batch-bar" role="region" aria-label={t("performerUi.selectScenes")}>
          <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600 }}>
            {t("v2.tasks.selectedCount", { count: selectedSceneKeys.length })}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="v2-btn v2-btn--primary v2-btn--sm"
              disabled={queueingScenes}
              onClick={props.onQueueSelected}
            >
              {t("performerUi.createTask")} ({selectedSceneKeys.length})
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--ghost v2-btn--sm"
              disabled={queueingScenes}
              onClick={props.onClearSelection}
            >
              {t("releaseReview.clear")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
