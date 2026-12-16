import { useCallback, useEffect, useRef, useState } from "react";
import {
  flushGmScreenKeepalive,
  getGmScreenState,
  listEntities,
  listMaps,
  listQuickCreatureTemplates,
  listRelations,
  listSheets,
  subscribeWorldEvents,
  updateGmScreenState,
  type WorldLiveScope,
} from "../api/worlds";
import type { GmScreenState, QuickCreatureTemplate, UpdateGmScreenInput } from "../../shared/gmScreen";
import type { CharacterSheet } from "../../shared/sheets";
import type { EntityRelation, WorldEntity, WorldMap } from "../types";

interface UseGmScreenStoreOptions {
  onEntitiesCountChange?: (count: number) => void;
}

export function useGmScreenStore(worldId: string, options?: UseGmScreenStoreOptions) {
  const onEntitiesCountChange = options?.onEntitiesCountChange;

  const [gmState, setGmState] = useState<GmScreenState | null>(null);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [maps, setMaps] = useState<WorldMap[]>([]);
  const [sheets, setSheets] = useState<CharacterSheet[]>([]);
  const [quickTemplates, setQuickTemplates] = useState<QuickCreatureTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [situationDraft, setSituationDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");

  const situationTimerRef = useRef<number | null>(null);
  const notesTimerRef = useRef<number | null>(null);
  const situationDirtyRef = useRef(false);
  const notesDirtyRef = useRef(false);
  const latestSituationRef = useRef("");
  const latestNotesRef = useRef("");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyServerGmState = useCallback((next: GmScreenState) => {
    setGmState(next);
    if (!situationDirtyRef.current) {
      setSituationDraft(next.situationText);
      latestSituationRef.current = next.situationText;
    }
    if (!notesDirtyRef.current) {
      setNotesDraft(next.quickNotes);
      latestNotesRef.current = next.quickNotes;
    }
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const [gmRes, entitiesRes, relationsRes, mapsRes, sheetsRes, templatesRes] =
          await Promise.all([
            getGmScreenState(worldId),
            listEntities(worldId),
            listRelations(worldId),
            listMaps(worldId),
            listSheets(worldId),
            listQuickCreatureTemplates(worldId),
          ]);
        if (!mountedRef.current) return;
        applyServerGmState(gmRes);
        setEntities(entitiesRes.entities);
        setRelations(relationsRes.relations);
        setMaps(mapsRes.maps);
        setSheets(sheetsRes.sheets);
        setQuickTemplates(templatesRes.templates);
        onEntitiesCountChange?.(entitiesRes.entities.length);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err instanceof Error ? err.message : "Não foi possível carregar o Escudo do Mestre.");
      } finally {
        if (!silent && mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [worldId, onEntitiesCountChange, applyServerGmState]
  );

  const refreshScope = useCallback(
    async (scope: WorldLiveScope) => {
      try {
        if (scope === "gm_screen") {
          const [gmRes, templatesRes] = await Promise.all([
            getGmScreenState(worldId),
            listQuickCreatureTemplates(worldId),
          ]);
          if (mountedRef.current) {
            applyServerGmState(gmRes);
            setQuickTemplates(templatesRes.templates);
          }
          return;
        }
        if (scope === "sheets") {
          const sheetsRes = await listSheets(worldId);
          if (mountedRef.current) {
            setSheets(sheetsRes.sheets);
          }
          return;
        }
        if (scope === "entities" || scope === "relations") {
          const [entitiesRes, relationsRes] = await Promise.all([
            listEntities(worldId),
            listRelations(worldId),
          ]);
          if (mountedRef.current) {
            setEntities(entitiesRes.entities);
            setRelations(relationsRes.relations);
            onEntitiesCountChange?.(entitiesRes.entities.length);
          }
          return;
        }
        if (scope === "maps") {
          const mapsRes = await listMaps(worldId);
          if (mountedRef.current) {
            setMaps(mapsRes.maps);
          }
          return;
        }
        await loadAll(true);
      } catch {
        // Silent background refresh failure will self-heal on next event or user action.
      }
    },
    [worldId, applyServerGmState, loadAll, onEntitiesCountChange]
  );

  useEffect(() => {
    situationDirtyRef.current = false;
    notesDirtyRef.current = false;
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    const unsubscribe = subscribeWorldEvents(worldId, (event) => {
      void refreshScope(event.scope);
    });
    return unsubscribe;
  }, [worldId, refreshScope]);

  const patchGmState = useCallback(
    async (patch: UpdateGmScreenInput) => {
      setGmState((prev) => (prev ? { ...prev, ...patch } : prev));
      try {
        const updated = await updateGmScreenState(worldId, patch);
        if (!mountedRef.current) return;
        if (patch.situationText !== undefined && latestSituationRef.current === patch.situationText) {
          situationDirtyRef.current = false;
        }
        if (patch.quickNotes !== undefined && latestNotesRef.current === patch.quickNotes) {
          notesDirtyRef.current = false;
        }
        applyServerGmState(updated);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err instanceof Error ? err.message : "Erro ao salvar alterações do Escudo.");
      }
    },
    [worldId, applyServerGmState]
  );

  const handleSituationTextChange = useCallback(
    (value: string) => {
      setSituationDraft(value);
      latestSituationRef.current = value;
      situationDirtyRef.current = true;
      if (situationTimerRef.current) {
        window.clearTimeout(situationTimerRef.current);
      }
      situationTimerRef.current = window.setTimeout(() => {
        situationTimerRef.current = null;
        void patchGmState({ situationText: value });
      }, 450);
    },
    [patchGmState]
  );

  const flushSituationDraft = useCallback(() => {
    if (situationTimerRef.current) {
      window.clearTimeout(situationTimerRef.current);
      situationTimerRef.current = null;
    }
    if (situationDirtyRef.current) {
      void patchGmState({ situationText: latestSituationRef.current });
    }
  }, [patchGmState]);

  const handleNotesChange = useCallback(
    (value: string) => {
      setNotesDraft(value);
      latestNotesRef.current = value;
      notesDirtyRef.current = true;
      if (notesTimerRef.current) {
        window.clearTimeout(notesTimerRef.current);
      }
      notesTimerRef.current = window.setTimeout(() => {
        notesTimerRef.current = null;
        void patchGmState({ quickNotes: value });
      }, 450);
    },
    [patchGmState]
  );

  const flushNotesDraft = useCallback(() => {
    if (notesTimerRef.current) {
      window.clearTimeout(notesTimerRef.current);
      notesTimerRef.current = null;
    }
    if (notesDirtyRef.current) {
      void patchGmState({ quickNotes: latestNotesRef.current });
    }
  }, [patchGmState]);

  // Flush pending debounced drafts if window/tab closes unexpectedly
  useEffect(() => {
    function flushPendingKeepalive() {
      const pendingPatch: UpdateGmScreenInput = {};
      if (situationDirtyRef.current) {
        pendingPatch.situationText = latestSituationRef.current;
        situationDirtyRef.current = false;
      }
      if (notesDirtyRef.current) {
        pendingPatch.quickNotes = latestNotesRef.current;
        notesDirtyRef.current = false;
      }
      if (Object.keys(pendingPatch).length > 0) {
        flushGmScreenKeepalive(worldId, { ...pendingPatch });
      }
    }

    window.addEventListener("pagehide", flushPendingKeepalive);
    return () => {
      window.removeEventListener("pagehide", flushPendingKeepalive);
      if (situationTimerRef.current) {
        window.clearTimeout(situationTimerRef.current);
        situationTimerRef.current = null;
      }
      if (notesTimerRef.current) {
        window.clearTimeout(notesTimerRef.current);
        notesTimerRef.current = null;
      }
      flushPendingKeepalive();
    };
  }, [worldId]);

  return {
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
  };
}
