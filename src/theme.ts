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
  const normalized = clamped / 100;

  // Continuous perceptual progression from #e5e7ea (0) through balanced slate gray (50) to #11161d (100)
  const tCanvas = Math.pow(normalized, 0.76);
  const tSurface = Math.pow(normalized, 0.66);

  root.style.setProperty("--bg-canvas", lerpRgb([229, 231, 234], [17, 22, 29], tCanvas));
  root.style.setProperty("--bg-surface", lerpRgb([245, 246, 248], [25, 32, 42], tSurface));
  root.style.setProperty("--bg-surface-hover", lerpRgb([255, 255, 255], [33, 42, 55], tSurface));
  root.style.setProperty("--bg-input", lerpRgb([236, 238, 241], [19, 24, 32], tCanvas));
  root.style.setProperty("--bg-header", lerpRgb([229, 231, 234], [17, 22, 29], tCanvas));

  // Switch text polarity cleanly at the perceptual midpoint (level 45)
  const useDarkText = clamped < 45;
  if (useDarkText) {
    const tLight = clamped / 45;
    root.style.setProperty("--text-primary", lerpRgb([18, 23, 30], [10, 14, 20], tLight));
    root.style.setProperty("--text-secondary", lerpRgb([62, 70, 82], [28, 34, 44], tLight));
    root.style.setProperty("--text-muted", lerpRgb([90, 99, 112], [44, 52, 64], tLight));
    root.style.setProperty("--border-subtle", "rgba(15, 20, 28, 0.16)");
    root.style.setProperty("--accent-text", lerpRgb([15, 107, 153], [9, 76, 112], tLight));
    root.style.setProperty("--accent-soft", "rgba(34, 162, 224, 0.16)");
    root.style.setProperty("--grid-line", "rgba(15, 20, 28, 0.045)");
    root.style.setProperty("--shadow-card", "0 14px 32px -18px rgba(15, 23, 34, 0.28)");
  } else {
    const tDark = (clamped - 45) / 55;
    root.style.setProperty("--text-primary", lerpRgb([245, 246, 248], [229, 231, 234], tDark));
    root.style.setProperty("--text-secondary", lerpRgb([224, 228, 234], [182, 188, 196], tDark));
    root.style.setProperty("--text-muted", lerpRgb([202, 208, 216], [136, 145, 156], tDark));
    root.style.setProperty("--border-subtle", "rgba(229, 231, 234, 0.15)");
    root.style.setProperty("--accent-text", lerpRgb([138, 218, 255], [73, 184, 237], tDark));
    root.style.setProperty("--accent-soft", "rgba(34, 162, 224, 0.18)");
    root.style.setProperty("--grid-line", "rgba(229, 231, 234, 0.03)");
    root.style.setProperty("--shadow-card", "0 18px 40px -20px rgba(0, 0, 0, 0.65)");
  }
}
