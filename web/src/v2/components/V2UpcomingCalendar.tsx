import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight } from "@fortawesome/free-solid-svg-icons";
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

export interface V2UpcomingCalendarProps {
  readonly items: readonly UpcomingRelease[];
  readonly selectedKey: string | null;
  readonly serverToday?: string;
  readonly onSelect: (item: UpcomingRelease) => void;
}

export function V2UpcomingCalendar({
  items,
  selectedKey,
  serverToday,
  onSelect,
}: Readonly<V2UpcomingCalendarProps>) {
  const { t } = useTranslation();
  const [month, setMonth] = useState<CalendarMonth>(() => defaultCalendarMonth(serverToday));
  const [userNavigated, setUserNavigated] = useState(false);

  // Sync default month to serverToday when data first arrives, unless the user already navigated.
  useEffect(() => {
    if (userNavigated || !serverToday) return;
    setMonth(defaultCalendarMonth(serverToday));
  }, [serverToday, userNavigated]);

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
    setUserNavigated(true);
    setMonth(defaultCalendarMonth(serverToday));
  };

  const shift = (delta: number) => {
    setUserNavigated(true);
    setMonth((prev) => shiftCalendarMonth(prev, delta));
  };

  const jumpToFirstUpcoming = () => {
    const firstDated = items.find((item) => parseIsoDate(item.date) !== null);
    if (!firstDated) return;
    const parsed = parseIsoDate(firstDated.date);
    if (!parsed) return;
    setUserNavigated(true);
    setMonth({ year: parsed.year, month: parsed.month });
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
            className="v2-btn v2-btn--sm"
            aria-label={t("v2.upcoming.prevMonth")}
            title={t("v2.upcoming.prevMonth")}
            onClick={() => shift(-1)}
          >
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
          </button>
          <button type="button" className="v2-btn v2-btn--sm" onClick={goToToday}>
            {t("v2.upcoming.jumpToday")}
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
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
          {grid.cells.map((cell) => (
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
              {cell.items.length > 0 ? (
                <div className="v2-calendar__events">
                  {cell.items.map((item) => {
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
                </div>
              ) : null}
            </div>
          ))}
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
            {agendaDays.map((cell) => (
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
                  {cell.items.map((item) => {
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
                </div>
              </div>
            ))}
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
