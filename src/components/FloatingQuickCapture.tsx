import { useEffect, useState, type FormEvent } from "react";
import { Check, Plus, Sparkles, X, Zap } from "lucide-react";
import { createEntity, createQuickCapture } from "../api/worlds";
import {
  QUICK_CAPTURE_CATEGORY_LABELS,
  type QuickCaptureCategory,
} from "../../shared/sessions";
import type { EntityType } from "../types";

interface FloatingQuickCaptureProps {
  worldId: string;
  hidden?: boolean;
  onCaptureCreated?: () => void;
}

const CATEGORIES: QuickCaptureCategory[] = [
  "ideia",
  "npc",
  "local",
  "promessa",
  "cena",
  "nota",
];

function categoryToEntityType(cat: QuickCaptureCategory): EntityType | null {
  if (cat === "npc") return "personagem";
  if (cat === "local") return "local";
  if (cat === "promessa") return "evento";
  return null;
}

export function FloatingQuickCapture({
  worldId,
  hidden = false,
  onCaptureCreated,
}: FloatingQuickCaptureProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [category, setCategory] = useState<QuickCaptureCategory>("ideia");
  const [alsoCreateEntity, setAlsoCreateEntity] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hidden) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey && event.key.toLowerCase() === "q") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hidden]);

  if (hidden) {
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError("Escreva uma ideia, nome ou promessa rápida.");
      return;
    }

    try {
      setSaving(true);
      setError(null);
      let linkedEntityId: string | null = null;
      const mappedType = categoryToEntityType(category);
      if (alsoCreateEntity && mappedType) {
        const shortName = trimmed.split(/[\n—–:-]/)[0].trim().slice(0, 80) || trimmed.slice(0, 80);
        const createdEntity = await createEntity(worldId, {
          type: mappedType,
          name: shortName,
          summary: trimmed,
        });
        linkedEntityId = createdEntity.id;
      }

      await createQuickCapture(worldId, {
        text: trimmed,
        category,
        linkedEntityId,
      });

      setText("");
      setAlsoCreateEntity(false);
      setSavedNotice(
        linkedEntityId ? "Salvo na captura rápida e no mundo!" : "Salvo na captura rápida!"
      );
      window.setTimeout(() => setSavedNotice(null), 2400);
      onCaptureCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar captura rápida.");
    } finally {
      setSaving(false);
    }
  }

  const canCreateEntity = categoryToEntityType(category) !== null;

  return (
    <div className="floating-capture-root">
      {open && (
        <div className="floating-capture-drawer" role="dialog" aria-label="Captura rápida">
          <div className="floating-dice-header">
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Zap size={16} className="accent-icon" />
              <h3>Captura rápida</h3>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={() => setOpen(false)}
              aria-label="Fechar captura rápida"
            >
              <X size={15} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="floating-capture-body">
            <div className="floating-capture-cats">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`gm-tag-pill ${category === cat ? "is-active" : ""}`}
                  onClick={() => setCategory(cat)}
                >
                  {QUICK_CAPTURE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <textarea
              className="textarea-input"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Anote em segundos sem parar a mesa (Alt+Q abre/fecha)..."
              autoFocus
            />

            {canCreateEntity && (
              <label className="floating-capture-check">
                <input
                  type="checkbox"
                  checked={alsoCreateEntity}
                  onChange={(e) => setAlsoCreateEntity(e.target.checked)}
                />
                <span>
                  Também criar como{" "}
                  {category === "npc"
                    ? "Personagem"
                    : category === "local"
                      ? "Local"
                      : "Evento"}{" "}
                  no mundo
                </span>
              </label>
            )}

            {error && <p className="error-banner">{error}</p>}
            {savedNotice && (
              <p className="inline-saved-badge">
                <Check size={13} /> {savedNotice}
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <small className="field-help">Vai direto para Sessões / Notas</small>
              <button type="submit" className="primary-button gm-mini-btn" disabled={saving}>
                <Plus size={14} /> {saving ? "Salvando..." : "Capturar"}
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        className="floating-capture-fab"
        onClick={() => setOpen((prev) => !prev)}
        title="Anotar ideia rápida sem sair desta tela (Atalho: Alt+Q)"
      >
        <Sparkles size={16} />
        <span>Captura rápida</span>
      </button>
    </div>
  );
}
