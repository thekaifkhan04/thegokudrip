"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import {
  canUseNextImage,
  detectMediaKind,
  isTransparentCutoutUrl,
} from "@/lib/utils/media";

interface SlideMediaProps {
  src: string;
  alt: string;
  isActive?: boolean;
  preload?: boolean;
  sizes?: string;
  cutoutPaddingClass?: string;
}

/**
 * Renders carousel slide media uniformly for static images, transparent PNG cutouts,
 * animated GIFs, external image URLs, and looping muted videos.
 */
export function SlideMedia({
  src,
  alt,
  isActive = true,
  preload = false,
  sizes = "(max-width: 1440px) 100vw, 1360px",
  cutoutPaddingClass = "p-4 sm:p-6 lg:p-8",
}: SlideMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaKind = detectMediaKind(src);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || mediaKind !== "video") return;
    if (isActive) {
      video.play().catch(() => {
        // Ignore autoplay promise rejections before user interaction
      });
    } else {
      video.pause();
    }
  }, [isActive, mediaKind, src]);

  if (mediaKind === "video") {
    return (
      <video
        ref={videoRef}
        src={src}
        autoPlay={isActive}
        loop
        muted
        playsInline
        preload={isActive || preload ? "auto" : "metadata"}
        aria-label={alt}
        className="w-full h-full object-cover object-center"
      />
    );
  }

  const isCutout = isTransparentCutoutUrl(src);
  const mediaClass = isCutout
    ? `object-contain object-center ${cutoutPaddingClass}`
    : "object-cover object-center";

  if (canUseNextImage(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        loading={preload || isActive ? "eager" : "lazy"}
        priority={preload}
        sizes={sizes}
        className={mediaClass}
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={alt}
      loading={preload || isActive ? "eager" : "lazy"}
      draggable={false}
      className={`w-full h-full ${mediaClass}`}
    />
  );
}
