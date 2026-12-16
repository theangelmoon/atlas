import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Clock,
  Columns2,
  CopyPlus,
  Dices,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  GripVertical,
  Heart,
  Map as MapIcon,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Square,
  Swords,
  Trash2,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import {
  createEntity,
  createQuickCreatureTemplate,
  createRelation,
  deleteEntity,
  deleteQuickCreatureTemplate,
  listSessions,
  promoteQuickCreatureToEntity,
  restoreEntity,
  updateSheet,
} from "../api/worlds";
import {
  GM_CONDITION_PRESETS,
  GM_PANEL_LABELS,
  GM_SITUATION_TAG_PRESETS,
  applyAcToSheetSections,
  applyHpToSheetSections,
  duplicateCreatureWithNumbering,
  formatAttributeModifier,
  formatQuickAttackShort,
  generateGmUuid,
  instantiateQuickCreatureFromTemplate,
  parseSheetCombatSnapshot,
  type CreateQuickCreatureTemplateInput,
  type GmPanelId,
  type InitiativeEntry,
  type QuickCreature,
  type QuickCreatureAttack,
  type QuickCreatureTemplate,
} from "../../shared/gmScreen";
import type { CharacterSheet } from "../../shared/sheets";
import type { SessionLog } from "../../shared/sessions";
import { useDice } from "../context/DiceContext";
import { useGmScreenStore } from "../hooks/useGmScreenStore";
import {
  ENTITY_TYPE_LABELS,
  VISIBILITY_LABELS,
  VISIBILITY_OPTIONS,
  extractWikiMentions,
  type DeletedEntitySnapshot,
  type VisibilityLevel,
  type WorldEntity,
} from "../types";
import { AiImprovModal } from "./AiImprovModal";
import { CircularCrest } from "./CircularCrest";
import { DiceRollerPanel } from "./DiceRollerPanel";
import { EntityDetailDrawer } from "./EntityDetailDrawer";
import { GmLocationMapModal } from "./GmLocationMapModal";
import { GmQuickSearchModal } from "./GmQuickSearchModal";
import { QuickCreatureModal } from "./QuickCreatureModal";
import { SheetEditor } from "./SheetEditor";

interface GmScreenTabProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
  isDetachedWindow?: boolean;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface UndoToastState {
  label: string;
  onUndo: () => Promise<void>;
}

const ATTRIBUTE_ORDER: Array<{ key: keyof QuickCreature["attributes"]; label: string }> = [
  { key: "for", label: "FOR" },
  { key: "des", label: "DES" },
  { key: "con", label: "CON" },
  { key: "int", label: "INT" },
  { key: "sab", label: "SAB" },
  { key: "car", label: "CAR" },
];

