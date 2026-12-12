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
