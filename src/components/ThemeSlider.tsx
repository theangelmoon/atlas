import { Moon, Sun } from "lucide-react";
import { getThemeLabel } from "../theme";

interface ThemeSliderProps {
  value: number;
  onChange: (next: number) => void;
}

export function ThemeSlider({ value, onChange }: ThemeSliderProps) {
  const label = getThemeLabel(value);

  return (
    <div className="theme-slider-box" title={`${label} (${value}%)`}>
      <button
        type="button"
        className="theme-icon-btn"
        aria-label="Usar tema claro"
        title="Tema claro"
        onClick={() => onChange(0)}
      >
        <Sun size={15} />
      </button>

      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-label="Controle contínuo de tema claro e escuro"
        className="theme-range"
        onChange={(event) => onChange(Number(event.target.value))}
      />

      <button
        type="button"
        className="theme-icon-btn"
        aria-label="Usar tema escuro"
        title="Tema escuro"
        onClick={() => onChange(100)}
      >
        <Moon size={15} />
      </button>

      <span className="theme-slider-label">{label}</span>
    </div>
  );
}
