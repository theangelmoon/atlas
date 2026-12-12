import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookmarkPlus,
  Check,
  Crop,
  Dices,
  Edit3,
  ImagePlus,
  Link2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createEntity,
  createRelation,
  createSheetTemplate,
  updateSheet,
} from "../api/worlds";
import {
  SHEET_FIELD_TYPE_LABELS,
  evaluateSheetFormulas,
  extractDiceTokensFromText,
  generateSheetUuid,
  isBarValue,
  resolveRollExpression,
  rollFromSheetField,
  slugifyFieldKey,
  type CharacterSheet,
  type SheetBarValue,
  type SheetField,
  type SheetFieldType,
  type SheetRole,
  type SheetSection,
  type StorySection,
} from "../../shared/sheets";
import { extractWikiMentions, type WorldEntity } from "../types";
import { useDice } from "../context/DiceContext";
import {
  CircleImageCropper,
  prepareEntityImage,
  type CircleCropValue,
} from "./CircleImageCropper";
import { CircularCrest } from "./CircularCrest";
import { ColorWheelPicker } from "./ColorWheelPicker";

interface SheetEditorProps {
  worldId: string;
  sheet: CharacterSheet;
  allEntities: WorldEntity[];
  onBack: () => void;
  onSheetUpdated: (next: CharacterSheet) => void;
  onWorldDataChanged: () => Promise<void>;
  onTemplateSaved: () => Promise<void>;
}

function defaultValueForFieldType(type: SheetFieldType): SheetField["value"] {
  switch (type) {
    case "number":
    case "calculated":
      return 0;
    case "checkbox":
      return false;
    case "list":
      return [];
    case "bar":
      return { current: 10, max: 10, temp: 0 };
    default:
      return "";
  }
}

