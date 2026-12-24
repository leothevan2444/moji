import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faChevronUp,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UpcomingRelease } from "../../components/discovery/UpcomingReleaseCard";
import {
  buildCalendarMonthGrid,
  defaultCalendarMonth,
  parseIsoDate,
  shiftCalendarMonth,
  type CalendarMonth,
} from "../utils/upcomingCalendar";
import { isCodeVr } from "../utils/upcomingGrouping";

const MAX_COLLAPSED_EVENTS_PER_DAY = 2;

export interface V2UpcomingCalendarProps {
  readonly items: readonly UpcomingRelease[];
  readonly selectedKey: string | null;
  readonly serverToday?: string;
  readonly month?: CalendarMonth;
  readonly onMonthChange?: (month: CalendarMonth) => void;
  readonly onSelect: (item: UpcomingRelease) => void;
}

export function V2UpcomingCalendar({
  items,
  selectedKey,
  serverToday,
  month: controlledMonth,
  onMonthChange,
  onSelect,
}: Readonly<V2UpcomingCalendarProps>) {
  const { t } = useTranslation();
  const todayMonth = useMemo(() => defaultCalendarMonth(serverToday), [serverToday]);
  const [internalMonth, setInternalMonth] = useState<CalendarMonth>(() => todayMonth);
  const [userNavigated, setUserNavigated] = useState(false);
  const [expandedDates, setExpandedDates] = useState<Set<string>>(() => new Set());

  const month = controlledMonth ?? internalMonth;
  const updateMonth = (next: CalendarMonth) => {
    setUserNavigated(true);
    if (onMonthChange) onMonthChange(next);
    else setInternalMonth(next);
  };

  // Sync default month to serverToday when data first arrives, unless the user already navigated.
  useEffect(() => {
    if (controlledMonth || userNavigated || !serverToday) return;
    setInternalMonth(defaultCalendarMonth(serverToday));
  }, [controlledMonth, serverToday, userNavigated]);

  const isCurrentMonth = month.year === todayMonth.year && month.month === todayMonth.month;

  const grid = useMemo(
    () => buildCalendarMonthGrid(month, items, serverToday),
    [month, items, serverToday],
  );

  const weekdaysRaw = t("v2.upcoming.weekdays", { returnObjects: true });
  const weekdays = Array.isArray(weekdaysRaw)
    ? weekdaysRaw.map(String)
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const monthTitle = t("v2.upcoming.monthLabel", {
    year: grid.year,
    month: String(grid.month).padStart(2, "0"),
  });

  const agendaDays = useMemo(
    () => grid.cells.filter((cell) => cell.inMonth && cell.items.length > 0),
    [grid.cells],
  );

  const goToToday = () => {
    if (isCurrentMonth) return;
    updateMonth(todayMonth);
  };

  const shift = (delta: number) => {
    updateMonth(shiftCalendarMonth(month, delta));
  };

  const toggleDateExpanded = (date: string) => {
    setExpandedDates((current) => {
      const next = new Set(current);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const jumpToFirstUpcoming = () => {
    const firstDated = items.find((item) => parseIsoDate(item.date) !== null);
    if (!firstDated) return;
    const parsed = parseIsoDate(firstDated.date);
    if (!parsed) return;
    updateMonth({ year: parsed.year, month: parsed.month });
  };

  return (
    <section className="v2-panel v2-calendar-panel" aria-label={t("v2.upcoming.viewCalendar")}>
      <div className="v2-panel__header v2-calendar__header">
        <div className="v2-calendar__title-row">
          <h3 className="v2-mono" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {monthTitle}
          </h3>
          <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
            {t("pagination.items", { total: grid.monthItemCount })}
          </span>
        </div>

        <div className="v2-calendar__nav">
          <button
            type="button"
            className="v2-btn v2-btn--icon"
            aria-label={t("v2.upcoming.prevMonth")}
            title={t("v2.upcoming.prevMonth")}
            onClick={() => shift(-1)}
          >
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="v2-btn"
            disabled={isCurrentMonth}
            onClick={goToToday}
          >
            {t("v2.upcoming.jumpToday")}
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--icon"
            aria-label={t("v2.upcoming.nextMonth")}
            title={t("v2.upcoming.nextMonth")}
            onClick={() => shift(1)}
          >
            <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Desktop 7-column calendar grid */}
      <div className="v2-calendar__desktop">
        <div className="v2-calendar__weekdays" aria-hidden="true">
          {weekdays.map((label) => (
            <div key={label} className="v2-calendar__weekday">
              {label}
            </div>
          ))}
        </div>

        <div className="v2-calendar__grid" role="grid" aria-label={monthTitle}>
          {grid.cells.map((cell) => {
            const overflowCount = cell.items.length - MAX_COLLAPSED_EVENTS_PER_DAY;
            const expanded = expandedDates.has(cell.date);
            const visibleItems =
              overflowCount > 0 && !expanded
                ? cell.items.slice(0, MAX_COLLAPSED_EVENTS_PER_DAY)
                : cell.items;
            return (
              <div
                key={cell.date}
                role="gridcell"
                className={`v2-calendar__cell${cell.inMonth ? "" : " is-outside"}${
                  cell.isToday ? " is-today" : ""
                }`}
              >
                <div className="v2-calendar__day-head">
                  <span className="v2-calendar__day-num v2-mono">{cell.day}</span>
                  {cell.isToday ? (
                    <span className="v2-calendar__today-dot" title={t("v2.upcoming.today")} />
                  ) : null}
                </div>
                {visibleItems.length > 0 ? (
                  <div className="v2-calendar__events">
                    {visibleItems.map((item) => {
                      const isActive = selectedKey === item.key;
                      const vr = isCodeVr(item.code);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`v2-calendar__event${isActive ? " is-active" : ""}`}
                          title={`${item.code || t("upcoming.unknownCode")} · ${item.title}`}
                          onClick={() => onSelect(item)}
                        >
                          <span className="v2-calendar__event-code v2-mono">
                            {item.code || t("upcoming.unknownCode")}
                          </span>
                          {vr ? <span className="v2-calendar__event-vr">VR</span> : null}
                        </button>
                      );
                    })}
                    {overflowCount > 0 ? (
                      <button
                        type="button"
                        className="v2-calendar__expand-btn"
                        aria-expanded={expanded}
                        aria-label={
                          expanded
                            ? t("v2.upcoming.collapseDay")
                            : t("v2.upcoming.expandDay", { count: overflowCount })
                        }
                        title={
                          expanded
                            ? t("v2.upcoming.collapseDay")
                            : t("v2.upcoming.expandDay", { count: overflowCount })
                        }
                        onClick={() => toggleDateExpanded(cell.date)}
                      >
                        <span className="v2-mono">
                          {expanded
                            ? t("v2.upcoming.collapseDay")
                            : t("v2.upcoming.moreItems", { count: overflowCount })}
                        </span>
                        <FontAwesomeIcon
                          icon={expanded ? faChevronUp : faChevronDown}
                          aria-hidden="true"
                        />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile agenda list (zero horizontal overflow) */}
      <div className="v2-calendar__mobile">
        {agendaDays.length === 0 ? (
          <div className="v2-calendar__empty">
            <span>{t("v2.upcoming.emptyMonth")}</span>
            {items.some((item) => parseIsoDate(item.date) !== null) ? (
              <button type="button" className="v2-btn v2-btn--sm" onClick={jumpToFirstUpcoming}>
                {items.find((item) => parseIsoDate(item.date) !== null)?.date}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="v2-calendar__agenda">
            {agendaDays.map((cell) => {
              const overflowCount = cell.items.length - MAX_COLLAPSED_EVENTS_PER_DAY;
              const expanded = expandedDates.has(cell.date);
              const visibleItems =
                overflowCount > 0 && !expanded
                  ? cell.items.slice(0, MAX_COLLAPSED_EVENTS_PER_DAY)
                  : cell.items;
              return (
                <div
                  key={cell.date}
                  className={`v2-calendar__agenda-day${cell.isToday ? " is-today" : ""}`}
                >
                  <div className="v2-calendar__agenda-date v2-mono">
                    <span>{cell.date}</span>
                    {cell.isToday ? (
                      <span className="v2-badge v2-badge--accent">{t("v2.upcoming.today")}</span>
                    ) : null}
                  </div>
                  <div className="v2-calendar__agenda-items">
                    {visibleItems.map((item) => {
                      const isActive = selectedKey === item.key;
                      const vr = isCodeVr(item.code);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`v2-calendar__agenda-item${isActive ? " is-active" : ""}`}
                          onClick={() => onSelect(item)}
                        >
                          <span className="v2-mono" style={{ fontWeight: 600 }}>
                            {item.code || t("upcoming.unknownCode")}
                          </span>
                          {vr ? (
                            <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                          ) : null}
                          <span className="v2-calendar__agenda-title">{item.title}</span>
                        </button>
                      );
                    })}
                    {overflowCount > 0 ? (
                      <button
                        type="button"
                        className="v2-calendar__expand-btn"
                        aria-expanded={expanded}
                        onClick={() => toggleDateExpanded(cell.date)}
                      >
                        <span className="v2-mono">
                          {expanded
                            ? t("v2.upcoming.collapseDay")
                            : t("v2.upcoming.expandDay", { count: overflowCount })}
                        </span>
                        <FontAwesomeIcon
                          icon={expanded ? faChevronUp : faChevronDown}
                          aria-hidden="true"
                        />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {grid.unscheduled.length > 0 ? (
        <div className="v2-calendar__unscheduled">
          <div className="v2-calendar__unscheduled-head">
            <span>{t("v2.upcoming.unscheduled")}</span>
            <span className="v2-mono">{grid.unscheduled.length}</span>
          </div>
          <div className="v2-calendar__unscheduled-list">
            {grid.unscheduled.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`v2-calendar__event${selectedKey === item.key ? " is-active" : ""}`}
                title={`${item.code || t("upcoming.unknownCode")} · ${item.title}`}
                onClick={() => onSelect(item)}
              >
                <span className="v2-calendar__event-code v2-mono">
                  {item.code || t("upcoming.unknownCode")}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
