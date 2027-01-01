export type MediaKind = "video" | "gif" | "image";

const VIDEO_URL_PATTERN =
  /(\.(mp4|webm|mov|m4v|ogv|ogg)($|[?#])|\/video\/upload\/|[?&](?:media|type|format)=video|#video$)/i;
const GIF_URL_PATTERN = /\.gif($|[?#])/i;
const PNG_URL_PATTERN = /\.png($|[?#])/i;
const ALLOWED_NEXT_IMAGE_HOSTS = new Set([
  "res.cloudinary.com",
  "thegokudrip.com",
  "www.thegokudrip.com",
]);

/** Determine whether a media URL points to a video, animated GIF, or static image. */
export function detectMediaKind(url: string | null | undefined): MediaKind {
  const value = (url || "").trim();
  if (!value) return "image";
  if (value.startsWith("data:video/") || VIDEO_URL_PATTERN.test(value)) {
    return "video";
  }
  if (value.startsWith("data:image/gif") || GIF_URL_PATTERN.test(value)) {
    return "gif";
  }
  return "image";
}

/** Check whether an image URL is a transparent PNG cutout. */
export function isTransparentCutoutUrl(url: string | null | undefined): boolean {
  return PNG_URL_PATTERN.test((url || "").trim());
}

/** Check whether a static image URL can safely be optimized by next/image. */
export function canUseNextImage(url: string | null | undefined): boolean {
  const value = (url || "").trim();
  if (!value || detectMediaKind(value) !== "image") return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && ALLOWED_NEXT_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
