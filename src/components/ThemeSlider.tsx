import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Palette } from "lucide-react";
import { THEME_OPTIONS, getThemeLabel, type ThemeId } from "../theme";

interface ThemeSliderProps {
  value: ThemeId;
  onChange: (next: ThemeId) => void;
}

export function ThemeSlider({ value, onChange }: ThemeSliderProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const activeOption = THEME_OPTIONS.find((opt) => opt.id === value) ?? THEME_OPTIONS[0];
  const label = getThemeLabel(value);

  useEffect(() => {
    if (!open) return;

    function handleOutsideMouseDown(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="theme-menu-wrap">
      <button
        type="button"
        className={`btn btn-secondary theme-menu-trigger ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Tema atual: ${label}`}
      >
        <Palette size={15} className="accent-icon" />
        <span>Tema</span>
        <span
          className="theme-menu-swatch"
          style={{
            background: activeOption.swatchBg,
            borderColor: activeOption.swatchBorder,
          }}
        />
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="theme-menu-popover" role="menu" aria-label="Escolher tema visual">
          {THEME_OPTIONS.map((opt) => {
            const isActive = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className={`theme-menu-option ${isActive ? "is-active" : ""}`}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
              >
                <span className="theme-menu-option-left">
                  <span
                    className="theme-menu-swatch-lg"
                    style={{
                      background: `linear-gradient(135deg, ${opt.swatchBg} 55%, ${opt.swatchSurface} 55%)`,
                      borderColor: opt.swatchBorder,
                    }}
                  />
                  <span>{opt.label}</span>
                </span>
                {isActive && <Check size={14} className="theme-menu-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
