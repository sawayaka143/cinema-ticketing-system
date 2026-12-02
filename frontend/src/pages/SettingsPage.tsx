import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "../api/client";
import { AvatarCropModal } from "../components/AvatarCropModal";
import { AvatarPreviewModal } from "../components/AvatarPreviewModal";
import { SavedCardsSection } from "../components/SavedCardsSection";
import { Status } from "../components/Layout";
import { LogOutIcon, MoonIcon, SunIcon } from "../components/TabIcons";
import { Button, Card, EmptyState, FadeIn, SegmentedPill, Skeleton, Squircle } from "../components/ui";
import { PRESET_AVATARS, UserAvatar } from "../components/UserAvatar";
import { useAuth } from "../lib/auth-context";
import {
  compressOriginalAvatar,
  fetchCorsObjectUrl,
  isSupportedAvatarFile,
} from "../lib/avatarImage";
import { LANGUAGES, type LangCode, useI18n } from "../lib/i18n";
import { uploadAvatar } from "../lib/posterUpload";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";
import { messageOf, must } from "../lib/useApi";

const KZ_CITIES = [
  "Almaty",
  "Astana",
  "Shymkent",
  "Karaganda",
  "Aktobe",
  "Atyrau",
  "Aktau",
  "Pavlodar",
  "Oskemen",
  "Semey",
  "Taraz",
  "Kostanay",
];

type CropSession =
  | { mode: "upload"; file: File; objectUrl: string }
  | { mode: "recrop"; objectUrl: string };

