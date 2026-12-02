const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const CROPPED_SIZE = 256;
const ORIGINAL_MAX_DIM = 1600;
const ORIGINAL_MAX_BYTES = 5 * 1024 * 1024;

export interface AvatarCropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  viewportSize: number;
}

export function isSupportedAvatarFile(file: File): boolean {
  return ACCEPTED_TYPES.has(file.type);
}

export function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

/** Fetch an existing public image URL via CORS into a local Object URL so canvas export stays untainted. */
export async function fetchCorsObjectUrl(url: string): Promise<string> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) {
    throw new Error(`Could not fetch original image (${res.status})`);
  }
  const blob = await res.blob();
  if (!blob.type.startsWith("image/")) {
    throw new Error("Original avatar is not a valid image");
  }
  return URL.createObjectURL(blob);
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  quality: number,
  maxBytes?: number,
): Promise<Blob> {
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp" && (!maxBytes || webp.size <= maxBytes)) {
    return webp;
  }
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("Could not encode image");
  return jpeg;
}

/**
 * Downscale oversized original images (> 1600px on longest side) and compress to WebP/JPEG
 * before uploading, keeping plenty of resolution for future re-crops while shrinking storage size.
 */
export async function compressOriginalAvatar(file: File): Promise<Blob> {
  if (!isSupportedAvatarFile(file)) {
    throw new Error("Choose a JPEG, PNG or WebP image");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageFromUrl(url);
    const maxSide = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = maxSide > ORIGINAL_MAX_DIM ? ORIGINAL_MAX_DIM / maxSide : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = await encodeCanvas(canvas, 0.88, ORIGINAL_MAX_BYTES);
    if (scale === 1 && file.size <= ORIGINAL_MAX_BYTES && compressed.size >= file.size) {
      return file;
    }
    return compressed;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function clampCropOffsets(
  imgWidth: number,
  imgHeight: number,
  viewportSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): { offsetX: number; offsetY: number; dispW: number; dispH: number; scale: number } {
  const safeViewport = Math.max(1, viewportSize);
  const safeMinDim = Math.max(1, Math.min(imgWidth, imgHeight));
  const scale = (safeViewport / safeMinDim) * zoom;
  const dispW = imgWidth * scale;
  const dispH = imgHeight * scale;
  const maxX = Math.max(0, (dispW - safeViewport) / 2);
  const maxY = Math.max(0, (dispH - safeViewport) / 2);
  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)),
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)),
    dispW,
    dispH,
    scale,
  };
}

/** Render the user's selected circular/square crop region to a 256x256 WebP/JPEG Blob. */
export async function renderCroppedAvatar(
  img: HTMLImageElement,
  crop: AvatarCropState,
): Promise<Blob> {
  const { offsetX, offsetY, dispW, dispH, scale } = clampCropOffsets(
    img.naturalWidth,
    img.naturalHeight,
    crop.viewportSize,
    crop.zoom,
    crop.offsetX,
    crop.offsetY,
  );
  const sx = (dispW / 2 - crop.viewportSize / 2 - offsetX) / scale;
  const sy = (dispH / 2 - crop.viewportSize / 2 - offsetY) / scale;
  const sw = crop.viewportSize / scale;
  const sh = crop.viewportSize / scale;

  const canvas = document.createElement("canvas");
  canvas.width = CROPPED_SIZE;
  canvas.height = CROPPED_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, CROPPED_SIZE, CROPPED_SIZE);

  return encodeCanvas(canvas, 0.85, 180_000);
}
