import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api/client";
import { type CardFieldRefs, CardPayment } from "../components/CardPayment";
import { KaspiQr } from "../components/KaspiQr";
import { Status } from "../components/Layout";
import { Button, Card, EmptyState, ErrorState, FadeIn, Skeleton } from "../components/ui";
import { Badge, Squircle } from "../components/ui";
import type { SavedCard } from "../components/SavedCardsSection";
import "../components/saved-cards.css";
import { useAuth } from "../lib/auth-context";
import { BUNDLE_LABEL_KEY, BUNDLE_PCT } from "../lib/bundles";
import "../components/bundle-hint.css";
import {
  BRAND_LABEL,
  type CardInput,
  EMPTY_CARD,
  formatCardExpiry,
  toSavedCardPayload,
  validateCard,
} from "../lib/card";
import { type Booking, clock, price, when } from "../lib/format";
import { type TranslationKey, useI18n } from "../lib/i18n";
import { messageOf, must, statusOf, useApi } from "../lib/useApi";
import { useCountdown } from "../lib/useCountdown";

const STATUS_TITLE_KEY: Record<Booking["status"], TranslationKey> = {
  pending: "booking.statusTitle.pending",
  paid: "booking.statusTitle.paid",
  cancelled: "booking.statusTitle.cancelled",
  expired: "booking.statusTitle.expired",
};

const TICKET_TYPE_KEY: Record<string, TranslationKey> = {
  adult: "ticket.adult",
  student: "ticket.student",
  child: "ticket.child",
  staff: "ticket.staff",
};

/** One booking: the live hold (countdown, total, cancel) or its final state. */
export function BookingPage() {
  const bookingId = Number(useParams().id);
  const { session, ready } = useAuth();
  const { t } = useI18n();
  const [reload, setReload] = useState(0);
  const page = useApi(
    () => api.GET("/api/bookings/{booking_id}", { params: { path: { booking_id: bookingId } } }).then(must),
    `${bookingId}:${reload}:${session ? 1 : 0}`,
    undefined,
    // Wait for the session: without a token the API can only answer 401.
    { enabled: ready && session !== null },
  );

  if (!ready) {
    return (
      <Card as="section" elevated className="panel" aria-busy="true">
        <Skeleton width="7rem" height="1rem" radius={6} />
        <Skeleton width="16rem" height="2rem" radius={8} style={{ marginTop: "0.5rem" }} />
        <Skeleton width="100%" height="8rem" radius={10} style={{ marginTop: "1.5rem" }} />
      </Card>
    );
  }

  if (!session) {
    return (
      <FadeIn direction="up">
        <EmptyState
          title={t("booking.loginTitle")}
          description={t("booking.loginDesc")}
          action={
            <Button as={Link} to={`/login?next=${encodeURIComponent(`/bookings/${bookingId}`)}`} variant="solid">
              {t("nav.login")}
            </Button>
          }
        />
      </FadeIn>
    );
  }

  if (page.state === "loading") {
    return (
      <Card as="section" elevated className="panel" aria-busy="true">
        <Skeleton width="7rem" height="1rem" radius={6} />
        <Skeleton width="16rem" height="2rem" radius={8} style={{ marginTop: "0.5rem" }} />
        <Skeleton width="100%" height="8rem" radius={10} style={{ marginTop: "1.5rem" }} />
      </Card>
    );
  }

  if (page.state === "error") {
    return (
      <FadeIn direction="up">
        <ErrorState
          title={t("booking.loadErrorTitle")}
          message={t("booking.loadErrorMsg")}
          details={page.message}
          onRetry={page.reload}
        />
      </FadeIn>
    );
  }

  return <BookingView key={reload} booking={page.data} refresh={() => setReload((n) => n + 1)} />;
}

