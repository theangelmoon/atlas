import { useEffect, useState } from "react";
import { Dices, X } from "lucide-react";
import { useDice } from "../context/DiceContext";
import { DiceRollerPanel } from "./DiceRollerPanel";

interface FloatingDiceRollerProps {
  hidden?: boolean;
}

export function FloatingDiceRoller({ hidden = false }: FloatingDiceRollerProps) {
  const [open, setOpen] = useState(false);
  const { latestRoll } = useDice();

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (hidden) {
    return null;
  }

  return (
    <div className="floating-dice-root">
      {open ? (
        <section
          className="floating-dice-drawer"
          role="dialog"
          aria-label="Rolador rápido de dados"
        >
          <header className="floating-dice-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Dices size={18} className="accent-icon" />
              <h3>Rolador de dados</h3>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setOpen(false)}
              aria-label="Fechar rolador de dados"
            >
              <X size={18} />
            </button>
          </header>

          <div className="floating-dice-body">
            <DiceRollerPanel compact />
          </div>
        </section>
      ) : null}

      <button
        type="button"
        className={`floating-dice-fab ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? "Fechar rolador de dados" : "Abrir rolador de dados"}
        title="Rolador rápido de dados"
      >
        <Dices size={20} />
        <span>Dados</span>
        {latestRoll ? (
          <span className="floating-dice-badge" title={`Última rolagem: ${latestRoll.notation}`}>
            {latestRoll.total}
          </span>
        ) : null}
      </button>
    </div>
  );
}
