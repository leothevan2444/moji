import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowUpRightFromSquare,
  faBinoculars,
  faBookmark,
  faClipboardQuestion,
  faHeart,
  faPlus,
  faRotate,
} from "@fortawesome/free-solid-svg-icons";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  activityDisplayStatus,
  activityRankForDisplay,
} from "../../components/performers/performerActivityStatus";
import type {
  PerformerSummary,
  StashPerformerDetail,
  StashPerformerSceneEntry,
  SubscribedPerformerEntry,
} from "../../components/performers/types";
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
  performerImageURL,
  performerInitials,
  progressPercent,
  stashPerformerURL,
  taskPrimaryState,
} from "../../utils";
import { isCodeVr } from "../utils/upcomingGrouping";
import { V2Pagination } from "./V2Pagination";
import { mapTaskToneToV2, V2StatusBadge } from "./V2StatusBadge";

function sceneSourceLabel(scene: StashPerformerSceneEntry, dualLabel: string): string {
  if (scene.hasStashSource && scene.hasStashBoxSource) return dualLabel;
  if (scene.hasStashBoxSource) return "StashBox";
  return "Stash";
}

export interface V2PerformerDetailViewProps {
  readonly performerDetail: StashPerformerDetail | null;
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

export function V2PerformerDetailView(props: Readonly<V2PerformerDetailViewProps>) {
  const { t } = useTranslation();
  const {
    performerDetail,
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

  const performer = performerDetail?.performer;
  const checkRun = performer ? performerCheckRun(checkActivity, performer.id) : undefined;
  const displayedRank = activityRankForDisplay(performerActivity ?? undefined);
  const ratingStatus = activityDisplayStatus(
    performerActivity ?? undefined,
    performerActivityError,
    checkRun?.status,
  );
  const avatarUrl = performer ? performerImageURL(performer.imagePath, stashBaseURL) : null;
  const stashUrl = performer ? stashPerformerURL(performer.id, stashBaseURL) : null;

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
        <div className="v2-panel" style={{ padding: 24, color: "var(--v2-secondary)" }}>
          {t("common.loading")}
        </div>
      ) : performer ? (
        <section
          className="v2-panel"
          style={{
            padding: 18,
            display: "flex",
            gap: 18,
            alignItems: "flex-start",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              width: 104,
              aspectRatio: "3 / 4",
              borderRadius: 6,
              overflow: "hidden",
              border: "1px solid var(--v2-rule)",
              background: "var(--v2-recessed)",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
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

          <div style={{ flex: 1, minWidth: 240, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{performer.name}</h2>
                  {performer.favorite ? (
                    <FontAwesomeIcon icon={faHeart} style={{ color: "var(--v2-danger)" }} aria-label={t("performerUi.favorite")} />
                  ) : null}
                  {performer.subscribed ? (
                    <V2StatusBadge label={t("performerUi.subscribed")} tone="accent" />
                  ) : null}
                </div>
                {performer.aliasList.length ? (
                  <div style={{ fontSize: 12, color: "var(--v2-secondary)", marginTop: 2 }}>
                    {performer.aliasList.join(" / ")}
                  </div>
                ) : null}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`v2-btn v2-btn--sm${performer.subscribed ? "" : " v2-btn--primary"}`}
                  disabled={pendingSubscription}
                  onClick={props.onToggleSubscribe}
                >
                  <FontAwesomeIcon icon={faBookmark} aria-hidden="true" />
                  <span>
                    {t(performer.subscribed ? "performerUi.removeSubscription" : "performerUi.addSubscription")}
                  </span>
                </button>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={checkDisabled}
                  aria-busy={Boolean(checkRun || checkStarting)}
                  onClick={props.onCheckOne}
                >
                  <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                  <span>
                    {checkRun
                      ? t(`subscriptionChecks.itemStates.${checkRun.status}`)
                      : t("performerUi.checkUpdatesHelp")}
                  </span>
                </button>
                {reviewCount > 0 ? (
                  <Link
                    className="v2-btn v2-btn--sm"
                    to={`/reviews?performer=${encodeURIComponent(performer.id)}`}
                  >
                    <FontAwesomeIcon icon={faClipboardQuestion} aria-hidden="true" />
                    <span>{t("releaseReview.actorEntry", { count: reviewCount })}</span>
                  </Link>
                ) : null}
                {stashUrl ? (
                  <a
                    className="v2-btn v2-btn--ghost v2-btn--sm"
                    href={stashUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                    <span>Stash</span>
                  </a>
                ) : null}
              </div>
            </div>

            <dl
              className="v2-kv-grid"
              style={{
                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                paddingTop: 8,
                borderTop: "1px solid var(--v2-rule)",
              }}
            >
              <div className="v2-kv-item">
                <dt>{t("performerUi.preferredBox")}</dt>
                <dd>{performerSummary?.matchedStashBox?.name ?? "—"}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerActivity.rank")}</dt>
                <dd className="v2-mono">
                  {displayedRank ? `${displayedRank} / 5` : t(`performerActivity.states.${ratingStatus}`)}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerActivity.nextCheck")}</dt>
                <dd className="v2-mono">
                  {performerActivity?.nextCheckAt
                    ? formatDateTime(performerActivity.nextCheckAt, "compact")
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("performerUi.inLibrary")}</dt>
                <dd className="v2-mono">{performer.sceneCount}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.performers.lastChecked")}</dt>
                <dd className="v2-mono">
                  {performerSubscription?.lastCheckedAt
                    ? formatRelative(performerSubscription.lastCheckedAt)
                    : t("performerUi.neverChecked")}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      ) : null}

      <section className="v2-panel">
        <div
          style={{
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            background: "var(--v2-canvas)",
            borderBottom: "1px solid var(--v2-rule)",
          }}
        >
          <input
            type="search"
            className="v2-input"
            style={{ minWidth: 200, flex: "1 1 200px" }}
            placeholder={t("performerUi.sceneSearch")}
            aria-label={t("performerUi.sceneSearch")}
            value={sceneSearch}
            onChange={(event) => props.onSceneSearchChange(event.target.value)}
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
            className="v2-btn v2-btn--sm"
            disabled={queueingScenes || selectableCurrentPageKeys.length === 0}
            onClick={() => props.onSelectCurrentPage(selectableCurrentPageKeys)}
          >
            {t("releaseReview.selectPage")} ({selectableCurrentPageKeys.length})
          </button>
        </div>

        {scenesError ? (
          <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
            {scenesError}
          </div>
        ) : null}

        {scenesLoading && scenes.length === 0 ? (
          <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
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
                      <div className="v2-media-card__meta">
                        {scene.studioName || t("performerUi.unknownStudio")} · {scene.performerCount}{" "}
                        {t("upcoming.performer")}
                      </div>
                    </div>

                    <div className="v2-media-card__footer">
                      <div>
                        {scene.inLibrary ? (
                          <V2StatusBadge label={t("performerUi.inLibrary")} tone="success" />
                        ) : scene.mojiTask && taskState && taskLabel ? (
                          <button
                            type="button"
                            className="v2-btn v2-btn--sm"
                            onClick={() => props.onOpenTask(scene.mojiTask!.id)}
                          >
                            <V2StatusBadge label={taskLabel} tone={mapTaskToneToV2(taskState.tone)} />
                          </button>
                        ) : scene.upcomingState ? (
                          <V2StatusBadge
                            label={upcomingLabel}
                            tone={scene.upcomingState === "UNCONFIRMED" ? "warning" : "info"}
                          />
                        ) : hasReview ? (
                          <Link
                            className="v2-btn v2-btn--sm"
                            to={`/reviews?film=${encodeURIComponent(scene.key)}`}
                          >
                            {t(`releaseReview.states.${scene.reviewStatus}`)}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="v2-btn v2-btn--primary v2-btn--sm"
                            disabled={pendingOne || queueingScenes}
                            onClick={() => props.onQueueOne(scene)}
                          >
                            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                            <span>{t(pendingOne ? "performerUi.creating" : "performerUi.createTask")}</span>
                          </button>
                        )}
                      </div>
                      {scene.url ? (
                        <a
                          className="v2-btn v2-btn--ghost v2-btn--sm"
                          href={scene.url}
                          target="_blank"
                          rel="noreferrer"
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

      <V2Pagination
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
