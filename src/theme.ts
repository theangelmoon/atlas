import { useEffect, useState } from "react";

export type ThemeId = "escuro" | "cinza" | "claro" | "papel";
export type ThemeStep = ThemeId;

const STORAGE_KEY = "atlas_theme_id";
const LEGACY_STORAGE_KEY = "atlas_theme_step";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatchBg: string;
  swatchSurface: string;
  swatchBorder: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "escuro",
    label: "Tema escuro",
    swatchBg: "#11161d",
    swatchSurface: "#19202a",
    swatchBorder: "rgba(229, 231, 234, 0.28)",
  },
  {
    id: "cinza",
    label: "Tema cinza",
    swatchBg: "#333b47",
    swatchSurface: "#3f4857",
    swatchBorder: "rgba(229, 231, 234, 0.34)",
  },
  {
    id: "claro",
    label: "Tema claro",
    swatchBg: "#e5e7ea",
    swatchSurface: "#f7f8fa",
    swatchBorder: "rgba(17, 23, 32, 0.24)",
  },
  {
    id: "papel",
    label: "Tema papel",
    swatchBg: "#ebe1cb",
    swatchSurface: "#f7f1e3",
    swatchBorder: "rgba(59, 45, 29, 0.28)",
  },
];

const THEME_LABELS: Record<ThemeId, string> = {
  escuro: "Tema escuro",
  cinza: "Tema cinza",
  claro: "Tema claro",
  papel: "Tema papel",
};

export function normalizeThemeId(value: unknown): ThemeId {
  if (value === "escuro" || value === "2" || value === 2) return "escuro";
  if (value === "cinza" || value === "meio" || value === "1" || value === 1) return "cinza";
  if (value === "claro" || value === "0" || value === 0) return "claro";
  if (value === "papel") return "papel";
  return "escuro";
}

export function loadSavedThemeLevel(): ThemeId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeThemeId(saved);
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) return normalizeThemeId(legacy);
  } catch {
    // Ignore storage unavailability
  }
  return "escuro";
}

export function saveThemeLevel(theme: ThemeId): void {
  const normalized = normalizeThemeId(theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // Ignore storage unavailability
  }
}

export function getThemeLabel(theme: ThemeId): string {
  return THEME_LABELS[normalizeThemeId(theme)];
}

export function applyThemeLevel(theme: ThemeId): void {
  const normalized = normalizeThemeId(theme);
  const root = document.documentElement;
  const colorScheme = normalized === "claro" || normalized === "papel" ? "only light" : "dark";

  root.setAttribute("data-theme", normalized);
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
  if (attr === "papel") {
    return {
      isLight: true,
      textPrimary: "#231d16",
      surfaceBg: "#f7f1e3",
      nodeBorder: "#4e4234",
    };
  }
  if (attr === "cinza" || attr === "meio") {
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
