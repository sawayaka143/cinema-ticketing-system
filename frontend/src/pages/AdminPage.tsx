import { useState } from "react";
import { Link } from "react-router";
import { AdminDashboard } from "../components/admin/AdminDashboard";
import { AdminMovies } from "../components/admin/AdminMovies";
import { AdminShowtimes } from "../components/admin/AdminShowtimes";
import { Button, EmptyState, Skeleton } from "../components/ui";
import { useAuth } from "../lib/auth-context";
import { type TranslationKey, useI18n } from "../lib/i18n";

type Tab = "dashboard" | "movies" | "showtimes";

const TABS: { id: Tab; label: TranslationKey }[] = [
  { id: "dashboard", label: "admin.tabDashboard" },
  { id: "movies", label: "admin.tabMovies" },
  { id: "showtimes", label: "admin.tabShowtimes" },
];

/** Admin panel: sales dashboard with Excel export, movies, and showtimes. Managers and admins. */
export function AdminPage() {
  const { session, ready, me, meReady } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("dashboard");

  if (!ready || (session && !meReady)) {
    return (
      <section className="admin" aria-busy="true">
        <Skeleton width="10rem" height="2rem" radius={6} />
        <Skeleton width="100%" height="20rem" radius={6} style={{ marginTop: "1.5rem" }} />
      </section>
    );
  }

  if (!session) {
    return (
      <EmptyState
        title={t("admin.loginTitle")}
        action={
          <Button as={Link} to="/login" variant="solid">
            {t("nav.login")}
          </Button>
        }
      />
    );
  }

  const role = me?.staff?.role;
  if (role !== "admin" && role !== "manager") {
    return (
      <EmptyState
        title={t("admin.noAccessTitle")}
        description={t("admin.noAccessDesc")}
        action={
          <Button as={Link} to="/" variant="ghost">
            {t("admin.backToProgram")}
          </Button>
        }
      />
    );
  }

  return (
    <section className="admin">
      <header className="admin-head">
        <h1>{t("admin.title")}</h1>
        <nav className="admin-tabs" aria-label={t("admin.sections")}>
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "on" : ""}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => setTab(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </nav>
      </header>
      {tab === "dashboard" && <AdminDashboard />}
      {tab === "movies" && <AdminMovies />}
      {tab === "showtimes" && <AdminShowtimes />}
    </section>
  );
}
