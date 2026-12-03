import { useState } from "react";
import { api } from "../../api/client";
import type { components } from "../../api/schema";
import { almatyToday, price } from "../../lib/format";
import { messageOf, must, useApi } from "../../lib/useApi";
import { Button, ErrorState, Skeleton } from "../ui";

type Sales = components["schemas"]["SalesReport"];

/** YYYY-MM-DD `days` before (negative) or after a YYYY-MM-DD date. */
function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Days from `from` to `to`, both included. */
function length(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const yearFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });
const short = (iso: string) => dayFmt.format(utc(iso));
const count = (n: number) => n.toLocaleString("ru-RU");

/** "4 Nov – 3 Dec 2026" */
function rangeLabel(from: string, to: string) {
  return from === to ? yearFmt.format(utc(to)) : `${short(from)} – ${yearFmt.format(utc(to))}`;
}

/** A round number just above `max` (1, 2 or 5 × 10ⁿ), so the chart's top line is easy to read. */
function niceCeiling(max: number) {
  if (max <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 5, 10].map((m) => m * step).find((v) => v >= max) ?? max;
}

/**
 * Sales in a period: four totals compared with the period just before, revenue per day,
 * revenue per movie, and the Excel download.
 */
export function AdminDashboard() {
  const today = almatyToday();
  const [from, setFrom] = useState(shift(today, -29));
  const [to, setTo] = useState(today);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const badPeriod = from > to;
  const days = badPeriod ? 0 : length(from, to);
  // The same number of days right before the chosen period, for the ▲/▼ comparison.
  const prevFrom = shift(from, -days);
  const prevTo = shift(from, -1);

  const sales = useApi(
    () => api.GET("/api/admin/sales", { params: { query: { from, to } } }).then(must),
    `${from}:${to}`,
  );
  const previous = useApi(
    () => api.GET("/api/admin/sales", { params: { query: { from: prevFrom, to: prevTo } } }).then(must),
    `prev:${prevFrom}:${prevTo}`,
  );

  // While a new period loads, the last numbers stay on screen (dimmed) instead of jumping to a skeleton.
  const [last, setLast] = useState<Sales | null>(null);
  if (sales.state === "ready" && last !== sales.data) setLast(sales.data);
  const shown = sales.state === "ready" ? sales.data : last;

  const presets: { label: string; from: string; to: string }[] = [
    { label: "Today", from: today, to: today },
    { label: "7 days", from: shift(today, -6), to: today },
    { label: "30 days", from: shift(today, -29), to: today },
    { label: "This month", from: `${today.slice(0, 8)}01`, to: today },
  ];

  async function download() {
    setDownloading(true);
    setDownloadError(null);
    try {
      const blob = await api
        .GET("/api/admin/sales/export", { params: { query: { from, to } }, parseAs: "blob" })
        .then((res) => must(res as { data?: Blob; error?: unknown; response: Response }));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `sales_${from}_${to}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(messageOf(err));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="admin-body">
      <div className="dash-toolbar">
        <div className="dash-period">
          <label>
            From
            <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </label>
          <div className="admin-presets" role="group" aria-label="Quick periods">
            {presets.map((p) => {
              const on = p.from === from && p.to === to;
              return (
                <button
                  key={p.label}
                  type="button"
                  className={on ? "on" : ""}
                  aria-pressed={on}
                  onClick={() => {
                    setFrom(p.from);
                    setTo(p.to);
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <Button variant="solid" size="sm" onClick={download} loading={downloading} disabled={badPeriod}>
          Download Excel
        </Button>
      </div>
      {!badPeriod && (
        <p className="dash-caption">
          {rangeLabel(from, to)} · {days} {days === 1 ? "day" : "days"}
          <span> · compared with {rangeLabel(prevFrom, prevTo)}</span>
        </p>
      )}
      {downloadError && (
        <p className="admin-error" role="alert">
          Couldn&apos;t download: {downloadError}
        </p>
      )}

      {badPeriod ? (
        <p className="admin-error">The start date is after the end date.</p>
      ) : sales.state === "error" ? (
        <ErrorState
          title="Couldn't load sales"
          message="The sales numbers didn't load. Try again."
          details={sales.message}
          onRetry={sales.reload}
        />
      ) : !shown ? (
        <div aria-busy="true" className="dash-loading">
          <Skeleton width="100%" height="6.5rem" radius={6} />
          <Skeleton width="100%" height="14rem" radius={6} />
          <Skeleton width="100%" height="10rem" radius={6} />
        </div>
      ) : (
        <div className={sales.state === "loading" ? "dash dash-stale" : "dash"} aria-busy={sales.state === "loading"}>
          <SalesView sales={shown} previous={previous.state === "ready" ? previous.data : null} />
        </div>
      )}
    </div>
  );
}

/** "▲ 12%" against the previous period; nothing to compare with → a dash. */
function Delta({ now, before }: { now: number; before: number | null }) {
  if (before === null) return <span className="dash-delta">&nbsp;</span>;
  if (before === 0) {
    return <span className="dash-delta">{now === 0 ? "No change" : "No sales before"}</span>;
  }
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span className="dash-delta">Same as before</span>;
  // Past +200% a multiple reads better: "×38" rather than "3721%".
  const size = pct >= 200 ? `×${Math.round((now / before) * 10) / 10}` : `${Math.abs(pct)}%`;
  return (
    <span className={`dash-delta ${pct > 0 ? "up" : "down"}`}>
      {pct > 0 ? "▲" : "▼"} {size} <span>vs previous</span>
    </span>
  );
}

function SalesView({ sales, previous }: { sales: Sales; previous: Sales | null }) {
  const { total, by_day: days, by_movie: movies } = sales;
  const revenue = Number(total.revenue);
  const avg = total.tickets ? revenue / total.tickets : 0;
  const prev = previous?.total;
  const prevRevenue = prev ? Number(prev.revenue) : null;
  const prevAvg = prev ? (prev.tickets ? Number(prev.revenue) / prev.tickets : 0) : null;

  return (
    <>
      <dl className="dash-totals">
        <div>
          <dt>Revenue</dt>
          <dd>{price(total.revenue)}</dd>
          <Delta now={revenue} before={prevRevenue} />
        </div>
        <div>
          <dt>Tickets sold</dt>
          <dd>{count(total.tickets)}</dd>
          <Delta now={total.tickets} before={prev ? prev.tickets : null} />
        </div>
        <div>
          <dt>Bookings</dt>
          <dd>{count(total.bookings)}</dd>
          <Delta now={total.bookings} before={prev ? prev.bookings : null} />
        </div>
        <div>
          <dt>Average ticket</dt>
          <dd>{total.tickets ? price(String(avg)) : "—"}</dd>
          <Delta now={avg} before={prevAvg} />
        </div>
      </dl>

      <RevenueChart days={days} empty={total.tickets === 0} />

      <section className="dash-section" aria-labelledby="dash-movies">
        <h2 id="dash-movies" className="admin-h2">
          Revenue by movie
        </h2>
        {movies.length === 0 ? (
          <p className="dash-empty">No tickets were sold in this period.</p>
        ) : (
          <MovieBreakdown movies={movies} revenue={revenue} />
        )}
      </section>
    </>
  );
}

function RevenueChart({ days, empty }: { days: Sales["by_day"]; empty: boolean }) {
  const [active, setActive] = useState<string | null>(null);
  const values = days.map((d) => Number(d.revenue));
  const top = niceCeiling(Math.max(0, ...values));
  const best = days.reduce((a, b) => (Number(b.revenue) > Number(a.revenue) ? b : a), days[0]);
  const picked = days.find((d) => d.day === active);
  const shownDay = picked ?? best;
  const middle = days[Math.floor((days.length - 1) / 2)];

  return (
    <section className="dash-section" aria-labelledby="dash-chart">
      <div className="dash-section-head">
        <h2 id="dash-chart" className="admin-h2">
          Revenue per day
        </h2>
        {!empty && shownDay && (
          <p className="dash-readout" aria-live="polite">
            <span>{picked ? weekdayFmt.format(utc(shownDay.day)) : `Best day · ${weekdayFmt.format(utc(shownDay.day))}`}</span>
            <b>{price(shownDay.revenue)}</b>
            <span>
              {count(shownDay.tickets)} {shownDay.tickets === 1 ? "ticket" : "tickets"} · {count(shownDay.bookings)}{" "}
              {shownDay.bookings === 1 ? "booking" : "bookings"}
            </span>
          </p>
        )}
      </div>

      {empty ? (
        <p className="dash-empty">No tickets were sold in this period.</p>
      ) : (
        <div className="dash-chart">
          <div className="dash-axis" aria-hidden="true">
            <span>{compact.format(top)} ₸</span>
            <span>{compact.format(top / 2)} ₸</span>
            <span>0</span>
          </div>
          <div className="dash-plot">
            <div className="dash-grid" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <div
              className={`dash-bars${days.length > 60 ? " dense" : ""}`}
              onMouseLeave={() => setActive(null)}
            >
              {days.map((d) => (
                <button
                  key={d.day}
                  type="button"
                  className={d.day === shownDay?.day ? "on" : ""}
                  aria-label={`${weekdayFmt.format(utc(d.day))}: ${price(d.revenue)}, ${d.tickets} tickets`}
                  onMouseEnter={() => setActive(d.day)}
                  onFocus={() => setActive(d.day)}
                  onClick={() => setActive(d.day)}
                >
                  <span style={{ height: `${(Number(d.revenue) / top) * 100}%` }} />
                </button>
              ))}
            </div>
            <div
              className={`dash-x${days.length > 14 ? " many" : ""}${days.length > 60 ? " dense" : ""}`}
              aria-hidden="true"
            >
              {days.map((d, i) => (
                <span key={d.day}>
                  {i === 0 || i === days.length - 1 || (days.length > 2 && d.day === middle.day) ? short(d.day) : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function MovieBreakdown({ movies, revenue }: { movies: Sales["by_movie"]; revenue: number }) {
  // Bars are scaled to the best-selling movie, so the differences are visible; the % is of all revenue.
  const top = Math.max(1, ...movies.map((m) => Number(m.revenue)));

  return (
    <ol className="dash-movies">
      <li className="dash-movies-head" aria-hidden="true">
        <span>Movie</span>
        <span>Revenue</span>
        <span>Share</span>
        <span className="num">Tickets</span>
        <span className="num">Bookings</span>
      </li>
      {movies.map((m) => {
        const share = revenue ? (Number(m.revenue) / revenue) * 100 : 0;
        return (
          <li key={m.movie_id}>
            <span className="dash-movie-title">{m.title}</span>
            <span className="dash-movie-revenue">{price(m.revenue)}</span>
            <span className="dash-movie-share">
              <span className="dash-bar-track">
                <i style={{ width: `${(Number(m.revenue) / top) * 100}%` }} />
              </span>
              <small>{share < 1 && share > 0 ? "<1" : Math.round(share)}%</small>
            </span>
            <span className="num" data-label="tickets">
              {count(m.tickets)}
            </span>
            <span className="num" data-label="bookings">
              {count(m.bookings)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