function BookingView({ booking: initial, refresh }: { booking: Booking; refresh: () => void }) {
  const navigate = useNavigate();
  const { t, locale } = useI18n();
  const [booking, setBooking] = useState(initial);
  const [busyAction, setBusyAction] = useState<"pay" | "cancel" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [kaspi, setKaspi] = useState(false);
  const left = useCountdown(booking.status === "pending" ? booking.seconds_left : 0);

  // The hold ran out on screen: ask the API, which marks it expired and frees the seats.
  useEffect(() => {
    // Only when it counted down here, so a stale "0 seconds left" answer can't loop.
    if (booking.status === "pending" && initial.seconds_left > 0 && left === 0) refresh();
  }, [booking.status, initial.seconds_left, left, refresh]);

  const path = { params: { path: { booking_id: booking.booking_id } } };
  // From the first load: a cancelled or expired booking comes back without tickets.
  const screeningId = initial.tickets[0]?.screening_id;
  const cardsState = useApi(() => api.GET("/api/me/cards").then(must), "me-cards");
  const savedCards = cardsState.state === "ready" ? cardsState.data : [];

  async function pay(
    method: "card" | "kaspi",
    simulateDecline: boolean,
    options?: { savedCardId?: number; saveCard?: CardInput | null },
  ) {
    setBusyAction("pay");
    setMessage(null);
    try {
      const body = {
        method,
        simulate_decline: simulateDecline,
        saved_card_id: options?.savedCardId ?? null,
      };
      const paid = await api
        .POST("/api/bookings/{booking_id}/pay", { ...path, body })
        .then(must);
      if (options?.saveCard) {
        try {
          await api
            .POST("/api/me/cards", { body: toSavedCardPayload(options.saveCard) })
            .then(must);
        } catch {
          // Ignore 409 duplicate or non-blocking save errors after payment succeeded.
        }
      }
      setBooking(paid);
    } catch (err) {
      const status = statusOf(err);
      // 402: declined, the hold stays, so the customer can try again. 409: hold expired or already paid.
      setMessage(status === 402 ? `${messageOf(err)}.` : messageOf(err));
      if (status === 409) refresh();
    }
    setBusyAction(null);
  }

  async function cancel() {
    setBusyAction("cancel");
    setMessage(null);
    try {
      setBooking(await api.POST("/api/bookings/{booking_id}/cancel", path).then(must));
    } catch (err) {
      setMessage(messageOf(err));
      if (statusOf(err) === 409) refresh();
    }
    setBusyAction(null);
  }

  return (
    <>
      <FadeIn direction="up">
        <Card as="section" elevated className={`panel${booking.status === "pending" ? " booking-pending-panel" : ""}`}>
          <p className="kicker">{t("bookings.bookingNumber", { id: booking.booking_id })}</p>
          <h1>{t(STATUS_TITLE_KEY[booking.status])}</h1>

          {booking.status === "pending" && (
            <>
              <p className={`countdown${left <= 60 ? " urgent" : ""}`} role="timer" aria-live="off">
                {t("booking.heldFor")} <b>{clock(left)}</b>
              </p>
              {left === 60 && (
                <span className="sr-only" aria-live="polite">
                  {t("booking.heldFor")} 1:00
                </span>
              )}
            </>
          )}

          <Tickets booking={booking} />

          {booking.status === "pending" && kaspi && (
            <KaspiQr
              booking={booking}
              onPaid={(latest) => {
                setKaspi(false);
                setBooking(latest);
              }}
              onBack={() => {
                setMessage(null);
                setKaspi(false);
              }}
            />
          )}

          {booking.status === "pending" && !kaspi && (
            <PayForm
              busyAction={busyAction}
              total={booking.total_amount}
              savedCards={savedCards}
              onPay={(method, decline, options) => {
                if (method === "kaspi") {
                  setMessage(null);
                  setKaspi(true);
                } else {
                  void pay(method, decline, options);
                }
              }}
              onCancel={cancel}
            />
          )}

          {booking.status === "paid" && <PaidTickets booking={booking} />}

          {booking.status === "paid" && booking.can_cancel && (
            <CancelPaid booking={booking} busy={busyAction === "cancel"} onConfirm={cancel} />
          )}

          {(booking.status === "cancelled" || booking.status === "expired") && (
            <div className="booking-ended-actions">
              <p className="muted">
                {booking.status === "expired" ? t("booking.expiredHint") : t("booking.cancelledHint")}
                {booking.refunded_at && <> {t("booking.refundedAt", { when: when(booking.refunded_at, locale) })}</>}
              </p>
              {screeningId ? (
                <Button variant="solid" onClick={() => navigate(`/screenings/${screeningId}`)}>
                  {t("booking.pickAgain")}
                </Button>
              ) : (
                <Button as={Link} to="/" variant="solid">
                  {t("booking.backHome")}
                </Button>
              )}
            </div>
          )}

          {message && <Status tone="error">{message}</Status>}
        </Card>
      </FadeIn>

      {booking.status === "pending" && (
        <div className="mobile-hold-bar" aria-hidden="true">
          <div className="mobile-basket-summary">
            <span className="mobile-basket-count">
              {booking.tickets.map((tk) => `${tk.row_label}${tk.seat_number}`).join(", ")}
            </span>
            <b className="mobile-basket-price">{price(booking.total_amount)}</b>
          </div>
          <div className={`mobile-hold-timer${left <= 60 ? " urgent" : ""}`}>
            <span className="mobile-hold-label">{t("booking.heldFor")}</span>
            <b>{clock(left)}</b>
          </div>
        </div>
      )}
    </>
  );
}

