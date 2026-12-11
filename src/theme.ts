const STORAGE_KEY = "atlas_theme_level";

type RGB = [number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(c1: RGB, c2: RGB, t: number): string {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}

export function loadSavedThemeLevel(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 100) {
        return Math.round(parsed);
      }
    }
  } catch {
    // Ignore storage unavailability
  }
  return 100;
}

export function saveThemeLevel(level: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(Math.round(level)));
  } catch {
    // Ignore storage unavailability
  }
}

export function getThemeLabel(level: number): string {
  if (level <= 20) return "Tema claro";
  if (level >= 80) return "Tema escuro";
  return "Meio-termo";
}

export function applyThemeLevel(level: number): void {
  const clamped = Math.max(0, Math.min(100, level));
  const root = document.documentElement;
  const isLightHalf = clamped <= 48;

  // Within each half, smoothly interpolate background/surface tones derived from #e5e7ea
  // while preserving strong text readability across every single slider position.
  if (isLightHalf) {
    const t = clamped / 48;
    root.style.setProperty("--bg-canvas", lerpRgb([229, 231, 234], [191, 198, 208], t));
    root.style.setProperty("--bg-surface", lerpRgb([245, 246, 248], [214, 220, 228], t));
    root.style.setProperty("--bg-surface-hover", lerpRgb([255, 255, 255], [224, 229, 236], t));
    root.style.setProperty("--bg-input", lerpRgb([235, 237, 240], [202, 209, 219], t));
    root.style.setProperty("--bg-header", lerpRgb([229, 231, 234], [191, 198, 208], t));
    root.style.setProperty("--text-primary", lerpRgb([20, 25, 32], [16, 20, 27], t));
    root.style.setProperty("--text-secondary", lerpRgb([66, 75, 88], [46, 54, 66], t));
    root.style.setProperty("--text-muted", lerpRgb([96, 106, 120], [70, 79, 92], t));
    root.style.setProperty("--border-subtle", "rgba(20, 25, 32, 0.14)");
    root.style.setProperty("--accent-text", lerpRgb([15, 107, 153], [11, 88, 128], t));
    root.style.setProperty("--accent-soft", "rgba(34, 162, 224, 0.15)");
    root.style.setProperty("--grid-line", "rgba(20, 25, 32, 0.035)");
    root.style.setProperty("--shadow-card", "0 14px 32px -18px rgba(15, 23, 34, 0.28)");
  } else {
    const t = (clamped - 49) / 51;
    root.style.setProperty("--bg-canvas", lerpRgb([65, 74, 87], [17, 22, 29], t));
    root.style.setProperty("--bg-surface", lerpRgb([77, 87, 102], [25, 32, 42], t));
    root.style.setProperty("--bg-surface-hover", lerpRgb([89, 100, 117], [33, 42, 55], t));
    root.style.setProperty("--bg-input", lerpRgb([56, 64, 76], [19, 24, 32], t));
    root.style.setProperty("--bg-header", lerpRgb([65, 74, 87], [17, 22, 29], t));
    root.style.setProperty("--text-primary", "#e5e7ea");
    root.style.setProperty("--text-secondary", lerpRgb([214, 219, 225], [182, 188, 196], t));
    root.style.setProperty("--text-muted", lerpRgb([186, 193, 202], [136, 145, 156], t));
    root.style.setProperty("--border-subtle", "rgba(229, 231, 234, 0.14)");
    root.style.setProperty("--accent-text", lerpRgb([118, 209, 250], [73, 184, 237], t));
    root.style.setProperty("--accent-soft", "rgba(34, 162, 224, 0.16)");
    root.style.setProperty("--grid-line", "rgba(229, 231, 234, 0.025)");
    root.style.setProperty("--shadow-card", "0 18px 40px -20px rgba(0, 0, 0, 0.65)");
  }
}
