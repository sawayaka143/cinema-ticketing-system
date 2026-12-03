import "./NotFound.css";
import { useNavigate } from "react-router";
import { useI18n } from "../lib/i18n";
import "./NotFound.css";

export function NotFound() {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <main className="not-found">
      <div className="not-found__content">
        <div className="not-found__brand">
          <span className="not-found__brand-icon">✦</span>
          {t("notFound.eyebrow")}
        </div>

        <div className="not-found__visual" aria-hidden="true">
          <div className="not-found__ticket">
            <span>404</span>
            <div className="not-found__ticket-line" />
            <span className="not-found__ticket-star">✦</span>
          </div>
          <div className="not-found__decoration">
            <span>✦</span>
            <span>✧</span>
            <span>✦</span>
          </div>
        </div>

        <p className="not-found__code">
          {t("notFound.code")}
        </p>

        <h1>{t("notFound.title")}</h1>

        <p className="not-found__description">
          {t("notFound.description")}
        </p>

        <button
          className="not-found__button"
          onClick={() => navigate("/")}
        >
          <span>{t("notFound.home")}</span>
          <span aria-hidden="true">→</span>
        </button>

        <p className="not-found__footer">
          ALATAU CINEMA · ALMATY
        </p>
      </div>
    </main>
  );
}