function defaultCardSelection(savedCards: SavedCard[]): number | "new" | null {
  const valid = savedCards.filter((c) => !c.is_expired);
  const main = valid.find((c) => c.is_default);
  if (main) return main.card_id;
  if (valid.length === 1) return valid[0].card_id;
  if (valid.length > 1) return null;
  return "new";
}

function PayForm({
  busyAction,
  total,
  savedCards,
  onPay,
  onCancel,
}: {
  busyAction: "pay" | "cancel" | null;
  total: string;
  savedCards: SavedCard[];
  onPay: (
    method: "card" | "kaspi",
    simulateDecline: boolean,
    options?: { savedCardId?: number; saveCard?: CardInput | null },
  ) => void;
  onCancel: () => void;
}) {
  const busy = busyAction !== null;
  const { t } = useI18n();
  const [method, setMethod] = useState<"card" | "kaspi">("card");
  const [decline, setDecline] = useState(false);
  const [pickedCard, setPickedCard] = useState<number | "new" | undefined>(undefined);
  const [selectionError, setSelectionError] = useState(false);
  const [saveNewCard, setSaveNewCard] = useState(false);
  // Card details live only in this form: the API is told the method, never the card.
  const [card, setCard] = useState<CardInput>(EMPTY_CARD);
  const [tried, setTried] = useState(false);
  const refs: CardFieldRefs = {
    number: useRef(null),
    name: useRef(null),
    expiry: useRef(null),
    cvc: useRef(null),
  };

  const selectedCard = pickedCard !== undefined ? pickedCard : defaultCardSelection(savedCards);

  // Errors appear after the first pay attempt, then follow the typing.
  const errors = tried ? validateCard(card) : {};
  const usingNewCard = savedCards.length === 0 || selectedCard === "new";

  function submit() {
    if (method === "card") {
      if (!usingNewCard) {
        if (typeof selectedCard !== "number") {
          setSelectionError(true);
          return;
        }
        onPay("card", decline, { savedCardId: selectedCard });
        return;
      }
      const found = validateCard(card);
      const first = (Object.keys(EMPTY_CARD) as (keyof CardInput)[]).find((key) => found[key]);
      if (first) {
        setTried(true);
        refs[first].current?.focus();
        return;
      }
      onPay("card", decline, { saveCard: saveNewCard ? card : null });
      return;
    }
    onPay(method, decline);
  }

  return (
    <form
      className="pay"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset>
        <legend>{t("booking.payWith")}</legend>
        {(["card", "kaspi"] as const).map((m) => (
          <label key={m} className="choice">
            <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />
            {m === "card" ? t("booking.bankCard") : t("booking.kaspi")}
          </label>
        ))}
      </fieldset>
      {method === "card" ? (
        <>
          {savedCards.length > 0 && (
            <div className="checkout-saved-cards" role="radiogroup" aria-label={t("cards.title")}>
              <p className="muted small" style={{ margin: 0 }}>
                {selectedCard === null ? t("cards.selectPrompt") : t("cards.checkoutSavedInfo")}
              </p>
              {savedCards.map((item) => {
                const isSelected = selectedCard === item.card_id;
                return (
                  <Squircle
                    key={item.card_id}
                    as="label"
                    radius={12}
                    className={`checkout-card-option${isSelected ? " is-selected" : ""}${
                      item.is_expired ? " is-disabled" : ""
                    }`}
                  >
                    <span className="checkout-card-option-left">
                      <input
                        type="radio"
                        name="saved-card"
                        disabled={busy || item.is_expired}
                        checked={isSelected}
                        onChange={() => {
                          setPickedCard(item.card_id);
                          setSelectionError(false);
                        }}
                      />
                      <span>
                        <strong>
                          {BRAND_LABEL[item.brand]} •••• {item.last4}
                        </strong>{" "}
                        <span className="muted small">
                          {formatCardExpiry(item.exp_month, item.exp_year)}
                        </span>
                      </span>
                    </span>
                    <span>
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
                    </span>
                  </Squircle>
                );
              })}

              <Squircle
                as="label"
                radius={12}
                className={`checkout-card-option${selectedCard === "new" ? " is-selected" : ""}`}
              >
                <span className="checkout-card-option-left">
                  <input
                    type="radio"
                    name="saved-card"
                    disabled={busy}
                    checked={selectedCard === "new"}
                    onChange={() => {
                      setPickedCard("new");
                      setSelectionError(false);
                    }}
                  />
                  <span>{t("cards.useAnother")}</span>
                </span>
              </Squircle>

              {selectionError && (
                <p className="card-error" role="alert">
                  {t("cards.selectRequired")}
                </p>
              )}
            </div>
          )}

          {usingNewCard && (
            <>
              <CardPayment card={card} onChange={setCard} errors={errors} disabled={busy} refs={refs} />
              <label className="choice small">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={saveNewCard}
                  onChange={(e) => setSaveNewCard(e.target.checked)}
                />
                {t("cards.saveForLater")}
              </label>
            </>
          )}

          <label className="choice muted small">
            <input type="checkbox" checked={decline} onChange={(e) => setDecline(e.target.checked)} />
            {t("booking.demoDecline")}
          </label>
        </>
      ) : (
        <>
          <p className="muted small">{t("booking.kaspiHint")}</p>
          <p className="muted small">{t("booking.simulatedNote")}</p>
        </>
      )}
      <div className="actions">
        <Button type="submit" variant="solid" loading={busyAction === "pay"} disabled={busy}>
          {busyAction === "pay"
            ? t("booking.processingPayment")
            : method === "kaspi"
              ? t("booking.showKaspiQr")
              : t("booking.payAmount", { amount: price(total) })}
        </Button>
        <Button type="button" variant="ghost" loading={busyAction === "cancel"} disabled={busy} onClick={onCancel}>
          {t("booking.cancelFree")}
        </Button>
      </div>
    </form>
  );
}

