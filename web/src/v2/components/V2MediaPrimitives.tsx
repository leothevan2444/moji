import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDownWideShort,
  faArrowUpShortWide,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ActorDisplayItem } from "../utils/actorDisplay";
import { isCodeVr } from "../utils/upcomingGrouping";
import { V2ActorList } from "./V2ActorList";
import { V2SceneThumb } from "./V2SceneThumb";

export interface V2SortDirectionButtonProps {
  readonly direction: "asc" | "desc";
  readonly onToggle: () => void;
  readonly disabled?: boolean;
}

/** Icon-only sort direction toggle matching toolbar control height across v2 pages. */
export function V2SortDirectionButton({
  direction,
  onToggle,
  disabled = false,
}: Readonly<V2SortDirectionButtonProps>) {
  const { t } = useTranslation();
  const label = direction === "asc" ? t("sortControls.asc") : t("sortControls.desc");
  return (
    <button
      type="button"
      className="v2-btn v2-btn--icon"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <FontAwesomeIcon
        icon={direction === "asc" ? faArrowUpShortWide : faArrowDownWideShort}
        aria-hidden="true"
      />
    </button>
  );
}

export interface V2InspectorHeaderProps {
  readonly code: string;
  readonly vr?: boolean;
  readonly badges?: ReactNode;
  readonly onClose: () => void;
  readonly closeDisabled?: boolean;
}

/**
 * Shared inspector header across Tasks, Release Reviews, and Upcoming details:
 * code + optional VR pill + domain badges right beside the code + close action.
 * Avoids repeating release dates that already appear inside the inspector metadata body.
 */
export function V2InspectorHeader({
  code,
  vr,
  badges,
  onClose,
  closeDisabled = false,
}: Readonly<V2InspectorHeaderProps>) {
  const { t } = useTranslation();
  const showVr = vr ?? isCodeVr(code);
  return (
    <div className="v2-inspector__header">
      <div className="v2-inspector__title-bar">
        <h2 className="v2-mono v2-inspector__code">{code}</h2>
        {showVr ? <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span> : null}
        {badges ? <div className="v2-inspector__badges">{badges}</div> : null}
      </div>
      <button
        type="button"
        className="v2-btn v2-btn--ghost v2-btn--icon v2-btn--sm"
        disabled={closeDisabled}
        aria-label={t("v2.tasks.closeInspector")}
        title={t("v2.tasks.closeInspector")}
        onClick={onClose}
      >
        <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
      </button>
    </div>
  );
}

export interface V2MediaListRowProps {
  readonly active?: boolean;
  readonly checked?: boolean;
  readonly checkboxDisabled?: boolean;
  readonly checkboxLabel?: string;
  readonly onToggleCheck?: () => void;
  readonly onOpen: () => void;
  readonly coverSrc?: string | null;
  readonly code: string;
  readonly vr?: boolean;
  readonly headerBadges?: ReactNode;
  readonly title?: string | null;
  readonly actors?: readonly ActorDisplayItem[];
  readonly emptyActorsText?: string;
  readonly extraCells?: ReactNode;
  readonly actions?: ReactNode;
}

/**
 * Shared media/task list row for Tasks and Release Reviews:
 * - Uniform fixed-height editorial row with full-height cover thumbnail
 * - Code + VR + status/stage badges on line 1, single-line ellipsis title on line 2,
 *   single-line enumeration-comma actors on line 3
 * - Narrow viewports automatically dock the multi-select checkbox at the top-right corner
 *   via `.v2-table--media` CSS rules
 */
