import { useState, type FormEvent } from "react";
import { BookmarkPlus, Plus, Trash2, Users, X } from "lucide-react";
import {
  QUICK_SAVE_ATTRS,
  formatAttributeModifier,
  generateGmUuid,
  getNextNumberedCreatureNames,
  type CreateQuickCreatureTemplateInput,
  type QuickCreature,
  type QuickCreatureAttack,
  type QuickCreatureAttributes,
  type QuickCreatureTemplate,
  type QuickSaveAttr,
} from "../../shared/gmScreen";

interface QuickCreatureModalProps {
  templates: QuickCreatureTemplate[];
  existingNames: string[];
  editingCreature?: QuickCreature | null;
  onClose: () => void;
  onCreateCreatures: (creatures: QuickCreature[]) => Promise<void>;
  onUpdateCreature: (creature: QuickCreature) => Promise<void>;
  onSaveTemplate: (input: CreateQuickCreatureTemplateInput) => Promise<QuickCreatureTemplate>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
}

const DEFAULT_ATTRS: QuickCreatureAttributes = {
  for: 10,
  des: 12,
  con: 10,
  int: 10,
  sab: 10,
  car: 10,
};

const ATTRIBUTE_FIELDS: Array<{ key: keyof QuickCreatureAttributes; label: string }> = [
  { key: "for", label: "FOR" },
  { key: "des", label: "DES" },
  { key: "con", label: "CON" },
  { key: "int", label: "INT" },
  { key: "sab", label: "SAB" },
  { key: "car", label: "CAR" },
];

