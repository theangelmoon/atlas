import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Check, Crop, ImagePlus, Link2, Plus, Sparkles, Trash2, X } from "lucide-react";
import {
  createEntity,
  createRelation,
  deleteRelation,
  listSessions,
  updateEntity,
} from "../api/worlds";
import type { SessionLog } from "../../shared/sessions";
import {
  ENTITY_PROMPTS_BY_TYPE,
  ENTITY_TYPE_LABELS,
  EVENT_ORIGIN_LABELS,
  EVENT_ORIGIN_OPTIONS,
  RELATION_KIND_INFO,
  VISIBILITY_LABELS,
  VISIBILITY_OPTIONS,
  extractWikiMentions,
  normalizeEventOrigin,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type EntityType,
  type RelationKind,
  type VisibilityLevel,
  type WorldEntity,
} from "../types";
import { AiImageModal } from "./AiImageModal";
import {
  CircleImageCropper,
  prepareEntityImage,
  type CircleCropValue,
} from "./CircleImageCropper";
import { CircularCrest } from "./CircularCrest";
import { ColorWheelPicker } from "./ColorWheelPicker";

function getImageTargetForEntity(entityType: EntityType): "crest" | "portrait" | "item" | "location" {
  if (entityType === "casa") return "crest";
  if (entityType === "personagem") return "portrait";
  if (entityType === "item") return "item";
  return "location";
}

