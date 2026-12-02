import { useRef, useState } from "react";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { messageOf, must, useApi } from "../lib/useApi";
import {
  BRAND_LABEL,
  type CardInput,
  EMPTY_CARD,
  formatCardExpiry,
  toSavedCardPayload,
  validateCard,
} from "../lib/card";
import { useI18n } from "../lib/i18n";
import { type CardFieldRefs, CardPayment } from "./CardPayment";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, Squircle } from "./ui";
import "./saved-cards.css";

export type SavedCard = components["schemas"]["SavedCardOut"];

const MAX_SAVED_CARDS = 10;

export function SavedCardsSection({ hasCustomer }: { hasCustomer: boolean }) {
  const { t } = useI18n();
  const cardsState = useApi(
    () => (hasCustomer ? api.GET("/api/me/cards").then(must) : Promise.resolve([])),
    hasCustomer ? "saved-cards" : "no-customer",
  );
  const cards = cardsState.state === "ready" ? cardsState.data : [];
  const loading = hasCustomer && cardsState.state === "loading";
  const loadError = cardsState.state === "error" ? cardsState.message : null;
  const [adding, setAdding] = useState(false);
  const [card, setCard] = useState<CardInput>(EMPTY_CARD);
  const [tried, setTried] = useState(false);
  const [busyId, setBusyId] = useState<number | "add" | null>(null);
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const refs: CardFieldRefs = {
    number: useRef(null),
    name: useRef(null),
    expiry: useRef(null),
    cvc: useRef(null),
  };

  const errors = tried ? validateCard(card) : {};

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const found = validateCard(card);
    const first = (Object.keys(EMPTY_CARD) as (keyof CardInput)[]).find((key) => found[key]);
    if (first) {
      setTried(true);
      refs[first].current?.focus();
      return;
    }

    setBusyId("add");
    setStatus(null);
    try {
      await api.POST("/api/me/cards", { body: toSavedCardPayload(card) }).then(must);
      cardsState.reload();
      setCard(EMPTY_CARD);
      setTried(false);
      setAdding(false);
      setStatus({ tone: "info", text: t("cards.added") });
    } catch (err) {
      setStatus({ tone: "error", text: messageOf(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSetMain(cardId: number) {
    setBusyId(cardId);
    setStatus(null);
    try {
      await api
        .PATCH("/api/me/cards/{card_id}", { params: { path: { card_id: cardId } } })
        .then(must);
      cardsState.reload();
      setStatus({ tone: "info", text: t("cards.mainUpdated") });
    } catch (err) {
      setStatus({ tone: "error", text: messageOf(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(cardId: number) {
    setBusyId(cardId);
    setStatus(null);
    try {
      await api
        .DELETE("/api/me/cards/{card_id}", { params: { path: { card_id: cardId } } })
        .then(must);
      cardsState.reload();
      setStatus({ tone: "info", text: t("cards.removed") });
    } catch (err) {
      setStatus({ tone: "error", text: messageOf(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card as="section" elevated className="settings-card">
      <div className="saved-cards-head">
        <h2>{t("cards.title")}</h2>
        {hasCustomer && !adding && cards.length < MAX_SAVED_CARDS && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busyId !== null}
            onClick={() => {
              setStatus(null);
              setAdding(true);
            }}
          >
            {t("cards.add")}
          </Button>
        )}
      </div>

      {status && (
        <p className={`status-msg ${status.tone}`} role="status" style={{ marginTop: "0.75rem" }}>
          {status.text}
        </p>
      )}

      {!hasCustomer ? (
        <EmptyState
          title={t("cards.profileRequiredTitle")}
          description={t("cards.profileRequiredDesc")}
        />
      ) : loading ? (
        <div className="saved-cards-list" aria-busy="true">
          <Skeleton width="100%" height="3.75rem" radius={12} />
          <Skeleton width="100%" height="3.75rem" radius={12} />
        </div>
      ) : loadError ? (
        <ErrorState
          title={t("cards.loadErrorTitle")}
          message={t("cards.loadErrorDesc")}
          details={loadError}
          onRetry={cardsState.reload}
        />
      ) : cards.length === 0 && !adding ? (
        <EmptyState
          title={t("cards.emptyTitle")}
          description={t("cards.emptyDesc")}
          action={
            <Button type="button" variant="solid" size="md" onClick={() => setAdding(true)}>
              {t("cards.add")}
            </Button>
          }
        />
      ) : (
        <div className="saved-cards-list">
          {cards.map((item) => (
            <Squircle
              key={item.card_id}
              radius={14}
              className={`saved-card-row${item.is_expired ? " is-expired" : ""}`}
            >
              <div className="saved-card-info">
                <div className="saved-card-title">
                  <span>
                    {BRAND_LABEL[item.brand]} •••• {item.last4}
                  </span>
                  {item.is_default && (
                    <Badge tone="accent" variant="subtle">
                      {t("cards.mainBadge")}
                    </Badge>
                  )}
                  {item.is_expired && (
                    <Badge tone="warning" variant="subtle">
                      {t("cards.expiredBadge")}
                    </Badge>
                  )}
                </div>
                <span className="saved-card-meta">
                  {item.cardholder_name} · {formatCardExpiry(item.exp_month, item.exp_year)}
                </span>
              </div>

              <div className="saved-card-actions">
                {!item.is_default && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={busyId === item.card_id}
                    disabled={busyId !== null}
                    onClick={() => void handleSetMain(item.card_id)}
                  >
                    {t("cards.setMain")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={busyId === item.card_id}
                  disabled={busyId !== null}
                  onClick={() => void handleRemove(item.card_id)}
                >
                  {t("cards.remove")}
                </Button>
              </div>
            </Squircle>
          ))}
        </div>
      )}

      {adding && (
        <form className="saved-card-form" noValidate onSubmit={handleAdd}>
          <CardPayment
            card={card}
            onChange={setCard}
            errors={errors}
            disabled={busyId === "add"}
            refs={refs}
          />
          <div className="saved-card-form-actions">
            <Button type="submit" variant="solid" size="md" loading={busyId === "add"}>
              {t("cards.save")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={busyId === "add"}
              onClick={() => {
                setAdding(false);
                setCard(EMPTY_CARD);
                setTried(false);
              }}
            >
              {t("cards.cancel")}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