function ProfileForm({
  initialName,
  initialPhone,
  initialCity,
  initialAvatar,
  initialAvatarOriginal,
  email,
  hasCustomer,
  onSaved,
}: {
  initialName: string;
  initialPhone: string;
  initialCity: string;
  initialAvatar: string | null;
  initialAvatarOriginal: string | null;
  email: string;
  hasCustomer: boolean;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const cropObjectUrlRef = useRef<string | null>(null);
  const [fullName, setFullName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [city, setCity] = useState(initialCity);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatar);
  const [avatarOriginalUrl, setAvatarOriginalUrl] = useState<string | null>(
    initialAvatarOriginal,
  );
  const [cropSession, setCropSession] = useState<CropSession | null>(null);
  const [loadingRecrop, setLoadingRecrop] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const [newEmail, setNewEmail] = useState(email);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (cropObjectUrlRef.current) {
        URL.revokeObjectURL(cropObjectUrlRef.current);
        cropObjectUrlRef.current = null;
      }
    };
  }, []);

  function openCropSession(session: CropSession) {
    if (cropObjectUrlRef.current) {
      URL.revokeObjectURL(cropObjectUrlRef.current);
    }
    cropObjectUrlRef.current = session.objectUrl;
    setCropError(null);
    setCropSession(session);
  }

  function closeCropModal() {
    if (cropObjectUrlRef.current) {
      URL.revokeObjectURL(cropObjectUrlRef.current);
      cropObjectUrlRef.current = null;
    }
    setCropError(null);
    setCropSession(null);
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setStatus(null);
    if (!isSupportedAvatarFile(file)) {
      setStatus({ tone: "error", text: t("settings.iconError") });
      return;
    }
    openCropSession({ mode: "upload", file, objectUrl: URL.createObjectURL(file) });
  }

  async function onClickRecrop() {
    if (!avatarOriginalUrl || loadingRecrop || uploadingAvatar || busy) return;
    setStatus(null);
    setLoadingRecrop(true);
    try {
      const objectUrl = await fetchCorsObjectUrl(avatarOriginalUrl);
      openCropSession({ mode: "recrop", objectUrl });
    } catch {
      setStatus({ tone: "error", text: t("settings.cropLoadError") });
    } finally {
      setLoadingRecrop(false);
    }
  }

  async function onConfirmCrop(croppedBlob: Blob) {
    if (!cropSession) return;
    setUploadingAvatar(true);
    setCropError(null);
    try {
      let nextAvatarUrl: string;
      let nextOriginalUrl = avatarOriginalUrl;

      if (cropSession.mode === "upload") {
        const compressedOriginal = await compressOriginalAvatar(cropSession.file);
        [nextAvatarUrl, nextOriginalUrl] = await Promise.all([
          uploadAvatar(croppedBlob, "cropped"),
          uploadAvatar(compressedOriginal, "original"),
        ]);
      } else {
        nextAvatarUrl = await uploadAvatar(croppedBlob, "cropped");
      }

      if (hasCustomer) {
        await api
          .PATCH("/api/me/customer", {
            body:
              cropSession.mode === "upload"
                ? { avatar_url: nextAvatarUrl, avatar_original_url: nextOriginalUrl }
                : { avatar_url: nextAvatarUrl },
          })
          .then(must);
        onSaved();
        setStatus({ tone: "info", text: t("settings.profileSaved") });
      }

      setAvatarUrl(nextAvatarUrl);
      if (cropSession.mode === "upload") {
        setAvatarOriginalUrl(nextOriginalUrl);
      }
      closeCropModal();
    } catch (err) {
      setCropError(messageOf(err));
    } finally {
      setUploadingAvatar(false);
    }
  }

  const isCustomAvatar = !!avatarUrl && !avatarUrl.startsWith("preset:");

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const payload = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        city: city.trim() || null,
        avatar_url: avatarUrl,
        avatar_original_url: isCustomAvatar ? avatarOriginalUrl : null,
      };
      if (hasCustomer) {
        await api.PATCH("/api/me/customer", { body: payload }).then(must);
      } else {
        await api.POST("/api/me/customer", { body: payload }).then(must);
      }
      onSaved();
      setStatus({ tone: "info", text: t("settings.profileSaved") });
    } catch (err) {
      setStatus({ tone: "error", text: messageOf(err) });
    }
    setBusy(false);
  }

  async function updateEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newEmail.trim();
    if (!trimmed || trimmed.toLowerCase() === email.toLowerCase()) {
      setEmailStatus({ tone: "error", text: t("settings.emailUnchanged") });
      return;
    }
    setEmailBusy(true);
    setEmailStatus(null);
    const { error } = await supabase.auth.updateUser({ email: trimmed });
    if (error) {
      setEmailStatus({ tone: "error", text: error.message });
    } else {
      setEmailStatus({ tone: "info", text: t("settings.emailSent", { email: trimmed }) });
    }
    setEmailBusy(false);
  }

  return (
    <Card as="section" elevated className="settings-card">
      <h2>{t("settings.profile")}</h2>

      <form className="form settings-form" onSubmit={saveProfile}>
        <div className="avatar-editor">
          <button
            type="button"
            className="avatar-trigger"
            disabled={uploadingAvatar || loadingRecrop || busy}
            aria-label={t("settings.previewTitle")}
            onClick={() => setPreviewOpen(true)}
          >
            <UserAvatar avatarUrl={avatarUrl} name={fullName} email={email} size="lg" />
            <span className="avatar-trigger-badge" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
            </span>
          </button>
          <div className="avatar-editor-buttons">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={onPickFile}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={uploadingAvatar}
              disabled={uploadingAvatar || loadingRecrop || busy}
              onClick={() => fileRef.current?.click()}
            >
              {t("settings.uploadIcon")}
            </Button>
            {isCustomAvatar && avatarOriginalUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={loadingRecrop}
                disabled={uploadingAvatar || loadingRecrop || busy}
                onClick={onClickRecrop}
              >
                {loadingRecrop ? t("settings.recropLoading") : t("settings.recropIcon")}
              </Button>
            )}
            {avatarUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploadingAvatar || loadingRecrop || busy}
                onClick={() => {
                  setAvatarUrl(null);
                  setAvatarOriginalUrl(null);
                }}
              >
                {t("settings.removeIcon")}
              </Button>
            )}
          </div>
        </div>

        <div className="avatar-presets-grid" role="group" aria-label={t("settings.presetsLabel")}>
          {PRESET_AVATARS.map((preset) => {
            const active = avatarUrl === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn${active ? " preset-btn-active" : ""}`}
                aria-pressed={active}
                aria-label={preset.label}
                title={preset.label}
                onClick={() => {
                  setAvatarUrl(preset.id);
                  setAvatarOriginalUrl(null);
                }}
              >
                <UserAvatar avatarUrl={preset.id} size="sm" />
              </button>
            );
          })}
        </div>

        <div className="settings-fields">
          <label>
            {t("settings.fullName")}
            <Squircle
              radius={12}
              fill="var(--surface-elevated)"
              stroke="var(--border-control)"
              strokeWidth={1}
              className="squircle-input-wrap"
            >
              <input
                name="full_name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                required
                maxLength={100}
              />
            </Squircle>
          </label>
          <label>
            {t("settings.phone")}
            <Squircle
              radius={12}
              fill="var(--surface-elevated)"
              stroke="var(--border-control)"
              strokeWidth={1}
              className="squircle-input-wrap"
            >
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("settings.phonePlaceholder")}
                autoComplete="tel"
                maxLength={30}
              />
            </Squircle>
          </label>
          <label>
            {t("settings.city")}
            <Squircle
              radius={12}
              fill="var(--surface-elevated)"
              stroke="var(--border-control)"
              strokeWidth={1}
              className="squircle-input-wrap"
            >
              <input
                name="city"
                list="kz-cities"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t("settings.cityPlaceholder")}
                autoComplete="address-level2"
                maxLength={60}
              />
            </Squircle>
            <datalist id="kz-cities">
              {KZ_CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
        </div>

        <div className="settings-submit">
          <Button type="submit" variant="solid" size="md" loading={busy} disabled={busy}>
            {busy ? t("settings.saving") : t("settings.saveProfile")}
          </Button>
        </div>
        {status && <Status tone={status.tone}>{status.text}</Status>}
      </form>

      <hr className="settings-divider" />

      <form className="form settings-form" onSubmit={updateEmail}>
        <label>
          {t("settings.emailSection")}
          <Squircle
            radius={12}
            fill="var(--surface-elevated)"
            stroke="var(--border-control)"
            strokeWidth={1}
            className="squircle-input-wrap"
          >
            <input
              name="email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </Squircle>
        </label>
        <p className="settings-hint">{t("settings.emailDesc")}</p>
        <div className="settings-submit">
          <Button type="submit" variant="outline" size="md" loading={emailBusy} disabled={emailBusy}>
            {t("settings.updateEmail")}
          </Button>
        </div>
        {emailStatus && <Status tone={emailStatus.tone}>{emailStatus.text}</Status>}
      </form>

      {previewOpen && (
        <AvatarPreviewModal
          avatarUrl={avatarUrl}
          name={fullName}
          email={email}
          canRecrop={Boolean(isCustomAvatar && avatarOriginalUrl)}
          recropLoading={loadingRecrop}
          disabled={uploadingAvatar || busy}
          onClose={() => setPreviewOpen(false)}
          onChangePhoto={() => {
            setPreviewOpen(false);
            fileRef.current?.click();
          }}
          onRecrop={() => {
            setPreviewOpen(false);
            void onClickRecrop();
          }}
          onRemove={() => {
            setAvatarUrl(null);
            setAvatarOriginalUrl(null);
            setPreviewOpen(false);
          }}
        />
      )}

      {cropSession && (
        <AvatarCropModal
          key={cropSession.objectUrl}
          imageSrc={cropSession.objectUrl}
          saving={uploadingAvatar}
          error={cropError}
          onCancel={closeCropModal}
          onConfirm={onConfirmCrop}
        />
      )}
    </Card>
  );
}

export function SettingsPage() {
  const { session, ready, me, meReady, refreshMe } = useAuth();
  const { mode, setMode } = useTheme();
  const { lang, setLang, t } = useI18n();

  const customer = me?.customer;
  const email = session?.user.email ?? "";
  const profileKey = `${session?.user.id ?? "anon"}:${customer?.customer_id ?? "none"}`;

  const appearanceOptions = [
    {
      value: "light" as const,
      label: (
        <>
          <SunIcon />
          <span>{t("settings.themeLight")}</span>
        </>
      ),
    },
    {
      value: "dark" as const,
      label: (
        <>
          <MoonIcon />
          <span>{t("settings.themeDark")}</span>
        </>
      ),
    },
  ];

  const languageOptions = LANGUAGES.map((l) => ({
    value: l.code as LangCode,
    label: l.short,
    ariaLabel: l.name,
  }));

  return (
    <div className="settings-page">
      <FadeIn direction="up" delay={0}>
        <div className="settings-head">
          <h1>{t("settings.title")}</h1>
        </div>
      </FadeIn>

      <FadeIn direction="up" delay={40}>
        {!ready || (session && !meReady) ? (
          <Card as="section" elevated className="settings-card" aria-busy="true">
            <Skeleton width="8rem" height="1.5rem" radius={6} />
            <Skeleton width="100%" height="4rem" radius={12} style={{ marginTop: "0.75rem" }} />
            <Skeleton width="100%" height="3rem" radius={10} style={{ marginTop: "0.75rem" }} />
          </Card>
        ) : session ? (
          <ProfileForm
            key={profileKey}
            initialName={
              customer?.full_name ??
              (session.user.user_metadata?.full_name as string | undefined) ??
              ""
            }
            initialPhone={customer?.phone ?? ""}
            initialCity={customer?.city ?? ""}
            initialAvatar={customer?.avatar_url ?? null}
            initialAvatarOriginal={customer?.avatar_original_url ?? null}
            email={email}
            hasCustomer={!!customer}
            onSaved={refreshMe}
          />
        ) : (
          <EmptyState
            title={t("settings.signInPromptTitle")}
            description={t("settings.signInPromptDesc")}
            action={
              <Button as={Link} to="/login" variant="solid" size="md">
                {t("nav.login")}
              </Button>
            }
          />
        )}
      </FadeIn>

      {session && (
        <FadeIn direction="up" delay={60}>
          <SavedCardsSection hasCustomer={!!customer} />
        </FadeIn>
      )}

      <FadeIn direction="up" delay={80}>
        <Card as="section" elevated className="settings-card">
          <h2>{t("settings.preferences")}</h2>
          <div className="settings-pref-group">
            <div className="settings-pref-row">
              <span className="settings-pref-label">{t("settings.appearance")}</span>
              <SegmentedPill
                value={mode}
                options={appearanceOptions}
                onChange={setMode}
                ariaLabel={t("settings.appearance")}
              />
            </div>
            <div className="settings-pref-row">
              <span className="settings-pref-label">{t("settings.language")}</span>
              <SegmentedPill
                value={lang}
                options={languageOptions}
                onChange={setLang}
                ariaLabel={t("nav.language")}
              />
            </div>
          </div>
        </Card>
      </FadeIn>

      {session && (
        <FadeIn direction="up" delay={120}>
          <div className="settings-logout-wrap">
            <Button
              variant="danger"
              size="md"
              icon={<LogOutIcon />}
              onClick={() => supabase.auth.signOut()}
            >
              {t("nav.logout")}
            </Button>
          </div>
        </FadeIn>
      )}
    </div>
  );
}