interface EntityDetailDrawerProps {
  worldId: string;
  entity: WorldEntity;
  allEntities: WorldEntity[];
  relations: EntityRelation[];
  onClose: () => void;
  onSelectEntity: (entityId: string) => void;
  onDataChanged: () => Promise<void>;
  onRequestDelete: (entity: WorldEntity) => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Agora";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function EntityDetailDrawer({
  worldId,
  entity,
  allEntities,
  relations,
  onClose,
  onSelectEntity,
  onDataChanged,
  onRequestDelete,
}: EntityDetailDrawerProps) {
  const [name, setName] = useState(entity.name);
  const [type, setType] = useState<EntityType>(entity.type);
  const [summary, setSummary] = useState(entity.summary);
  const [dataMap, setDataMap] = useState<Record<string, string>>(entity.data);
  const [visibility, setVisibility] = useState<VisibilityLevel>(entity.visibility);
  const [showCropper, setShowCropper] = useState(false);
  const [showAiImageModal, setShowAiImageModal] = useState(false);
  const [sessionsList, setSessionsList] = useState<SessionLog[]>([]);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState<string | null>(null);

  // Add relation state
  const otherEntities = allEntities.filter((e) => e.id !== entity.id);
  const [targetEntityId, setTargetEntityId] = useState<string>(otherEntities[0]?.id ?? "");
  const [relationType, setRelationType] = useState<RelationKind>("aliada_de");
  const [addingRel, setAddingRel] = useState(false);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setName(entity.name);
    setType(entity.type);
    setSummary(entity.summary);
    setDataMap(entity.data);
    setVisibility(entity.visibility);
    setShowCropper(false);
    setError(null);
    setSaveState("saved");
    const firstOther = allEntities.find((e) => e.id !== entity.id);
    setTargetEntityId((prev) =>
      prev && prev !== entity.id && allEntities.some((e) => e.id === prev)
        ? prev
        : firstOther?.id ?? ""
    );
  }, [entity.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (type !== "evento") return;
    let cancelled = false;
    void listSessions(worldId)
      .then((res) => {
        if (!cancelled) setSessionsList(res.sessions);
      })
      .catch(() => {
        // Ignore session list failure inside drawer
      });
    return () => {
      cancelled = true;
    };
  }, [worldId, type]);

  function scheduleSave(next: {
    name: string;
    type: EntityType;
    summary: string;
    data: Record<string, string>;
    visibility?: VisibilityLevel;
  }) {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    if (!next.name.trim()) return;

    setSaveState("saving");
    setError(null);
    const targetId = entity.id;
    debounceRef.current = window.setTimeout(async () => {
      try {
        await updateEntity(worldId, targetId, {
          name: next.name.trim(),
          type: next.type,
          summary: next.summary,
          data: next.data,
          visibility: next.visibility ?? visibility,
        });
        await onDataChanged();
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setError(err instanceof Error ? err.message : "Erro ao salvar alterações.");
      }
    }, 400);
  }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setSaveState("saving");
    setError(null);
    try {
      const prepared = await prepareEntityImage(file);
      const resetCrop = {
        ...dataMap,
        imagem_escala: "1",
        imagem_x: "0",
        imagem_y: "0",
      };
      setDataMap(resetCrop);
      await updateEntity(worldId, entity.id, {
        imageDataUrl: prepared,
        data: resetCrop,
      });
      setShowCropper(true);
      await onDataChanged();
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setError(err instanceof Error ? err.message : "Erro ao enviar imagem.");
    }
  }

  async function handleRemoveImage() {
    setSaveState("saving");
    try {
      await updateEntity(worldId, entity.id, { imageDataUrl: null });
      setShowCropper(false);
      await onDataChanged();
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setError(err instanceof Error ? err.message : "Erro ao remover imagem.");
    }
  }

  function handleCropChange(next: CircleCropValue) {
    const nextData = {
      ...dataMap,
      imagem_escala: String(next.scale),
      imagem_x: String(next.x),
      imagem_y: String(next.y),
    };
    setDataMap(nextData);
    scheduleSave({ name, type, summary, data: nextData });
  }

  function handleDataFieldChange(key: string, val: string) {
    const nextData = { ...dataMap, [key]: val };
    setDataMap(nextData);
    scheduleSave({ name, type, summary, data: nextData });
  }

  async function handleAddRelation() {
    if (!targetEntityId) return;
    setAddingRel(true);
    setError(null);
    try {
      await createRelation(worldId, {
        fromEntityId: entity.id,
        toEntityId: targetEntityId,
        relationType,
      });
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar relação.");
    } finally {
      setAddingRel(false);
    }
  }

  async function handleRemoveRelation(relationId: string) {
    setError(null);
    try {
      await deleteRelation(worldId, relationId);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao remover relação.");
    }
  }

  async function handleCreateMentionedEntity(mentionName: string) {
    setError(null);
    try {
      const created = await createEntity(worldId, {
        name: mentionName,
        type: "local",
      });
      await createRelation(worldId, {
        fromEntityId: entity.id,
        toEntityId: created.id,
        relationType: "ligada_a",
        notes: `Menção [[${mentionName}]]`,
      });
      await onDataChanged();
      onSelectEntity(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade mencionada.");
    }
  }

  const prompts = (ENTITY_PROMPTS_BY_TYPE[type] ?? []).filter(
    (p) => !(type === "evento" && p.key === "quando")
  );
  const entityRelations = relations.filter(
    (rel) => rel.fromEntityId === entity.id || rel.toEntityId === entity.id
  );
  const entityById = new Map(allEntities.map((e) => [e.id, e]));
  const entityByLowerName = new Map(allEntities.map((e) => [e.name.trim().toLowerCase(), e]));

  const allText = [summary, ...Object.values(dataMap)].join("\n");
  const mentions = extractWikiMentions(allText);
  const accentColor = dataMap.cor || "#22a2e0";
  const cropValue: CircleCropValue = {
    scale: Number(dataMap.imagem_escala || 1) || 1,
    x: Number(dataMap.imagem_x || 0) || 0,
    y: Number(dataMap.imagem_y || 0) || 0,
  };

  return (
    <aside className="entity-drawer" aria-label={`Ficha de ${entity.name}`}>
      <div className="map-drawer-header">
        <div>
          <span className="map-drawer-badge" style={{ color: accentColor }}>
            {ENTITY_TYPE_LABELS[type]}
          </span>
          <h3>{name || entity.name}</h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
            <Check size={13} />
            {saveState === "saving"
              ? "Salvando..."
              : saveState === "error"
                ? "Erro"
                : "Salvo"}
          </span>
          <button type="button" className="btn btn-ghost" aria-label="Fechar ficha" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="map-drawer-body">
        {error ? <div className="error-banner">{error}</div> : null}

        <div
          className="entity-cover-strip entity-crest-preview-bar"
          style={{
            background: `linear-gradient(135deg, ${accentColor}22 0%, transparent 100%), var(--bg-input)`,
            borderColor: accentColor,
          }}
        >
          <CircularCrest
            imageSrc={entity.imageUrl}
            fallbackText={name || entity.name}
            backgroundColor={accentColor}
            size={68}
            scale={cropValue.scale}
            offsetX={cropValue.x}
            offsetY={cropValue.y}
          />
          <div className="entity-crest-actions-col">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <label className="btn btn-secondary" style={{ fontSize: "0.78rem", padding: "6px 10px" }}>
                <ImagePlus size={14} />
                {entity.imageUrl ? "Trocar imagem" : "Brasão / imagem"}
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleImageUpload} />
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: "0.78rem", padding: "6px 10px" }}
                onClick={() => setShowAiImageModal(true)}
              >
                <Sparkles size={14} />
                Gerar com IA
              </button>
              {entity.imageUrl ? (
                <button
                  type="button"
                  className={`btn btn-secondary ${showCropper ? "is-lock-active" : ""}`}
                  style={{ fontSize: "0.78rem", padding: "6px 10px" }}
                  onClick={() => setShowCropper((prev) => !prev)}
                >
                  <Crop size={14} />
                  {showCropper ? "Fechar ajuste" : "Ajustar no círculo"}
                </button>
              ) : null}
              {entity.imageUrl ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: "0.78rem", padding: "6px 8px" }}
                  onClick={handleRemoveImage}
                >
                  Remover
                </button>
              ) : null}
            </div>
            <span className="resolution-hint" style={{ margin: 0 }}>
              Recomendado: <strong>512×512 px</strong> (PNG transparente usa a cor da carta como fundo).
            </span>
          </div>
        </div>

        {entity.imageUrl && showCropper ? (
          <div className="field-group">
            <CircleImageCropper
              imageSrc={entity.imageUrl}
              backgroundColor={accentColor}
              value={cropValue}
              onChange={handleCropChange}
            />
          </div>
        ) : null}

        <div className="modal-two-col">
          <div className="field-group">
            <label className="field-label" htmlFor="entity-drawer-name">
              Nome
            </label>
            <input
              id="entity-drawer-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                scheduleSave({ name: next, type, summary, data: dataMap });
              }}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="entity-drawer-type">
              Tipo
            </label>
            <select
              id="entity-drawer-type"
              className="field-input"
              value={type}
              onChange={(event) => {
                const next = event.target.value as EntityType;
                setType(next);
                scheduleSave({ name, type: next, summary, data: dataMap });
              }}
            >
              {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((key) => (
                <option key={key} value={key}>
                  {ENTITY_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="entity-drawer-visibility">
            Visibilidade
          </label>
          <select
            id="entity-drawer-visibility"
            className="field-input"
            value={visibility}
            onChange={(event) => {
              const next = event.target.value as VisibilityLevel;
              setVisibility(next);
              scheduleSave({ name, type, summary, data: dataMap, visibility: next });
            }}
          >
            {VISIBILITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {VISIBILITY_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="entity-drawer-summary">
            Resumo em uma frase
          </label>
          <textarea
            id="entity-drawer-summary"
            className="field-textarea"
            rows={2}
            placeholder="O essencial para lembrar durante o jogo..."
            value={summary}
            onChange={(event) => {
              const next = event.target.value;
              setSummary(next);
              scheduleSave({ name, type, summary: next, data: dataMap });
            }}
          />
        </div>

        <div className="field-group">
          <span className="field-label">Cor da carta</span>
          <ColorWheelPicker
            value={accentColor}
            onChange={(hex) => handleDataFieldChange("cor", hex)}
          />
        </div>

        {type === "evento" && (
          <div className="entity-prompts-section">
            <span className="field-label" style={{ color: "var(--accent-text)" }}>
              Dados do acontecimento
            </span>

            <div className="modal-two-col">
              <div className="field-group">
                <label className="field-label" htmlFor="event-drawer-session">
                  Sessão vinculada
                </label>
                <select
                  id="event-drawer-session"
                  className="field-input"
                  value={dataMap.sessao_id ?? ""}
                  onChange={(event) => handleDataFieldChange("sessao_id", event.target.value)}
                >
                  <option value="">Nenhuma (evento avulso)</option>
                  {sessionsList.map((sess) => (
                    <option key={sess.id} value={sess.id}>
                      {sess.sessionNumber !== null ? `#${sess.sessionNumber} — ` : ""}
                      {sess.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="event-drawer-origin">
                  Origem
                </label>
                <select
                  id="event-drawer-origin"
                  className="field-input"
                  value={normalizeEventOrigin(dataMap.origem)}
                  onChange={(event) => handleDataFieldChange("origem", event.target.value)}
                >
                  {EVENT_ORIGIN_OPTIONS.map((orig) => (
                    <option key={orig} value={orig}>
                      {EVENT_ORIGIN_LABELS[orig]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="event-drawer-world-date">
                Data no mundo (in-universe)
              </label>
              <input
                id="event-drawer-world-date"
                type="text"
                className="field-input"
                placeholder="Ex.: Noite da lua vermelha, Ano 412, Dia 3 da Viagem"
                value={dataMap.quando ?? ""}
                onChange={(event) => handleDataFieldChange("quando", event.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="event-drawer-text">
                Texto do acontecimento
                <span className="field-hint">(aceita [[Nome]] para ligar entidades)</span>
              </label>
              <textarea
                id="event-drawer-text"
                className="field-textarea"
                rows={4}
                placeholder="Descreva o que aconteceu, quem estava presente e o que mudou..."
                value={dataMap.texto ?? ""}
                onChange={(event) => handleDataFieldChange("texto", event.target.value)}
              />
            </div>
          </div>
        )}

        <div className="entity-prompts-section">
          <span className="field-label" style={{ color: "var(--accent-text)" }}>
            Perguntas curtas (todas opcionais)
          </span>
          {prompts.map((prompt) => (
            <div className="field-group" key={prompt.key}>
              <label className="field-label" htmlFor={`prompt-${prompt.key}`}>
                {prompt.label}
              </label>
              <input
                id={`prompt-${prompt.key}`}
                type="text"
                className="field-input"
                placeholder={prompt.placeholder}
                value={dataMap[prompt.key] ?? ""}
                onChange={(event) => handleDataFieldChange(prompt.key, event.target.value)}
              />
            </div>
          ))}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="entity-drawer-notes">
            Anotações livres
            <span className="field-hint">(use [[Nome]] para criar vínculo)</span>
          </label>
          <textarea
            id="entity-drawer-notes"
            className="field-textarea"
            rows={3}
            placeholder="Ex.: Desconfia da [[Casa Valdren]] desde o incêndio no porto..."
            value={dataMap.notas ?? ""}
            onChange={(event) => handleDataFieldChange("notas", event.target.value)}
          />

          {mentions.length > 0 ? (
            <div className="wiki-mentions-row">
              {mentions.map((mention) => {
                const target = entityByLowerName.get(mention.toLowerCase());
                return target ? (
                  <button
                    key={mention}
                    type="button"
                    className="wiki-mention-chip is-linked"
                    onClick={() => onSelectEntity(target.id)}
                  >
                    <Link2 size={12} /> {target.name}
                  </button>
                ) : (
                  <button
                    key={mention}
                    type="button"
                    className="wiki-mention-chip is-missing"
                    onClick={() => void handleCreateMentionedEntity(mention)}
                  >
                    <Plus size={12} /> Criar "{mention}"
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="entity-relations-box">
          <div className="field-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Link2 size={15} className="accent-icon" />
            Relações ({entityRelations.length})
          </div>

          {entityRelations.length > 0 ? (
            <ul className="relation-list">
              {entityRelations.map((rel) => {
                const isOutgoing = rel.fromEntityId === entity.id;
                const otherId = isOutgoing ? rel.toEntityId : rel.fromEntityId;
                const other = entityById.get(otherId);
                const info = RELATION_KIND_INFO[rel.relationType as RelationKind];
                const relLabel = info?.label ?? rel.relationType;
                const relColor = info?.color ?? "#9b72e8";

                return (
                  <li key={rel.id} className="relation-item">
                    <div className="relation-item-text">
                      <span
                        className="relation-dot"
                        style={{ backgroundColor: relColor }}
                      />
                      <span>
                        {isOutgoing ? (
                          <>
                            <span style={{ color: "var(--text-muted)" }}>{relLabel}</span>{" "}
                            <button
                              type="button"
                              className="relation-link-btn"
                              onClick={() => other && onSelectEntity(other.id)}
                            >
                              {other?.name ?? "Entidade removida"}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="relation-link-btn"
                              onClick={() => other && onSelectEntity(other.id)}
                            >
                              {other?.name ?? "Entidade removida"}
                            </button>{" "}
                            <span style={{ color: "var(--text-muted)" }}>{relLabel}</span> esta
                          </>
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 6px" }}
                      title="Remover relação"
                      onClick={() => void handleRemoveRelation(rel.id)}
                    >
                      <X size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p style={{ margin: "4px 0 10px", fontSize: "0.82rem", color: "var(--text-muted)" }}>
              Nenhuma relação ainda. Ligue esta entidade a aliados, rivais ou lugares.
            </p>
          )}

          {otherEntities.length > 0 ? (
            <div className="relation-add-row">
              <select
                className="field-input"
                aria-label="Tipo de relação"
                value={relationType}
                onChange={(event) => setRelationType(event.target.value as RelationKind)}
              >
                {(Object.keys(RELATION_KIND_INFO) as RelationKind[]).map((key) => (
                  <option key={key} value={key}>
                    {RELATION_KIND_INFO[key].label}
                  </option>
                ))}
              </select>

              <select
                className="field-input"
                aria-label="Entidade relacionada"
                value={targetEntityId}
                onChange={(event) => setTargetEntityId(event.target.value)}
              >
                {otherEntities.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name} ({ENTITY_TYPE_LABELS[other.type]})
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn btn-secondary"
                disabled={addingRel || !targetEntityId}
                onClick={handleAddRelation}
              >
                Ligar
              </button>
            </div>
          ) : null}
        </div>

        <div className="info-box" style={{ marginTop: 14, marginBottom: 14 }}>
          <div style={{ wordBreak: "break-all" }}>
            <span style={{ color: "var(--text-muted)" }}>Entidade compartilhada (UUID): </span>
            <code>{entity.id}</code>
          </div>
          <div>
            <span style={{ color: "var(--text-muted)" }}>Atualizado em: </span>
            <strong>{formatDateTime(entity.updatedAt)}</strong>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: "100%", color: "var(--danger)" }}
          onClick={() => onRequestDelete(entity)}
        >
          <Trash2 size={15} /> Apagar entidade do mundo
        </button>
      </div>

      {showAiImageModal ? (
        <AiImageModal
          worldId={worldId}
          targetKind={getImageTargetForEntity(type)}
          entityId={entity.id}
          defaultPrompt={[name || entity.name, summary, dataMap.aparencia, dataMap.lema]
            .filter((v) => v && v.trim())
            .join(" — ")}
          onAcceptImage={async (imageDataUrl) => {
            const resetCrop = {
              ...dataMap,
              imagem_escala: "1",
              imagem_x: "0",
              imagem_y: "0",
            };
            setDataMap(resetCrop);
            await updateEntity(worldId, entity.id, {
              imageDataUrl,
              data: resetCrop,
            });
            setShowCropper(true);
            await onDataChanged();
            setSaveState("saved");
          }}
          onClose={() => setShowAiImageModal(false)}
        />
      ) : null}
    </aside>
  );
}

export type { DeletedEntitySnapshot };
