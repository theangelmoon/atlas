import { useEffect, useState } from "react";
import { getContrastInk } from "../theme";

interface CircularCrestProps {
  imageSrc: string | null;
  fallbackText: string;
  backgroundColor: string;
  size?: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
}

export function CircularCrest({
  imageSrc,
  fallbackText,
  backgroundColor,
  size = 54,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
}: CircularCrestProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });

  useEffect(() => {
    if (!imageSrc) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setNaturalSize({ w: img.width || 1, h: img.height || 1 });
      }
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  const baseScale = size / Math.max(naturalSize.w, naturalSize.h);
  const drawW = naturalSize.w * baseScale * scale;
  const drawH = naturalSize.h * baseScale * scale;

  return (
    <div
      className="circular-crest-badge"
      style={{
        width: size,
        height: size,
        backgroundColor,
      }}
    >
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={fallbackText}
          draggable={false}
          className="circular-crest-img"
          style={{
            width: `${drawW}px`,
            height: `${drawH}px`,
            left: `calc(50% + ${offsetX * 50}%)`,
            top: `calc(50% + ${offsetY * 50}%)`,
            transform: "translate(-50%, -50%)",
          }}
        />
      ) : (
        <span className="circular-crest-initials" style={{ color: getContrastInk(backgroundColor) }}>
          {fallbackText.slice(0, 2).toUpperCase()}
        </span>
      )}
      <span className="circle-ring-overlay" aria-hidden="true" />
    </div>
  );
}
