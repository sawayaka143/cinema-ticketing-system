import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../api/client";
import { MovieRow } from "../components/MovieRow";
import { MovieTile } from "../components/MovieTile";
import "../components/catalog-filters.css";
import { Button, EmptyState, ErrorState, FadeIn, ProgramSkeleton } from "../components/ui";
import { WEEK_KEY, primeFromWeek, toScreening } from "../lib/catalogCache";
import {
  type Movie,
  type Screening,
  type ScreeningDetail,
  dayOf,
  nextDays,
} from "../lib/format";
import { useI18n } from "../lib/i18n";
import { genreLabel } from "../lib/labels";
import { must, useApi } from "../lib/useApi";
import { PHONE_QUERY, useMediaQuery } from "../lib/useMediaQuery";

type DayMovieRow = { movie: Movie; screenings: Screening[] };

const FORMAT_ORDER = ["2D", "3D", "IMAX"];
const AGE_RATINGS = [0, 6, 12, 16, 18];
const FILTER_KEYS = ["q", "format", "genre", "age"] as const;

function sortFormats(formats: Iterable<string>): string[] {
  return Array.from(new Set(formats)).sort((a, b) => {
    const ai = FORMAT_ORDER.indexOf(a);
    const bi = FORMAT_ORDER.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.localeCompare(b);
  });
}

function groupByMovieForDay(screenings: ScreeningDetail[], dayIso: string): DayMovieRow[] {
  const byMovie = new Map<number, DayMovieRow>();
  for (const s of screenings) {
    if (dayOf(s.start_time) !== dayIso) continue;
    let entry = byMovie.get(s.movie.movie_id);
    if (!entry) {
      entry = { movie: s.movie, screenings: [] };
      byMovie.set(s.movie.movie_id, entry);
    }
    entry.screenings.push(toScreening(s));
  }
  for (const entry of byMovie.values()) {
    entry.screenings.sort((a, b) => a.start_time.localeCompare(b.start_time));
  }
  return Array.from(byMovie.values()).sort((a, b) => {
    const timeDiff = a.screenings[0].start_time.localeCompare(b.screenings[0].start_time);
    return timeDiff !== 0 ? timeDiff : a.movie.title.localeCompare(b.movie.title);
  });
}

