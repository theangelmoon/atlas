import { Moon, Sun } from "lucide-react";
import { getThemeLabel, normalizeThemeStep, type ThemeStep } from "../theme";

interface ThemeSliderProps {
  value: ThemeStep;
  onChange: (next: ThemeStep) => void;
}

export function ThemeSlider({ value, onChange }: ThemeSliderProps) {
  const label = getThemeLabel(value);

  return (
    <div className="theme-slider-box" title={label}>
      <button
        type="button"
        className={`theme-icon-btn ${value === 0 ? "is-active" : ""}`}
        aria-label="Usar tema claro"
        title="Tema claro"
        onClick={() => onChange(0)}
      >
        <Sun size={15} />
      </button>

      <input
        type="range"
        min={0}
        max={2}
        step={1}
        value={value}
        aria-label="Seletor de tema: Claro, Meio-termo ou Escuro"
        className="theme-range"
        onChange={(event) => onChange(normalizeThemeStep(Number(event.target.value)))}
      />

      <button
        type="button"
        className={`theme-icon-btn ${value === 2 ? "is-active" : ""}`}
        aria-label="Usar tema escuro"
        title="Tema escuro"
        onClick={() => onChange(2)}
      >
        <Moon size={15} />
      </button>

      <span className="theme-slider-label">{label}</span>
    </div>
  );
}