/**
 * A paid booking can be cancelled whole until the screening starts and before anyone has entered
 * with its QR code (the API says so in `can_cancel`). Two steps, so it can't happen by accident.
 */
function CancelPaid({ booking, busy, onConfirm }: { booking: Booking; busy: boolean; onConfirm: () => void }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <div className="booking-cancel">
        <p className="muted small">{t("booking.cancelPaidHint")}</p>
        <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
          {t("booking.cancelPaid")}
        </Button>
      </div>
    );
  }
  return (
    <div className="booking-cancel booking-cancel-confirm" role="alertdialog" aria-labelledby="cancel-title">
      <p>
        <b id="cancel-title">{t("booking.cancelConfirmTitle")}</b>{" "}
        {t("booking.cancelConfirmText", { count: booking.tickets.length, total: price(booking.total_amount) })}
      </p>
      <div className="booking-cancel-actions">
        <Button variant="solid" size="sm" className="danger" loading={busy} onClick={onConfirm}>
          {t("booking.cancelConfirmYes")}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setAsking(false)}>
          {t("booking.cancelKeep")}
        </Button>
      </div>
    </div>
  );
}

function PaidTickets({ booking }: { booking: Booking }) {
  const { locale, t } = useI18n();
  return (
    <div className="paid">
      <QrCode bookingId={booking.booking_id} />
      <div>
        <p>{t("booking.showCodeHint")}</p>
        {booking.checked_in_at && <p className="muted">{t("booking.checkedInAt", { when: when(booking.checked_in_at, locale) })}</p>}
        <Link to="/me/bookings">{t("booking.allMyBookings")}</Link>
      </div>
    </div>
  );
}