export function SheetEditor({
  worldId,
  sheet,
  allEntities,
  onBack,
  onSheetUpdated,
  onWorldDataChanged,
  onTemplateSaved,
}: SheetEditorProps) {
  const { rollExpression } = useDice();

  const [name, setName] = useState(sheet.name);
  const [role, setRole] = useState<SheetRole>(sheet.role);
  const [entityId, setEntityId] = useState<string | null>(sheet.entityId);
  const [portraitCrop, setPortraitCrop] = useState(sheet.portraitCrop);
  const [sections, setSections] = useState<SheetSection[]>(sheet.sections);
  const [storySections, setStorySections] = useState<StorySection[]>(sheet.storySections);

  const [innerTab, setInnerTab] = useState<"ficha" | "historia">("ficha");
  const [isEditingStructure, setIsEditingStructure] = useState(false);
  const [showPortraitCropper, setShowPortraitCropper] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const [lastSheetRollText, setLastSheetRollText] = useState<string | null>(null);

  // List item draft per field id
  const [listDrafts, setListDrafts] = useState<Record<string, string>>({});

  // Add field modal state
  const [addFieldSectionId, setAddFieldSectionId] = useState<string | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldKey, setNewFieldKey] = useState("");
  const [newFieldType, setNewFieldType] = useState<SheetFieldType>("short_text");
  const [newFieldFormula, setNewFieldFormula] = useState("");
  const [newFieldRoll, setNewFieldRoll] = useState("");

  // Save as template modal
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState(`${sheet.name} (modelo)`);
  const [templateDesc, setTemplateDesc] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setName(sheet.name);
    setRole(sheet.role);
    setEntityId(sheet.entityId);
    setPortraitCrop(sheet.portraitCrop);
    setSections(sheet.sections);
    setStorySections(sheet.storySections);
    setError(null);
    setSaveState("saved");
  }, [sheet.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const evaluated = useMemo(() => evaluateSheetFormulas(sections), [sections]);

  function scheduleSave(patch: {
    name?: string;
    role?: SheetRole;
    entityId?: string | null;
    portraitCrop?: CharacterSheet["portraitCrop"];
    sections?: SheetSection[];
    storySections?: StorySection[];
  }) {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    const nextName = patch.name ?? name;
    if (!nextName.trim()) return;

    setSaveState("saving");
    setError(null);

    const payload = {
      name: (patch.name ?? name).trim(),
      role: patch.role ?? role,
      entityId: patch.entityId !== undefined ? patch.entityId : entityId,
      portraitCrop: patch.portraitCrop ?? portraitCrop,
      sections: patch.sections ?? sections,
      storySections: patch.storySections ?? storySections,
    };

    debounceRef.current = window.setTimeout(async () => {
      try {
        const updated = await updateSheet(worldId, sheet.id, payload);
        onSheetUpdated(updated);
        await onWorldDataChanged();
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setError(err instanceof Error ? err.message : "Erro ao salvar ficha.");
      }
    }, 380);
  }

  async function saveImmediate(patch: Parameters<typeof updateSheet>[2]) {
    setSaveState("saving");
    setError(null);
    try {
      const updated = await updateSheet(worldId, sheet.id, patch);
      onSheetUpdated(updated);
      await onWorldDataChanged();
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setError(err instanceof Error ? err.message : "Erro ao salvar ficha.");
    }
  }

  function handleFieldValueChange(sectionId: string, fieldId: string, value: SheetField["value"]) {
    const nextSections = sections.map((sec) =>
      sec.id === sectionId
        ? {
            ...sec,
            fields: sec.fields.map((f) => (f.id === fieldId ? { ...f, value } : f)),
          }
        : sec
    );
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleFieldMetaChange(
    sectionId: string,
    fieldId: string,
    patch: Partial<Pick<SheetField, "label" | "key" | "formula" | "rollFormula">>
  ) {
    const nextSections = sections.map((sec) =>
      sec.id === sectionId
        ? {
            ...sec,
            fields: sec.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
          }
        : sec
    );
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleMoveSection(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    const copy = [...sections];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    setSections(copy);
    scheduleSave({ sections: copy });
  }

  function handleDeleteSection(sectionId: string) {
    const nextSections = sections.filter((s) => s.id !== sectionId);
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleAddSection() {
    const nextSections: SheetSection[] = [
      ...sections,
      {
        id: generateSheetUuid(),
        title: "Nova seção",
        fields: [],
      },
    ];
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleMoveField(sectionId: string, index: number, delta: -1 | 1) {
    const nextSections = sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= sec.fields.length) return sec;
      const copy = [...sec.fields];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return { ...sec, fields: copy };
    });
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleDeleteField(sectionId: string, fieldId: string) {
    const nextSections = sections.map((sec) =>
      sec.id === sectionId
        ? { ...sec, fields: sec.fields.filter((f) => f.id !== fieldId) }
        : sec
    );
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
  }

  function handleAddFieldSubmit(event: FormEvent) {
    event.preventDefault();
    if (!addFieldSectionId) return;
    const trimmedLabel = newFieldLabel.trim();
    if (!trimmedLabel) return;

    const cleanKey = slugifyFieldKey(newFieldKey.trim() || trimmedLabel);
    const createdField: SheetField = {
      id: generateSheetUuid(),
      key: cleanKey,
      label: trimmedLabel,
      type: newFieldType,
      value: defaultValueForFieldType(newFieldType),
      formula: newFieldType === "calculated" ? newFieldFormula.trim() : undefined,
      rollFormula: newFieldRoll.trim() || undefined,
    };

    const nextSections = sections.map((sec) =>
      sec.id === addFieldSectionId
        ? { ...sec, fields: [...sec.fields, createdField] }
        : sec
    );
    setSections(nextSections);
    scheduleSave({ sections: nextSections });
    setAddFieldSectionId(null);
    setNewFieldLabel("");
    setNewFieldKey("");
    setNewFieldType("short_text");
    setNewFieldFormula("");
    setNewFieldRoll("");
  }

  function handleRollField(field: SheetField) {
    try {
      const result = rollFromSheetField(field, evaluated, name);
      // Record in global DiceContext history too!
      const expr = resolveRollExpression(
        field.rollFormula!,
        field.type === "calculated"
          ? (evaluated.values[field.key] ?? 0)
          : Number(field.value) || 0,
        evaluated.values
      );
      const recorded = rollExpression(expr, `${name} — ${field.label}`);
      const diceStr = recorded.dice.map((d) => d.value).join(", ");
      const modStr =
        recorded.modifier === 0
          ? ""
          : recorded.modifier > 0
            ? ` + ${recorded.modifier}`
            : ` - ${Math.abs(recorded.modifier)}`;
      setLastSheetRollText(
        `${field.label}: ${recorded.notation} → ${recorded.total} ([${diceStr}]${modStr})`
      );
      void result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível rolar este campo.");
    }
  }

  function handleRollInlineToken(rawLabel: string, resolvedExpr: string) {
    try {
      const recorded = rollExpression(resolvedExpr, `${name} — ${rawLabel}`);
      const diceStr = recorded.dice.map((d) => d.value).join(", ");
      const modStr =
        recorded.modifier === 0
          ? ""
          : recorded.modifier > 0
            ? ` + ${recorded.modifier}`
            : ` - ${Math.abs(recorded.modifier)}`;
      setLastSheetRollText(
        `${rawLabel}: ${recorded.notation} → ${recorded.total} ([${diceStr}]${modStr})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao rolar expressão.");
    }
  }

  function handleStoryChange(storyId: string, patch: Partial<StorySection>) {
    const nextStory = storySections.map((s) => (s.id === storyId ? { ...s, ...patch } : s));
    setStorySections(nextStory);
    scheduleSave({ storySections: nextStory });
  }

  function handleAddStorySection() {
    const nextStory: StorySection[] = [
      ...storySections,
      { id: generateSheetUuid(), title: "Segredos / Anotações", content: "" },
    ];
    setStorySections(nextStory);
    scheduleSave({ storySections: nextStory });
  }

  function handleDeleteStorySection(storyId: string) {
    const nextStory = storySections.filter((s) => s.id !== storyId);
    setStorySections(nextStory);
    scheduleSave({ storySections: nextStory });
  }

  async function handlePortraitUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const prepared = await prepareEntityImage(file);
      const resetCrop = { ...portraitCrop, scale: 1, x: 0, y: 0 };
      setPortraitCrop(resetCrop);
      setShowPortraitCropper(true);
      await saveImmediate({ imageDataUrl: prepared, portraitCrop: resetCrop });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar retrato.");
    }
  }

  async function handleSaveTemplateSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = templateName.trim();
    if (!trimmed) return;
    setSavingTemplate(true);
    try {
      await createSheetTemplate(worldId, {
        name: trimmed,
        description: templateDesc.trim(),
        systemName: sheet.systemName,
        sections,
        storySections,
      });
      await onTemplateSaved();
      setIsSaveTemplateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar template.");
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleCreateMention(mentionName: string) {
    try {
      const created = await createEntity(worldId, { name: mentionName, type: "local" });
      if (entityId) {
        await createRelation(worldId, {
          fromEntityId: entityId,
          toEntityId: created.id,
          relationType: "ligada_a",
          notes: `Menção na ficha de ${name}`,
        });
      }
      await onWorldDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade citada.");
    }
  }

  const entityByLowerName = new Map(allEntities.map((e) => [e.name.trim().toLowerCase(), e]));
  const characterEntities = allEntities.filter((e) => e.type === "personagem");

  return (
    <div className="sheet-editor-shell">
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="sheet-topbar-card">
        <div className="sheet-topbar-left">
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            <ArrowLeft size={16} /> Todas as fichas
          </button>

          <CircularCrest
            imageSrc={sheet.imageUrl}
            fallbackText={name || sheet.name}
            backgroundColor={portraitCrop.color}
            size={48}
            scale={portraitCrop.scale}
            offsetX={portraitCrop.x}
            offsetY={portraitCrop.y}
          />

          <div>
            <input
              type="text"
              className="sheet-title-input"
              value={name}
              aria-label="Nome da ficha"
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                scheduleSave({ name: next });
              }}
            />
            <div className="sheet-meta-row">
              <span className="sheet-system-pill">{sheet.systemName}</span>
              <select
                className="sheet-inline-select"
                aria-label="Papel do personagem"
                value={role}
                onChange={(event) => {
                  const nextRole = event.target.value as SheetRole;
                  setRole(nextRole);
                  void saveImmediate({ role: nextRole });
                }}
              >
                <option value="jogador">Jogador</option>
                <option value="npc">NPC</option>
              </select>

              <select
                className="sheet-inline-select"
                aria-label="Entidade vinculada no mundo"
                value={entityId ?? ""}
                onChange={(event) => {
                  const nextEnt = event.target.value || null;
                  setEntityId(nextEnt);
                  void saveImmediate({ entityId: nextEnt });
                }}
              >
                <option value="">Sem vínculo no mundo</option>
                {characterEntities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    Ligada a: {ent.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="sheet-topbar-right">
          <span className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
            <Check size={14} />
            {saveState === "saving" ? "Salvando..." : saveState === "error" ? "Erro" : "Salvo"}
          </span>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setTemplateName(`${name} (modelo)`);
              setIsSaveTemplateOpen(true);
            }}
          >
            <BookmarkPlus size={15} /> Salvar como template
          </button>
        </div>
      </div>

      <div className="sheet-subtabs-bar">
        <div className="view-switch">
          <button
            type="button"
            className={`btn ${innerTab === "ficha" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setInnerTab("ficha")}
          >
            Ficha (regras e atributos)
          </button>
          <button
            type="button"
            className={`btn ${innerTab === "historia" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setInnerTab("historia")}
          >
            História (narrativa e retrato)
          </button>
        </div>

        {innerTab === "ficha" ? (
          <button
            type="button"
            className={`btn btn-secondary ${isEditingStructure ? "is-lock-active" : ""}`}
            onClick={() => setIsEditingStructure((prev) => !prev)}
          >
            <Edit3 size={15} />
            {isEditingStructure ? "Concluir edição da ficha" : "Personalizar seções e campos"}
          </button>
        ) : null}
      </div>

      {lastSheetRollText ? (
        <div className="sheet-roll-banner" role="status">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Dices size={17} className="accent-icon" />
            <span>{lastSheetRollText}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "3px 6px" }}
            onClick={() => setLastSheetRollText(null)}
          >
            <X size={15} />
          </button>
        </div>
      ) : null}

      {innerTab === "ficha" ? (
        <div className="sheet-sections-grid">
          {sections.map((section, secIndex) => (
            <section key={section.id} className="panel-card sheet-section-card">
              <div className="sheet-section-header">
                {isEditingStructure ? (
                  <input
                    type="text"
                    className="field-input"
                    value={section.title}
                    onChange={(event) => {
                      const nextTitle = event.target.value;
                      const next = sections.map((s) =>
                        s.id === section.id ? { ...s, title: nextTitle } : s
                      );
                      setSections(next);
                      scheduleSave({ sections: next });
                    }}
                  />
                ) : (
                  <h3>{section.title}</h3>
                )}

                {isEditingStructure ? (
                  <div className="sheet-section-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Subir seção"
                      disabled={secIndex === 0}
                      onClick={() => handleMoveSection(secIndex, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Descer seção"
                      disabled={secIndex === sections.length - 1}
                      onClick={() => handleMoveSection(secIndex, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Apagar seção"
                      onClick={() => handleDeleteSection(section.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="sheet-fields-list">
                {section.fields.map((field, fieldIndex) => {
                  const computedVal = evaluated.values[field.key];
                  const formulaErr = evaluated.errors[field.id];

                  return (
                    <div key={field.id} className="sheet-field-row">
                      {isEditingStructure ? (
                        <div className="sheet-field-edit-bar">
                          <input
                            type="text"
                            className="field-input"
                            value={field.label}
                            placeholder="Nome do campo"
                            onChange={(event) =>
                              handleFieldMetaChange(section.id, field.id, {
                                label: event.target.value,
                              })
                            }
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.key}
                            placeholder="chave"
                            title="Chave usada em fórmulas (ex.: forca)"
                            onChange={(event) =>
                              handleFieldMetaChange(section.id, field.id, {
                                key: slugifyFieldKey(event.target.value),
                              })
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={fieldIndex === 0}
                            onClick={() => handleMoveField(section.id, fieldIndex, -1)}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={fieldIndex === section.fields.length - 1}
                            onClick={() => handleMoveField(section.id, fieldIndex, 1)}
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => handleDeleteField(section.id, field.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : null}

                      {field.type === "checkbox" ? (
                        <label className="sheet-checkbox-row">
                          <input
                            type="checkbox"
                            checked={Boolean(field.value)}
                            className="tab-checkbox"
                            onChange={(event) =>
                              handleFieldValueChange(section.id, field.id, event.target.checked)
                            }
                          />
                          <span>{field.label}</span>
                        </label>
                      ) : field.type === "calculated" ? (
                        <div className="sheet-calculated-row">
                          <div>
                            <div className="sheet-field-label">{field.label}</div>
                            {isEditingStructure ? (
                              <input
                                type="text"
                                className="field-input"
                                style={{ marginTop: 4, fontSize: "0.8rem", fontFamily: "monospace" }}
                                value={field.formula ?? ""}
                                placeholder="Ex.: floor((forca - 10) / 2)"
                                onChange={(event) =>
                                  handleFieldMetaChange(section.id, field.id, {
                                    formula: event.target.value,
                                  })
                                }
                              />
                            ) : null}
                            {formulaErr ? (
                              <span style={{ color: "var(--danger)", fontSize: "0.76rem" }}>
                                {formulaErr}
                              </span>
                            ) : null}
                          </div>

                          <div className="sheet-calc-right">
                            <span className="sheet-calc-value">
                              {computedVal >= 0 && field.rollFormula ? `+${computedVal}` : computedVal}
                            </span>
                            {field.rollFormula ? (
                              <button
                                type="button"
                                className="btn btn-secondary sheet-roll-btn"
                                title={`Rolar ${field.label}`}
                                onClick={() => handleRollField(field)}
                              >
                                <Dices size={15} />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : field.type === "bar" && isBarValue(field.value) ? (
                        <div className="sheet-bar-field">
                          <div className="sheet-bar-top">
                            <span className="sheet-field-label">{field.label}</span>
                            <span className="sheet-bar-numbers">
                              {field.value.current} / {field.value.max}
                              {field.value.temp ? ` (+${field.value.temp} temp)` : ""}
                            </span>
                          </div>
                          <div className="sheet-bar-track">
                            <div
                              className="sheet-bar-fill"
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    field.value.max > 0
                                      ? (field.value.current / field.value.max) * 100
                                      : 0
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="sheet-bar-controls">
                            <button
                              type="button"
                              className="btn btn-secondary dice-step-btn"
                              onClick={() => {
                                const cur = field.value as SheetBarValue;
                                handleFieldValueChange(section.id, field.id, {
                                  ...cur,
                                  current: Math.max(0, cur.current - 1),
                                });
                              }}
                            >
                              −1
                            </button>
                            <input
                              type="number"
                              className="field-input"
                              aria-label={`${field.label} atual`}
                              value={field.value.current}
                              onChange={(event) => {
                                const cur = field.value as SheetBarValue;
                                handleFieldValueChange(section.id, field.id, {
                                  ...cur,
                                  current: Number(event.target.value) || 0,
                                });
                              }}
                            />
                            <span style={{ color: "var(--text-muted)" }}>/</span>
                            <input
                              type="number"
                              className="field-input"
                              aria-label={`${field.label} máximo`}
                              value={field.value.max}
                              onChange={(event) => {
                                const cur = field.value as SheetBarValue;
                                handleFieldValueChange(section.id, field.id, {
                                  ...cur,
                                  max: Number(event.target.value) || 0,
                                });
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-secondary dice-step-btn"
                              onClick={() => {
                                const cur = field.value as SheetBarValue;
                                handleFieldValueChange(section.id, field.id, {
                                  ...cur,
                                  current: cur.current + 1,
                                });
                              }}
                            >
                              +1
                            </button>
                          </div>
                        </div>
                      ) : field.type === "list" ? (
                        <div className="sheet-list-field">
                          <span className="sheet-field-label">{field.label}</span>
                          {Array.isArray(field.value) && field.value.length > 0 ? (
                            <ul className="sheet-items-ul">
                              {field.value.map((itemText, idx) => {
                                const diceTokens = extractDiceTokensFromText(
                                  itemText,
                                  evaluated.values
                                );
                                return (
                                  <li key={idx} className="sheet-list-item">
                                    <span className="sheet-list-item-text">{itemText}</span>
                                    <div className="sheet-list-item-actions">
                                      {diceTokens.map((tok, tIdx) => (
                                        <button
                                          key={tIdx}
                                          type="button"
                                          className="dice-preset-chip"
                                          title={`Rolar ${tok.resolved}`}
                                          onClick={() =>
                                            handleRollInlineToken(itemText.split("—")[0].trim(), tok.resolved)
                                          }
                                        >
                                          <Dices size={11} style={{ marginRight: 4, verticalAlign: "-1px" }} />
                                          {tok.resolved}
                                        </button>
                                      ))}
                                      <button
                                        type="button"
                                        className="btn btn-ghost"
                                        style={{ padding: "2px 6px" }}
                                        onClick={() => {
                                          const list = [...(field.value as string[])];
                                          list.splice(idx, 1);
                                          handleFieldValueChange(section.id, field.id, list);
                                        }}
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : null}

                          <div className="sheet-list-add-row">
                            <input
                              type="text"
                              className="field-input"
                              placeholder="Adicionar item..."
                              value={listDrafts[field.id] ?? ""}
                              onChange={(event) =>
                                setListDrafts((prev) => ({
                                  ...prev,
                                  [field.id]: event.target.value,
                                }))
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  const text = (listDrafts[field.id] ?? "").trim();
                                  if (!text) return;
                                  const nextList = [
                                    ...(Array.isArray(field.value) ? field.value : []),
                                    text,
                                  ];
                                  handleFieldValueChange(section.id, field.id, nextList);
                                  setListDrafts((prev) => ({ ...prev, [field.id]: "" }));
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => {
                                const text = (listDrafts[field.id] ?? "").trim();
                                if (!text) return;
                                const nextList = [
                                  ...(Array.isArray(field.value) ? field.value : []),
                                  text,
                                ];
                                handleFieldValueChange(section.id, field.id, nextList);
                                setListDrafts((prev) => ({ ...prev, [field.id]: "" }));
                              }}
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        </div>
                      ) : field.type === "number" ? (
                        <div className="sheet-number-row">
                          <span className="sheet-field-label">{field.label}</span>
                          <div className="sheet-calc-right">
                            <input
                              type="number"
                              className="field-input sheet-number-input"
                              value={Number(field.value) || 0}
                              onChange={(event) =>
                                handleFieldValueChange(
                                  section.id,
                                  field.id,
                                  Number(event.target.value) || 0
                                )
                              }
                            />
                            {field.rollFormula ? (
                              <button
                                type="button"
                                className="btn btn-secondary sheet-roll-btn"
                                title={`Rolar ${field.label}`}
                                onClick={() => handleRollField(field)}
                              >
                                <Dices size={15} />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : field.type === "long_text" ? (
                        <div className="field-group" style={{ marginBottom: 0 }}>
                          <label className="sheet-field-label">{field.label}</label>
                          <textarea
                            className="field-textarea"
                            rows={3}
                            value={String(field.value ?? "")}
                            onChange={(event) =>
                              handleFieldValueChange(section.id, field.id, event.target.value)
                            }
                          />
                        </div>
                      ) : (
                        <div className="sheet-short-row">
                          <span className="sheet-field-label">{field.label}</span>
                          <input
                            type="text"
                            className="field-input"
                            value={String(field.value ?? "")}
                            onChange={(event) =>
                              handleFieldValueChange(section.id, field.id, event.target.value)
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {isEditingStructure ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ marginTop: 12, width: "100%" }}
                  onClick={() => setAddFieldSectionId(section.id)}
                >
                  <Plus size={15} /> Adicionar campo nesta seção
                </button>
              ) : null}
            </section>
          ))}

          {isEditingStructure ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ gridColumn: "1 / -1", justifySelf: "start" }}
              onClick={handleAddSection}
            >
              <Plus size={16} /> Nova seção na ficha
            </button>
          ) : null}
        </div>
      ) : (
        <div className="sheet-story-layout">
          <section className="panel-card">
            <h3 style={{ marginTop: 0 }}>Retrato e aparência visual</h3>
            <div
              className="entity-cover-strip entity-crest-preview-bar"
              style={{
                background: `linear-gradient(135deg, ${portraitCrop.color}22 0%, transparent 100%), var(--bg-input)`,
                borderColor: portraitCrop.color,
              }}
            >
              <CircularCrest
                imageSrc={sheet.imageUrl}
                fallbackText={name || sheet.name}
                backgroundColor={portraitCrop.color}
                size={76}
                scale={portraitCrop.scale}
                offsetX={portraitCrop.x}
                offsetY={portraitCrop.y}
              />
              <div className="entity-crest-actions-col">
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <label className="btn btn-secondary" style={{ fontSize: "0.82rem", padding: "7px 12px" }}>
                    <ImagePlus size={15} />
                    {sheet.imageUrl ? "Trocar retrato" : "Enviar retrato"}
                    <input type="file" accept="image/*" style={{ display: "none" }} onChange={handlePortraitUpload} />
                  </label>
                  {sheet.imageUrl ? (
                    <button
                      type="button"
                      className={`btn btn-secondary ${showPortraitCropper ? "is-lock-active" : ""}`}
                      style={{ fontSize: "0.82rem", padding: "7px 12px" }}
                      onClick={() => setShowPortraitCropper((prev) => !prev)}
                    >
                      <Crop size={15} />
                      {showPortraitCropper ? "Fechar recorte" : "Ajustar no círculo"}
                    </button>
                  ) : null}
                  {sheet.imageUrl ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: "0.82rem" }}
                      onClick={() => void saveImmediate({ imageDataUrl: null })}
                    >
                      Remover
                    </button>
                  ) : null}
                </div>
                <span className="resolution-hint" style={{ margin: 0 }}>
                  Recomendado para retrato: <strong>512×512 px</strong> (PNG transparente usa a cor ao lado).
                </span>
              </div>
            </div>

            {sheet.imageUrl && showPortraitCropper ? (
              <div style={{ marginBottom: 14 }}>
                <CircleImageCropper
                  imageSrc={sheet.imageUrl}
                  backgroundColor={portraitCrop.color}
                  value={{ scale: portraitCrop.scale, x: portraitCrop.x, y: portraitCrop.y }}
                  onChange={(crop: CircleCropValue) => {
                    const nextCrop = { ...portraitCrop, ...crop };
                    setPortraitCrop(nextCrop);
                    scheduleSave({ portraitCrop: nextCrop });
                  }}
                />
              </div>
            ) : null}

            <div className="field-group" style={{ marginBottom: 0 }}>
              <span className="field-label">Cor do retrato</span>
              <ColorWheelPicker
                value={portraitCrop.color}
                onChange={(hex) => {
                  const nextCrop = { ...portraitCrop, color: hex };
                  setPortraitCrop(nextCrop);
                  scheduleSave({ portraitCrop: nextCrop });
                }}
              />
            </div>
          </section>

          {storySections.map((story) => {
            const mentions = extractWikiMentions(story.content);
            return (
              <section key={story.id} className="panel-card">
                <div className="sheet-section-header">
                  <input
                    type="text"
                    className="sheet-story-title-input"
                    value={story.title}
                    onChange={(event) =>
                      handleStoryChange(story.id, { title: event.target.value })
                    }
                  />
                  {storySections.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Apagar seção"
                      onClick={() => handleDeleteStorySection(story.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  ) : null}
                </div>

                <textarea
                  className="field-textarea"
                  rows={4}
                  placeholder={`Escreva aqui sobre ${story.title.toLowerCase()}... Use [[Nome]] para mencionar lugares, casas ou personagens do mundo.`}
                  value={story.content}
                  onChange={(event) =>
                    handleStoryChange(story.id, { content: event.target.value })
                  }
                />

                {mentions.length > 0 ? (
                  <div className="wiki-mentions-row">
                    {mentions.map((mention) => {
                      const target = entityByLowerName.get(mention.toLowerCase());
                      return target ? (
                        <span key={mention} className="wiki-mention-chip is-linked">
                          <Link2 size={12} /> {target.name}
                        </span>
                      ) : (
                        <button
                          key={mention}
                          type="button"
                          className="wiki-mention-chip is-missing"
                          onClick={() => void handleCreateMention(mention)}
                        >
                          <Plus size={12} /> Criar "{mention}" no mundo
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}

          <div>
            <button type="button" className="btn btn-secondary" onClick={handleAddStorySection}>
              <Plus size={16} /> Adicionar seção na História (ex.: Medos, Segredos)
            </button>
          </div>
        </div>
      )}

      {addFieldSectionId ? (
        <div className="modal-backdrop" onClick={() => setAddFieldSectionId(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <h2>Adicionar campo</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setAddFieldSectionId(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddFieldSubmit}>
              <div className="modal-two-col">
                <div className="field-group">
                  <label className="field-label" htmlFor="add-field-label">
                    Nome do campo
                  </label>
                  <input
                    id="add-field-label"
                    type="text"
                    className="field-input"
                    placeholder="Ex.: Sanidade, Bônus de Ataque..."
                    value={newFieldLabel}
                    onChange={(event) => {
                      setNewFieldLabel(event.target.value);
                      if (!newFieldKey) {
                        // keep auto key preview
                      }
                    }}
                    autoFocus
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="add-field-type">
                    Tipo do campo
                  </label>
                  <select
                    id="add-field-type"
                    className="field-input"
                    value={newFieldType}
                    onChange={(event) => setNewFieldType(event.target.value as SheetFieldType)}
                  >
                    {(Object.keys(SHEET_FIELD_TYPE_LABELS) as SheetFieldType[]).map((key) => (
                      <option key={key} value={key}>
                        {SHEET_FIELD_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="add-field-key">
                  Nome curto para fórmulas
                  <span className="field-hint">(sem espaços)</span>
                </label>
                <input
                  id="add-field-key"
                  type="text"
                  className="field-input"
                  placeholder={slugifyFieldKey(newFieldLabel || "campo")}
                  value={newFieldKey}
                  onChange={(event) => setNewFieldKey(event.target.value)}
                />
              </div>

              {newFieldType === "calculated" ? (
                <div className="field-group">
                  <label className="field-label" htmlFor="add-field-formula">
                    Fórmula matemática
                  </label>
                  <input
                    id="add-field-formula"
                    type="text"
                    className="field-input"
                    placeholder="Ex.: floor((forca - 10) / 2)"
                    value={newFieldFormula}
                    onChange={(event) => setNewFieldFormula(event.target.value)}
                  />
                </div>
              ) : null}

              {newFieldType === "number" || newFieldType === "calculated" ? (
                <div className="field-group">
                  <label className="field-label" htmlFor="add-field-roll">
                    Rolagem ao clicar
                    <span className="field-hint">(opcional)</span>
                  </label>
                  <input
                    id="add-field-roll"
                    type="text"
                    className="field-input"
                    placeholder="Ex.: 1d20 + {self}"
                    value={newFieldRoll}
                    onChange={(event) => setNewFieldRoll(event.target.value)}
                  />
                </div>
              ) : null}

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setAddFieldSectionId(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Adicionar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isSaveTemplateOpen ? (
        <div className="modal-backdrop" onClick={() => setIsSaveTemplateOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <h2>Salvar ficha como template</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setIsSaveTemplateOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveTemplateSubmit}>
              <div className="field-group">
                <label className="field-label" htmlFor="tpl-name">
                  Nome do modelo
                </label>
                <input
                  id="tpl-name"
                  type="text"
                  className="field-input"
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  autoFocus
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="tpl-desc">
                  Descrição curta
                  <span className="field-hint">(opcional)</span>
                </label>
                <textarea
                  id="tpl-desc"
                  className="field-textarea"
                  rows={2}
                  placeholder="Ex.: Ficha simplificada para monstros ou outro sistema."
                  value={templateDesc}
                  onChange={(event) => setTemplateDesc(event.target.value)}
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsSaveTemplateOpen(false)}
                  disabled={savingTemplate}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingTemplate}>
                  {savingTemplate ? "Salvando..." : "Salvar template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
