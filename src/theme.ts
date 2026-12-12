import { useEffect, useState } from "react";

export type ThemeStep = 0 | 1 | 2;

const STORAGE_KEY = "atlas_theme_step";

const THEME_NAMES: Record<ThemeStep, "claro" | "meio" | "escuro"> = {
  0: "claro",
  1: "meio",
  2: "escuro",
};

const THEME_LABELS: Record<ThemeStep, string> = {
  0: "Tema claro",
  1: "Meio-termo",
  2: "Tema escuro",
};

export function normalizeThemeStep(value: number): ThemeStep {
  if (value <= 0) return 0;
  if (value >= 2) return 2;
  return 1;
}

export function loadSavedThemeLevel(): ThemeStep {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "0") return 0;
    if (raw === "1") return 1;
    if (raw === "2") return 2;
  } catch {
    // Ignore storage unavailability
  }
  return 2;
}

export function saveThemeLevel(step: ThemeStep): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(step));
  } catch {
    // Ignore storage unavailability
  }
}

export function getThemeLabel(step: ThemeStep): string {
  return THEME_LABELS[step];
}

export function applyThemeLevel(step: ThemeStep): void {
  const normalized = normalizeThemeStep(step);
  const root = document.documentElement;
  const colorScheme = normalized === 0 ? "only light" : "dark";

  root.setAttribute("data-theme", THEME_NAMES[normalized]);
  root.style.colorScheme = colorScheme;

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", colorScheme);
  }
}

export interface AtlasCanvasTheme {
  isLight: boolean;
  textPrimary: string;
  surfaceBg: string;
  nodeBorder: string;
}

function readCanvasTheme(): AtlasCanvasTheme {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "claro") {
    return {
      isLight: true,
      textPrimary: "#111720",
      surfaceBg: "#f7f8fa",
      nodeBorder: "#3b4452",
    };
  }
  if (attr === "meio") {
    return {
      isLight: false,
      textPrimary: "#eef1f4",
      surfaceBg: "#3f4857",
      nodeBorder: "#e5e7ea",
    };
  }
  return {
    isLight: false,
    textPrimary: "#e5e7ea",
    surfaceBg: "#19202a",
    nodeBorder: "#e5e7ea",
  };
}

export function useAtlasCanvasTheme(): AtlasCanvasTheme {
  const [theme, setTheme] = useState<AtlasCanvasTheme>(() => readCanvasTheme());

  useEffect(() => {
    setTheme(readCanvasTheme());
    const observer = new MutationObserver(() => {
      setTheme(readCanvasTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  return theme;
}

export function getContrastInk(hexColor: string): string {
  const clean = hexColor.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return "#f4f6f8";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.52 ? "#111720" : "#f4f6f8";
}
