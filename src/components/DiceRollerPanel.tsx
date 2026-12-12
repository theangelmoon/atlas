import { useState, type FormEvent } from "react";
import { Dices, History, RotateCw, Trash2 } from "lucide-react";
import {
  STANDARD_DICE_SIDES,
  type DiceRollMode,
  type DiceRollResult,
} from "../../shared/dice";
import { useDice } from "../context/DiceContext";

interface DiceRollerPanelProps {
  compact?: boolean;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function getCritState(result: DiceRollResult): "crit-high" | "crit-low" | null {
  if (result.sides !== 20) return null;
  const kept = result.dice.filter((d) => d.kept);
  if (kept.length !== 1) return null;
  if (kept[0].value === 20) return "crit-high";
  if (kept[0].value === 1) return "crit-low";
  return null;
}

export function DiceRollerPanel({ compact = false }: DiceRollerPanelProps) {
  const { history, latestRoll, roll, rollExpression, clearHistory } = useDice();
  const [quantity, setQuantity] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [customSides, setCustomSides] = useState("30");
  const [expression, setExpression] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleQuickDie(sides: number, mode: DiceRollMode = "normal") {
    setError(null);
    try {
      roll({
        count: mode === "normal" ? quantity : 2,
        sides: mode === "normal" ? sides : 20,
        modifier,
        mode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao rolar dado.");
    }
  }

  function handleCustomRoll() {
    setError(null);
    const parsedSides = Number(customSides);
    if (!Number.isInteger(parsedSides) || parsedSides < 2 || parsedSides > 10000) {
      setError("Escolha um número inteiro entre 2 e 10.000 lados.");
      return;
    }
    try {
      roll({
        count: quantity,
        sides: parsedSides,
        modifier,
        mode: "normal",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao rolar dado personalizado.");
    }
  }

  function handleExpressionSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      rollExpression(expression);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível interpretar essa rolagem.");
    }
  }

  function handleQuickPreset(preset: string) {
    setError(null);
    setExpression(preset);
    try {
      rollExpression(preset);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao rolar.");
    }
  }

  function handleReroll(item: DiceRollResult) {
    setError(null);
    roll({
      count: item.count,
      sides: item.sides,
      modifier: item.modifier,
      mode: item.mode,
      keepHighest: item.mode === "drop_lowest" ? item.keptCount : undefined,
      label: item.label,
    });
  }

  const critState = latestRoll ? getCritState(latestRoll) : null;

  return (
    <div className={`dice-panel-layout ${compact ? "is-compact" : ""}`}>
      <div className="dice-controls-col">
        <form onSubmit={handleExpressionSubmit} className="dice-expr-form">
          <input
            type="text"
            className="field-input"
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            placeholder="Digite a rolagem (ex.: 2d8+3 ou 4d6 menor 3)"
            aria-label="Expressão de dados"
          />
          <button type="submit" className="btn btn-primary">
            <Dices size={16} /> Rolar
          </button>
        </form>

        <div className="dice-presets-row">
          <span className="dice-presets-label">Atalhos:</span>
          {["1d20", "2d8+3", "4d6 menor 3"].map((preset) => (
            <button
              key={preset}
              type="button"
              className="dice-preset-chip"
              onClick={() => handleQuickPreset(preset)}
            >
              {preset}
            </button>
          ))}
        </div>

        {error ? <div className="error-banner" style={{ marginBottom: 12 }}>{error}</div> : null}

        <div className="dice-steppers-row">
          <div className="dice-stepper">
            <span className="dice-stepper-label">Quantidade</span>
            <div className="dice-stepper-controls">
              <button
                type="button"
                className="btn btn-secondary dice-step-btn"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Diminuir quantidade"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={100}
                value={quantity}
                aria-label="Quantidade de dados"
                className="dice-num-input"
                onChange={(event) => {
                  const v = Number(event.target.value);
                  if (!Number.isNaN(v)) {
                    setQuantity(Math.max(1, Math.min(100, Math.round(v))));
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary dice-step-btn"
                onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                aria-label="Aumentar quantidade"
              >
                +
              </button>
            </div>
          </div>

          <div className="dice-stepper">
            <span className="dice-stepper-label">Modificador</span>
            <div className="dice-stepper-controls">
              <button
                type="button"
                className="btn btn-secondary dice-step-btn"
                onClick={() => setModifier((m) => Math.max(-1000, m - 1))}
                aria-label="Diminuir modificador"
              >
                −
              </button>
              <input
                type="number"
                min={-1000}
                max={1000}
                value={modifier}
                aria-label="Modificador da rolagem"
                className="dice-num-input"
                onChange={(event) => {
                  const v = Number(event.target.value);
                  if (!Number.isNaN(v)) {
                    setModifier(Math.max(-1000, Math.min(1000, Math.round(v))));
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary dice-step-btn"
                onClick={() => setModifier((m) => Math.min(1000, m + 1))}
                aria-label="Aumentar modificador"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="dice-grid">
          {STANDARD_DICE_SIDES.map((sides) => (
            <button
              key={sides}
              type="button"
              className="dice-btn"
              onClick={() => handleQuickDie(sides)}
            >
              <span className="dice-btn-prefix">{quantity > 1 ? `${quantity}` : ""}</span>
              <strong>d{sides}</strong>
            </button>
          ))}
        </div>

        <div className="dice-adv-row">
          <button
            type="button"
            className="btn btn-secondary dice-adv-btn"
            onClick={() => handleQuickDie(20, "advantage")}
          >
            Vantagem (2d20 ↑)
          </button>
          <button
            type="button"
            className="btn btn-secondary dice-adv-btn"
            onClick={() => handleQuickDie(20, "disadvantage")}
          >
            Desvantagem (2d20 ↓)
          </button>
        </div>

        <div className="dice-custom-row">
          <label htmlFor={compact ? "custom-sides-compact" : "custom-sides-tab"} className="dice-custom-label">
            Dado personalizado:
          </label>
          <div className="dice-custom-inputs">
            <span className="dice-d-prefix">d</span>
            <input
              id={compact ? "custom-sides-compact" : "custom-sides-tab"}
              type="number"
              min={2}
              max={10000}
              value={customSides}
              onChange={(event) => setCustomSides(event.target.value)}
              className="field-input dice-custom-input"
            />
            <button type="button" className="btn btn-secondary" onClick={handleCustomRoll}>
              Rolar {quantity > 1 ? `${quantity}d${customSides || "?"}` : `d${customSides || "?"}`}
            </button>
          </div>
        </div>
      </div>

      <div className="dice-results-col">
        {latestRoll ? (
          <div
            key={latestRoll.id}
            className={`dice-result-card dice-animate ${critState ?? ""}`}
            aria-live="polite"
          >
            <div className="dice-result-header">
              <span className="dice-result-notation">{latestRoll.notation}</span>
              {critState === "crit-high" ? (
                <span className="dice-crit-badge is-high">20 natural!</span>
              ) : critState === "crit-low" ? (
                <span className="dice-crit-badge is-low">1 natural</span>
              ) : null}
            </div>

            <div className="dice-result-total">{latestRoll.total}</div>

            <div className="dice-individual-row">
              {latestRoll.dice.map((die, index) => (
                <span
                  key={index}
                  className={`dice-pip ${die.kept ? "is-kept" : "is-dropped"}`}
                  title={die.kept ? "Contado" : "Descartado"}
                >
                  {die.value}
                </span>
              ))}
              {latestRoll.modifier !== 0 ? (
                <span className="dice-mod-badge">
                  {latestRoll.modifier > 0 ? `+ ${latestRoll.modifier}` : `− ${Math.abs(latestRoll.modifier)}`}
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="dice-empty-result">
            <Dices size={26} className="accent-icon" />
            <p>Escolha um dado ou digite uma rolagem para começar.</p>
          </div>
        )}

        <div className="dice-history-box">
          <div className="dice-history-header">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <History size={15} className="accent-icon" />
              <span>Histórico da sessão ({history.length})</span>
            </div>
            {history.length > 0 ? (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                onClick={clearHistory}
              >
                <Trash2 size={13} /> Limpar
              </button>
            ) : null}
          </div>

          {history.length === 0 ? (
            <p className="dice-history-empty">Nenhuma rolagem nesta sessão ainda.</p>
          ) : (
            <ul className="dice-history-list">
              {history.map((item) => (
                <li key={item.id} className="dice-history-item">
                  <div className="dice-history-info">
                    <div className="dice-history-notation">
                      <strong>{item.notation}</strong>
                      <span className="dice-history-time">{formatTime(item.createdAt)}</span>
                    </div>
                    <div className="dice-history-dice">
                      [{item.dice.map((d) => (d.kept ? d.value : `${d.value}×`)).join(", ")}]
                    </div>
                  </div>
                  <div className="dice-history-right">
                    <span className="dice-history-total">{item.total}</span>
                    <button
                      type="button"
                      className="btn btn-ghost dice-reroll-btn"
                      title="Rolar novamente"
                      aria-label={`Rolar ${item.notation} novamente`}
                      onClick={() => handleReroll(item)}
                    >
                      <RotateCw size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
