"use client";
import Image from "next/image";
import { useState } from "react";

const TRANSPARENT_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

export function useFallbackImage(
  src?: string | null,
  falldownImg?: string | null,
  fallbacks?: string[],
) {
  const candidates = [
    src?.trim(),
    ...(fallbacks ?? []).map((item) => item.trim()),
    falldownImg?.trim(),
    TRANSPARENT_IMAGE,
  ].filter(
    (item, index, arr): item is string =>
      Boolean(item) && arr.indexOf(item) === index,
  );
  const key = candidates.join("\0");
  const [state, setState] = useState({ key, index: 0 });
  // 地址列表变化后立即从头重试；不能等 onError 才兜底空地址，React/Next 会先报错。
  const sourceChanged = state.key !== key;
  if (sourceChanged) {
    setState({ key, index: 0 });
  }
  const index = sourceChanged ? 0 : state.index;
  const srcNow = candidates[Math.min(index, candidates.length - 1)];

  return {
    srcNow,
    onError: () => {
      // 备用图也可能失效，逐级退回直到内嵌透明图，避免反复请求坏图。
      setState((prev) => {
        const curIndex = prev.key === key ? prev.index : 0;
        if (curIndex >= candidates.length - 1) return prev;
        return { key, index: curIndex + 1 };
      });
    },
  };
}
export default function ImageWithFalldown({
  className,
  src,
  alt,
  falldownImg,
  dataSrc,
  objectPosition = "center",
  sizes = "100vw",
  quality,
  optimize = false,
  fetchPriority,
}: {
  className?: string;
  dataSrc?: string;
  src?: string | null;
  alt: string;
  falldownImg?: string;
  objectPosition?: string;
  sizes?: string;
  quality?: number;
  /** 只有小图才设为 true：走 Next 图片优化；大图保持直接引用原图 */
  optimize?: boolean;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const { srcNow, onError } = useFallbackImage(src, falldownImg);
  return (
    <Image
      fill={true}
      className={className}
      src={srcNow}
      data-src={dataSrc}
      sizes={sizes}
      quality={quality}
      unoptimized={!optimize}
      alt={alt}
      fetchPriority={fetchPriority}
      decoding="async"
      onError={onError}
      style={{
        objectPosition: objectPosition,
      }}
      blurDataURL="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
    />
  );
}

export function ImgWithFalldown({
  className,
  src,
  alt,
  dataSrc,
  falldownImg,
  fallbacks,
}: {
  className: string;
  dataSrc?: string;
  src?: string | null;
  alt?: string;
  falldownImg?: string;
  fallbacks?: string[];
}) {
  const { srcNow, onError } = useFallbackImage(src, falldownImg, fallbacks);
  return (
    <img
      className={className}
      src={srcNow}
      data-src={dataSrc}
      alt={alt ?? ""}
      onError={onError}
    />
  );
}
