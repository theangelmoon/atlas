import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Crosshair } from "lucide-react";

export interface CircleCropValue {
  scale: number;
  x: number;
  y: number;
}

export async function prepareEntityImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem escolhida."));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("O arquivo escolhido não é uma imagem válida."));
    img.src = dataUrl;
  });

  const maxSide = 768;
  const longest = Math.max(image.width, image.height);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return dataUrl;
  }

  context.drawImage(image, 0, 0, width, height);

  // Preserve transparency for PNG and WebP (essential for transparent crests/brasões)
  const keepAlpha = file.type === "image/png" || file.type === "image/webp";
  return keepAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86);
}

interface CircleImageCropperProps {
  imageSrc: string;
  backgroundColor: string;
  value: CircleCropValue;
  onChange: (next: CircleCropValue) => void;
}

const PREVIEW_SIZE = 164;
const PREVIEW_RADIUS = PREVIEW_SIZE / 2;
const SNAP_THRESHOLD = 0.065;

export function CircleImageCropper({
  imageSrc,
  backgroundColor,
  value,
  onChange,
}: CircleImageCropperProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [snapState, setSnapState] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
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

  const baseScale = PREVIEW_SIZE / Math.max(naturalSize.w, naturalSize.h);
  const drawW = naturalSize.w * baseScale * value.scale;
  const drawH = naturalSize.h * baseScale * value.scale;

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      startX: value.x,
      startY: value.y,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return;
    const dx = (event.clientX - dragStartRef.current.pointerX) / PREVIEW_RADIUS;
    const dy = (event.clientY - dragStartRef.current.pointerY) / PREVIEW_RADIUS;

    let nextX = Math.max(-1.4, Math.min(1.4, dragStartRef.current.startX + dx));
    let nextY = Math.max(-1.4, Math.min(1.4, dragStartRef.current.startY + dy));

    const snappedX = Math.abs(nextX) < SNAP_THRESHOLD;
    const snappedY = Math.abs(nextY) < SNAP_THRESHOLD;

    if (snappedX) nextX = 0;
    if (snappedY) nextY = 0;

    setSnapState({ x: snappedX, y: snappedY });
    onChange({
      scale: value.scale,
      x: Math.round(nextX * 1000) / 1000,
      y: Math.round(nextY * 1000) / 1000,
    });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    dragStartRef.current = null;
    setIsDragging(false);
    setSnapState({ x: false, y: false });
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <div className="circle-cropper-box">
      <div className="circle-cropper-stage-wrap">
        <div
          className={`circle-cropper-circle ${isDragging ? "is-dragging" : ""}`}
          style={{
            width: PREVIEW_SIZE,
            height: PREVIEW_SIZE,
            backgroundColor,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Arraste para enquadrar no círculo (encosta no meio para alinhar)"
        >
          <img
            src={imageSrc}
            alt="Prévia do brasão"
            draggable={false}
            className="circle-cropper-img"
            style={{
              width: `${drawW}px`,
              height: `${drawH}px`,
              left: `calc(50% + ${value.x * 50}%)`,
              top: `calc(50% + ${value.y * 50}%)`,
              transform: "translate(-50%, -50%)",
            }}
          />

          {snapState.x ? <span className="crop-guide-v" /> : null}
          {snapState.y ? <span className="crop-guide-h" /> : null}
          <span className="circle-ring-overlay" aria-hidden="true" />
        </div>
      </div>

      <div className="circle-cropper-controls">
        <div className="pin-scale-header">
          <span className="field-label" style={{ marginBottom: 0, fontSize: "0.8rem" }}>
            Tamanho dentro do círculo ({Math.round(value.scale * 100)}%)
          </span>
          <button
            type="button"
            className="dice-preset-chip"
            title="Centralizar imagem no meio do círculo"
            onClick={() => onChange({ scale: value.scale, x: 0, y: 0 })}
          >
            <Crosshair size={12} style={{ marginRight: 4, verticalAlign: "-1px" }} />
            Centralizar
          </button>
        </div>

        <input
          type="range"
          min={0.35}
          max={2.4}
          step={0.05}
          value={value.scale}
          aria-label="Tamanho da imagem dentro do círculo"
          className="pin-scale-slider"
          onChange={(event) =>
            onChange({
              ...value,
              scale: Number(event.target.value),
            })
          }
        />

        <span className="circle-cropper-hint">
          Arraste a imagem para mover · Encosta no centro automaticamente para manter simetria
        </span>
      </div>
    </div>
  );
}