/** The QR image needs the login token, so it is fetched as a blob instead of a plain image URL. */
function QrCode({ bookingId }: { bookingId: number }) {
  const { t } = useI18n();
  const qr = useApi(async () => {
    const res = await api.GET("/api/bookings/{booking_id}/qr.png", {
      params: { path: { booking_id: bookingId } },
      parseAs: "blob",
    });
    if (!res.data) throw new Error("Could not load the QR code");
    const blob = res.data;
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read the QR code"));
      reader.readAsDataURL(blob);
    });
  }, bookingId);

  if (qr.state === "loading") return <Skeleton width={200} height={200} radius={12} />;
  if (qr.state === "error") {
    return (
      <ErrorState
        title={t("booking.qrErrorTitle")}
        message={qr.message}
        onRetry={qr.reload}
      />
    );
  }
  return <img className="qr" src={qr.data} alt={`QR code for booking ${bookingId}`} width={200} height={200} />;
}

function Tickets({ booking }: { booking: Booking }) {
  const { t } = useI18n();
  if (booking.tickets.length === 0) return null;
  return (
    <table className="tickets">
      <thead>
        <tr>
          <th scope="col">{t("booking.colSeat")}</th>
          <th scope="col">{t("booking.colTicket")}</th>
          <th scope="col" className="num">
            {t("booking.colPrice")}
          </th>
        </tr>
      </thead>
      <tbody>
        {booking.tickets.map((tk) => (
          <tr key={tk.ticket_id}>
            <td>{t("screening.rowSeat", { row: tk.row_label, seat: tk.seat_number })}</td>
            <td className="cap">
              {TICKET_TYPE_KEY[tk.ticket_type] ? t(TICKET_TYPE_KEY[tk.ticket_type]) : tk.ticket_type}
            </td>
            <td className="num">{price(tk.price)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {booking.bundle && Number(booking.bundle_saving) > 0 && (
          <tr className="bundle-row">
            <th scope="row" colSpan={2}>
              {t(BUNDLE_LABEL_KEY[booking.bundle])} −{BUNDLE_PCT[booking.bundle]}%
            </th>
            <td className="num">−{price(booking.bundle_saving)}</td>
          </tr>
        )}
        <tr>
          <th scope="row" colSpan={2}>
            {t("booking.total")}
          </th>
          <td className="num">
            <b>{price(booking.total_amount)}</b>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