export function GmScreenTab({
  worldId,
  onEntitiesCountChange,
  isDetachedWindow = false,
}: GmScreenTabProps) {
  const { rollExpression } = useDice();

  const {
    gmState,
    setGmState,
    entities,
    setEntities,
    relations,
    maps,
    sheets,
    setSheets,
    quickTemplates,
    setQuickTemplates,
    loading,
    error,
    setError,
    situationDraft,
    notesDraft,
    loadAll,
    patchGmState,
    handleSituationTextChange,
    flushSituationDraft,
    handleNotesChange,
    flushNotesDraft,
  } = useGmScreenStore(worldId, { onEntitiesCountChange });

  // Em janela separada (2o monitor), o Modo narração começa ligado só nesta janela para não afetar a principal.
  const [detachedNarrationMode, setDetachedNarrationMode] = useState(true);
  const isNarrationMode = isDetachedWindow ? detachedNarrationMode : Boolean(gmState?.narrationMode);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [customTagDraft, setCustomTagDraft] = useState("");
  const [addingLocationLevel, setAddingLocationLevel] = useState(false);
  const [improvisedLocalName, setImprovisedLocalName] = useState("");
  const [creatingImprovisedLocal, setCreatingImprovisedLocal] = useState(false);

  // Drawers / modals (stay inside Escudo do Mestre)
  const [openEntityId, setOpenEntityId] = useState<string | null>(null);
  const [openSheetId, setOpenSheetId] = useState<string | null>(null);
  const [showLocationMapModal, setShowLocationMapModal] = useState(false);
  const [showAiImprovModal, setShowAiImprovModal] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [showQuickCreatureModal, setShowQuickCreatureModal] = useState(false);
  const [showInlineQuickNote, setShowInlineQuickNote] = useState(false);
  const [inlineQuickNoteDraft, setInlineQuickNoteDraft] = useState("");
  const [inlineQuickNoteVisibility, setInlineQuickNoteVisibility] =
    useState<VisibilityLevel>("privado");
  const [savingInlineQuickNote, setSavingInlineQuickNote] = useState(false);
  const [autoLogLocations, setAutoLogLocations] = useState(true);
  const [editingCreature, setEditingCreature] = useState<QuickCreature | null>(null);
  const [showLogEventModal, setShowLogEventModal] = useState(false);
  const [sessionsList, setSessionsList] = useState<SessionLog[]>([]);
  const [logEventTitle, setLogEventTitle] = useState("");
  const [logEventWorldDate, setLogEventWorldDate] = useState("");
  const [logEventText, setLogEventText] = useState("");
  const [logEventSessionId, setLogEventSessionId] = useState("");
  const [logEventVisibility, setLogEventVisibility] = useState<VisibilityLevel>("privado");
  const [loggingEvent, setLoggingEvent] = useState(false);

  // Popovers for conditions / sheet picker / initiative quick add
  const [openConditionMenuFor, setOpenConditionMenuFor] = useState<string | null>(null);
  const [customConditionDraft, setCustomConditionDraft] = useState("");
  const [customInitName, setCustomInitName] = useState("");
  const [customInitValue, setCustomInitValue] = useState("10");

  // Last attack roll feedback per creature card
  const [creatureLastRoll, setCreatureLastRoll] = useState<
    Record<
      string,
      {
        attackName: string;
        mode: "acerto" | "salvaguarda";
        hitTotal?: number;
        saveLabel?: string;
        damageTotal: number;
      }
    >
  >({});

  // Drag & drop panel reordering + pin-sheet drag
  const [draggedPanelId, setDraggedPanelId] = useState<GmPanelId | null>(null);

  // Confirmations & Undo for destructive actions
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const showUndoToast = useCallback((label: string, onUndo: () => Promise<void>) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast({ label, onUndo });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  function handleToggleNarrationMode() {
    if (isDetachedWindow) {
      setDetachedNarrationMode((prev) => !prev);
      return;
    }
    if (!gmState) return;
    void patchGmState({ narrationMode: !gmState.narrationMode });
  }

  function handleOpenDetachedWindow() {
    const targetUrl = `${window.location.origin}/#/mundo/${encodeURIComponent(worldId)}/escudo`;
    const opened = window.open(targetUrl, `atlas_escudo_${worldId}`, "width=1280,height=860");
    if (!opened) {
      flashNotice("Permita pop-ups no navegador para abrir o Escudo em uma nova janela.");
      return;
    }
    opened.focus();
  }

  // Ctrl+K or `/` shortcut for instant search of any world entity or sheet
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShowQuickSearch(true);
        return;
      }
      if (event.key === "/" && !showQuickSearch) {
        const activeTag = (document.activeElement?.tagName ?? "").toLowerCase();
        const isEditable =
          activeTag === "input" ||
          activeTag === "textarea" ||
          activeTag === "select" ||
          (document.activeElement as HTMLElement | null)?.isContentEditable;
        if (!isEditable) {
          event.preventDefault();
          setShowQuickSearch(true);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showQuickSearch]);

  async function openLogEventModal() {
    setLogEventTitle("");
    setLogEventWorldDate("");
    setLogEventVisibility("privado");
    const placeMentions = locationChain.map((loc) => `[[${loc.name}]]`).join(", ");
    const baseText = [
      situationDraft.trim(),
      placeMentions ? `Local: ${placeMentions}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    setLogEventText(baseText);
    setShowLogEventModal(true);
    try {
      const res = await listSessions(worldId);
      setSessionsList(res.sessions);
      setLogEventSessionId(res.sessions[0]?.id ?? "");
    } catch {
      setSessionsList([]);
      setLogEventSessionId("");
    }
  }

  async function resolveLatestSessionId(): Promise<string> {
    if (sessionsList.length > 0) {
      return [...sessionsList].sort((a, b) => {
        const na = a.sessionNumber ?? -1;
        const nb = b.sessionNumber ?? -1;
        if (na !== nb) return nb - na;
        return (b.playedDate || b.createdAt).localeCompare(a.playedDate || a.createdAt);
      })[0].id;
    }
    try {
      const res = await listSessions(worldId);
      setSessionsList(res.sessions);
      if (res.sessions.length === 0) return "";
      return [...res.sessions].sort((a, b) => {
        const na = a.sessionNumber ?? -1;
        const nb = b.sessionNumber ?? -1;
        if (na !== nb) return nb - na;
        return (b.playedDate || b.createdAt).localeCompare(a.playedDate || a.createdAt);
      })[0].id;
    } catch {
      return "";
    }
  }

  async function createGmDiaryEvent(params: {
    title: string;
    text: string;
    worldDate?: string;
    sessionId?: string;
    visibility?: VisibilityLevel;
    extraTargetIds?: string[];
  }): Promise<WorldEntity> {
    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const sessionId =
      params.sessionId !== undefined ? params.sessionId : await resolveLatestSessionId();
    const cleanText = params.text.trim();
    const created = await createEntity(worldId, {
      type: "evento",
      name: params.title.trim(),
      summary: cleanText.slice(0, 180),
      visibility: params.visibility ?? "privado",
      data: {
        origem: "gm_screen",
        sessao_id: sessionId,
        quando: (params.worldDate ?? "").trim(),
        hora: timeLabel,
        texto: cleanText,
        era: "Presente",
      },
    });

    const entityByLower = new Map(entities.map((e) => [e.name.trim().toLowerCase(), e]));
    const targetIds = new Set<string>(params.extraTargetIds ?? []);
    for (const mention of extractWikiMentions(`${params.title}\n${cleanText}`)) {
      const found = entityByLower.get(mention.trim().toLowerCase());
      if (found) {
        targetIds.add(found.id);
      }
    }

    await Promise.all(
      Array.from(targetIds)
        .filter((id) => id !== created.id)
        .map((targetId) =>
          createRelation(worldId, {
            fromEntityId: created.id,
            toEntityId: targetId,
            relationType: "ligada_a",
            notes: "Registrado pelo Escudo do Mestre",
          })
        )
    );

    return created;
  }

  async function handleSubmitLogEvent(event: React.FormEvent) {
    event.preventDefault();
    const cleanTitle = logEventTitle.trim();
    if (!cleanTitle) return;
    try {
      setLoggingEvent(true);
      await createGmDiaryEvent({
        title: cleanTitle,
        text: logEventText,
        worldDate: logEventWorldDate,
        sessionId: logEventSessionId,
        visibility: logEventVisibility,
      });
      await loadAll();
      setShowLogEventModal(false);
      flashNotice(`Evento "${cleanTitle}" salvo na Linha do tempo e no Diário.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao registrar acontecimento.");
    } finally {
      setLoggingEvent(false);
    }
  }

  async function handleSubmitInlineQuickNote(event: React.FormEvent) {
    event.preventDefault();
    const cleanNote = inlineQuickNoteDraft.trim();
    if (!cleanNote || savingInlineQuickNote) return;
    const title = cleanNote.length > 72 ? `${cleanNote.slice(0, 69)}...` : cleanNote;
    try {
      setSavingInlineQuickNote(true);
      await createGmDiaryEvent({
        title,
        text: cleanNote,
        visibility: inlineQuickNoteVisibility,
      });
      setInlineQuickNoteDraft("");
      setShowInlineQuickNote(false);
      await loadAll(true);
      flashNotice("Nota rápida salva no Diário e na Linha do tempo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar nota rápida.");
    } finally {
      setSavingInlineQuickNote(false);
    }
  }

  // Maps & lookups
  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const entity of entities) {
      map.set(entity.id, entity);
    }
    return map;
  }, [entities]);

  const sheetMap = useMemo(() => {
    const map = new Map<string, CharacterSheet>();
    for (const sheet of sheets) {
      map.set(sheet.id, sheet);
    }
    return map;
  }, [sheets]);

  const openEntity = useMemo(
    () => (openEntityId ? entityMap.get(openEntityId) ?? null : null),
    [openEntityId, entityMap]
  );

  const openSheet = useMemo(
    () => (openSheetId ? sheetMap.get(openSheetId) ?? null : null),
    [openSheetId, sheetMap]
  );

  const locationChain = useMemo(() => {
    if (!gmState) return [];
    return gmState.locationEntityIds
      .map((id) => entityMap.get(id))
      .filter((e): e is WorldEntity => Boolean(e));
  }, [gmState, entityMap]);

  const recentLocations = useMemo(() => {
    if (!gmState) return [];
    const currentLast = gmState.locationEntityIds[gmState.locationEntityIds.length - 1];
    return gmState.recentLocationEntityIds
      .filter((id) => id !== currentLast)
      .map((id) => entityMap.get(id))
      .filter((e): e is WorldEntity => Boolean(e));
  }, [gmState, entityMap]);

  const pinnedSheets = useMemo(() => {
    if (!gmState) return [];
    return gmState.pinnedSheetIds
      .map((id) => sheetMap.get(id))
      .filter((s): s is CharacterSheet => Boolean(s));
  }, [gmState, sheetMap]);

  const unpinnedSheets = useMemo(() => {
    if (!gmState) return [];
    const pinnedSet = new Set(gmState.pinnedSheetIds);
    return sheets.filter((s) => !pinnedSet.has(s.id));
  }, [gmState, sheets]);

  const detectedNoteMentions = useMemo(() => {
    const names = extractWikiMentions(notesDraft);
    const byLower = new Map(entities.map((e) => [e.name.trim().toLowerCase(), e]));
    return names.map((name) => ({
      name,
      entity: byLower.get(name.trim().toLowerCase()) ?? null,
    }));
  }, [notesDraft, entities]);

  async function recordLocationArrivalIfChanged(
    prevChain: string[],
    nextChain: string[],
    createdOverride?: WorldEntity
  ) {
    if (!autoLogLocations || nextChain.length === 0) return;
    const prevLast = prevChain[prevChain.length - 1] ?? null;
    const nextLast = nextChain[nextChain.length - 1] ?? null;
    if (!nextLast || nextLast === prevLast) return;

    const destination =
      createdOverride && createdOverride.id === nextLast ? createdOverride : entityMap.get(nextLast);
    if (!destination) return;

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const trailNames = nextChain
      .map((id) =>
        createdOverride && createdOverride.id === id ? createdOverride.name : entityMap.get(id)?.name
      )
      .filter((name): name is string => Boolean(name))
      .join(" → ");
    const title = `O grupo chegou a ${destination.name} (${timeLabel})`;
    const text =
      nextChain.length > 1 && trailNames
        ? `O grupo chegou a [[${destination.name}]] (${trailNames}) às ${timeLabel}.`
        : `O grupo chegou a [[${destination.name}]] às ${timeLabel}.`;

    try {
      await createGmDiaryEvent({
        title,
        text,
        extraTargetIds: [destination.id],
      });
      await loadAll(true);
      flashNotice(`Diário: ${title}`);
    } catch {
      // Não interrompe a mudança de local nem a narração se o registro automático falhar.
    }
  }

  // Location handlers (no confirmation!)
  async function handleSelectRootOrJumpLocation(entityId: string) {
    if (!gmState) return;
    const prevChain = gmState.locationEntityIds;
    const idx = prevChain.indexOf(entityId);
    const nextChain = idx >= 0 ? prevChain.slice(0, idx + 1) : [entityId];
    const nextRecent = [
      entityId,
      ...gmState.recentLocationEntityIds.filter((id) => id !== entityId),
    ].slice(0, 8);
    await patchGmState({
      locationEntityIds: nextChain,
      recentLocationEntityIds: nextRecent,
    });
    void recordLocationArrivalIfChanged(prevChain, nextChain);
  }

  async function handleAppendLocationLevel(entityId: string, createdOverride?: WorldEntity) {
    if (!gmState || !entityId) return;
    const prevChain = gmState.locationEntityIds;
    const filtered = prevChain.filter((id) => id !== entityId);
    const nextChain = [...filtered, entityId];
    const nextRecent = [
      entityId,
      ...gmState.recentLocationEntityIds.filter((id) => id !== entityId),
    ].slice(0, 8);
    setAddingLocationLevel(false);
    await patchGmState({
      locationEntityIds: nextChain,
      recentLocationEntityIds: nextRecent,
    });
    void recordLocationArrivalIfChanged(prevChain, nextChain, createdOverride);
  }

  async function handleRemoveLocationLevel(index: number) {
    if (!gmState) return;
    const nextChain = gmState.locationEntityIds.filter((_, idx) => idx !== index);
    await patchGmState({ locationEntityIds: nextChain });
  }

  async function handleToggleSituationTag(tag: string) {
    if (!gmState) return;
    const exists = gmState.situationTags.includes(tag);
    const nextTags = exists
      ? gmState.situationTags.filter((t) => t !== tag)
      : [...gmState.situationTags, tag];
    await patchGmState({ situationTags: nextTags });
  }

  async function handleAddCustomTag() {
    const clean = customTagDraft.trim();
    if (!clean || !gmState) return;
    setCustomTagDraft("");
    if (!gmState.situationTags.includes(clean)) {
      await patchGmState({ situationTags: [...gmState.situationTags, clean] });
    }
  }

  // Character shortcut handlers (shared data with real CharacterSheet!)
  async function handlePinSheet(sheetId: string) {
    if (!gmState || !sheetId) return;
    if (gmState.pinnedSheetIds.includes(sheetId)) return;
    await patchGmState({ pinnedSheetIds: [...gmState.pinnedSheetIds, sheetId] });
  }

  async function handleUnpinSheet(sheetId: string) {
    if (!gmState) return;
    await patchGmState({
      pinnedSheetIds: gmState.pinnedSheetIds.filter((id) => id !== sheetId),
    });
  }

  async function handleAdjustSheetHp(
    sheet: CharacterSheet,
    nextCurrent: number,
    nextMax?: number
  ) {
    const snapshot = parseSheetCombatSnapshot(sheet);
    if (!snapshot.hpFieldId) return;
    const nextSections = applyHpToSheetSections(
      sheet.sections,
      snapshot.hpFieldId,
      nextCurrent,
      nextMax
    );
    // Optimistic update so rapid -1/+1 clicks stay responsive
    setSheets((prev) =>
      prev.map((s) => (s.id === sheet.id ? { ...s, sections: nextSections } : s))
    );
    try {
      const saved = await updateSheet(worldId, sheet.id, { sections: nextSections });
      setSheets((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar PV da ficha.");
      await loadAll();
    }
  }

  async function handleAdjustSheetAc(sheet: CharacterSheet, nextAc: number) {
    const snapshot = parseSheetCombatSnapshot(sheet);
    if (!snapshot.acFieldId || !snapshot.acEditable) return;
    const nextSections = applyAcToSheetSections(sheet.sections, snapshot.acFieldId, nextAc);
    setSheets((prev) =>
      prev.map((s) => (s.id === sheet.id ? { ...s, sections: nextSections } : s))
    );
    try {
      const saved = await updateSheet(worldId, sheet.id, { sections: nextSections });
      setSheets((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar CA da ficha.");
    }
  }

  async function handleToggleSheetCondition(sheetId: string, condition: string) {
    if (!gmState) return;
    const currentList = gmState.sheetConditions[sheetId] ?? [];
    const nextList = currentList.includes(condition)
      ? currentList.filter((c) => c !== condition)
      : [...currentList, condition];
    const nextConditions = { ...gmState.sheetConditions };
    if (nextList.length === 0) {
      delete nextConditions[sheetId];
    } else {
      nextConditions[sheetId] = nextList;
    }
    await patchGmState({ sheetConditions: nextConditions });
  }

  // Quick creature handlers
  async function handleCreateQuickCreatures(created: QuickCreature[]) {
    if (!gmState) return;
    await patchGmState({
      quickCreatures: [...gmState.quickCreatures, ...created],
    });
  }

  async function handleQuickSpawnTemplate(tpl: QuickCreatureTemplate) {
    if (!gmState) return;
    const existingNames = gmState.quickCreatures.map((c) => c.name);
    const [created] = instantiateQuickCreatureFromTemplate(tpl, existingNames, 1);
    await patchGmState({
      quickCreatures: [...gmState.quickCreatures, created],
    });
  }

  async function handleDuplicateOneMore(creature: QuickCreature) {
    if (!gmState) return;
    const existingNames = gmState.quickCreatures.map((c) => c.name);
    const [copy] = duplicateCreatureWithNumbering(
      {
        name: creature.name,
        hpCurrent: creature.hpMax,
        hpMax: creature.hpMax,
        ac: creature.ac,
        attributes: creature.attributes,
        attacks: creature.attacks,
        notes: creature.notes,
        conditions: [],
      },
      existingNames,
      1
    );
    await patchGmState({
      quickCreatures: [...gmState.quickCreatures, copy],
    });
  }

  async function handleUpdateQuickCreature(updated: QuickCreature) {
    if (!gmState) return;
    await patchGmState({
      quickCreatures: gmState.quickCreatures.map((c) => (c.id === updated.id ? updated : c)),
    });
  }

  async function handleToggleCreatureCondition(creature: QuickCreature, condition: string) {
    const exists = creature.conditions.includes(condition);
    const nextConditions = exists
      ? creature.conditions.filter((c) => c !== condition)
      : [...creature.conditions, condition];
    await handleUpdateQuickCreature({
      ...creature,
      conditions: nextConditions,
      updatedAt: new Date().toISOString(),
    });
  }

  function requestDiscardQuickCreature(creature: QuickCreature) {
    if (!gmState) return;
    const prevCreatures = gmState.quickCreatures;
    const prevInitiative = gmState.initiativeEntries;
    setConfirmDialog({
      title: `Descartar ${creature.name}?`,
      message: creature.linkedEntityId
        ? "Isso remove a ficha rápida deste encontro (a entidade salva no mundo continua intacta)."
        : "Isso remove esta ficha temporária do Escudo. Você poderá desfazer logo em seguida.",
      confirmLabel: "Descartar",
      onConfirm: async () => {
        const nextCreatures = prevCreatures.filter((c) => c.id !== creature.id);
        const nextInit = prevInitiative.filter(
          (e) => !(e.kind === "creature" && e.refId === creature.id)
        );
        await patchGmState({
          quickCreatures: nextCreatures,
          initiativeEntries: nextInit,
        });
        showUndoToast(`"${creature.name}" descartado.`, async () => {
          await patchGmState({
            quickCreatures: prevCreatures,
            initiativeEntries: prevInitiative,
          });
        });
      },
    });
  }

  async function handleSaveQuickTemplate(input: CreateQuickCreatureTemplateInput) {
    const created = await createQuickCreatureTemplate(worldId, input);
    setQuickTemplates((prev) => [created, ...prev]);
    return created;
  }

  function requestDeleteQuickTemplate(templateId: string) {
    const tpl = quickTemplates.find((t) => t.id === templateId);
    if (!tpl || tpl.isBuiltIn) return;
    setConfirmDialog({
      title: `Apagar modelo "${tpl.name}"?`,
      message: "O modelo deixará de aparecer na lista rápida de criação.",
      confirmLabel: "Apagar modelo",
      onConfirm: async () => {
        await deleteQuickCreatureTemplate(worldId, templateId);
        setQuickTemplates((prev) => prev.filter((t) => t.id !== templateId));
        showUndoToast(`Modelo "${tpl.name}" apagado.`, async () => {
          const restored = await createQuickCreatureTemplate(worldId, {
            name: tpl.name,
            description: tpl.description,
            hpMax: tpl.hpMax,
            ac: tpl.ac,
            attributes: tpl.attributes,
            attacks: tpl.attacks,
            notes: tpl.notes,
          });
          setQuickTemplates((prev) => [restored, ...prev]);
        });
      },
    });
  }

  async function handlePromoteCreature(creature: QuickCreature) {
    try {
      const result = await promoteQuickCreatureToEntity(worldId, {
        creatureId: creature.id,
        entityType: "personagem",
      });
      setGmState(result.gmScreen);
      await loadAll();
      flashNotice(`"${result.entity.name}" salvo permanentemente nas entidades do mundo.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar criatura no mundo.");
    }
  }

  function handleRollCreatureAttack(creature: QuickCreature, attack: QuickCreatureAttack) {
    try {
      if (attack.mode === "salvaguarda") {
        const saveLabel = `CD ${attack.saveDc ?? 13} ${attack.saveAttr ?? "DES"}`;
        const dmgResult = rollExpression(
          attack.damageExpr || "1d6",
          `${creature.name} — ${attack.name} (${saveLabel})`
        );
        setCreatureLastRoll((prev) => ({
          ...prev,
          [creature.id]: {
            attackName: attack.name,
            mode: "salvaguarda",
            saveLabel,
            damageTotal: dmgResult.total,
          },
        }));
        return;
      }

      const hitExpr =
        attack.attackBonus >= 0 ? `1d20+${attack.attackBonus}` : `1d20${attack.attackBonus}`;
      const hitResult = rollExpression(hitExpr, `${creature.name} — ${attack.name} (Acerto)`);
      const dmgResult = rollExpression(
        attack.damageExpr || "1d6",
        `${creature.name} — ${attack.name} (Dano)`
      );
      setCreatureLastRoll((prev) => ({
        ...prev,
        [creature.id]: {
          attackName: attack.name,
          mode: "acerto",
          hitTotal: hitResult.total,
          damageTotal: dmgResult.total,
        },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Expressão de dano inválida neste ataque.");
    }
  }

  async function handleCreateImprovisedLocation() {
    const clean = improvisedLocalName.trim();
    if (!clean || !gmState) return;
    try {
      setCreatingImprovisedLocal(true);
      const created = await createEntity(worldId, {
        type: "local",
        name: clean,
        summary: "Local improvisado durante a sessão.",
      });
      setEntities((prev) => [...prev, created]);
      onEntitiesCountChange?.(entities.length + 1);
      setImprovisedLocalName("");
      setAddingLocationLevel(false);
      await handleAppendLocationLevel(created.id, created);
      flashNotice(`Local "${created.name}" criado e selecionado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar local de improviso.");
    } finally {
      setCreatingImprovisedLocal(false);
    }
  }

  // Initiative tracker handlers
  async function handleAddInitiative(entry: Omit<InitiativeEntry, "id">) {
    if (!gmState) return;
    const nextEntry: InitiativeEntry = { id: generateGmUuid(), ...entry };
    const nextEntries = [...gmState.initiativeEntries, nextEntry].sort(
      (a, b) => b.initiative - a.initiative
    );
    await patchGmState({ initiativeEntries: nextEntries });
  }

  async function handleRollSheetInitiative(sheet: CharacterSheet) {
    const snapshot = parseSheetCombatSnapshot(sheet);
    const expr =
      snapshot.initiativeBonus >= 0
        ? `1d20+${snapshot.initiativeBonus}`
        : `1d20${snapshot.initiativeBonus}`;
    const result = rollExpression(expr, `${sheet.name} — Iniciativa`);
    await handleAddInitiative({
      name: sheet.name,
      initiative: result.total,
      kind: "sheet",
      refId: sheet.id,
    });
  }

  async function handleRollCreatureInitiative(creature: QuickCreature) {
    const desMod = Math.floor((creature.attributes.des - 10) / 2);
    const expr = desMod >= 0 ? `1d20+${desMod}` : `1d20${desMod}`;
    const result = rollExpression(expr, `${creature.name} — Iniciativa`);
    await handleAddInitiative({
      name: creature.name,
      initiative: result.total,
      kind: "creature",
      refId: creature.id,
    });
  }

  async function handleNextTurn() {
    if (!gmState || gmState.initiativeEntries.length === 0) return;
    const total = gmState.initiativeEntries.length;
    const nextIdx = (gmState.initiativeActiveIndex + 1) % total;
    const nextRound = nextIdx === 0 ? gmState.initiativeRound + 1 : gmState.initiativeRound;
    await patchGmState({
      initiativeActiveIndex: nextIdx,
      initiativeRound: nextRound,
    });
  }

  async function handleSortInitiative() {
    if (!gmState) return;
    const sorted = [...gmState.initiativeEntries].sort((a, b) => b.initiative - a.initiative);
    await patchGmState({ initiativeEntries: sorted, initiativeActiveIndex: 0 });
  }

  function requestClearInitiative() {
    if (!gmState || gmState.initiativeEntries.length === 0) return;
    const prevEntries = gmState.initiativeEntries;
    const prevRound = gmState.initiativeRound;
    const prevIdx = gmState.initiativeActiveIndex;
    setConfirmDialog({
      title: "Limpar rastreador de iniciativa?",
      message: "Remove todos os participantes e volta para a Rodada 1.",
      confirmLabel: "Limpar iniciativa",
      onConfirm: async () => {
        await patchGmState({
          initiativeEntries: [],
          initiativeRound: 1,
          initiativeActiveIndex: 0,
        });
        showUndoToast("Iniciativa limpa.", async () => {
          await patchGmState({
            initiativeEntries: prevEntries,
            initiativeRound: prevRound,
            initiativeActiveIndex: prevIdx,
          });
        });
      },
    });
  }

  // Panel reordering & resizing
  async function handleMovePanel(panelId: GmPanelId, direction: -1 | 1) {
    if (!gmState) return;
    const currentOrder = [...gmState.panelOrder];
    const index = currentOrder.indexOf(panelId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= currentOrder.length) return;
    const [item] = currentOrder.splice(index, 1);
    currentOrder.splice(targetIndex, 0, item);
    await patchGmState({ panelOrder: currentOrder });
  }

  async function handleDropPanel(targetPanelId: GmPanelId) {
    if (!gmState || !draggedPanelId || draggedPanelId === targetPanelId) {
      setDraggedPanelId(null);
      return;
    }
    const order = [...gmState.panelOrder];
    const fromIdx = order.indexOf(draggedPanelId);
    const toIdx = order.indexOf(targetPanelId);
    setDraggedPanelId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = order.splice(fromIdx, 1);
    order.splice(toIdx, 0, moved);
    await patchGmState({ panelOrder: order });
  }

  async function handleTogglePanelSize(panelId: GmPanelId) {
    if (!gmState) return;
    const nextSize = gmState.panelSizes[panelId] === "wide" ? "normal" : "wide";
    await patchGmState({
      panelSizes: {
        ...gmState.panelSizes,
        [panelId]: nextSize,
      },
    });
  }

  async function handleCreateEntityFromNoteMention(mentionName: string) {
    try {
      const created = await createEntity(worldId, {
        type: "local",
        name: mentionName,
        summary: "Criada pelas notas rápidas do Escudo do Mestre.",
      });
      await loadAll();
      setOpenEntityId(created.id);
      flashNotice(`Entidade "${created.name}" criada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade.");
    }
  }

  function handleRequestDeleteEntity(entity: WorldEntity) {
    setConfirmDialog({
      title: `Excluir "${entity.name}"?`,
      message: "Ela sairá do banco de entidades e marcadores, mas você pode desfazer.",
      confirmLabel: "Excluir",
      onConfirm: async () => {
        const res = await deleteEntity(worldId, entity.id);
        setOpenEntityId(null);
        await loadAll();
        if (res.snapshot) {
          const snapshot: DeletedEntitySnapshot = res.snapshot;
          showUndoToast(`Entidade "${entity.name}" removida.`, async () => {
            await restoreEntity(worldId, snapshot);
            await loadAll();
          });
        }
      },
    });
  }

  if (loading && !gmState) {
    return (
      <section className="panel-card">
        <p className="field-help">Preparando o Escudo do Mestre...</p>
      </section>
    );
  }

  if (!gmState) {
    return (
      <section className="panel-card">
        <p className="error-banner">{error ?? "Escudo do Mestre indisponível."}</p>
      </section>
    );
  }

  const orderedPanels = gmState.panelOrder;

  function renderPanelContent(panelId: GmPanelId) {
    switch (panelId) {
      case "shortcuts":
        return (
          <div className="gm-panel-body">
            <div className="gm-shortcuts-toolbar">
              {unpinnedSheets.length > 0 ? (
                <select
                  className="select-input gm-pin-select"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      void handlePinSheet(e.target.value);
                    }
                  }}
                >
                  <option value="">+ Fixar ficha de personagem ou NPC...</option>
                  {unpinnedSheets.map((sheet) => (
                    <option key={sheet.id} value={sheet.id}>
                      {sheet.name} ({sheet.role === "npc" ? "NPC" : "Jogador"})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="field-help">
                  {sheets.length === 0
                    ? "Crie personagens na aba Fichas para fixá-los aqui."
                    : "Todas as fichas do projeto já estão no Escudo."}
                </span>
              )}

              {unpinnedSheets.length > 0 && !isNarrationMode && (
                <div className="gm-draggable-sheets-strip">
                  {unpinnedSheets.slice(0, 5).map((sheet) => (
                    <button
                      key={sheet.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/atlas-sheet-id", sheet.id);
                      }}
                      onClick={() => handlePinSheet(sheet.id)}
                      className="gm-quick-pin-chip"
                      title="Clique ou arraste para fixar no Escudo"
                    >
                      <UserPlus size={12} /> {sheet.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              className="gm-shortcuts-grid"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const draggedSheetId = e.dataTransfer.getData("text/atlas-sheet-id");
                if (draggedSheetId) {
                  e.preventDefault();
                  void handlePinSheet(draggedSheetId);
                }
              }}
            >
              {pinnedSheets.length === 0 ? (
                <div className="gm-empty-dropzone">
                  Escolha uma ficha acima (ou arraste até aqui) para acompanhar PV, CA e condições
                  em tempo real.
                </div>
              ) : (
                pinnedSheets.map((sheet) => {
                  const snap = parseSheetCombatSnapshot(sheet);
                  const hpPct =
                    snap.hpMax > 0
                      ? Math.max(0, Math.min(100, Math.round((snap.hpCurrent / snap.hpMax) * 100)))
                      : 0;
                  const conditions = gmState?.sheetConditions[sheet.id] ?? [];

                  return (
                    <article key={sheet.id} className="gm-char-card">
                      <div className="gm-char-card-top">
                        <button
                          type="button"
                          className="gm-char-identity"
                          onClick={() => setOpenSheetId(sheet.id)}
                          title="Clique para abrir a ficha completa no painel lateral"
                        >
                          <CircularCrest
                            imageSrc={sheet.imageUrl}
                            fallbackText={sheet.name.slice(0, 2).toUpperCase()}
                            backgroundColor={sheet.portraitCrop?.color ?? "#22a2e0"}
                            size={46}
                            scale={sheet.portraitCrop?.scale ?? 1}
                            offsetX={sheet.portraitCrop?.x ?? 0}
                            offsetY={sheet.portraitCrop?.y ?? 0}
                          />
                          <div className="gm-char-title-wrap">
                            <strong>{sheet.name}</strong>
                            <span>
                              {sheet.role === "npc" ? "NPC" : "Jogador"} ·{" "}
                              <small className="accent-link-text">Abrir ficha</small>
                            </span>
                          </div>
                        </button>

                        <div className="gm-char-ac-badge" title="Classe de Armadura / Defesa">
                          <Shield size={13} />
                          {snap.acEditable ? (
                            <input
                              type="number"
                              className="gm-inline-num-input"
                              value={snap.acValue}
                              onChange={(e) =>
                                void handleAdjustSheetAc(
                                  sheet,
                                  Number.parseInt(e.target.value, 10) || 0
                                )
                              }
                              aria-label={`CA de ${sheet.name}`}
                            />
                          ) : (
                            <strong>CA {snap.acValue}</strong>
                          )}
                        </div>
                      </div>

                      <div className="gm-hp-block">
                        <div className="gm-hp-numbers">
                          <span className="gm-hp-label">
                            <Heart size={13} /> PV
                          </span>
                          <div className="gm-hp-direct">
                            <input
                              type="number"
                              className="gm-inline-num-input gm-hp-input"
                              value={snap.hpCurrent}
                              onChange={(e) =>
                                void handleAdjustSheetHp(
                                  sheet,
                                  Number.parseInt(e.target.value, 10) || 0
                                )
                              }
                              aria-label={`PV atual de ${sheet.name}`}
                            />
                            <span>/ {snap.hpMax}</span>
                          </div>
                        </div>

                        <div className="gm-hp-track">
                          <div
                            className={`gm-hp-fill ${
                              hpPct <= 25 ? "is-low" : hpPct <= 55 ? "is-mid" : ""
                            }`}
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>

                        <div className="gm-hp-buttons">
                          {[-5, -1, 1, 5].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              className={`gm-hp-step-btn ${delta < 0 ? "is-dmg" : "is-heal"}`}
                              onClick={() =>
                                void handleAdjustSheetHp(sheet, snap.hpCurrent + delta)
                              }
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="gm-conditions-row">
                        {conditions.map((cond) => (
                          <button
                            key={cond}
                            type="button"
                            className="gm-condition-chip is-active"
                            onClick={() => void handleToggleSheetCondition(sheet.id, cond)}
                            title="Clique para remover condição"
                          >
                            {cond} <X size={11} />
                          </button>
                        ))}
                        <button
                          type="button"
                          className="gm-condition-add-btn"
                          onClick={() =>
                            setOpenConditionMenuFor((curr) =>
                              curr === `sheet:${sheet.id}` ? null : `sheet:${sheet.id}`
                            )
                          }
                        >
                          + Condição
                        </button>
                      </div>

                      {openConditionMenuFor === `sheet:${sheet.id}` && (
                        <div className="gm-condition-popover">
                          <div className="gm-condition-presets">
                            {GM_CONDITION_PRESETS.map((cond) => (
                              <button
                                key={cond}
                                type="button"
                                className={`gm-condition-chip ${
                                  conditions.includes(cond) ? "is-active" : ""
                                }`}
                                onClick={() => void handleToggleSheetCondition(sheet.id, cond)}
                              >
                                {cond}
                              </button>
                            ))}
                          </div>
                          <div className="gm-condition-custom-row">
                            <input
                              className="text-input"
                              placeholder="Outra condição..."
                              value={customConditionDraft}
                              onChange={(e) => setCustomConditionDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && customConditionDraft.trim()) {
                                  e.preventDefault();
                                  void handleToggleSheetCondition(
                                    sheet.id,
                                    customConditionDraft.trim()
                                  );
                                  setCustomConditionDraft("");
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="ghost-button"
                              onClick={() => {
                                if (customConditionDraft.trim()) {
                                  void handleToggleSheetCondition(
                                    sheet.id,
                                    customConditionDraft.trim()
                                  );
                                  setCustomConditionDraft("");
                                }
                              }}
                            >
                              Ok
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="gm-card-footer-actions">
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => void handleRollSheetInitiative(sheet)}
                          title="Rolar 1d20 e entrar na iniciativa"
                        >
                          <Dices size={13} /> Iniciativa
                        </button>
                        {!isNarrationMode && (
                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => void handleUnpinSheet(sheet.id)}
                            title="Tirar atalho do Escudo (a ficha não é apagada)"
                          >
                            <X size={13} /> Desafixar
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        );

      case "quick_creatures":
        return (
          <div className="gm-panel-body">
            <div className="gm-creatures-toolbar">
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setEditingCreature(null);
                  setShowQuickCreatureModal(true);
                }}
              >
                <Plus size={15} /> Ficha rápida
              </button>

              {!isNarrationMode && (
                <div className="gm-quick-spawn-strip">
                  <span>Criar em 1 clique:</span>
                  {quickTemplates.slice(0, 4).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className="ghost-button gm-mini-btn"
                      onClick={() => void handleQuickSpawnTemplate(tpl)}
                      title={tpl.description}
                    >
                      + {tpl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {gmState?.quickCreatures.length === 0 ? (
              <div className="gm-empty-dropzone">
                Use <strong>+ Ficha rápida</strong> para improvisar monstros ou figurantes em
                segundos (ou crie bandos numerados como Goblin 1, Goblin 2, Goblin 3...).
              </div>
            ) : (
              <div className="gm-creatures-grid">
                {gmState?.quickCreatures.map((creature) => {
                  const hpPct =
                    creature.hpMax > 0
                      ? Math.max(
                          0,
                          Math.min(100, Math.round((creature.hpCurrent / creature.hpMax) * 100))
                        )
                      : 0;
                  const lastRoll = creatureLastRoll[creature.id];

                  return (
                    <article key={creature.id} className="gm-creature-card">
                      <div className="gm-creature-head">
                        <div className="gm-creature-title">
                          <strong>{creature.name}</strong>
                          <div className="gm-creature-badges">
                            <span className="gm-ac-pill">
                              <Shield size={12} /> CA {creature.ac}
                            </span>
                            {creature.linkedEntityId && (
                              <button
                                type="button"
                                className="gm-saved-entity-pill"
                                onClick={() => setOpenEntityId(creature.linkedEntityId)}
                                title="Abrir entidade permanente no painel lateral"
                              >
                                <Globe size={11} /> No mundo
                              </button>
                            )}
                          </div>
                        </div>

                        {!isNarrationMode && (
                          <div className="gm-creature-icon-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Criar mais 1 cópia numerada"
                              onClick={() => void handleDuplicateOneMore(creature)}
                            >
                              <CopyPlus size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              title="Editar bloco"
                              onClick={() => {
                                setEditingCreature(creature);
                                setShowQuickCreatureModal(true);
                              }}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              title="Descartar criatura"
                              onClick={() => requestDiscardQuickCreature(creature)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="gm-hp-block">
                        <div className="gm-hp-numbers">
                          <span className="gm-hp-label">
                            <Heart size={13} /> PV
                          </span>
                          <div className="gm-hp-direct">
                            <input
                              type="number"
                              className="gm-inline-num-input gm-hp-input"
                              value={creature.hpCurrent}
                              onChange={(e) =>
                                void handleUpdateQuickCreature({
                                  ...creature,
                                  hpCurrent: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                            />
                            <span>/ {creature.hpMax}</span>
                          </div>
                        </div>

                        <div className="gm-hp-track">
                          <div
                            className={`gm-hp-fill ${
                              hpPct <= 25 ? "is-low" : hpPct <= 55 ? "is-mid" : ""
                            }`}
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>

                        <div className="gm-hp-buttons">
                          {[-5, -1, 1, 5].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              className={`gm-hp-step-btn ${delta < 0 ? "is-dmg" : "is-heal"}`}
                              onClick={() =>
                                void handleUpdateQuickCreature({
                                  ...creature,
                                  hpCurrent: Math.max(0, creature.hpCurrent + delta),
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="gm-mini-attrs-strip">
                        {ATTRIBUTE_ORDER.map((attr) => {
                          const score = creature.attributes[attr.key];
                          return (
                            <div key={attr.key} className="gm-mini-attr">
                              <span>{attr.label}</span>
                              <strong>{formatAttributeModifier(score)}</strong>
                            </div>
                          );
                        })}
                      </div>

                      {creature.attacks.length > 0 && (
                        <div className="gm-attacks-roll-list">
                          {creature.attacks.map((attack) => (
                            <button
                              key={attack.id}
                              type="button"
                              className="gm-attack-roll-btn"
                              onClick={() => handleRollCreatureAttack(creature, attack)}
                              title={
                                attack.mode === "salvaguarda"
                                  ? "Clique para rolar o dano (teste de salvaguarda)"
                                  : "Clique para rolar acerto + dano automaticamente"
                              }
                            >
                              <Swords size={13} />
                              <strong>{attack.name}</strong>
                              <span>{formatQuickAttackShort(attack)}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {lastRoll && (
                        <div className="gm-creature-roll-result">
                          <span>{lastRoll.attackName}:</span>
                          {lastRoll.mode === "salvaguarda" ? (
                            <strong>{lastRoll.saveLabel}</strong>
                          ) : (
                            <strong>Acerto {lastRoll.hitTotal}</strong>
                          )}
                          <span>·</span>
                          <strong>Dano {lastRoll.damageTotal}</strong>
                        </div>
                      )}

                      {creature.notes && (
                        <p className="gm-creature-note">{creature.notes}</p>
                      )}

                      <div className="gm-conditions-row">
                        {creature.conditions.map((cond) => (
                          <button
                            key={cond}
                            type="button"
                            className="gm-condition-chip is-active"
                            onClick={() => void handleToggleCreatureCondition(creature, cond)}
                          >
                            {cond} <X size={11} />
                          </button>
                        ))}
                        <button
                          type="button"
                          className="gm-condition-add-btn"
                          onClick={() =>
                            setOpenConditionMenuFor((curr) =>
                              curr === `creature:${creature.id}`
                                ? null
                                : `creature:${creature.id}`
                            )
                          }
                        >
                          + Condição
                        </button>
                      </div>

                      {openConditionMenuFor === `creature:${creature.id}` && (
                        <div className="gm-condition-popover">
                          <div className="gm-condition-presets">
                            {GM_CONDITION_PRESETS.map((cond) => (
                              <button
                                key={cond}
                                type="button"
                                className={`gm-condition-chip ${
                                  creature.conditions.includes(cond) ? "is-active" : ""
                                }`}
                                onClick={() =>
                                  void handleToggleCreatureCondition(creature, cond)
                                }
                              >
                                {cond}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="gm-card-footer-actions">
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => void handleRollCreatureInitiative(creature)}
                        >
                          <Dices size={13} /> Iniciativa
                        </button>
                        {!creature.linkedEntityId && !isNarrationMode && (
                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => void handlePromoteCreature(creature)}
                            title="Transformar em entidade fixa no banco do mundo"
                          >
                            <Globe size={13} /> Salvar no mundo
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        );

      case "initiative":
        return (
          <div className="gm-panel-body">
            <div className="gm-init-header">
              <div className="gm-round-badge">
                Rodada <strong>{gmState?.initiativeRound ?? 1}</strong>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-button gm-mini-btn"
                  onClick={() => void handleNextTurn()}
                  disabled={!gmState || gmState.initiativeEntries.length === 0}
                >
                  Próximo turno <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  onClick={() => void handleSortInitiative()}
                  disabled={!gmState || gmState.initiativeEntries.length < 2}
                >
                  Ordenar
                </button>
                {gmState && gmState.initiativeEntries.length > 0 && (
                  <button
                    type="button"
                    className="ghost-button gm-mini-btn"
                    onClick={requestClearInitiative}
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            {!isNarrationMode && (
              <div className="gm-init-add-row">
                <input
                  className="text-input"
                  placeholder="Nome na iniciativa..."
                  value={customInitName}
                  onChange={(e) => setCustomInitName(e.target.value)}
                />
                <input
                  type="number"
                  className="text-input gm-init-score-input"
                  value={customInitValue}
                  onChange={(e) => setCustomInitValue(e.target.value)}
                  title="Valor da iniciativa"
                />
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  onClick={() => {
                    const clean = customInitName.trim();
                    if (!clean) return;
                    const score = Number.parseInt(customInitValue, 10) || 10;
                    setCustomInitName("");
                    void handleAddInitiative({
                      name: clean,
                      initiative: score,
                      kind: "custom",
                      refId: null,
                    });
                  }}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            )}

            {gmState?.initiativeEntries.length === 0 ? (
              <p className="field-help" style={{ marginTop: 10 }}>
                Use o botão <strong>Iniciativa</strong> nos cards de personagens/monstros ou
                adicione manualmente acima.
              </p>
            ) : (
              <ul className="gm-init-list">
                {gmState?.initiativeEntries.map((entry, idx) => {
                  const isActive = idx === gmState.initiativeActiveIndex;
                  return (
                    <li
                      key={entry.id}
                      className={`gm-init-item ${isActive ? "is-active" : ""}`}
                    >
                      <button
                        type="button"
                        className="gm-init-main"
                        onClick={() => void patchGmState({ initiativeActiveIndex: idx })}
                        title="Clique para marcar como turno atual"
                      >
                        <span className="gm-init-badge">{entry.initiative}</span>
                        <strong>{entry.name}</strong>
                        {isActive && <span className="gm-turn-tag">Vez atual</span>}
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() =>
                          void patchGmState({
                            initiativeEntries: gmState.initiativeEntries.filter(
                              (item) => item.id !== entry.id
                            ),
                          })
                        }
                        aria-label={`Remover ${entry.name} da iniciativa`}
                      >
                        <X size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );

      case "notes":
        return (
          <div className="gm-panel-body">
            <textarea
              className="textarea-input gm-notes-textarea"
              rows={isNarrationMode ? 7 : 5}
              value={notesDraft}
              onChange={(e) => handleNotesChange(e.target.value)}
              onBlur={flushNotesDraft}
              placeholder="Anote pistas, nomes improvisados e acontecimentos da sessão... Use [[Nome]] para ligar a entidades do mundo."
            />
            {detectedNoteMentions.length > 0 && (
              <div className="gm-note-mentions">
                <span>Menções detectadas:</span>
                {detectedNoteMentions.map((item) =>
                  item.entity ? (
                    <button
                      key={item.name}
                      type="button"
                      className="gm-mention-chip"
                      onClick={() => setOpenEntityId(item.entity!.id)}
                    >
                      {item.entity.name} ({ENTITY_TYPE_LABELS[item.entity.type]})
                    </button>
                  ) : (
                    <button
                      key={item.name}
                      type="button"
                      className="gm-mention-chip is-missing"
                      onClick={() => void handleCreateEntityFromNoteMention(item.name)}
                    >
                      + Criar "{item.name}"
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        );

      case "dice":
        return (
          <div className="gm-panel-body">
            <DiceRollerPanel compact />
          </div>
        );
    }
  }

  return (
    <section className={`gm-screen-root ${isNarrationMode ? "is-narration-mode" : ""}`}>
      {error && (
        <div className="error-banner" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {statusNotice && (
        <div className="gm-status-notice">
          <Sparkles size={14} /> {statusNotice}
        </div>
      )}

      {/* Barra fixa "Onde estamos" */}
      <div className="gm-where-bar">
        <div className="gm-where-top-row">
          <div className="gm-where-breadcrumbs">
            <span className="gm-where-label">
              <MapPin size={15} /> Onde estamos:
            </span>

            {locationChain.length === 0 ? (
              <span className="field-help">Nenhum lugar definido ainda — escolha um local</span>
            ) : (
              <div className="gm-crumbs-list">
                {locationChain.map((loc, idx) => (
                  <span key={loc.id} className="gm-crumb-item">
                    {idx > 0 && <ChevronRight size={14} className="gm-crumb-sep" />}
                    <button
                      type="button"
                      className="gm-crumb-button"
                      onClick={() => setOpenEntityId(loc.id)}
                      title={`Abrir detalhes de ${loc.name} no painel lateral`}
                    >
                      {loc.name}
                    </button>
                    {!isNarrationMode && (
                      <button
                        type="button"
                        className="gm-crumb-remove"
                        onClick={() => void handleRemoveLocationLevel(idx)}
                        title="Remover nível"
                        aria-label={`Remover ${loc.name}`}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}

            {addingLocationLevel ? (
              <div className="gm-inline-location-box">
                {entities.length > 0 && (
                  <select
                    className="select-input gm-inline-loc-select"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void handleAppendLocationLevel(e.target.value);
                      }
                    }}
                  >
                    <option value="">
                      {locationChain.length === 0
                        ? "Escolher local existente..."
                        : "Escolher sub-local existente..."}
                    </option>
                    {entities.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({ENTITY_TYPE_LABELS[e.type]})
                      </option>
                    ))}
                  </select>
                )}

                <div className="gm-improv-local-row">
                  <input
                    className="text-input gm-improv-local-input"
                    autoFocus
                    placeholder={
                      locationChain.length === 0
                        ? "Ou criar local de improviso..."
                        : "Ou criar sub-local de improviso..."
                    }
                    value={improvisedLocalName}
                    onChange={(e) => setImprovisedLocalName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleCreateImprovisedLocation();
                      } else if (e.key === "Escape") {
                        setAddingLocationLevel(false);
                        setImprovisedLocalName("");
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="primary-button gm-mini-btn"
                    disabled={!improvisedLocalName.trim() || creatingImprovisedLocal}
                    onClick={() => void handleCreateImprovisedLocation()}
                  >
                    {creatingImprovisedLocal ? "Criando..." : "Criar e usar"}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => {
                      setAddingLocationLevel(false);
                      setImprovisedLocalName("");
                    }}
                    aria-label="Cancelar adição de local"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            ) : (
              !isNarrationMode && (
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  onClick={() => setAddingLocationLevel(true)}
                >
                  <Plus size={13} /> {locationChain.length === 0 ? "Local" : "Sub-local"}
                </button>
              )
            )}
          </div>

          <div className="gm-where-actions">
            <button
              type="button"
              className={showInlineQuickNote ? "primary-button gm-mini-btn" : "ghost-button gm-mini-btn"}
              onClick={() => setShowInlineQuickNote((v) => !v)}
              title="Salva uma nota rápida direto no Diário sem interromper a narração"
            >
              <Zap size={14} /> Nota rápida
            </button>
            <button
              type="button"
              className="ghost-button gm-mini-btn"
              onClick={() => void openLogEventModal()}
              title="Registrar acontecimento detalhado na Linha do tempo e no Diário"
            >
              <Clock size={14} /> Registrar evento
            </button>
            {!isNarrationMode && (
              <button
                type="button"
                className={autoLogLocations ? "gm-tag-pill is-active" : "gm-tag-pill"}
                onClick={() => setAutoLogLocations((v) => !v)}
                title="Quando ligado, trocar o local em 'Onde estamos' registra automaticamente a chegada no Diário"
              >
                Auto-diário: {autoLogLocations ? "ligado" : "pausado"}
              </button>
            )}
            <button
              type="button"
              className="ghost-button gm-mini-btn"
              onClick={() => setShowAiImprovModal(true)}
              title="Gerar lugar, clima, segredo e NPC coerentes com o mundo"
            >
              <Sparkles size={14} /> Improvisar IA
            </button>
            <button
              type="button"
              className="ghost-button gm-mini-btn"
              onClick={() => setShowLocationMapModal(true)}
            >
              <MapIcon size={14} /> Trocar / Mapa
            </button>
            <button
              type="button"
              className="ghost-button gm-mini-btn"
              onClick={() => setShowQuickSearch(true)}
              title="Atalho: Ctrl+K ou /"
            >
              <Search size={14} /> Buscar (Ctrl+K)
            </button>
            <button
              type="button"
              className={isNarrationMode ? "primary-button gm-mini-btn" : "ghost-button gm-mini-btn"}
              onClick={handleToggleNarrationMode}
              title="Deixa a tela mais limpa e com texto maior para narrar na mesa"
            >
              <Eye size={14} /> {isNarrationMode ? "Sair da narração" : "Modo narração"}
            </button>
            {!isDetachedWindow && (
              <button
                type="button"
                className="ghost-button gm-mini-btn"
                onClick={handleOpenDetachedWindow}
                title="Abre o Escudo do Mestre sincronizado em uma segunda janela (2o monitor)"
              >
                <ExternalLink size={14} /> Abrir em nova janela
              </button>
            )}
          </div>
        </div>

        {recentLocations.length > 0 && (
          <div className="gm-recent-places-row">
            <span>Lugares recentes:</span>
            {recentLocations.slice(0, 6).map((loc) => (
              <button
                key={loc.id}
                type="button"
                className="gm-recent-chip"
                onClick={() => void handleSelectRootOrJumpLocation(loc.id)}
              >
                {loc.name}
              </button>
            ))}
          </div>
        )}

        <div className="gm-situation-row">
          <input
            className="text-input gm-situation-input"
            value={situationDraft}
            onChange={(e) => handleSituationTextChange(e.target.value)}
            onBlur={flushSituationDraft}
            placeholder="Situação atual (ex.: Noite chuvosa, guardas em alerta na taverna, grupo sem suprimentos...)"
          />
          <div className="gm-tags-strip">
            {GM_SITUATION_TAG_PRESETS.map((tag) => {
              const active = gmState.situationTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`gm-tag-pill ${active ? "is-active" : ""}`}
                  onClick={() => void handleToggleSituationTag(tag)}
                >
                  {tag}
                </button>
              );
            })}
            {gmState.situationTags
              .filter(
                (t) =>
                  !(GM_SITUATION_TAG_PRESETS as readonly string[]).includes(t)
              )
              .map((customTag) => (
                <button
                  key={customTag}
                  type="button"
                  className="gm-tag-pill is-active"
                  onClick={() => void handleToggleSituationTag(customTag)}
                >
                  {customTag} <X size={11} />
                </button>
              ))}
            {!isNarrationMode && (
              <div className="gm-custom-tag-inline">
                <input
                  className="text-input"
                  placeholder="+ tag..."
                  value={customTagDraft}
                  onChange={(e) => setCustomTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddCustomTag();
                    }
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {showInlineQuickNote && (
          <form onSubmit={handleSubmitInlineQuickNote} className="gm-quick-note-bar">
            <input
              autoFocus
              className="text-input"
              value={inlineQuickNoteDraft}
              onChange={(e) => setInlineQuickNoteDraft(e.target.value)}
              placeholder="Nota rápida para o Diário (use [[Nome]] para ligar entidades — Enter salva)..."
            />
            <select
              className="select-input diary-vis-select"
              value={inlineQuickNoteVisibility}
              onChange={(e) =>
                setInlineQuickNoteVisibility(e.target.value as VisibilityLevel)
              }
              aria-label="Visibilidade da nota rápida"
            >
              {VISIBILITY_OPTIONS.map((vis) => (
                <option key={vis} value={vis}>
                  {VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="primary-button gm-mini-btn"
              disabled={!inlineQuickNoteDraft.trim() || savingInlineQuickNote}
            >
              {savingInlineQuickNote ? "Salvando..." : "Salvar nota"}
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowInlineQuickNote(false)}
              aria-label="Fechar nota rápida"
            >
              <X size={14} />
            </button>
          </form>
        )}
      </div>

      {/* Área modular configurável */}
      <div className="gm-panels-grid">
        {orderedPanels.map((panelId, index) => {
          const isWide = gmState.panelSizes[panelId] === "wide";
          return (
            <section
              key={panelId}
              className={`panel-card gm-panel-card ${isWide ? "is-wide" : "is-normal"} ${
                draggedPanelId === panelId ? "is-dragging" : ""
              }`}
              onDragOver={(e) => {
                if (draggedPanelId && draggedPanelId !== panelId) {
                  e.preventDefault();
                }
              }}
              onDrop={() => {
                if (draggedPanelId) {
                  void handleDropPanel(panelId);
                }
              }}
            >
              <header className="gm-panel-header">
                <div
                  className="gm-panel-title"
                  draggable={!isNarrationMode}
                  onDragStart={() => setDraggedPanelId(panelId)}
                  onDragEnd={() => setDraggedPanelId(null)}
                >
                  {!isNarrationMode && (
                    <GripVertical
                      size={15}
                      className="gm-drag-handle"
                      aria-label="Arrastar para reorganizar"
                    />
                  )}
                  <h3>{GM_PANEL_LABELS[panelId]}</h3>
                </div>

                {!isNarrationMode && (
                  <div className="gm-panel-controls">
                    <button
                      type="button"
                      className="icon-button"
                      disabled={index === 0}
                      onClick={() => void handleMovePanel(panelId, -1)}
                      title="Mover painel para cima / esquerda"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={index === orderedPanels.length - 1}
                      onClick={() => void handleMovePanel(panelId, 1)}
                      title="Mover painel para baixo / direita"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => void handleTogglePanelSize(panelId)}
                      title={isWide ? "Reduzir para largura normal" : "Expandir largura do painel"}
                    >
                      {isWide ? <Square size={13} /> : <Columns2 size={13} />}
                    </button>
                  </div>
                )}
              </header>

              {renderPanelContent(panelId)}
            </section>
          );
        })}
      </div>

      {/* Painel lateral de entidade sem sair do Escudo */}
      {openEntity && (
        <div
          className="gm-side-drawer-overlay"
          onClick={() => setOpenEntityId(null)}
        >
          <div
            className="gm-side-drawer-shell"
            onClick={(e) => e.stopPropagation()}
          >
            <EntityDetailDrawer
              worldId={worldId}
              entity={openEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setOpenEntityId(null)}
              onSelectEntity={(nextId) => setOpenEntityId(nextId)}
              onDataChanged={loadAll}
              onRequestDelete={handleRequestDeleteEntity}
            />
          </div>
        </div>
      )}

      {/* Modal lateral/completo da Ficha de Personagem sem sair do Escudo */}
      {openSheet && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenSheetId(null)}
        >
          <div
            className="modal-panel is-fixed-shell gm-sheet-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FileText size={18} />
                <strong>Ficha completa — {openSheet.name}</strong>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setOpenSheetId(null)}
                aria-label="Voltar ao Escudo"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-scroll">
              <SheetEditor
                worldId={worldId}
                sheet={openSheet}
                allEntities={entities}
                onBack={() => setOpenSheetId(null)}
                onSheetUpdated={(next) => {
                  setSheets((prev) => prev.map((s) => (s.id === next.id ? next : s)));
                }}
                onWorldDataChanged={loadAll}
                onTemplateSaved={async () => {
                  flashNotice("Template de ficha salvo.");
                }}
              />
            </div>
          </div>
        </div>
      )}

      {showLocationMapModal && (
        <GmLocationMapModal
          maps={maps}
          entities={entities}
          currentLocationIds={gmState.locationEntityIds}
          onSelectEntityLocation={handleSelectRootOrJumpLocation}
          onClose={() => setShowLocationMapModal(false)}
        />
      )}

      {showAiImprovModal && (
        <AiImprovModal
          worldId={worldId}
          onClose={() => setShowAiImprovModal(false)}
          onSavedImprov={async ({ placeId }) => {
            await loadAll();
            if (placeId) {
              await handleSelectRootOrJumpLocation(placeId);
            }
          }}
        />
      )}

      {showQuickSearch && (
        <GmQuickSearchModal
          entities={entities}
          sheets={sheets}
          onOpenEntity={(entityId) => setOpenEntityId(entityId)}
          onSetLocation={handleSelectRootOrJumpLocation}
          onOpenSheet={(sheetId) => setOpenSheetId(sheetId)}
          onPinSheet={handlePinSheet}
          onClose={() => setShowQuickSearch(false)}
        />
      )}

      {showLogEventModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowLogEventModal(false)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Registrar acontecimento</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowLogEventModal(false)}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitLogEvent} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="field-group" style={{ marginBottom: 0 }}>
                <span className="field-label">Título do acontecimento</span>
                <input
                  type="text"
                  className="field-input"
                  value={logEventTitle}
                  onChange={(e) => setLogEventTitle(e.target.value)}
                  placeholder="Ex.: O incêndio no armazém do cais"
                  autoFocus
                />
              </label>

              <div className="modal-two-col">
                <label className="field-group" style={{ marginBottom: 0 }}>
                  <span className="field-label">Data no mundo (in-universe)</span>
                  <input
                    type="text"
                    className="field-input"
                    value={logEventWorldDate}
                    onChange={(e) => setLogEventWorldDate(e.target.value)}
                    placeholder="Ex.: Noite da lua vermelha"
                  />
                </label>

                <label className="field-group" style={{ marginBottom: 0 }}>
                  <span className="field-label">Visibilidade</span>
                  <select
                    className="field-input"
                    value={logEventVisibility}
                    onChange={(e) => setLogEventVisibility(e.target.value as VisibilityLevel)}
                  >
                    {VISIBILITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {VISIBILITY_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field-group" style={{ marginBottom: 0 }}>
                <span className="field-label">Sessão vinculada</span>
                <select
                  className="field-input"
                  value={logEventSessionId}
                  onChange={(e) => setLogEventSessionId(e.target.value)}
                >
                  <option value="">Nenhuma (evento avulso)</option>
                  {sessionsList.map((sess) => (
                    <option key={sess.id} value={sess.id}>
                      {sess.sessionNumber !== null ? `#${sess.sessionNumber} — ` : ""}
                      {sess.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field-group" style={{ marginBottom: 0 }}>
                <span className="field-label">Texto e entidades envolvidas (aceita [[Nome]])</span>
                <textarea
                  className="field-textarea"
                  rows={4}
                  value={logEventText}
                  onChange={(e) => setLogEventText(e.target.value)}
                />
              </label>

              <div className="modal-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowLogEventModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={loggingEvent || !logEventTitle.trim()}
                >
                  {loggingEvent ? "Registrando..." : "Salvar acontecimento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQuickCreatureModal && (
        <QuickCreatureModal
          templates={quickTemplates}
          existingNames={gmState.quickCreatures.map((c) => c.name)}
          editingCreature={editingCreature}
          onClose={() => {
            setShowQuickCreatureModal(false);
            setEditingCreature(null);
          }}
          onCreateCreatures={handleCreateQuickCreatures}
          onUpdateCreature={handleUpdateQuickCreature}
          onSaveTemplate={handleSaveQuickTemplate}
          onDeleteTemplate={async (tplId) => requestDeleteQuickTemplate(tplId)}
        />
      )}

      {confirmDialog && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDialog(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>{confirmDialog.title}</h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              {confirmDialog.message}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDialog(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const action = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await action();
                }}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {undoToast && (
        <div className="undo-toast" role="status">
          <span>{undoToast.label}</span>
          <button
            type="button"
            className="primary-button gm-mini-btn"
            onClick={async () => {
              const fn = undoToast.onUndo;
              setUndoToast(null);
              await fn();
            }}
          >
            <RotateCcw size={14} /> Desfazer
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setUndoToast(null)}
            aria-label="Dispensar"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
