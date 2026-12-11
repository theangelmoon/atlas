import { ArrowRight, Trash2 } from "lucide-react";
import { COVER_PRESETS, WORLD_KIND_LABELS, type WorldSummary } from "../types";

interface WorldCardProps {
  world: WorldSummary;
  onOpen: (id: string) => void;
  onRequestDelete: (world: WorldSummary) => void;
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "Agora";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function WorldCard({ world, onOpen, onRequestDelete }: WorldCardProps) {
  const preset = COVER_PRESETS[world.coverPreset] ?? COVER_PRESETS.cartografia;

  return (
    <article className="world-card">
      <div
        className="world-card-cover"
        style={{ background: preset.gradient }}
        onClick={() => onOpen(world.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen(world.id);
          }
        }}
      >
        {world.coverImage ? (
          <img
            src={world.coverImage}
            alt={`Capa de ${world.name}`}
            className="world-card-cover-img"
          />
        ) : null}
        <div className="world-card-cover-scrim" />

        <div className="world-card-cover-top">
          <span className="world-kind-pill">{WORLD_KIND_LABELS[world.kind]}</span>
          <button
            type="button"
            className="world-card-delete-btn"
            title={`Apagar ${world.name}`}
            aria-label={`Apagar ${world.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onRequestDelete(world);
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>

        <h3 className="world-card-cover-title">{world.name}</h3>
      </div>

      <div className="world-card-body">
        <p className={`world-card-tagline ${world.tagline ? "" : "is-empty"}`}>
          {world.tagline || "Sem frase de resumo ainda — você pode escrever quando quiser."}
        </p>

        <div className="world-card-footer">
          <span className="world-card-meta">Atualizado em {formatUpdatedDate(world.updatedAt)}</span>
          <button type="button" className="btn btn-secondary" onClick={() => onOpen(world.id)}>
            Abrir <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