export function QuickCreatureModal({
  templates,
  existingNames,
  editingCreature,
  onClose,
  onCreateCreatures,
  onUpdateCreature,
  onSaveTemplate,
  onDeleteTemplate,
}: QuickCreatureModalProps) {
  const isEditing = Boolean(editingCreature);
  const firstTemplate = templates[0];

  const [name, setName] = useState(
    editingCreature ? editingCreature.name : firstTemplate?.name ?? "Goblin"
  );
  const [hpMax, setHpMax] = useState(
    editingCreature ? editingCreature.hpMax : firstTemplate?.hpMax ?? 12
  );
  const [ac, setAc] = useState(
    editingCreature ? editingCreature.ac : firstTemplate?.ac ?? 13
  );
  const [attributes, setAttributes] = useState<QuickCreatureAttributes>(
    editingCreature
      ? { ...editingCreature.attributes }
      : firstTemplate
        ? { ...firstTemplate.attributes }
        : { ...DEFAULT_ATTRS }
  );
  const [attacks, setAttacks] = useState<QuickCreatureAttack[]>(
    editingCreature
      ? editingCreature.attacks.map((a) => ({ ...a }))
      : firstTemplate
        ? firstTemplate.attacks.map((a) => ({ ...a, id: generateGmUuid() }))
        : [{ id: generateGmUuid(), name: "Ataque básico", mode: "acerto", attackBonus: 3, saveDc: 13, saveAttr: "DES", damageExpr: "1d6+1" }]
  );
  const [notes, setNotes] = useState(
    editingCreature ? editingCreature.notes : firstTemplate?.notes ?? ""
  );
  const [copyCount, setCopyCount] = useState(1);
  const [saving, setSaving] = useState(false);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function applyTemplate(tpl: QuickCreatureTemplate) {
    setName(tpl.name);
    setHpMax(tpl.hpMax);
    setAc(tpl.ac);
    setAttributes({ ...tpl.attributes });
    setAttacks(tpl.attacks.map((a) => ({ ...a, id: generateGmUuid() })));
    setNotes(tpl.notes);
    setError(null);
  }

  function handleAttrChange(key: keyof QuickCreatureAttributes, raw: string) {
    const num = Number.parseInt(raw, 10);
    setAttributes((prev) => ({
      ...prev,
      [key]: Number.isFinite(num) ? Math.max(1, Math.min(30, num)) : 10,
    }));
  }

  function handleAddAttack() {
    setAttacks((prev) => [
      ...prev,
      {
        id: generateGmUuid(),
        name: "Novo ataque",
        mode: "acerto",
        attackBonus: 3,
        saveDc: 13,
        saveAttr: "DES",
        damageExpr: "1d6+1",
      },
    ]);
  }

  function handleUpdateAttack(id: string, patch: Partial<QuickCreatureAttack>) {
    setAttacks((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }

  function handleRemoveAttack(id: string) {
    setAttacks((prev) => prev.filter((a) => a.id !== id));
  }

  async function handleSaveAsTemplate() {
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Dê um nome antes de salvar como modelo.");
      return;
    }
    try {
      setSaving(true);
      setError(null);
      await onSaveTemplate({
        name: cleanName,
        description: `PV ${hpMax} · CA ${ac} · ${attacks.length} ataque(s)`,
        hpMax,
        ac,
        attributes,
        attacks,
        notes,
      });
      setTemplateNotice(`Modelo "${cleanName}" salvo para futuros encontros.`);
      window.setTimeout(() => setTemplateNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar modelo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Dê um nome à criatura ou figurante.");
      return;
    }

    const safeHp = Math.max(1, Math.trunc(Number(hpMax) || 1));
    const safeAc = Math.max(0, Math.trunc(Number(ac) || 0));
    const cleanAttacks: QuickCreatureAttack[] = attacks
      .filter((a) => a.name.trim())
      .map((a) => ({
        id: a.id || generateGmUuid(),
        name: a.name.trim(),
        mode: a.mode === "salvaguarda" ? "salvaguarda" : "acerto",
        attackBonus: Math.trunc(Number(a.attackBonus) || 0),
        saveDc: Math.max(1, Math.trunc(Number(a.saveDc) || 13)),
        saveAttr: QUICK_SAVE_ATTRS.includes(a.saveAttr as QuickSaveAttr)
          ? (a.saveAttr as QuickSaveAttr)
          : "DES",
        damageExpr: a.damageExpr.trim() || "1d6",
      }));

    try {
      setSaving(true);
      setError(null);

      if (editingCreature) {
        const nextHpCurrent = Math.min(editingCreature.hpCurrent, safeHp);
        await onUpdateCreature({
          ...editingCreature,
          name: cleanName,
          hpMax: safeHp,
          hpCurrent: nextHpCurrent,
          ac: safeAc,
          attributes: { ...attributes },
          attacks: cleanAttacks,
          notes: notes.trim(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        const now = new Date().toISOString();
        const names = getNextNumberedCreatureNames(cleanName, existingNames, copyCount);
        const created: QuickCreature[] = names.map((assignedName) => ({
          id: generateGmUuid(),
          name: assignedName,
          hpCurrent: safeHp,
          hpMax: safeHp,
          ac: safeAc,
          attributes: { ...attributes },
          attacks: cleanAttacks.map((a) => ({ ...a, id: generateGmUuid() })),
          notes: notes.trim(),
          conditions: [],
          linkedEntityId: null,
          createdAt: now,
          updatedAt: now,
        }));
        await onCreateCreatures(created);
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar ficha rápida.");
    } finally {
      setSaving(false);
    }
  }

  const previewNames =
    !isEditing && copyCount > 1
      ? getNextNumberedCreatureNames(name.trim() || "Criatura", existingNames, copyCount)
      : [];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-panel is-fixed-shell modal-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
              {isEditing ? "Editar ficha rápida" : "Nova ficha rápida (monstro / figurante)"}
            </h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Bloco simples para encontros e improvisos — rolagem de ataque em 1 clique.
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form-shell">
          <div className="modal-body-scroll">
            {!isEditing && (
              <div className="field-group" style={{ marginBottom: 14 }}>
                <span className="field-label">Modelos prontos e salvos</span>
                <div className="gm-template-pills">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="gm-template-pill-wrap">
                      <button
                        type="button"
                        className="gm-template-pill"
                        onClick={() => applyTemplate(tpl)}
                        title={tpl.description}
                      >
                        <strong>{tpl.name}</strong>
                        <span>
                          PV {tpl.hpMax} · CA {tpl.ac}
                        </span>
                      </button>
                      {!tpl.isBuiltIn && (
                        <button
                          type="button"
                          className="gm-template-delete"
                          title={`Apagar modelo ${tpl.name}`}
                          onClick={() => onDeleteTemplate(tpl.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="gm-modal-row-3">
              <label className="field-group" style={{ flex: 2 }}>
                <span className="field-label">Nome</span>
                <input
                  className="text-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Goblin, Guarda da Muralha, Dragão Jovem..."
                  autoFocus
                />
              </label>

              <label className="field-group" style={{ flex: 1 }}>
                <span className="field-label">PV máximo</span>
                <input
                  type="number"
                  min={1}
                  className="text-input"
                  value={hpMax}
                  onChange={(e) => setHpMax(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
                />
              </label>

              <label className="field-group" style={{ flex: 1 }}>
                <span className="field-label">CA / Defesa</span>
                <input
                  type="number"
                  min={0}
                  className="text-input"
                  value={ac}
                  onChange={(e) => setAc(Math.max(0, Number.parseInt(e.target.value, 10) || 0))}
                />
              </label>
            </div>

            {!isEditing && (
              <div className="gm-copy-count-box">
                <label className="gm-copy-count-label">
                  <Users size={15} />
                  <span>Quantas cópias criar agora?</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    className="text-input gm-copy-input"
                    value={copyCount}
                    onChange={(e) =>
                      setCopyCount(
                        Math.max(1, Math.min(20, Number.parseInt(e.target.value, 10) || 1))
                      )
                    }
                  />
                </label>
                {previewNames.length > 0 && (
                  <p className="field-help" style={{ margin: "6px 0 0" }}>
                    Vai criar com numeração independente: {previewNames.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="field-group" style={{ marginTop: 12 }}>
              <span className="field-label">6 atributos básicos</span>
              <div className="gm-attrs-grid">
                {ATTRIBUTE_FIELDS.map((item) => (
                  <label key={item.key} className="gm-attr-input-box">
                    <span>{item.label}</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      className="text-input"
                      value={attributes[item.key]}
                      onChange={(e) => handleAttrChange(item.key, e.target.value)}
                    />
                    <small>{formatAttributeModifier(attributes[item.key])}</small>
                  </label>
                ))}
              </div>
            </div>

            <div className="field-group" style={{ marginTop: 14 }}>
              <div className="gm-section-inline-head">
                <span className="field-label" style={{ marginBottom: 0 }}>
                  Ataques e habilidades (1 clique rola na hora)
                </span>
                <button type="button" className="ghost-button" onClick={handleAddAttack}>
                  <Plus size={14} /> Adicionar ataque
                </button>
              </div>
              <div className="gm-attacks-edit-list">
                {attacks.map((attack) => {
                  const isSave = attack.mode === "salvaguarda";
                  return (
                    <div key={attack.id} className="gm-attack-edit-row">
                      <label className="gm-mini-labeled">
                        <span>Nome</span>
                        <input
                          className="text-input"
                          placeholder="Nome (ex.: Cimitarra ou Sopro)"
                          value={attack.name}
                          onChange={(e) => handleUpdateAttack(attack.id, { name: e.target.value })}
                        />
                      </label>

                      <label className="gm-mini-labeled">
                        <span>Tipo</span>
                        <select
                          className="select-input"
                          value={isSave ? "salvaguarda" : "acerto"}
                          onChange={(e) =>
                            handleUpdateAttack(attack.id, {
                              mode: e.target.value === "salvaguarda" ? "salvaguarda" : "acerto",
                              saveDc: attack.saveDc ?? 13,
                              saveAttr: attack.saveAttr ?? "DES",
                            })
                          }
                        >
                          <option value="acerto">Acerto (+)</option>
                          <option value="salvaguarda">Salvaguarda (CD)</option>
                        </select>
                      </label>

                      {isSave ? (
                        <div className="gm-save-pair">
                          <label className="gm-mini-labeled">
                            <span>CD</span>
                            <input
                              type="number"
                              min={1}
                              className="text-input"
                              value={attack.saveDc ?? 13}
                              onChange={(e) =>
                                handleUpdateAttack(attack.id, {
                                  saveDc: Math.max(1, Number.parseInt(e.target.value, 10) || 13),
                                })
                              }
                            />
                          </label>
                          <label className="gm-mini-labeled">
                            <span>Atributo</span>
                            <select
                              className="select-input"
                              value={attack.saveAttr ?? "DES"}
                              onChange={(e) =>
                                handleUpdateAttack(attack.id, {
                                  saveAttr: e.target.value as QuickSaveAttr,
                                })
                              }
                            >
                              {QUICK_SAVE_ATTRS.map((attr) => (
                                <option key={attr} value={attr}>
                                  {attr}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      ) : (
                        <label className="gm-mini-labeled">
                          <span>Acerto +</span>
                          <input
                            type="number"
                            className="text-input"
                            value={attack.attackBonus}
                            onChange={(e) =>
                              handleUpdateAttack(attack.id, {
                                attackBonus: Number.parseInt(e.target.value, 10) || 0,
                              })
                            }
                          />
                        </label>
                      )}

                      <label className="gm-mini-labeled">
                        <span>Dano</span>
                        <input
                          className="text-input"
                          placeholder="1d6+2"
                          value={attack.damageExpr}
                          onChange={(e) =>
                            handleUpdateAttack(attack.id, { damageExpr: e.target.value })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => handleRemoveAttack(attack.id)}
                        aria-label="Remover ataque"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <label className="field-group" style={{ marginTop: 14 }}>
              <span className="field-label">1 linha de notas / tática (opcional)</span>
              <input
                className="text-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Foge se perder metade do bando; imune a veneno."
              />
            </label>

            {templateNotice && <p className="inline-saved-badge">{templateNotice}</p>}
            {error && <p className="error-banner">{error}</p>}
          </div>

          <div className="modal-actions modal-actions-sticky" style={{ justifyContent: "space-between" }}>
            <button
              type="button"
              className="ghost-button"
              onClick={handleSaveAsTemplate}
              disabled={saving}
            >
              <BookmarkPlus size={15} /> Salvar como modelo
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="ghost-button" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="primary-button" disabled={saving}>
                {saving
                  ? "Salvando..."
                  : isEditing
                    ? "Salvar alterações"
                    : copyCount > 1
                      ? `Criar ${copyCount} cópias`
                      : "Adicionar ao Escudo"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
