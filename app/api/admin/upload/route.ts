import crypto from "crypto";
import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { requireAdminSession } from "@/lib/auth/session";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

const STATIC_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const GIF_TYPES = new Set(["image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

const EXTENSION_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

function resolveMediaMime(file: File): string {
  const rawType = (file.type || "").toLowerCase().trim();
  if (
    STATIC_IMAGE_TYPES.has(rawType) ||
    GIF_TYPES.has(rawType) ||
    VIDEO_TYPES.has(rawType)
  ) {
    return rawType;
  }
  const ext = path.extname(file.name || "").toLowerCase();
  return EXTENSION_TO_MIME[ext] ?? "";
}

export async function POST(request: Request) {
  try {
    await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);

    const formData = await request.formData();
    const file = formData.get("file");
    const wardrobeMode = formData.get("wardrobe") === "true";
    const scope = formData.get("scope") === "carousel" ? "carousel" : "products";

    if (!(file instanceof File)) {
      return apiError("Media file is required.", 400);
    }

    const mimeType = resolveMediaMime(file);
    const isStaticImage = STATIC_IMAGE_TYPES.has(mimeType);
    const isGif = GIF_TYPES.has(mimeType);
    const isVideo = VIDEO_TYPES.has(mimeType);

    if (!isStaticImage && !isGif && !isVideo) {
      return apiError(
        "Unsupported media type. Upload JPEG, PNG, WebP, AVIF, GIF, MP4, WebM, or MOV.",
        400,
      );
    }

    if (wardrobeMode && mimeType !== "image/png" && mimeType !== "image/webp") {
      return apiError(
        "Wardrobe garment cutouts must be a transparent PNG (or WebP with alpha).",
        400,
      );
    }

    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return apiError(
        isVideo
          ? "Video size must be 50 MB or less."
          : "Image/GIF size must be 15 MB or less.",
        400,
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let width: number | undefined;
    let height: number | undefined;
    let hasAlpha = false;

    if (isStaticImage) {
      const meta = await sharp(buffer).metadata();
      width = meta.width;
      height = meta.height;
      hasAlpha = Boolean(meta.hasAlpha);

      const minDim = scope === "carousel" && !wardrobeMode ? 200 : 300;
      if (!width || !height || width < minDim || height < minDim) {
        return apiError(
          `Image dimensions must be at least ${minDim}x${minDim} pixels.`,
          400,
        );
      }

      if (wardrobeMode && !hasAlpha) {
        return apiError(
          "The uploaded wardrobe PNG does not contain an alpha transparency channel. Please upload a transparent cutout PNG.",
          400,
        );
      }
    }

    const folder = wardrobeMode
      ? "tgd-wardrobe"
      : scope === "carousel"
        ? "tgd-carousel"
        : "tgd-products";
    const mediaType = isVideo ? "video" : isGif ? "gif" : "image";

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (!cloudName || !apiKey || !apiSecret) {
      // Allow local disk uploads in local development; production serverless requires Cloudinary or direct URL.
      if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
        return apiError(
          "Cloudinary media storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to environment variables, or paste a direct HTTPS media URL.",
          503,
        );
      }

      const ext = MIME_TO_EXTENSION[mimeType] ?? ".bin";
      const fileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
      const uploadDir = path.join(process.cwd(), "public", "uploads", folder);
      await mkdir(uploadDir, { recursive: true });
      await writeFile(path.join(uploadDir, fileName), buffer);

      return NextResponse.json({
        ok: true,
        url: `/uploads/${folder}/${fileName}`,
        publicId: null,
        width: width ?? null,
        height: height ?? null,
        hasAlpha,
        mediaType,
      });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");
    const resourceType = isVideo ? "video" : "image";

    const uploadBody = new FormData();
    uploadBody.append("file", new Blob([buffer], { type: mimeType }), file.name);
    uploadBody.append("api_key", apiKey);
    uploadBody.append("timestamp", timestamp);
    uploadBody.append("folder", folder);
    uploadBody.append("signature", signature);

    const cloudinaryRes = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
      {
        method: "POST",
        body: uploadBody,
      },
    );

    if (!cloudinaryRes.ok) {
      const errText = await cloudinaryRes.text();
      return apiError(`Cloudinary upload failed: ${errText}`, 502);
    }

    const result = (await cloudinaryRes.json()) as {
      secure_url: string;
      public_id: string;
      width?: number;
      height?: number;
    };

    return NextResponse.json({
      ok: true,
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width ?? width ?? null,
      height: result.height ?? height ?? null,
      hasAlpha,
      mediaType,
    });
  } catch (err) {
    return handleAdminError(err);
  }
}
