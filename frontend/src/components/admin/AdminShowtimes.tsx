import { type FormEvent, useState } from "react";
import { api } from "../../api/client";
import { type AdminScreening, almatyIso, almatyToday, calendarDay, price, span } from "../../lib/format";
import { useI18n } from "../../lib/i18n";
import { hallLabel } from "../../lib/labels";
import { messageOf, must, useApi } from "../../lib/useApi";
import { Button, ErrorState, Skeleton } from "../ui";

function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Showtimes of one day: add one (movie, hall, time, price) or delete one that has no tickets. */
export function AdminShowtimes() {
  const { t, locale } = useI18n();
  const [day, setDay] = useState(almatyToday());
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const list = useApi(
    () => api.GET("/api/admin/screenings", { params: { query: { date: day } } }).then(must),
    `admin-showtimes:${day}`,
  );

  async function remove(s: AdminScreening) {
    const hall = hallLabel(s.hall.name, t);
    if (!window.confirm(t("admin.confirmDeleteShowtime", { time: span(s), title: s.movie_title, hall }))) return;
    setBusyId(s.screening_id);
    setNotice(null);
    try {
      await api
        .DELETE("/api/admin/screenings/{screening_id}", { params: { path: { screening_id: s.screening_id } } })
        .then((res) => {
          if (!res.response.ok) must(res as { data?: unknown; error?: unknown; response: Response });
        });
      setNotice({ tone: "ok", text: t("admin.showtimeDeleted", { time: span(s) }) });
      list.reload();
    } catch (err) {
      setNotice({ tone: "error", text: messageOf(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-body">
      <div className="admin-toolbar">
        <div className="admin-day">
          <button type="button" aria-label={t("admin.prevDay")} onClick={() => setDay(shift(day, -1))}>
            ←
          </button>
          <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <button type="button" aria-label={t("admin.nextDay")} onClick={() => setDay(shift(day, 1))}>
            →
          </button>
          <span className="admin-muted">{calendarDay(day, locale, "long")}</span>
        </div>
        <Button variant={adding ? "ghost" : "solid"} size="sm" onClick={() => setAdding(!adding)}>
          {adding ? t("admin.cancel") : t("admin.addShowtime")}
        </Button>
      </div>

      {adding && (
        <ShowtimeForm
          day={day}
          onSaved={(s) => {
            setAdding(false);
            setNotice({
              tone: "ok",
              text: t("admin.showtimeAdded", { title: s.movie_title, time: span(s), hall: hallLabel(s.hall.name, t) }),
            });
            list.reload();
          }}
        />
      )}

      {notice && (
        <p className={notice.tone === "ok" ? "admin-ok" : "admin-error"} role={notice.tone === "ok" ? "status" : "alert"}>
          {notice.text}
        </p>
      )}

      {list.state === "error" ? (
        <ErrorState
          title={t("admin.showtimesErrorTitle")}
          message={t("admin.showtimesErrorMsg")}
          details={list.message}
          onRetry={list.reload}
        />
      ) : list.state === "loading" ? (
        <Skeleton width="100%" height="12rem" radius={6} aria-busy="true" />
      ) : list.data.length === 0 ? (
        <p className="admin-muted">{t("admin.noShowtimes")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("admin.colTime")}</th>
              <th>{t("admin.colMovie")}</th>
              <th>{t("admin.colHall")}</th>
              <th className="num">{t("admin.colPrice")}</th>
              <th className="num">{t("admin.colTickets")}</th>
              <th aria-label={t("admin.actions")} />
            </tr>
          </thead>
          <tbody>
            {list.data.map((s) => (
              <tr key={s.screening_id}>
                <td className="nowrap">{span(s)}</td>
                <td>{s.movie_title}</td>
                <td>
                  {hallLabel(s.hall.name, t)} <small>{s.hall.hall_type}</small>
                </td>
                <td className="num">{price(s.base_price)}</td>
                <td className="num">{s.tickets}</td>
                <td className="actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(s)}
                    loading={busyId === s.screening_id}
                    disabled={s.tickets > 0}
                    title={s.tickets > 0 ? t("admin.cantDeleteSold") : undefined}
                  >
                    {t("admin.delete")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ShowtimeForm({ day, onSaved }: { day: string; onSaved: (s: AdminScreening) => void }) {
  const { t } = useI18n();
  const movies = useApi(() => api.GET("/api/admin/movies").then(must), "admin-movies");
  const halls = useApi(() => api.GET("/api/admin/halls").then(must), "admin-halls");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");

  const all = movies.state === "ready" ? movies.data : [];
  const typed = title.trim().toLowerCase();
  // The title is typed; an existing movie is matched by name (any case), otherwise it is a new one.
  const existing = typed ? all.find((m) => m.title.trim().toLowerCase() === typed) : undefined;
  const isNew = typed !== "" && !existing;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const value = (name: string) => String(f.get(name) ?? "");
    if (existing && !existing.is_active) {
      setError(t("admin.archivedError", { title: existing.title }));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const movieId = existing
        ? existing.movie_id
        : (
            await api
              .POST("/api/admin/movies", {
                body: {
                  title: title.trim(),
                  duration_min: Number(value("duration_min")),
                  min_age: Number(value("min_age")) as 0 | 6 | 12 | 16 | 18,
                  genres: [],
                },
              })
              .then(must)
          ).movie_id;
      if (isNew) movies.reload(); // the next showtime of this title finds it
      const s = await api
        .POST("/api/admin/screenings", {
          body: {
            movie_id: movieId,
            hall_id: Number(value("hall_id")),
            start_time: almatyIso(value("date"), value("time")),
            base_price: value("base_price"),
          },
        })
        .then(must);
      onSaved(s);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  if (movies.state !== "ready" || halls.state !== "ready") {
    return movies.state === "error" || halls.state === "error" ? (
      <p className="admin-error">{t("admin.formLoadError")}</p>
    ) : (
      <Skeleton width="100%" height="6rem" radius={6} aria-busy="true" />
    );
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <label className="wide">
        {t("admin.movieTitle")}
        <input
          name="title"
          required
          maxLength={150}
          list="admin-movie-titles"
          autoComplete="off"
          placeholder={t("admin.typeTitle")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <datalist id="admin-movie-titles">
          {all
            .filter((m) => m.is_active)
            .map((m) => (
              <option key={m.movie_id} value={m.title} />
            ))}
        </datalist>
        <small className="admin-hint">
          {existing
            ? existing.is_active
              ? t("admin.hintExisting", { length: existing.duration_min, age: existing.min_age })
              : t("admin.hintArchived")
            : isNew
              ? t("admin.hintNew")
              : t("admin.hintStart")}
        </small>
      </label>
      {isNew && (
        <>
          <label>
            {t("admin.lengthMin")}
            <input name="duration_min" type="number" required min={40} max={300} defaultValue={110} />
          </label>
          <label>
            {t("admin.colAge")}
            <select name="min_age" defaultValue="12">
              {[0, 6, 12, 16, 18].map((a) => (
                <option key={a} value={a}>
                  {a}+
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        {t("admin.colHall")}
        <select name="hall_id" required>
          {halls.data.map((h) => (
            <option key={h.hall_id} value={h.hall_id}>
              {hallLabel(h.name, t)} · {h.hall_type}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("admin.date")}
        <input name="date" type="date" required defaultValue={day} />
      </label>
      <label>
        {t("admin.startAlmaty")}
        <input name="time" type="time" required defaultValue="19:00" />
      </label>
      <label>
        {t("admin.priceTenge")}
        <input name="base_price" type="number" required min={10} step={10} defaultValue={2500} />
      </label>
      <div className="full admin-form-end">
        <small className="admin-muted">{t("admin.endHint")}</small>
        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="solid" size="sm" loading={busy}>
          {t("admin.saveShowtime")}
        </Button>
      </div>
    </form>
  );
}
