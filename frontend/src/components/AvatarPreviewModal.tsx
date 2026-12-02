import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../lib/i18n";
import { UserAvatar } from "./UserAvatar";
import { Button, Squircle } from "./ui";

export interface AvatarPreviewModalProps {
  avatarUrl: string | null;
  name: string;
  email: string;
  canRecrop: boolean;
  recropLoading: boolean;
  disabled: boolean;
  onClose: () => void;
  onChangePhoto: () => void;
  onRecrop: () => void;
  onRemove: () => void;
}

export function AvatarPreviewModal({
  avatarUrl,
  name,
  email,
  canRecrop,
  recropLoading,
  disabled,
  onClose,
  onChangePhoto,
  onRecrop,
  onRemove,
}: AvatarPreviewModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="avatar-preview-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t("settings.previewTitle")}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="avatar-preview-topbar">
        <Squircle
          as="button"
          type="button"
          radius={12}
          smoothing={0.6}
          fill="rgb(255 255 255 / 0.14)"
          stroke="rgb(255 255 255 / 0.24)"
          strokeWidth={1}
          className="avatar-preview-back-btn"
          innerStyle={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.35rem",
            lineHeight: 1,
          }}
          onClick={onClose}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M10 3.5L5.5 8L10 12.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{t("settings.cropBack")}</span>
        </Squircle>
        <span className="avatar-preview-title">{t("settings.previewTitle")}</span>
        <span />
      </div>

      <div className="avatar-preview-stage" onClick={(e) => e.stopPropagation()}>
        <UserAvatar avatarUrl={avatarUrl} name={name} email={email} size="lg" className="avatar-preview-circle" />
      </div>

      <div className="avatar-preview-actions" onClick={(e) => e.stopPropagation()}>
        <Button type="button" variant="solid" size="md" disabled={disabled} onClick={onChangePhoto}>
          {t("settings.changePhoto")}
        </Button>
        {canRecrop && (
          <Button
            type="button"
            variant="outline"
            size="md"
            loading={recropLoading}
            disabled={disabled || recropLoading}
            onClick={onRecrop}
          >
            {recropLoading ? t("settings.recropLoading") : t("settings.recropIcon")}
          </Button>
        )}
        {avatarUrl && (
          <Button type="button" variant="danger" size="md" disabled={disabled} onClick={onRemove}>
            {t("settings.removeIcon")}
          </Button>
        )}
      </div>
    </div>,
    document.body,
  );
}
