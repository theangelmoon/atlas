import { useEffect, useRef, useState, type PointerEvent } from "react";
import { MARKER_COLORS } from "../types";

interface ColorWheelPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const r1 = r / 255;
  const g1 = g / 255;
  const b1 = b / 255;
  const max = Math.max(r1, g1, b1);
  const min = Math.min(r1, g1, b1);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r1) h = 60 * (((g1 - b1) / d) % 6);
    else if (max === g1) h = 60 * ((b1 - r1) / d + 2);
    else h = 60 * ((r1 - g1) / d + 4);
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    return { h: 199, s: 0.85, v: 0.88 };
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return rgbToHsv(r, g, b);
}

function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  );
}

const WHEEL_SIZE = 148;
const RADIUS = WHEEL_SIZE / 2;

export function ColorWheelPicker({ value, onChange }: ColorWheelPickerProps) {
  const normalizedValue = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "#22a2e0";
  const initialHsv = hexToHsv(normalizedValue);

  const [hsv, setHsv] = useState(initialHsv);
  const [hexDraft, setHexDraft] = useState(normalizedValue);
  const [showCustomWheel, setShowCustomWheel] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setHexDraft(normalizedValue);
    setHsv(hexToHsv(normalizedValue));
  }, [normalizedValue]);

  useEffect(() => {
    if (!showCustomWheel) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    const data = img.data;

    for (let y = 0; y < WHEEL_SIZE; y++) {
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x - RADIUS;
        const dy = y - RADIUS;
        const dist = Math.hypot(dx, dy);
        const idx = (y * WHEEL_SIZE + x) * 4;

        if (dist > RADIUS - 1) {
          data[idx + 3] = 0;
          continue;
        }

        let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < 0) angle += 360;
        const sat = Math.min(1, dist / (RADIUS - 1));
        const [r, g, b] = hsvToRgb(angle, sat, Math.max(0.15, hsv.v));

        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }, [showCustomWheel, hsv.v]);

  function pickFromPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - RADIUS;
    const y = event.clientY - rect.top - RADIUS;
    const dist = Math.min(RADIUS - 1, Math.hypot(x, y));
    let h = (Math.atan2(y, x) * 180) / Math.PI;
    if (h < 0) h += 360;
    const s = Math.max(0, Math.min(1, dist / (RADIUS - 1)));
    const nextV = Math.max(0.15, hsv.v);
    const nextHex = hsvToHex(h, s, nextV);
    setHsv({ h, s, v: nextV });
    setHexDraft(nextHex);
    onChange(nextHex);
  }

  function handleHexInput(raw: string) {
    setHexDraft(raw);
    const cleaned = raw.trim();
    const candidate = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    if (/^#[0-9a-f]{6}$/i.test(candidate)) {
      const lower = candidate.toLowerCase();
      setHsv(hexToHsv(lower));
      onChange(lower);
    }
  }

  const angleRad = (hsv.h * Math.PI) / 180;
  const dotRadius = hsv.s * (RADIUS - 2);
  const dotX = RADIUS + Math.cos(angleRad) * dotRadius;
  const dotY = RADIUS + Math.sin(angleRad) * dotRadius;

  return (
    <div className="color-picker-block">
      <div className="marker-color-row">
        {MARKER_COLORS.map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.label}
            className={`marker-color-dot ${normalizedValue === item.hex.toLowerCase() ? "is-active" : ""}`}
            style={{ backgroundColor: item.hex }}
            onClick={() => onChange(item.hex)}
          />
        ))}
        <button
          type="button"
          className={`btn btn-secondary color-wheel-toggle ${showCustomWheel ? "is-open" : ""}`}
          onClick={() => setShowCustomWheel((prev) => !prev)}
        >
          <span
            className="color-preview-swatch"
            style={{ backgroundColor: normalizedValue }}
          />
          {showCustomWheel ? "Fechar roda" : "Roda / Hex"}
        </button>
      </div>

      {showCustomWheel ? (
        <div className="color-wheel-panel">
          <div className="color-wheel-stage">
            <canvas
              ref={canvasRef}
              width={WHEEL_SIZE}
              height={WHEEL_SIZE}
              className="color-wheel-canvas"
              onPointerDown={(event) => {
                draggingRef.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                pickFromPointer(event);
              }}
              onPointerMove={(event) => {
                if (draggingRef.current) {
                  pickFromPointer(event);
                }
              }}
              onPointerUp={(event) => {
                draggingRef.current = false;
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }
              }}
            />
            <span
              className="color-wheel-dot"
              style={{
                left: `${dotX}px`,
                top: `${dotY}px`,
                backgroundColor: normalizedValue,
              }}
            />
          </div>

          <div className="color-wheel-controls">
            <label className="color-sub-label">
              Brilho ({Math.round(hsv.v * 100)}%)
              <input
                type="range"
                min={15}
                max={100}
                value={Math.round(hsv.v * 100)}
                className="color-brightness-slider"
                onChange={(event) => {
                  const nextV = Number(event.target.value) / 100;
                  const nextHex = hsvToHex(hsv.h, hsv.s, nextV);
                  setHsv((prev) => ({ ...prev, v: nextV }));
                  setHexDraft(nextHex);
                  onChange(nextHex);
                }}
              />
            </label>

            <label className="color-sub-label">
              Código Hex
              <div className="color-hex-row">
                <span
                  className="color-preview-swatch is-large"
                  style={{ backgroundColor: normalizedValue }}
                />
                <input
                  type="text"
                  maxLength={7}
                  value={hexDraft}
                  placeholder="#22a2e0"
                  className="field-input color-hex-input"
                  onChange={(event) => handleHexInput(event.target.value)}
                />
              </div>
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
