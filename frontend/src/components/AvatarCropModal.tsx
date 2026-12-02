import {
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { clampCropOffsets, renderCroppedAvatar } from "../lib/avatarImage";
import { useI18n } from "../lib/i18n";
import { Button, Card, Skeleton } from "./ui";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export interface AvatarCropModalProps {
  imageSrc: string;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (croppedBlob: Blob) => Promise<void> | void;
}

export function AvatarCropModal({
  imageSrc,
  saving,
  error,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);

  const [viewportSize, setViewportSize] = useState(260);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel, saving]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const side = Math.min(el.clientWidth, el.clientHeight);
      if (side > 0) {
        setViewportSize(Math.max(160, Math.round(side * 0.84)));
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const clamped = naturalSize
    ? clampCropOffsets(
        naturalSize.w,
        naturalSize.h,
        viewportSize,
        zoom,
        offset.x,
        offset.y,
      )
    : null;

  function applyZoom(nextZoomRaw: number) {
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoomRaw));
    if (!naturalSize) {
      setZoom(nextZoom);
      return;
    }
    const ratio = nextZoom / zoom;
    const next = clampCropOffsets(
      naturalSize.w,
      naturalSize.h,
      viewportSize,
      nextZoom,
      offset.x * ratio,
      offset.y * ratio,
    );
    setZoom(nextZoom);
    setOffset({ x: next.offsetX, y: next.offsetY });
  }

  function panBy(dx: number, dy: number) {
    if (!naturalSize) return;
    const next = clampCropOffsets(
      naturalSize.w,
      naturalSize.h,
      viewportSize,
      zoom,
      offset.x + dx,
      offset.y + dy,
    );
    setOffset({ x: next.offsetX, y: next.offsetY });
  }

  function pointerDistance(map: Map<number, { x: number; y: number }>): number | null {
    if (map.size < 2) return null;
    const [a, b] = Array.from(map.values());
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!naturalSize || saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      setDragging(true);
      pinchDistRef.current = null;
    } else if (pointersRef.current.size === 2) {
      pinchDistRef.current = pointerDistance(pointersRef.current);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev || !naturalSize || saving) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const dist = pointerDistance(pointersRef.current);
      if (dist && pinchDistRef.current && pinchDistRef.current > 0) {
        applyZoom(zoom * (dist / pinchDistRef.current));
      }
      pinchDistRef.current = dist;
    } else {
      panBy(dx, dy);
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setDragging(false);
    }
  }

  function onWheel(e: WheelEvent<HTMLDivElement>) {
    if (!naturalSize || saving) return;
    e.preventDefault();
    applyZoom(zoom - e.deltaY * 0.0018);
  }

  function onStageKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!naturalSize || saving) return;
    const step = 12;
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        panBy(-step, 0);
        break;
      case "ArrowRight":
        e.preventDefault();
        panBy(step, 0);
        break;
      case "ArrowUp":
        e.preventDefault();
        panBy(0, -step);
        break;
      case "ArrowDown":
        e.preventDefault();
        panBy(0, step);
        break;
      case "+":
      case "=":
        e.preventDefault();
        applyZoom(zoom + 0.15);
        break;
      case "-":
      case "_":
        e.preventDefault();
        applyZoom(zoom - 0.15);
        break;
    }
  }

  async function handleConfirm() {
    const img = imgRef.current;
    if (!img || !naturalSize || saving) return;
    setLocalError(null);
    try {
      const blob = await renderCroppedAvatar(img, {
        zoom,
        offsetX: clamped?.offsetX ?? 0,
        offsetY: clamped?.offsetY ?? 0,
        viewportSize,
      });
      await onConfirm(blob);
    } catch (err) {
      setLocalError(err instanceof Error && err.message ? err.message : t("settings.iconError"));
    }
  }

  const displayError = error ?? localError;
  const isDirty = zoom !== MIN_ZOOM || offset.x !== 0 || offset.y !== 0;

  function handleReset() {
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  }

  return createPortal(
    <div
      className="avatar-crop-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel();
      }}
    >
      <Card
        as="div"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-crop-title"
        radius={20}
        elevated
        className="avatar-crop-dialog"
      >
        <div className="avatar-crop-header">
          <div className="avatar-crop-topbar">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="avatar-crop-back"
              disabled={saving}
              onClick={onCancel}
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
            </Button>
            <h2 id="avatar-crop-title">{t("settings.cropTitle")}</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="avatar-crop-reset-mobile"
              disabled={!isDirty || saving}
              onClick={handleReset}
            >
              {t("settings.cropReset")}
            </Button>
          </div>
          <p className="avatar-crop-hint avatar-crop-hint-desktop">{t("settings.cropHint")}</p>
          <p className="avatar-crop-hint avatar-crop-hint-mobile">{t("settings.cropHintMobile")}</p>
        </div>

        <div
          ref={stageRef}
          className={`avatar-crop-stage${dragging ? " is-dragging" : ""}`}
          tabIndex={0}
          aria-label={t("settings.cropTitle")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onKeyDown={onStageKeyDown}
        >
          {!naturalSize && <Skeleton width="100%" height="100%" radius={8} />}
          <img
            src={imageSrc}
            alt=""
            draggable={false}
            className="avatar-crop-img"
            style={
              clamped
                ? {
                    width: `${clamped.dispW}px`,
                    height: `${clamped.dispH}px`,
                    transform: `translate(calc(-50% + ${clamped.offsetX}px), calc(-50% + ${clamped.offsetY}px))`,
                    opacity: 1,
                  }
                : { opacity: 0 }
            }
            onLoad={(e) => {
              const img = e.currentTarget;
              imgRef.current = img;
              setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
            }}
            onError={() => setLocalError(t("settings.iconError"))}
          />
          <div
            className="avatar-crop-mask"
            style={{ width: `${viewportSize}px`, height: `${viewportSize}px` }}
            aria-hidden="true"
          />
        </div>

        <div className="avatar-crop-controls">
          <div className="avatar-crop-controls-top">
            <span className="avatar-crop-zoom-label">
              <span>{t("settings.cropZoom")}</span>
              <span className="avatar-crop-zoom-value">{zoom.toFixed(1)}×</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!isDirty || saving}
              onClick={handleReset}
            >
              {t("settings.cropReset")}
            </Button>
          </div>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            aria-label={t("settings.cropZoom")}
            disabled={!naturalSize || saving}
            onChange={(e) => applyZoom(Number(e.target.value))}
            className="avatar-crop-slider"
          />
        </div>

        {displayError && <p className="avatar-crop-error">{displayError}</p>}

        <div className="avatar-crop-actions">
          <Button
            type="button"
            variant="outline"
            size="md"
            className="avatar-crop-cancel-desktop"
            disabled={saving}
            onClick={onCancel}
          >
            {t("settings.cropCancel")}
          </Button>
          <Button
            type="button"
            variant="solid"
            size="md"
            className="avatar-crop-save-btn"
            loading={saving}
            disabled={!naturalSize || saving}
            onClick={handleConfirm}
          >
            {saving ? t("settings.cropSaving") : t("settings.cropApply")}
          </Button>
        </div>
      </Card>
    </div>,
    document.body,
  );
}