export function V2MediaListRow({
  active = false,
  checked = false,
  checkboxDisabled = false,
  checkboxLabel,
  onToggleCheck,
  onOpen,
  coverSrc,
  code,
  vr,
  headerBadges,
  title,
  actors = [],
  emptyActorsText = "—",
  extraCells,
  actions,
}: Readonly<V2MediaListRowProps>) {
  const showVr = vr ?? isCodeVr(code);
  return (
    <tr
      className={`v2-media-row${active ? " is-selected" : ""}`}
      onClick={onOpen}
    >
      {onToggleCheck ? (
        <td
          className="v2-media-row__check-cell"
          onClick={(event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={checked}
            disabled={checkboxDisabled}
            aria-label={checkboxLabel}
            onChange={onToggleCheck}
          />
        </td>
      ) : null}

      <td className="v2-media-row__film-cell">
        <div className="v2-media-row__film">
          <div className="v2-media-row__thumb">
            <V2SceneThumb
              src={coverSrc}
              alt={title || code}
              code={code}
              width={96}
              height={64}
              showVrBadge={false}
            />
          </div>
          <div className="v2-media-row__info">
            <div className="v2-media-row__head">
              <button
                type="button"
                className="v2-row-link v2-mono"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen();
                }}
              >
                {code}
              </button>
              {showVr ? (
                <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
              ) : null}
              {headerBadges}
            </div>
            <div
              className={`v2-row-truncate${!title ? " v2-row-truncate--muted" : ""}`}
              title={title || undefined}
            >
              {title || "—"}
            </div>
            <V2ActorList
              actors={actors}
              layout="single-line"
              emptyText={emptyActorsText}
              stopPropagation
            />
          </div>
        </div>
      </td>

      {extraCells}

      <td
        className="v2-media-row__actions-cell"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="v2-media-row__actions">{actions}</div>
      </td>
    </tr>
  );
}

export interface V2MediaGridCardProps {
  readonly active?: boolean;
  readonly selected?: boolean;
  readonly uniformTitle?: boolean;
  readonly onOpen: () => void;
  readonly openLabel?: string;
  readonly coverSrc?: string | null;
  readonly coverAlt?: string;
  readonly code: string;
  readonly vr?: boolean;
  readonly releaseDate?: string | null;
  readonly title?: string | null;
  readonly actors?: readonly ActorDisplayItem[];
  readonly emptyActorsText?: string;
  readonly showActorsInBody?: boolean;
  readonly topLeft?: ReactNode;
  readonly topRightBadges?: ReactNode;
  readonly extraBody?: ReactNode;
  readonly footerMeta?: ReactNode;
  readonly footerActions?: ReactNode;
}

/**
 * Shared media/task grid card for Tasks, Release Reviews, and Upcoming:
 * - 3:2 cover with top-left control, stacked top-right status badges, and bottom-right VR pill
 * - Body: code + release date, 2-line title, optional single-line actors, optional progress slot
 * - Footer: metadata on the left + inline actions on the right
 */
export function V2MediaGridCard({
  active = false,
  selected = false,
  uniformTitle = false,
  onOpen,
  openLabel,
  coverSrc,
  coverAlt,
  code,
  vr,
  releaseDate,
  title,
  actors = [],
  emptyActorsText = "—",
  showActorsInBody = true,
  topLeft,
  topRightBadges,
  extraBody,
  footerMeta,
  footerActions,
}: Readonly<V2MediaGridCardProps>) {
  const showVr = vr ?? isCodeVr(code);
  return (
    <article
      className={`v2-media-card${uniformTitle ? " v2-media-card--uniform" : ""}${
        selected ? " is-selected" : ""
      }${active ? " is-active" : ""}`}
    >
      <div className="v2-media-card__cover" style={{ cursor: "pointer" }} onClick={onOpen}>
        {coverSrc ? (
          <img
            className="v2-media-card__img"
            src={coverSrc}
            alt={coverAlt || title || code}
            loading="lazy"
            data-nsfw="true"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
        )}
        {topLeft ? (
          <div className="v2-media-card__overlay-tl" onClick={(event) => event.stopPropagation()}>
            {topLeft}
          </div>
        ) : null}
        {topRightBadges ? (
          <div className="v2-media-card__overlay-tr v2-media-card__badge-stack">
            {topRightBadges}
          </div>
        ) : null}
        {showVr ? (
          <div className="v2-media-card__overlay-br">
            <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
          </div>
        ) : null}
      </div>

      <button
        type="button"
        className="v2-media-card__body-btn"
        aria-label={openLabel || code}
        onClick={onOpen}
      >
        <div className="v2-media-card__code-row">
          <span className="v2-mono" style={{ fontWeight: 600 }}>
            {code}
          </span>
          {releaseDate ? (
            <time className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
              {releaseDate}
            </time>
          ) : null}
        </div>
        <p className="v2-media-card__title" title={title || undefined}>
          {title || code}
        </p>
        {showActorsInBody ? (
          <V2ActorList
            actors={actors}
            layout="single-line"
            emptyText={emptyActorsText}
            stopPropagation
          />
        ) : null}
        {extraBody}
      </button>

      {footerMeta || footerActions ? (
        <div className="v2-media-card__footer">
          <div className="v2-media-card__footer-meta">{footerMeta}</div>
          {footerActions ? (
            <div className="v2-media-card__footer-actions">{footerActions}</div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