export function MoviesPage() {
  const { locale, t } = useI18n();
  const todayLabel = t("program.today");
  const days = useMemo(() => nextDays(7, locale, todayLabel), [locale, todayLabel]);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const formatParam = params.get("format") ?? "";
  const genreParam = params.get("genre") ?? "";
  const ageParam = params.get("age") ?? "";
  // The search box keeps its own text so fast typing never loses letters while the URL
  // catches up. `pushedQuery` is the last value we wrote to the URL ourselves.
  const [searchText, setSearchText] = useState(query);
  const pushedQuery = useRef(query);
  useEffect(() => {
    // The URL changed from outside (back button, a shared link): show its value.
    if (query !== pushedQuery.current) {
      pushedQuery.current = query;
      setSearchText(query);
    }
  }, [query]);

  const week = useApi(
    async () => {
      const data = must(await api.GET("/api/screenings"));
      primeFromWeek(data);
      return data;
    },
    "week",
    WEEK_KEY,
  );

  const daysWithScreenings = useMemo(() => {
    if (week.state !== "ready") return null;
    return new Set(week.data.map((s) => dayOf(s.start_time)));
  }, [week]);

  const explicitDay = params.get("day");
  const autoAdvancedDay = useMemo(() => {
    if (explicitDay || !daysWithScreenings) return null;
    if (daysWithScreenings.has(days[0].iso)) return null;
    return days.find((d) => daysWithScreenings.has(d.iso)) ?? null;
  }, [explicitDay, daysWithScreenings, days]);

  const day =
    (explicitDay ? days.find((d) => d.iso === explicitDay) : autoAdvancedDay) ?? days[0];

  const dayRows = useMemo(
    () => (week.state === "ready" ? groupByMovieForDay(week.data, day.iso) : []),
    [week, day.iso],
  );

  const formats = useMemo(
    () =>
      sortFormats([
        ...FORMAT_ORDER,
        ...(week.state === "ready" ? week.data.map((s) => s.hall.hall_type) : []),
      ]),
    [week],
  );

  const genres = useMemo(() => {
    if (week.state !== "ready") return [];
    const found = new Set<string>();
    for (const s of week.data) for (const g of s.movie.genres) found.add(g);
    return Array.from(found)
      .map((name) => ({ name, label: genreLabel(name, t) }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [week, t, locale]);

  const activeFormat = formats.includes(formatParam) ? formatParam : "";
  const activeGenre = genreParam;
  const activeAge = AGE_RATINGS.includes(Number(ageParam)) && ageParam !== "" ? Number(ageParam) : null;
  const needle = query.trim().toLocaleLowerCase();
  const hasFilters = needle !== "" || activeFormat !== "" || activeGenre !== "" || activeAge !== null;

  const rows = useMemo(() => {
    if (!hasFilters) return dayRows;
    return dayRows
      .filter(({ movie }) => {
        if (needle && !movie.title.toLocaleLowerCase().includes(needle)) return false;
        if (activeGenre && !movie.genres.includes(activeGenre)) return false;
        if (activeAge !== null && movie.min_age !== activeAge) return false;
        return true;
      })
      .map((row) => ({
        movie: row.movie,
        screenings: activeFormat
          ? row.screenings.filter((s) => s.hall.hall_type === activeFormat)
          : row.screenings,
      }))
      .filter((row) => row.screenings.length > 0);
  }, [dayRows, hasFilters, needle, activeGenre, activeAge, activeFormat]);

  const nextAvailableDay = useMemo(() => {
    if (week.state !== "ready") return null;
    const withScreenings = new Set(week.data.map((s) => dayOf(s.start_time)));
    return days.find((d) => d.iso !== day.iso && withScreenings.has(d.iso)) ?? null;
  }, [week, days, day.iso]);

  const setFilter = (key: (typeof FILTER_KEYS)[number], value: string, replace = false) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace },
    );
  };

  const onSearch = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchText(value);
    pushedQuery.current = value.trim();
    setFilter("q", value.trim(), true);
  };

  const resetFilters = () => {
    setSearchText("");
    pushedQuery.current = "";
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of FILTER_KEYS) next.delete(key);
      return next;
    });
  };

  const selectDay = (iso: string) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("day", iso);
      return next;
    });
  };

  return (
    <>
      <div className="days-wrap">
        <div className="days" role="group" aria-label={t("program.dayGroup")}>
          {days.map((d) => {
            const isSelected = d.iso === day.iso;
            const isEmpty = daysWithScreenings !== null && !daysWithScreenings.has(d.iso);
            return (
              <button
                key={d.iso}
                type="button"
                aria-pressed={isSelected}
                className={`day-tab${isSelected ? " day-tab-active" : ""}${isEmpty ? " day-tab-empty" : ""}`}
                onClick={() => selectDay(d.iso)}
              >
                <span className="day-tab-label">{d.weekday}</span>
                <b className="day-tab-date">{d.date}</b>
              </button>
            );
          })}
        </div>
      </div>

      {autoAdvancedDay && (
        <p className="program-notice" role="status">
          {t("program.showingNextDay", {
            day: `${autoAdvancedDay.weekday}, ${autoAdvancedDay.date}`,
          })}
        </p>
      )}

      <div className="program-head">
        <div className="program-title-block">
          <h1>{day.isToday ? t("program.todayAtAlatau") : `${day.weekday}, ${day.date}`}</h1>
        </div>
      </div>

      <div className="catalog-filters" role="search" aria-label={t("filters.label")}>
        <label className="catalog-search">
          <span className="sr-only">{t("filters.search")}</span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={searchText}
            onChange={onSearch}
            placeholder={t("filters.searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>

        <div className="format-filters" role="group" aria-label={t("program.filterFormat")}>
          {["", ...formats].map((fmt) => (
            <button
              key={fmt || "all"}
              type="button"
              aria-pressed={activeFormat === fmt}
              className={`filter-pill ${activeFormat === fmt ? "filter-pill-active" : ""}`}
              onClick={() => setFilter("format", fmt)}
            >
              {fmt || t("program.allFormats")}
            </button>
          ))}
        </div>

        <label className="catalog-select">
          <span className="sr-only">{t("filters.genre")}</span>
          <select value={activeGenre} onChange={(e) => setFilter("genre", e.target.value)}>
            <option value="">{t("filters.allGenres")}</option>
            {genres.map((g) => (
              <option key={g.name} value={g.name}>
                {g.label}
              </option>
            ))}
          </select>
        </label>

        <label className="catalog-select">
          <span className="sr-only">{t("filters.age")}</span>
          <select
            value={activeAge === null ? "" : String(activeAge)}
            onChange={(e) => setFilter("age", e.target.value)}
          >
            <option value="">{t("filters.allAges")}</option>
            {AGE_RATINGS.map((a) => (
              <option key={a} value={a}>
                {a}+
              </option>
            ))}
          </select>
        </label>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            {t("filters.reset")}
          </Button>
        )}
      </div>

      {week.state === "loading" && <ProgramSkeleton count={isPhone ? 6 : 4} tiles={isPhone} />}
      {week.state === "error" && (
        <FadeIn direction="up">
          <ErrorState
            title={t("program.loadErrorTitle")}
            message={t("program.loadErrorMsg")}
            details={week.message}
            onRetry={week.reload}
          />
        </FadeIn>
      )}
      {week.state === "ready" && rows.length === 0 && (
        <FadeIn direction="up">
          <EmptyState
            title={hasFilters ? t("filters.noMatchTitle") : t("program.noScreeningsTitle")}
            description={hasFilters ? t("filters.noMatchDesc") : t("program.noScreeningsDesc")}
            action={
              hasFilters ? (
                <Button variant="solid" size="sm" onClick={resetFilters}>
                  {t("filters.reset")}
                </Button>
              ) : nextAvailableDay ? (
                <Button variant="solid" size="sm" onClick={() => selectDay(nextAvailableDay.iso)}>
                  {t("program.seeDay", {
                    day: `${nextAvailableDay.weekday}, ${nextAvailableDay.date}`,
                  })}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={week.reload}>
                  {t("program.refresh")}
                </Button>
              )
            }
          />
        </FadeIn>
      )}
      {week.state === "ready" && rows.length > 0 && (
        <div className={isPhone ? "tiles-grid" : "films-grid"}>
          {rows.map(({ movie, screenings }, index) => (
            <FadeIn key={movie.movie_id} delay={index * 40} direction="up">
              {isPhone ? (
                <MovieTile movie={movie} screenings={screenings} dayIso={day.iso} priority={index < 4} />
              ) : (
                <MovieRow movie={movie} screenings={screenings} priority={index < 4} />
              )}
            </FadeIn>
          ))}
        </div>
      )}
    </>
  );
}
