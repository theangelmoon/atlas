import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BubbleMenu, EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  GripVertical,
  History,
  Italic,
  Keyboard,
  ListChecks,
  Maximize2,
  Minimize2,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Underline as UnderlineIcon,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  createEmotion,
  createEntity,
  createWritingDocument,
  createWritingVersion,
  deleteEmotion,
  deleteEntity,
  deleteWritingDocument,
  getWritingExportUrl,
  getWritingStructure,
  listEmotions,
  listEntities,
  listRelations,
  listWritingDocuments,
  listWritingVersions,
  reorderWritingDocuments,
  restoreEntity,
  restoreWritingDocument,
  restoreWritingVersion,
  runAiAssist,
  undoGoogleDocsImport,
  updateEmotion,
  updateWritingDocument,
  updateWritingStructure,
} from "../api/worlds";
import {
  WRITING_DOC_FORMAT_LABELS,
  WRITING_DOC_KIND_LABELS,
  countWords,
  extractEmotionSegments,
  extractPlainTextFromTipTap,
  summarizeEmotionsInDoc,
  type DocumentExportFormat,
  type DocumentExportScope,
  type EmotionTag,
  type ScriptBlockRole,
  type WritingDocFormat,
  type WritingDocKind,
  type WritingDocument,
  type WritingJsonContent,
  type WritingJsonNode,
  type WritingVersionSnapshot,
} from "../../shared/writing";
import {
  ENTITY_TYPE_LABELS,
  VISIBILITY_LABELS,
  VISIBILITY_OPTIONS,
  extractWikiMentions,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type VisibilityLevel,
  type WorldEntity,
  type WorldKind,
} from "../types";
import { EntityDetailDrawer } from "./EntityDetailDrawer";
import { GoogleDocsImportModal } from "./GoogleDocsImportModal";
import {
  EmotionMark,
  FontSizeExtension,
  ScriptBlockExtension,
  TextAlignExtension,
  playTypewriterKeySound,
  type TextAlignValue,
} from "./typewriterExtensions";

interface WritingTabProps {
  worldId: string;
  worldKind: WorldKind;
  mode: "editor" | "structure";
  initialDocId?: string | null;
  onOpenDocInEditor?: (docId: string) => void;
  onEntitiesCountChange?: (count: number) => void;
}

const SHORTCUTS_PREF_KEY = "atlas_writing_shortcuts_panel_pref";
const SIDEBAR_SIDE_PREF_KEY = "atlas_writing_sidebar_side";
const FONT_COLORS = [
  { label: "Padrão", hex: "" },
  { label: "Azul Atlas", hex: "#22a2e0" },
  { label: "Dourado", hex: "#eab308" },
  { label: "Carmesim", hex: "#ef4444" },
  { label: "Esmeralda", hex: "#22c55e" },
  { label: "Violeta", hex: "#a855f7" },
  { label: "Cinza suave", hex: "#94a3b8" },
];
const FONT_SIZES = [12, 14, 16, 18, 20, 22, 24, 28, 32];

export function WritingTab({
  worldId,
  worldKind,
  mode,
  initialDocId = null,
  onOpenDocInEditor,
  onEntitiesCountChange,
}: WritingTabProps) {
  const isTeatro = worldKind === "teatro";
  const isLivro = worldKind === "livro";

  const [docs, setDocs] = useState<WritingDocument[]>([]);
  const [emotions, setEmotions] = useState<EmotionTag[]>([]);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(initialDocId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Typewriter UX toggles
  const [focusMode, setFocusMode] = useState(false);
  const [typewriterScroll, setTypewriterScroll] = useState(false);
  const [keySounds, setKeySounds] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showEmotionsTool, setShowEmotionsTool] = useState(false);
  const [showToolsPanel, setShowToolsPanel] = useState(false);
  const [activeFontSizeIdx, setActiveFontSizeIdx] = useState(3); // 18px default
  const [showColorPicker, setShowColorPicker] = useState(false);

  // Sidebar position preference ("left" | "right")
  const [sidebarSide, setSidebarSide] = useState<"left" | "right">(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_SIDE_PREF_KEY);
      if (saved === "right") return "right";
    } catch {
      // ignore storage errors
    }
    return "left";
  });

  // Estrutura em blocos (ordem separada da lista da Escrita)
  const [structureDocIds, setStructureDocIds] = useState<string[]>([]);
  const [showSelectStructureModal, setShowSelectStructureModal] = useState(false);
  const [structureSelectionDraft, setStructureSelectionDraft] = useState<string[]>([]);
  const [showReadAllModal, setShowReadAllModal] = useState(false);
  const [draggedStructureDocId, setDraggedStructureDocId] = useState<string | null>(null);

  // Corner shortcuts helper panel preference ("open" | "collapsed" | "hidden")
  const [shortcutsPref, setShortcutsPref] = useState<"open" | "collapsed" | "hidden">(() => {
    try {
      const saved = localStorage.getItem(SHORTCUTS_PREF_KEY);
      if (saved === "collapsed" || saved === "hidden") return saved;
    } catch {
      // ignore storage errors
    }
    return "open";
  });

  // Document fields drafts
  const [titleDraft, setTitleDraft] = useState("");
  const [goalDraft, setGoalDraft] = useState(500);
  const [activeSelectionVersion, setActiveSelectionVersion] = useState(0);

  // Filter excerpts by emotion
  const [emotionFilterId, setEmotionFilterId] = useState<string | null>(null);
  const [showGoogleDocsModal, setShowGoogleDocsModal] = useState(false);

  // Modals / Drawers
  const [showQuickFormatModal, setShowQuickFormatModal] = useState(false);
  const [showCreateDocModal, setShowCreateDocModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocKind, setNewDocKind] = useState<WritingDocKind>(
    isTeatro ? "ato" : isLivro ? "capitulo" : "cronica"
  );
  const [newDocParentId, setNewDocParentId] = useState<string>("");

  const [showVersionsModal, setShowVersionsModal] = useState(false);
  const [versions, setVersions] = useState<WritingVersionSnapshot[]>([]);
  const [versionLabelDraft, setVersionLabelDraft] = useState("");

  const [showEmotionsManager, setShowEmotionsManager] = useState(false);
  const [newEmotionName, setNewEmotionName] = useState("");
  const [newEmotionColor, setNewEmotionColor] = useState("#22a2e0");
  const [editingEmotion, setEditingEmotion] = useState<EmotionTag | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<DocumentExportFormat>("pdf");
  const [exportScope, setExportScope] = useState<DocumentExportScope>("all");
  const [exportIncludeEmotions, setExportIncludeEmotions] = useState(isTeatro);

  // Assistente de IA dentro do editor (sempre como sugestão)
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiPromptInput, setAiPromptInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestionText, setAiSuggestionText] = useState("");

  const [openEntityId, setOpenEntityId] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<WritingDocument | null>(null);
  const [confirmDeleteEmotion, setConfirmDeleteEmotion] = useState<EmotionTag | null>(null);
  const [confirmDeleteEntity, setConfirmDeleteEntity] = useState<WorldEntity | null>(null);
  const [undoToast, setUndoToast] = useState<{ label: string; run: () => Promise<void> } | null>(
    null
  );

  // Drag reorder in list/structure
  const [draggedDocId, setDraggedDocId] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const isHydratingEditorRef = useRef(false);

  const updateShortcutsPref = useCallback((next: "open" | "collapsed" | "hidden") => {
    setShortcutsPref(next);
    try {
      localStorage.setItem(SHORTCUTS_PREF_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebarSide = useCallback(() => {
    setSidebarSide((prev) => {
      const next = prev === "left" ? "right" : "left";
      try {
        localStorage.setItem(SIDEBAR_SIDE_PREF_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const showUndo = useCallback((label: string, run: () => Promise<void>) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ label, run });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [docsRes, structureRes, emotionsRes, entsRes, relsRes] = await Promise.all([
        listWritingDocuments(worldId),
        getWritingStructure(worldId),
        listEmotions(worldId),
        listEntities(worldId),
        listRelations(worldId),
      ]);
      setDocs(docsRes.documents);
      setStructureDocIds(structureRes.docIds);
      setEmotions(emotionsRes.emotions);
      setEntities(entsRes.entities);
      setRelations(relsRes.relations);
      onEntitiesCountChange?.(entsRes.entities.length);

      setSelectedDocId((curr) => {
        if (initialDocId && docsRes.documents.some((d) => d.id === initialDocId)) {
          return initialDocId;
        }
        if (curr && docsRes.documents.some((d) => d.id === curr)) {
          return curr;
        }
        return docsRes.documents[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar documentos de escrita.");
    } finally {
      setLoading(false);
    }
  }, [worldId, initialDocId, onEntitiesCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (initialDocId) {
      setSelectedDocId(initialDocId);
    }
  }, [initialDocId]);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === selectedDocId) ?? null,
    [docs, selectedDocId]
  );

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const openEntity = openEntityId ? entityMap.get(openEntityId) ?? null : null;

  const scheduleDocPatch = useCallback(
    (
      docId: string,
      patch: {
        title?: string;
        summary?: string;
        contentJson?: WritingJsonContent;
        dailyWordGoal?: number;
      }
    ) => {
      setDocs((prev) =>
        prev.map((d) => {
          if (d.id !== docId) return d;
          const nextContent = patch.contentJson ?? d.contentJson;
          const nextPlain = patch.contentJson ? extractPlainTextFromTipTap(nextContent) : d.plainText;
          return {
            ...d,
            ...patch,
            plainText: nextPlain,
            wordCount: countWords(nextPlain),
          };
        })
      );
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const updated = await updateWritingDocument(worldId, docId, patch);
          setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erro ao salvar documento.");
        }
      }, 450);
    },
    [worldId]
  );

  // TipTap editor setup
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      FontSizeExtension,
      EmotionMark,
      ScriptBlockExtension,
      TextAlignExtension,
    ],
    content: activeDoc?.contentJson ?? { type: "doc", content: [{ type: "paragraph" }] },
    editorProps: {
      attributes: {
        class: "typewriter-prosemirror",
      },
      handleKeyDown: (_view, event) => {
        if (keySounds && event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
          playTypewriterKeySound(false);
        } else if (keySounds && event.key === "Enter") {
          playTypewriterKeySound(true);
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isHydratingEditorRef.current || !selectedDocId) return;
      const json = ed.getJSON() as WritingJsonContent;
      scheduleDocPatch(selectedDocId, { contentJson: json });

      if (typewriterScroll) {
        try {
          const coords = ed.view.coordsAtPos(ed.state.selection.from);
          const container = editorContainerRef.current;
          if (container) {
            const rect = container.getBoundingClientRect();
            const targetOffset = coords.top - (rect.top + rect.height * 0.45);
            if (Math.abs(targetOffset) > 24) {
              container.scrollTop += targetOffset;
            }
          }
        } catch {
          // ignore DOM coordinate edge cases
        }
      }
    },
    onTransaction: () => {
      setActiveSelectionVersion((v) => v + 1);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (focusMode) {
        const dom = ed.view.dom;
        const pos = ed.state.selection.$from;
        const activeBlockDom = ed.view.nodeDOM(pos.before(1)) as HTMLElement | null;
        Array.from(dom.children).forEach((child) => {
          child.classList.toggle("is-focus-active", child === activeBlockDom);
        });
      }
    },
  });

  // Load doc content into TipTap when switching activeDoc
  useEffect(() => {
    if (!activeDoc) return;
    setTitleDraft(activeDoc.title);
    setGoalDraft(activeDoc.dailyWordGoal);
    setEmotionFilterId(null);

    if (editor && !editor.isDestroyed) {
      isHydratingEditorRef.current = true;
      editor.commands.setContent(activeDoc.contentJson, false);
      isHydratingEditorRef.current = false;
    }
  }, [activeDoc?.id, editor]);

  // Clear focus class if focusMode turns off
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    if (!focusMode) {
      Array.from(dom.children).forEach((child) => child.classList.remove("is-focus-active"));
    } else {
      const pos = editor.state.selection.$from;
      const activeBlockDom = editor.view.nodeDOM(pos.before(1)) as HTMLElement | null;
      Array.from(dom.children).forEach((child) => {
        child.classList.toggle("is-focus-active", child === activeBlockDom);
      });
    }
  }, [focusMode, editor]);

  const isRoteiro = activeDoc ? activeDoc.format === "roteiro" : isTeatro;

  // Keyboard shortcuts (Esc exits fullscreen/read-all, Ctrl+Shift+> / < font size, Alt+C color palette, Alt+Shift+1..7 emotions)
  useEffect(() => {
    if (showReadAllModal) {
      function handleReadAllEsc(event: KeyboardEvent) {
        if (event.key === "Escape") {
          event.preventDefault();
          setShowReadAllModal(false);
        }
      }
      window.addEventListener("keydown", handleReadAllEsc);
      return () => window.removeEventListener("keydown", handleReadAllEsc);
    }
    if (mode !== "editor") return;
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        fullscreen &&
        !showQuickFormatModal &&
        !showCreateDocModal &&
        !showVersionsModal &&
        !showEmotionsManager &&
        !showExportModal &&
        !showGoogleDocsModal
      ) {
        event.preventDefault();
        setFullscreen(false);
        return;
      }
      if (!editor) return;
      const mod = event.ctrlKey || event.metaKey;
      const targetEl = event.target as HTMLElement | null;
      const isFormControl =
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement ||
        targetEl instanceof HTMLSelectElement;
      const hasOpenModal =
        showQuickFormatModal ||
        showCreateDocModal ||
        showVersionsModal ||
        showEmotionsManager ||
        showExportModal ||
        showGoogleDocsModal ||
        showReadAllModal ||
        Boolean(confirmDeleteDoc);

      if (
        !event.defaultPrevented &&
        !isFormControl &&
        !hasOpenModal &&
        activeDoc &&
        mod &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const key = event.key.toLowerCase();
        if (key === "b") {
          event.preventDefault();
          editor.chain().focus().toggleBold().run();
          return;
        }
        if (key === "i") {
          event.preventDefault();
          editor.chain().focus().toggleItalic().run();
          return;
        }
        if (key === "u") {
          event.preventDefault();
          editor.chain().focus().toggleUnderline().run();
          return;
        }
      }
      if (mod && event.shiftKey && (event.key === ">" || event.key === ".")) {
        event.preventDefault();
        setActiveFontSizeIdx((idx) => {
          const next = Math.min(FONT_SIZES.length - 1, idx + 1);
          editor?.chain().focus().setFontSize(`${FONT_SIZES[next]}px`).run();
          return next;
        });
        return;
      }
      if (mod && event.shiftKey && (event.key === "<" || event.key === ",")) {
        event.preventDefault();
        setActiveFontSizeIdx((idx) => {
          const next = Math.max(0, idx - 1);
          editor?.chain().focus().setFontSize(`${FONT_SIZES[next]}px`).run();
          return next;
        });
        return;
      }
      if (event.altKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        setShowColorPicker((prev) => !prev);
        return;
      }
      if (mod && event.shiftKey) {
        const k = event.key.toLowerCase();
        if (k === "l") {
          event.preventDefault();
          editor?.chain().focus().setTextAlign("left").run();
          return;
        }
        if (k === "e") {
          event.preventDefault();
          editor?.chain().focus().setTextAlign("center").run();
          return;
        }
        if (k === "r") {
          event.preventDefault();
          editor?.chain().focus().setTextAlign("right").run();
          return;
        }
        if (k === "j") {
          event.preventDefault();
          editor?.chain().focus().setTextAlign("justify").run();
          return;
        }
      }
      if (showEmotionsTool && event.altKey && event.shiftKey) {
        const num = Number.parseInt(event.key, 10);
        if (num >= 1 && num <= Math.min(9, emotions.length)) {
          event.preventDefault();
          const targetEmotion = emotions[num - 1];
          if (targetEmotion) {
            editor
              ?.chain()
              .focus()
              .setEmotion({
                emotionId: targetEmotion.id,
                emotionName: targetEmotion.name,
                color: targetEmotion.color,
              })
              .run();
          }
        }
      }
      if (isRoteiro && event.altKey && !event.shiftKey) {
        if (event.key === "1") {
          event.preventDefault();
          editor?.chain().focus().setScriptRole("personagem").run();
        } else if (event.key === "2") {
          event.preventDefault();
          editor?.chain().focus().setScriptRole("fala").run();
        } else if (event.key === "3") {
          event.preventDefault();
          editor?.chain().focus().setScriptRole("rubrica").run();
        } else if (event.key === "0") {
          event.preventDefault();
          editor?.chain().focus().setScriptRole("normal").run();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    mode,
    editor,
    activeDoc,
    showEmotionsTool,
    emotions,
    isRoteiro,
    fullscreen,
    showQuickFormatModal,
    showCreateDocModal,
    showVersionsModal,
    showEmotionsManager,
    showExportModal,
    showGoogleDocsModal,
    showReadAllModal,
    confirmDeleteDoc,
  ]);

  const activeScriptRole = useMemo(() => {
    void activeSelectionVersion;
    if (!editor || editor.isDestroyed) return "normal";
    return (editor.getAttributes("paragraph").scriptRole as ScriptBlockRole | undefined) ?? "normal";
  }, [editor, activeSelectionVersion]);

  const activeMarks = useMemo(() => {
    void activeSelectionVersion;
    if (!editor || editor.isDestroyed) {
      return {
        bold: false,
        italic: false,
        underline: false,
        emotionId: null as string | null,
        textAlign: "left" as TextAlignValue,
        fontSizePx: FONT_SIZES[activeFontSizeIdx],
      };
    }
    const emotionAttrs = editor.getAttributes("emotion") as { emotionId?: string };
    const textStyleAttrs = editor.getAttributes("textStyle") as { fontSize?: string };
    const parsedSize = textStyleAttrs?.fontSize
      ? Number.parseInt(String(textStyleAttrs.fontSize).replace(/[^\d]/g, ""), 10)
      : NaN;
    const rawAlign =
      (editor.getAttributes("paragraph").textAlign as TextAlignValue | undefined) ??
      (editor.getAttributes("heading").textAlign as TextAlignValue | undefined) ??
      "left";

    return {
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      emotionId: emotionAttrs?.emotionId ?? null,
      textAlign: rawAlign,
      fontSizePx: Number.isFinite(parsedSize) ? parsedSize : FONT_SIZES[activeFontSizeIdx],
    };
  }, [editor, activeSelectionVersion, activeFontSizeIdx]);

  function applyFontSize(px: number, scope: "selection" | "all" = "selection") {
    if (!editor || editor.isDestroyed) return;
    const clamped = Math.max(10, Math.min(48, Math.round(px)));
    const nearestIdx = FONT_SIZES.reduce(
      (bestIdx, val, idx) =>
        Math.abs(val - clamped) < Math.abs(FONT_SIZES[bestIdx] - clamped) ? idx : bestIdx,
      0
    );
    setActiveFontSizeIdx(nearestIdx);

    if (scope === "all") {
      const { from, to } = editor.state.selection;
      editor
        .chain()
        .focus()
        .selectAll()
        .setFontSize(`${clamped}px`)
        .setTextSelection({ from, to })
        .run();
      flashNotice(`Tamanho ${clamped}px aplicado no texto todo.`);
      return;
    }

    editor.chain().focus().setFontSize(`${clamped}px`).run();
  }

  const detectedMentions = useMemo(() => {
    if (!activeDoc) return [];
    const names = extractWikiMentions(activeDoc.plainText);
    const byLower = new Map(entities.map((e) => [e.name.trim().toLowerCase(), e]));
    return names.map((name) => ({
      name,
      entity: byLower.get(name.trim().toLowerCase()) ?? null,
    }));
  }, [activeDoc, entities]);

  const activeDocEmotionSummary = useMemo(() => {
    if (!activeDoc) return [];
    return summarizeEmotionsInDoc(activeDoc.contentJson);
  }, [activeDoc]);

  const filteredEmotionExcerpts = useMemo(() => {
    if (!activeDoc || !emotionFilterId) return [];
    return extractEmotionSegments(activeDoc.contentJson).filter(
      (seg) => seg.emotionId === emotionFilterId
    );
  }, [activeDoc, emotionFilterId]);

  async function handleQuickCreateWithFormat(chosenFormat: WritingDocFormat) {
    try {
      const todayLabel = new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      }).format(new Date());
      const created = await createWritingDocument(worldId, {
        title: `Sem título — ${todayLabel}`,
        kind: "sem_classificacao",
        format: chosenFormat,
      });
      setDocs((prev) => [...prev, created]);
      setSelectedDocId(created.id);
      setTitleDraft(created.title);
      setShowQuickFormatModal(false);
      setFullscreen(true);
      window.setTimeout(() => {
        editor?.commands.focus();
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar texto.");
    }
  }

  async function handleDocMetadataUpdate(
    docId: string,
    patch: { format?: WritingDocFormat; kind?: WritingDocKind; visibility?: VisibilityLevel }
  ) {
    try {
      const updated = await updateWritingDocument(worldId, docId, patch);
      if (updated) {
        setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar texto.");
    }
  }

  async function handleCreateDoc(event: FormEvent) {
    event.preventDefault();
    const clean = newDocTitle.trim();
    if (!clean) return;
    try {
      const created = await createWritingDocument(worldId, {
        title: clean,
        kind: newDocKind,
        parentId: newDocParentId || null,
      });
      setDocs((prev) => [...prev, created]);
      setSelectedDocId(created.id);
      setNewDocTitle("");
      setShowCreateDocModal(false);
      flashNotice(`"${created.title}" criado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar texto.");
    }
  }

  async function handleMoveDoc(docId: string, direction: -1 | 1) {
    const idx = docs.findIndex((d) => d.id === docId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= docs.length) return;
    const reordered = [...docs];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, item);
    setDocs(reordered);
    const res = await reorderWritingDocuments(
      worldId,
      reordered.map((d) => d.id)
    );
    setDocs(res.documents);
  }

  async function saveStructureIds(nextIds: string[]) {
    setStructureDocIds(nextIds);
    const saved = await updateWritingStructure(worldId, nextIds);
    setStructureDocIds(saved.docIds);
  }

  async function handleMoveStructureBlock(docId: string, direction: -1 | 1) {
    const idx = structureDocIds.indexOf(docId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= structureDocIds.length) return;
    const next = [...structureDocIds];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    await saveStructureIds(next);
  }

  async function handleDropStructureBlock(targetDocId: string) {
    if (!draggedStructureDocId || draggedStructureDocId === targetDocId) {
      setDraggedStructureDocId(null);
      return;
    }
    const next = [...structureDocIds];
    const fromIdx = next.indexOf(draggedStructureDocId);
    const toIdx = next.indexOf(targetDocId);
    setDraggedStructureDocId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await saveStructureIds(next);
  }

  async function handleRemoveFromStructure(docId: string) {
    const next = structureDocIds.filter((id) => id !== docId);
    await saveStructureIds(next);
    flashNotice("Bloco removido só da Estrutura (o texto continua salvo na Escrita).");
  }

  function renderReadOnlyTipTapNodes(nodes: WritingJsonNode[] | undefined) {
    if (!nodes || nodes.length === 0) {
      return <p />;
    }
    return nodes.map((node, idx) => {
      if (node.type === "paragraph" || node.type === "heading") {
        const scriptRole = node.attrs?.scriptRole as ScriptBlockRole | undefined;
        const align = node.attrs?.textAlign as TextAlignValue | undefined;
        const classNames = [
          scriptRole && scriptRole !== "normal" ? `script-role-${scriptRole}` : "",
        ]
          .filter(Boolean)
          .join(" ");

        const children = (node.content ?? []).map((child, cIdx) => {
          if (child.type !== "text") return null;
          let el: React.ReactNode = child.text ?? "";
          for (const mark of child.marks ?? []) {
            if (mark.type === "bold") el = <strong>{el}</strong>;
            else if (mark.type === "italic") el = <em>{el}</em>;
            else if (mark.type === "underline") el = <u>{el}</u>;
            else if (mark.type === "textStyle") {
              const color = typeof mark.attrs?.color === "string" ? mark.attrs.color : undefined;
              const fontSize =
                typeof mark.attrs?.fontSize === "string" ? mark.attrs.fontSize : undefined;
              el = <span style={{ color, fontSize }}>{el}</span>;
            } else if (mark.type === "emotion") {
              const color =
                typeof mark.attrs?.color === "string" ? mark.attrs.color : "#22a2e0";
              el = (
                <span
                  className="tw-emotion-mark"
                  style={{ backgroundColor: `${color}28` }}
                >
                  {el}
                </span>
              );
            }
          }
          return <span key={cIdx}>{el}</span>;
        });

        return (
          <p key={idx} className={classNames || undefined} style={align ? { textAlign: align } : undefined}>
            {children.length > 0 ? children : "\u00A0"}
          </p>
        );
      }
      return null;
    });
  }

  async function handleDropReorder(targetDocId: string) {
    if (!draggedDocId || draggedDocId === targetDocId) {
      setDraggedDocId(null);
      return;
    }
    const reordered = [...docs];
    const fromIdx = reordered.findIndex((d) => d.id === draggedDocId);
    const toIdx = reordered.findIndex((d) => d.id === targetDocId);
    setDraggedDocId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setDocs(reordered);
    const res = await reorderWritingDocuments(
      worldId,
      reordered.map((d) => d.id)
    );
    setDocs(res.documents);
  }

  async function openVersionsForActiveDoc() {
    if (!activeDoc) return;
    try {
      const res = await listWritingVersions(worldId, activeDoc.id);
      setVersions(res.versions);
      setShowVersionsModal(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar histórico.");
    }
  }

  async function handleSaveVersionSnapshot(event: FormEvent) {
    event.preventDefault();
    if (!activeDoc) return;
    try {
      const created = await createWritingVersion(
        worldId,
        activeDoc.id,
        versionLabelDraft.trim() || undefined
      );
      setVersions((prev) => [created, ...prev]);
      setVersionLabelDraft("");
      flashNotice("Rascunho salvo no histórico de versões.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar versão.");
    }
  }

  async function handleRestoreVersion(ver: WritingVersionSnapshot) {
    if (!activeDoc) return;
    try {
      const restored = await restoreWritingVersion(worldId, activeDoc.id, ver.id);
      setDocs((prev) => prev.map((d) => (d.id === restored.id ? restored : d)));
      if (editor && !editor.isDestroyed) {
        isHydratingEditorRef.current = true;
        editor.commands.setContent(restored.contentJson, false);
        isHydratingEditorRef.current = false;
      }
      setTitleDraft(restored.title);
      setShowVersionsModal(false);
      flashNotice(`Versão "${ver.label || "rascunho"}" restaurada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao restaurar versão.");
    }
  }

  async function handleCreateEmotion(event: FormEvent) {
    event.preventDefault();
    const clean = newEmotionName.trim();
    if (!clean) return;
    try {
      const created = await createEmotion(worldId, {
        name: clean,
        color: newEmotionColor,
      });
      setEmotions((prev) => [...prev, created]);
      setNewEmotionName("");
      flashNotice(`Emoção "${created.name}" criada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar emoção.");
    }
  }

  async function handleSaveEditedEmotion(event: FormEvent) {
    event.preventDefault();
    if (!editingEmotion) return;
    try {
      const updated = await updateEmotion(worldId, editingEmotion.id, {
        name: editingEmotion.name,
        color: editingEmotion.color,
      });
      setEmotions((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setEditingEmotion(null);
      await loadAll();
      flashNotice(`Emoção "${updated.name}" atualizada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar emoção.");
    }
  }

  async function handleCreateEntityFromMention(name: string) {
    try {
      const created = await createEntity(worldId, {
        type: "personagem",
        name,
        summary: activeDoc ? `Citado em ${activeDoc.title}.` : "Criado no editor.",
      });
      await loadAll();
      setOpenEntityId(created.id);
      flashNotice(`Entidade "${created.name}" criada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade.");
    }
  }

  if (loading && docs.length === 0) {
    return (
      <section className="panel-card">
        <p className="field-help">Carregando área de escrita...</p>
      </section>
    );
  }

  // Structure view (blocos numerados selecionáveis + Ver inteiro, ordem própria)
  if (mode === "structure") {
    const docById = new Map(docs.map((d) => [d.id, d]));
    const structureDocs = structureDocIds
      .map((id) => docById.get(id))
      .filter((d): d is WritingDocument => Boolean(d));
    const structureWords = structureDocs.reduce((sum, d) => sum + d.wordCount, 0);

    return (
      <section className="writing-structure-root">
        {error && <div className="error-banner">{error}</div>}
        {notice && (
          <div className="gm-status-notice">
            <Sparkles size={14} /> {notice}
          </div>
        )}

        <div className="panel-card structure-header-card">
          <div className="radar-hero-top">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <BookOpen size={20} className="accent-icon" />
                <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Estrutura</h2>
              </div>
              <p className="field-help">
                Selecione os textos da Escrita e organize-os em blocos numerados na ordem da obra.
                O botão X tira o bloco só da Estrutura, sem apagar o texto.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span className="entity-type-badge">
                {structureDocs.length} bloco{structureDocs.length === 1 ? "" : "s"} · {structureWords}{" "}
                palavras
              </span>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setStructureSelectionDraft(structureDocIds);
                  setShowSelectStructureModal(true);
                }}
              >
                <ListChecks size={15} /> Selecionar
              </button>
              <button
                type="button"
                className="ghost-button"
                disabled={structureDocs.length === 0}
                onClick={() => setShowReadAllModal(true)}
              >
                <Eye size={14} /> Ver inteiro
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  setExportScope("all");
                  setShowExportModal(true);
                }}
                disabled={docs.length === 0}
              >
                <Download size={14} /> Exportar PDF / Word
              </button>
            </div>
          </div>
        </div>

        {docs.length === 0 ? (
          <div className="panel-card radar-empty-card">
            <BookOpen size={28} className="accent-icon" />
            <h3>Nenhum texto escrito ainda</h3>
            <p className="field-help">
              Escreva seus textos na aba <strong>Escrita</strong> e depois clique em{" "}
              <strong>Selecionar</strong> aqui para montar os blocos da obra.
            </p>
          </div>
        ) : structureDocs.length === 0 ? (
          <div className="panel-card radar-empty-card">
            <ListChecks size={28} className="accent-icon" />
            <h3>Nenhum bloco na Estrutura ainda</h3>
            <p className="field-help">
              Você já tem {docs.length} texto(s) na Escrita. Clique em <strong>Selecionar</strong>{" "}
              para escolher quais entram na Estrutura e em que ordem.
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setStructureSelectionDraft(structureDocIds);
                setShowSelectStructureModal(true);
              }}
            >
              <ListChecks size={15} /> Selecionar textos
            </button>
          </div>
        ) : (
          <div className="structure-cards-list">
            {structureDocs.map((doc, idx) => {
              const emotionStats = summarizeEmotionsInDoc(doc.contentJson);
              return (
                <article
                  key={doc.id}
                  draggable
                  onDragStart={() => setDraggedStructureDocId(doc.id)}
                  onDragOver={(e) => {
                    if (draggedStructureDocId && draggedStructureDocId !== doc.id) e.preventDefault();
                  }}
                  onDrop={() => void handleDropStructureBlock(doc.id)}
                  className="panel-card structure-doc-card"
                >
                  <div className="structure-doc-top">
                    <div className="structure-doc-title-area">
                      <GripVertical size={15} className="gm-drag-handle" />
                      <span className="structure-block-num">{idx + 1}</span>
                      <strong>{doc.title}</strong>
                      {doc.kind !== "sem_classificacao" && (
                        <span className="entity-type-badge">
                          {WRITING_DOC_KIND_LABELS[doc.kind]}
                        </span>
                      )}
                      <span className="entity-type-badge">
                        {WRITING_DOC_FORMAT_LABELS[doc.format]}
                      </span>
                    </div>

                    <div className="structure-doc-controls">
                      <span className="field-help">{doc.wordCount} palavras</span>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveStructureBlock(doc.id, -1)}
                        title="Mover bloco para cima"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={idx === structureDocs.length - 1}
                        onClick={() => void handleMoveStructureBlock(doc.id, 1)}
                        title="Mover bloco para baixo"
                      >
                        <ArrowDown size={13} />
                      </button>
                      {onOpenDocInEditor && (
                        <button
                          type="button"
                          className="primary-button gm-mini-btn"
                          onClick={() => onOpenDocInEditor(doc.id)}
                        >
                          <Edit3 size={13} /> Escrever
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => void handleRemoveFromStructure(doc.id)}
                        title="Tirar bloco apenas da Estrutura (não apaga o texto)"
                        aria-label="Tirar bloco da Estrutura"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  <input
                    className="text-input"
                    value={doc.summary}
                    onChange={(e) => scheduleDocPatch(doc.id, { summary: e.target.value })}
                    placeholder="Resumo opcional deste bloco..."
                  />

                  {emotionStats.length > 0 && (
                    <div className="emotion-summary-row">
                      <span>Clima emocional:</span>
                      {emotionStats.map((st) => (
                        <span
                          key={st.emotionId}
                          className="emotion-pill-badge"
                          style={{ borderColor: st.color }}
                        >
                          <span
                            className="emotion-dot"
                            style={{ backgroundColor: st.color }}
                          />
                          {st.emotionName} ({st.percentage}%)
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {showSelectStructureModal && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowSelectStructureModal(false)}
          >
            <div className="modal-panel is-fixed-shell" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header-sticky">
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Selecionar textos da Estrutura</h2>
                  <p className="field-help" style={{ marginTop: 4 }}>
                    Os textos que já estavam mantêm a ordem atual; os novos entram no fim.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShowSelectStructureModal(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="modal-body-scroll">
                <div className="structure-select-list">
                  {docs.map((doc) => {
                    const checked = structureSelectionDraft.includes(doc.id);
                    return (
                      <label key={doc.id} className="gdocs-preview-item">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setStructureSelectionDraft((prev) =>
                              nextChecked ? [...prev, doc.id] : prev.filter((id) => id !== doc.id)
                            );
                          }}
                        />
                        <div className="gdocs-preview-item-body">
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <strong>{doc.title}</strong>
                            {doc.kind !== "sem_classificacao" && (
                              <span className="entity-type-badge">
                                {WRITING_DOC_KIND_LABELS[doc.kind]}
                              </span>
                            )}
                            <small className="field-help">{doc.wordCount} palavras</small>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="modal-actions modal-actions-sticky">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowSelectStructureModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={async () => {
                    await saveStructureIds(structureSelectionDraft);
                    setShowSelectStructureModal(false);
                  }}
                >
                  <Check size={14} /> Aplicar ({structureSelectionDraft.length})
                </button>
              </div>
            </div>
          </div>
        )}

        {showReadAllModal && (
          <div className="structure-readall-overlay" role="dialog" aria-modal="true">
            <div className="structure-readall-topbar">
              <button
                type="button"
                className="tw-fullscreen-close-btn"
                onClick={() => setShowReadAllModal(false)}
                title="Fechar visualização inteira (Esc)"
                aria-label="Fechar visualização inteira"
              >
                <X size={15} />
              </button>
              <strong>
                Obra completa ({structureDocs.length} bloco{structureDocs.length === 1 ? "" : "s"} ·{" "}
                {structureWords} palavras)
              </strong>
              <span className="field-help">Esc para voltar</span>
            </div>

            <div className="structure-readall-page">
              {structureDocs.map((doc, idx) => (
                <article key={doc.id} className="structure-readall-doc">
                  <h3 className="structure-readall-doc-title">
                    {idx + 1}. {doc.title}
                  </h3>
                  <div className="structure-readall-doc-body">
                    {renderReadOnlyTipTapNodes(doc.contentJson.content)}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Reuse Export + Google Docs + Undo modals */}
        {showExportModal && renderExportModal()}
        {showGoogleDocsModal && (
          <GoogleDocsImportModal
            worldId={worldId}
            worldKind={worldKind}
            onImported={async (res) => {
              await loadAll();
              showUndo(res.summaryText, async () => {
                await undoGoogleDocsImport(worldId, res.batchId);
                await loadAll();
              });
            }}
            onClose={() => setShowGoogleDocsModal(false)}
          />
        )}
        {renderUndoToast()}
      </section>
    );
  }

  function renderCreateDocModal(parents: WritingDocument[]) {
    return (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        onClick={() => setShowCreateDocModal(false)}
      >
        <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header-sticky">
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>
              {isTeatro ? "Novo ato ou cena" : isLivro ? "Novo capítulo ou cena" : "Novo texto"}
            </h2>
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowCreateDocModal(false)}
            >
              <X size={16} />
            </button>
          </div>
          <form onSubmit={handleCreateDoc}>
            <label className="field-group">
              <span className="field-label">Tipo</span>
              <select
                className="select-input"
                value={newDocKind}
                onChange={(e) => setNewDocKind(e.target.value as WritingDocKind)}
              >
                {isTeatro ? (
                  <>
                    <option value="ato">Ato</option>
                    <option value="cena">Cena</option>
                    <option value="nota">Nota de palco</option>
                  </>
                ) : isLivro ? (
                  <>
                    <option value="capitulo">Capítulo</option>
                    <option value="cena">Cena</option>
                    <option value="nota">Anotação</option>
                  </>
                ) : (
                  <>
                    <option value="cronica">Crônica / Lore</option>
                    <option value="capitulo">Capítulo</option>
                    <option value="cena">Cena</option>
                    <option value="nota">Texto livre</option>
                  </>
                )}
              </select>
            </label>

            {newDocKind === "cena" && parents.length > 0 && (
              <label className="field-group" style={{ marginTop: 10 }}>
                <span className="field-label">
                  Dentro de qual {isTeatro ? "Ato" : "Capítulo"}? (opcional)
                </span>
                <select
                  className="select-input"
                  value={newDocParentId}
                  onChange={(e) => setNewDocParentId(e.target.value)}
                >
                  <option value="">(Avulsa)</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field-group" style={{ marginTop: 10 }}>
              <span className="field-label">Título</span>
              <input
                className="text-input"
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder={
                  isTeatro
                    ? "Ex.: Ato I — O Jantar no Palácio"
                    : isLivro
                      ? "Ex.: Capítulo 1 — Cinzas na Neve"
                      : "Ex.: A Queda da Torre Norte"
                }
                autoFocus
              />
            </label>

            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setShowCreateDocModal(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="primary-button">
                Criar e escrever
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderExportModal() {
    const url = getWritingExportUrl(worldId, {
      format: exportFormat,
      scope: exportScope,
      documentId: activeDoc?.id,
      includeEmotions: exportIncludeEmotions,
    });
    return (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        onClick={() => setShowExportModal(false)}
      >
        <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header-sticky">
            <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Exportar para PDF ou Word</h2>
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowExportModal(false)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="field-group">
            <span className="field-label">O que exportar?</span>
            <div className="marker-mode-switch" style={{ marginBottom: 0 }}>
              {activeDoc && (
                <button
                  type="button"
                  className={`kind-option ${exportScope === "document" ? "is-active" : ""}`}
                  onClick={() => setExportScope("document")}
                >
                  Apenas "{activeDoc.title}"
                </button>
              )}
              <button
                type="button"
                className={`kind-option ${exportScope === "all" ? "is-active" : ""}`}
                onClick={() => setExportScope("all")}
              >
                Texto completo ({docs.length})
              </button>
            </div>
          </div>

          <div className="field-group" style={{ marginTop: 12 }}>
            <span className="field-label">Formato do arquivo</span>
            <div className="marker-mode-switch" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`kind-option ${exportFormat === "pdf" ? "is-active" : ""}`}
                onClick={() => setExportFormat("pdf")}
              >
                PDF (.pdf)
              </button>
              <button
                type="button"
                className={`kind-option ${exportFormat === "docx" ? "is-active" : ""}`}
                onClick={() => setExportFormat("docx")}
              >
                Word (.docx)
              </button>
              <button
                type="button"
                className={`kind-option ${exportFormat === "markdown" ? "is-active" : ""}`}
                onClick={() => setExportFormat("markdown")}
              >
                Markdown (.md)
              </button>
            </div>
          </div>

          <label className="floating-capture-check" style={{ marginTop: 14 }}>
            <input
              type="checkbox"
              checked={exportIncludeEmotions}
              onChange={(e) => setExportIncludeEmotions(e.target.checked)}
            />
            <span>Incluir marcações de emoções no arquivo exportado</span>
          </label>

          <p className="field-help" style={{ marginTop: 10 }}>
            Mantém negrito, itálico, sublinhado, cores, fonte de máquina de escrever, numeração de
            páginas{isTeatro ? ", recuos de roteiro (personagem, fala, rubrica)" : isLivro ? " e capítulos em página nova" : ""}.
          </p>

          <div className="modal-actions" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="ghost-button"
              onClick={() => setShowExportModal(false)}
            >
              Cancelar
            </button>
            <a
              href={url}
              download
              className="primary-button"
              style={{ textDecoration: "none" }}
              onClick={() => window.setTimeout(() => setShowExportModal(false), 300)}
            >
              <Download size={15} /> Baixar arquivo
            </a>
          </div>
        </div>
      </div>
    );
  }

  function renderConfirmDeleteDocModal() {
    if (!confirmDeleteDoc) return null;
    return (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        onClick={() => setConfirmDeleteDoc(null)}
      >
        <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
          <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
            Excluir "{confirmDeleteDoc.title}"?
          </h2>
          <p className="field-help" style={{ marginBottom: 16 }}>
            Você poderá desfazer esta exclusão logo em seguida.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => setConfirmDeleteDoc(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="danger-button"
              onClick={async () => {
                const target = confirmDeleteDoc;
                setConfirmDeleteDoc(null);
                const res = await deleteWritingDocument(worldId, target.id);
                await loadAll();
                if (res.snapshot) {
                  const snap = res.snapshot;
                  showUndo(`"${target.title}" excluído.`, async () => {
                    const restored = await restoreWritingDocument(worldId, snap);
                    await loadAll();
                    setSelectedDocId(restored.id);
                  });
                }
              }}
            >
              Excluir
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderUndoToast() {
    if (!undoToast) return null;
    return (
      <div className="undo-toast" role="status">
        <span>{undoToast.label}</span>
        <button
          type="button"
          className="primary-button gm-mini-btn"
          onClick={async () => {
            const fn = undoToast.run;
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
          aria-label="Fechar"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  const parents = docs.filter((d) => d.kind !== "cena");
  const effectiveGoal = Math.max(1, goalDraft || activeDoc?.dailyWordGoal || 500);
  const goalPct = activeDoc
    ? Math.min(100, Math.round((activeDoc.wordCount / effectiveGoal) * 100))
    : 0;

  return (
    <section className={`writing-root ${fullscreen ? "is-fullscreen" : ""}`}>
      {error && <div className="error-banner">{error}</div>}
      {notice && (
        <div className="gm-status-notice">
          <Sparkles size={14} /> {notice}
        </div>
      )}

      <div
        className={`writing-shell ${
          fullscreen || focusMode || docs.length === 0 ? "is-zen-layout" : ""
        } ${sidebarSide === "right" ? "is-sidebar-right" : ""}`}
      >
        {/* Barra lateral simples de textos (só aparece quando já existem textos) */}
        {!fullscreen && docs.length > 0 && (
          <aside className="panel-card writing-sidebar">
            <div className="sessions-box-head">
              <strong style={{ fontSize: "0.95rem" }}>Textos</strong>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  onClick={toggleSidebarSide}
                  title={
                    sidebarSide === "left"
                      ? "Mover lista para a direita"
                      : "Mover lista para a esquerda"
                  }
                  aria-label="Mover lista de textos de lado"
                >
                  <ArrowLeftRight size={14} />
                </button>
                <button
                  type="button"
                  className="primary-button gm-mini-btn"
                  onClick={() => setShowQuickFormatModal(true)}
                >
                  <Plus size={14} /> Novo
                </button>
              </div>
            </div>

            <div className="writing-docs-list">
              {docs.length === 0 ? (
                <p className="field-help">Clique em + Novo para começar a escrever.</p>
              ) : (
                docs.map((doc, idx) => (
                  <div
                    key={doc.id}
                    draggable
                    onDragStart={() => setDraggedDocId(doc.id)}
                    onDragOver={(e) => {
                      if (draggedDocId && draggedDocId !== doc.id) e.preventDefault();
                    }}
                    onDrop={() => void handleDropReorder(doc.id)}
                    className={`writing-doc-nav-item ${
                      doc.id === selectedDocId ? "is-active" : ""
                    } ${doc.kind === "cena" ? "is-child" : ""}`}
                  >
                    <button
                      type="button"
                      className="writing-doc-nav-btn"
                      onClick={() => setSelectedDocId(doc.id)}
                    >
                      <div className="writing-doc-nav-top">
                        <strong>{doc.title}</strong>
                        {doc.kind !== "sem_classificacao" && (
                          <span className="entity-type-badge">
                            {WRITING_DOC_KIND_LABELS[doc.kind]}
                          </span>
                        )}
                      </div>
                      <small>{doc.wordCount} palavras</small>
                    </button>
                    <div className="writing-doc-nav-arrows">
                      <button
                        type="button"
                        className="icon-button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveDoc(doc.id, -1)}
                        title="Subir"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={idx === docs.length - 1}
                        onClick={() => void handleMoveDoc(doc.id, 1)}
                        title="Descer"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {activeDoc && (
              <div className="writing-goal-box">
                <div className="writing-goal-head">
                  <span>
                    <Target size={13} /> Meta do texto
                  </span>
                  <strong>
                    {activeDoc.wordCount} / {goalDraft} palavras
                  </strong>
                </div>
                <div className="radar-depth-track">
                  <div className="radar-depth-fill" style={{ width: `${goalPct}%` }} />
                </div>
                <label className="gm-mini-labeled" style={{ marginTop: 6 }}>
                  <span>Ajustar meta:</span>
                  <input
                    type="number"
                    min={50}
                    step={50}
                    className="text-input"
                    value={goalDraft}
                    onChange={(e) => {
                      const val = Math.max(50, Number.parseInt(e.target.value, 10) || 500);
                      setGoalDraft(val);
                      scheduleDocPatch(activeDoc.id, { dailyWordGoal: val });
                    }}
                  />
                </label>
              </div>
            )}
          </aside>
        )}

        {/* Área principal da Máquina de Escrever */}
        <main className="panel-card writing-main-card">
          {!activeDoc ? (
            <div className="writing-empty-center">
              <button
                type="button"
                className="primary-button writing-big-new-btn"
                onClick={() => setShowQuickFormatModal(true)}
              >
                <Plus size={18} /> Novo
              </button>
              <button
                type="button"
                className="ghost-button gm-mini-btn"
                onClick={() => setShowGoogleDocsModal(true)}
              >
                <FileUp size={14} /> Importar do Google Docs
              </button>
            </div>
          ) : (
            <>
              {/* Barra superior limpa */}
              <div className="typewriter-toolbar">
                <div className="typewriter-toolbar-group">
                  {fullscreen && (
                    <button
                      type="button"
                      className="tw-fullscreen-close-btn"
                      onClick={() => setFullscreen(false)}
                      title="Fechar tela cheia (Esc)"
                      aria-label="Fechar tela cheia"
                    >
                      <X size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.bold ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleBold().run()}
                    title="Negrito (Ctrl+B)"
                  >
                    <Bold size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.italic ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleItalic().run()}
                    title="Itálico (Ctrl+I)"
                  >
                    <Italic size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.underline ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleUnderline().run()}
                    title="Sublinhado (Ctrl+U)"
                  >
                    <UnderlineIcon size={14} />
                  </button>

                  <span className="tw-toolbar-sep" />

                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.textAlign === "left" ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().setTextAlign("left").run()}
                    title="Alinhar à esquerda (Ctrl+Shift+L)"
                  >
                    <AlignLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.textAlign === "center" ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().setTextAlign("center").run()}
                    title="Centralizar texto (Ctrl+Shift+E)"
                  >
                    <AlignCenter size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.textAlign === "right" ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().setTextAlign("right").run()}
                    title="Alinhar à direita (Ctrl+Shift+R)"
                  >
                    <AlignRight size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${activeMarks.textAlign === "justify" ? "is-active" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
                    title="Justificar texto (Ctrl+Shift+J)"
                  >
                    <AlignJustify size={14} />
                  </button>
                </div>

                {/* Botões de roteiro só aparecem em textos com formato roteiro */}
                {isRoteiro && (
                  <div className="typewriter-toolbar-group">
                    {(
                      [
                        { role: "personagem", label: "Personagem", hint: "Alt+1" },
                        { role: "fala", label: "Fala", hint: "Alt+2" },
                        { role: "rubrica", label: "Rubrica", hint: "Alt+3" },
                        { role: "normal", label: "Normal", hint: "Alt+0" },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.role}
                        type="button"
                        className={`tw-tool-btn tw-script-btn ${
                          activeScriptRole === item.role ? "is-active" : ""
                        }`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor?.chain().focus().setScriptRole(item.role).run()}
                        title={`Formatar linha como ${item.label} (${item.hint})`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="typewriter-toolbar-group">
                  <button
                    type="button"
                    className={`tw-tool-btn ${showToolsPanel ? "is-active" : ""}`}
                    onClick={() => setShowToolsPanel((v) => !v)}
                    aria-expanded={showToolsPanel}
                    title="Mostrar ou esconder ferramentas avançadas"
                  >
                    <SlidersHorizontal size={14} /> Ferramentas
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${fullscreen ? "is-active" : ""}`}
                    onClick={() => setFullscreen((v) => !v)}
                    title={fullscreen ? "Sair da tela cheia (Esc)" : "Tela cheia"}
                  >
                    {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>
              </div>

              {showToolsPanel && (
                <div className="tw-tools-drawer">
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const next = Math.max(0, activeFontSizeIdx - 1);
                      applyFontSize(FONT_SIZES[next], "selection");
                    }}
                    title="Diminuir fonte da seleção/cursor (Ctrl+Shift+<)"
                  >
                    A-
                  </button>
                  <select
                    className="select-input tw-size-select"
                    value={activeMarks.fontSizePx}
                    aria-label="Tamanho da fonte"
                    title="Tamanho da fonte na seleção ou no cursor"
                    onChange={(e) =>
                      applyFontSize(Number.parseInt(e.target.value, 10) || 18, "selection")
                    }
                  >
                    {FONT_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}px
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const next = Math.min(FONT_SIZES.length - 1, activeFontSizeIdx + 1);
                      applyFontSize(FONT_SIZES[next], "selection");
                    }}
                    title="Aumentar fonte da seleção/cursor (Ctrl+Shift+>)"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFontSize(activeMarks.fontSizePx, "all")}
                    title="Aplicar este tamanho de fonte no texto inteiro"
                  >
                    No texto todo
                  </button>

                  <div className="tw-color-wrap">
                    <button
                      type="button"
                      className={`tw-tool-btn ${showColorPicker ? "is-active" : ""}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowColorPicker((prev) => !prev)}
                      title="Cor da fonte (Alt+C)"
                    >
                      <Palette size={14} /> Cor
                    </button>
                    {showColorPicker && (
                      <div className="tw-color-popover">
                        {FONT_COLORS.map((c) => (
                          <button
                            key={c.label}
                            type="button"
                            className="tw-color-swatch"
                            style={{
                              backgroundColor: c.hex || "var(--text-primary)",
                            }}
                            title={c.label}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              if (!c.hex) {
                                editor?.chain().focus().unsetColor().run();
                              } else {
                                editor?.chain().focus().setColor(c.hex).run();
                              }
                              setShowColorPicker(false);
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="tw-toolbar-sep" />

                  <button
                    type="button"
                    className={`tw-tool-btn ${typewriterScroll ? "is-active" : ""}`}
                    onClick={() => setTypewriterScroll((v) => !v)}
                    title="Rolagem máquina de escrever (centraliza a linha atual ao digitar)"
                  >
                    <AlignCenter size={14} /> Máquina de escrever
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${focusMode ? "is-active" : ""}`}
                    onClick={() => setFocusMode((v) => !v)}
                    title="Modo foco (destaca só o parágrafo atual)"
                  >
                    {focusMode ? <Eye size={14} /> : <EyeOff size={14} />} Foco
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${keySounds ? "is-active" : ""}`}
                    onClick={() => setKeySounds((v) => !v)}
                    title="Som opcional de máquina de escrever"
                  >
                    {keySounds ? <Volume2 size={14} /> : <VolumeX size={14} />} Sons
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${showEmotionsTool ? "is-active" : ""}`}
                    onClick={() => setShowEmotionsTool((v) => !v)}
                    title="Ativar/ocultar marcação de emoções no texto"
                  >
                    Emoções
                  </button>
                  <button
                    type="button"
                    className={`tw-tool-btn ${showAiPanel ? "is-active" : ""}`}
                    onClick={() => setShowAiPanel((v) => !v)}
                    title="Pedir sugestão à IA (nunca insere texto sozinha)"
                  >
                    <Sparkles size={14} /> IA
                  </button>
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onClick={() => void openVersionsForActiveDoc()}
                    title="Histórico de versões e rascunhos"
                  >
                    <History size={14} /> Versões
                  </button>
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onClick={() => setShowGoogleDocsModal(true)}
                    title="Importar texto ou peça do Google Docs"
                  >
                    <FileUp size={14} /> Google Docs
                  </button>
                  <button
                    type="button"
                    className="tw-tool-btn"
                    onClick={() => setShowExportModal(true)}
                    title="Exportar para PDF, Word (.docx) ou Markdown"
                  >
                    <Download size={14} /> Exportar
                  </button>
                </div>
              )}

              {/* Faixa opcional de Emoções */}
              {showAiPanel && (
                <div className="tw-ai-panel">
                  <div className="tw-ai-panel-top">
                    <span className="emotions-label">
                      <Sparkles size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      Sugestão da IA (lê as entidades do mundo — nunca altera seu texto sem você clicar):
                    </span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        disabled={aiLoading}
                        onClick={async () => {
                          try {
                            setAiLoading(true);
                            setError(null);
                            const res = await runAiAssist(worldId, {
                              action: "writing_continue",
                              prompt: "Continue este trecho naturalmente no mesmo tom e estilo.",
                              contextExcerpt: activeDoc.plainText,
                            });
                            setAiSuggestionText(res.suggestionText);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Erro ao chamar IA.");
                          } finally {
                            setAiLoading(false);
                          }
                        }}
                      >
                        Continuar trecho
                      </button>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        disabled={aiLoading}
                        onClick={async () => {
                          try {
                            setAiLoading(true);
                            setError(null);
                            const res = await runAiAssist(worldId, {
                              action: "writing_dialogue",
                              prompt:
                                "Sugira falas ou ideias de cena coerentes com os personagens deste mundo.",
                              contextExcerpt: activeDoc.plainText,
                            });
                            setAiSuggestionText(res.suggestionText);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Erro ao chamar IA.");
                          } finally {
                            setAiLoading(false);
                          }
                        }}
                      >
                        Sugerir falas / cena
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!aiPromptInput.trim()) return;
                      try {
                        setAiLoading(true);
                        setError(null);
                        const res = await runAiAssist(worldId, {
                          action: "writing_dialogue",
                          prompt: aiPromptInput.trim(),
                          contextExcerpt: activeDoc.plainText,
                        });
                        setAiSuggestionText(res.suggestionText);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Erro ao chamar IA.");
                      } finally {
                        setAiLoading(false);
                      }
                    }}
                    style={{ display: "flex", gap: 6 }}
                  >
                    <input
                      className="text-input"
                      value={aiPromptInput}
                      onChange={(e) => setAiPromptInput(e.target.value)}
                      placeholder="Ou peça algo específico (ex.: sugira falas de tensão para o vilão)..."
                    />
                    <button type="submit" className="primary-button gm-mini-btn" disabled={aiLoading}>
                      {aiLoading ? "Gerando..." : "Pedir"}
                    </button>
                  </form>

                  {aiSuggestionText && (
                    <div className="tw-ai-suggestion-box">
                      <pre className="ai-suggestion-pre">{aiSuggestionText}</pre>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => setAiSuggestionText("")}
                        >
                          Descartar
                        </button>
                        <button
                          type="button"
                          className="primary-button gm-mini-btn"
                          onClick={() => {
                            editor?.chain().focus().insertContent(`\n${aiSuggestionText}`).run();
                            setAiSuggestionText("");
                            flashNotice("Sugestão inserida no texto.");
                          }}
                        >
                          <Check size={13} /> Inserir no cursor
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {showEmotionsTool && (
                <div className="emotions-bar">
                  <div className="emotions-bar-left">
                    <span className="emotions-label">Emoções:</span>
                    {emotions.map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        className={`emotion-tag-btn ${
                          activeMarks.emotionId === em.id ? "is-active" : ""
                        }`}
                        style={{ "--em-color": em.color } as React.CSSProperties}
                        onClick={() =>
                          editor
                            ?.chain()
                            .focus()
                            .setEmotion({
                              emotionId: em.id,
                              emotionName: em.name,
                              color: em.color,
                            })
                            .run()
                        }
                        title={`Marcar seleção com "${em.name}"`}
                      >
                        <span className="emotion-dot" style={{ backgroundColor: em.color }} />
                        {em.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      onClick={() => editor?.chain().focus().unsetEmotion().run()}
                      title="Remover marcação de emoção da seleção"
                    >
                      Remover
                    </button>
                  </div>

                  <button
                    type="button"
                    className="ghost-button gm-mini-btn"
                    onClick={() => setShowEmotionsManager(true)}
                  >
                    <Plus size={13} /> Nova / Editar emoções
                  </button>
                </div>
              )}

              {/* Cabeçalho do texto */}
              <div className="typewriter-doc-header">
                <input
                  className="typewriter-title-input"
                  value={titleDraft}
                  onChange={(e) => {
                    setTitleDraft(e.target.value);
                    scheduleDocPatch(activeDoc.id, { title: e.target.value });
                  }}
                  placeholder="Título..."
                />
                <div className="typewriter-header-meta">
                  <div className="tw-doc-inline-selects">
                    <select
                      className="select-input tw-mini-select"
                      aria-label="Formato do texto"
                      value={activeDoc.format}
                      onChange={(e) =>
                        void handleDocMetadataUpdate(activeDoc.id, {
                          format: e.target.value as WritingDocFormat,
                        })
                      }
                    >
                      <option value="prosa">{WRITING_DOC_FORMAT_LABELS.prosa}</option>
                      <option value="roteiro">{WRITING_DOC_FORMAT_LABELS.roteiro}</option>
                    </select>
                    <select
                      className="select-input tw-mini-select"
                      aria-label="Classificação do texto"
                      value={activeDoc.kind}
                      onChange={(e) =>
                        void handleDocMetadataUpdate(activeDoc.id, {
                          kind: e.target.value as WritingDocKind,
                        })
                      }
                    >
                      <option value="sem_classificacao">Sem classificação</option>
                      <option value="capitulo">Capítulo</option>
                      <option value="cena">Cena</option>
                      <option value="anotacao">Anotação</option>
                      {activeDoc.kind === "ato" && <option value="ato">Ato</option>}
                      {activeDoc.kind === "cronica" && (
                        <option value="cronica">Crônica / Lore</option>
                      )}
                      {activeDoc.kind === "nota" && <option value="nota">Texto livre</option>}
                    </select>
                    <select
                      className="select-input tw-mini-select"
                      aria-label="Visibilidade do texto"
                      title="Visibilidade deste texto"
                      value={activeDoc.visibility}
                      onChange={(e) =>
                        void handleDocMetadataUpdate(activeDoc.id, {
                          visibility: e.target.value as VisibilityLevel,
                        })
                      }
                    >
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {VISIBILITY_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span>{activeDoc.wordCount} palavras</span>
                  {!fullscreen && (
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setConfirmDeleteDoc(activeDoc)}
                      title="Excluir texto"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Menu flutuante ao selecionar texto (com formatação + emoções!) */}
              {editor && (
                <BubbleMenu editor={editor} tippyOptions={{ duration: 120 }}>
                  <div className="tw-bubble-menu">
                    <button
                      type="button"
                      className={editor.isActive("bold") ? "is-active" : ""}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.chain().focus().toggleBold().run()}
                    >
                      N
                    </button>
                    <button
                      type="button"
                      className={editor.isActive("italic") ? "is-active" : ""}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.chain().focus().toggleItalic().run()}
                    >
                      I
                    </button>
                    <button
                      type="button"
                      className={editor.isActive("underline") ? "is-active" : ""}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.chain().focus().toggleUnderline().run()}
                    >
                      S
                    </button>
                    <span className="tw-bubble-sep" />
                    <button
                      type="button"
                      title="Diminuir fonte destas palavras"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const idx = FONT_SIZES.indexOf(activeMarks.fontSizePx);
                        const next = idx > 0 ? FONT_SIZES[idx - 1] : Math.max(12, activeMarks.fontSizePx - 2);
                        applyFontSize(next, "selection");
                      }}
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      title="Aumentar fonte destas palavras"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const idx = FONT_SIZES.indexOf(activeMarks.fontSizePx);
                        const next =
                          idx >= 0 && idx < FONT_SIZES.length - 1
                            ? FONT_SIZES[idx + 1]
                            : Math.min(32, activeMarks.fontSizePx + 2);
                        applyFontSize(next, "selection");
                      }}
                    >
                      A+
                    </button>
                    {showEmotionsTool && (
                      <>
                        <span className="tw-bubble-sep" />
                        {emotions.slice(0, 7).map((em) => (
                          <button
                            key={em.id}
                            type="button"
                            title={`Marcar como ${em.name}`}
                            className="tw-bubble-em-dot"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() =>
                              editor
                                .chain()
                                .focus()
                                .setEmotion({
                                  emotionId: em.id,
                                  emotionName: em.name,
                                  color: em.color,
                                })
                                .run()
                            }
                          >
                            <span
                              className="emotion-dot"
                              style={{ backgroundColor: em.color }}
                            />
                          </button>
                        ))}
                        <button
                          type="button"
                          title="Remover emoção"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => editor.chain().focus().unsetEmotion().run()}
                        >
                          <X size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </BubbleMenu>
              )}

              {/* Papel da Máquina de Escrever */}
              <div
                ref={editorContainerRef}
                className={`typewriter-paper-scroll ${focusMode ? "is-focus-mode" : ""} ${
                  typewriterScroll ? "is-typewriter-scroll" : ""
                }`}
                style={
                  {
                    "--tw-font-size": `${FONT_SIZES[activeFontSizeIdx]}px`,
                  } as React.CSSProperties
                }
              >
                <div
                  className="typewriter-paper-page"
                  onMouseDown={(e) => {
                    if (
                      editor &&
                      !editor.isDestroyed &&
                      !(e.target as HTMLElement | null)?.closest(".ProseMirror")
                    ) {
                      e.preventDefault();
                      editor.commands.focus();
                    }
                  }}
                >
                  <EditorContent editor={editor} />
                </div>
              </div>

              {/* Menções [[Nome]] detectadas */}
              {detectedMentions.length > 0 && (
                <div className="gm-note-mentions" style={{ marginTop: 10 }}>
                  <span>Menções [[Nome]]:</span>
                  {detectedMentions.map((m) =>
                    m.entity ? (
                      <button
                        key={m.name}
                        type="button"
                        className="gm-mention-chip"
                        onClick={() => setOpenEntityId(m.entity!.id)}
                      >
                        {m.entity.name} ({ENTITY_TYPE_LABELS[m.entity.type]})
                      </button>
                    ) : (
                      <button
                        key={m.name}
                        type="button"
                        className="gm-mention-chip is-missing"
                        onClick={() => void handleCreateEntityFromMention(m.name)}
                      >
                        + Criar "{m.name}"
                      </button>
                    )
                  )}
                </div>
              )}

              {/* Legenda, Resumo emocional e Filtro por emoção */}
              {showEmotionsTool && activeDocEmotionSummary.length > 0 && (
                <div className="emotion-analytics-box">
                  <div className="emotion-summary-row">
                    <strong>Resumo emocional deste trecho (clique para filtrar falas):</strong>
                    {activeDocEmotionSummary.map((item) => (
                      <button
                        key={item.emotionId}
                        type="button"
                        className={`emotion-pill-badge is-clickable ${
                          emotionFilterId === item.emotionId ? "is-selected" : ""
                        }`}
                        style={{ borderColor: item.color }}
                        onClick={() =>
                          setEmotionFilterId((curr) =>
                            curr === item.emotionId ? null : item.emotionId
                          )
                        }
                      >
                        <span
                          className="emotion-dot"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.emotionName} · {item.percentage}% ({item.excerptCount})
                      </button>
                    ))}
                  </div>

                  {emotionFilterId && filteredEmotionExcerpts.length > 0 && (
                    <div className="emotion-excerpts-list">
                      {filteredEmotionExcerpts.map((seg, i) => (
                        <div
                          key={`${seg.blockIndex}-${i}`}
                          className="emotion-excerpt-item"
                          style={{ borderLeftColor: seg.color }}
                        >
                          <small>{seg.emotionName}</small>
                          <p>"{seg.text}"</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Painel didático de atalhos no canto da tela */}
      {shortcutsPref === "hidden" ? (
        <button
          type="button"
          className="tw-shortcuts-restore-pill"
          onClick={() => updateShortcutsPref("open")}
          title="Mostrar painel de atalhos de formatação"
        >
          <Keyboard size={14} /> Atalhos
        </button>
      ) : (
        <aside className="tw-shortcuts-panel" aria-label="Painel de atalhos">
          <div className="tw-shortcuts-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Keyboard size={13} /> <strong>Atalhos</strong>
            </span>
            <div style={{ display: "inline-flex", gap: 4 }}>
              <button
                type="button"
                className="icon-button"
                style={{ width: 22, height: 22 }}
                onClick={() =>
                  updateShortcutsPref(shortcutsPref === "collapsed" ? "open" : "collapsed")
                }
                title={shortcutsPref === "collapsed" ? "Expandir" : "Recolher"}
              >
                {shortcutsPref === "collapsed" ? (
                  <ChevronUp size={12} />
                ) : (
                  <ChevronDown size={12} />
                )}
              </button>
              <button
                type="button"
                className="icon-button"
                style={{ width: 22, height: 22 }}
                onClick={() => updateShortcutsPref("hidden")}
                title="Esconder painel"
              >
                <X size={12} />
              </button>
            </div>
          </div>

          {shortcutsPref === "open" && (
            <div className="tw-shortcuts-body">
              <div className={`tw-shortcut-row ${activeMarks.bold ? "is-on" : ""}`}>
                <Bold size={12} />
                <span>Negrito</span>
                <kbd>Ctrl+B</kbd>
              </div>
              <div className={`tw-shortcut-row ${activeMarks.italic ? "is-on" : ""}`}>
                <Italic size={12} />
                <span>Itálico</span>
                <kbd>Ctrl+I</kbd>
              </div>
              <div className={`tw-shortcut-row ${activeMarks.underline ? "is-on" : ""}`}>
                <UnderlineIcon size={12} />
                <span>Sublinhado</span>
                <kbd>Ctrl+U</kbd>
              </div>
              <div className="tw-shortcut-row">
                <span style={{ fontWeight: 700, fontSize: "0.72rem" }}>A±</span>
                <span>Tamanho</span>
                <kbd>Ctrl+Shift+&gt;/&lt;</kbd>
              </div>
              <div className={`tw-shortcut-row ${showColorPicker ? "is-on" : ""}`}>
                <Palette size={12} />
                <span>Cor</span>
                <kbd>Alt+C</kbd>
              </div>
              <div className="tw-shortcuts-divider" />
              <div className={`tw-shortcut-row ${activeMarks.textAlign === "left" ? "is-on" : ""}`}>
                <AlignLeft size={12} />
                <span>Esquerda</span>
                <kbd>Ctrl+Shift+L</kbd>
              </div>
              <div
                className={`tw-shortcut-row ${activeMarks.textAlign === "center" ? "is-on" : ""}`}
              >
                <AlignCenter size={12} />
                <span>Centralizar</span>
                <kbd>Ctrl+Shift+E</kbd>
              </div>
              <div className={`tw-shortcut-row ${activeMarks.textAlign === "right" ? "is-on" : ""}`}>
                <AlignRight size={12} />
                <span>Direita</span>
                <kbd>Ctrl+Shift+R</kbd>
              </div>
              <div
                className={`tw-shortcut-row ${activeMarks.textAlign === "justify" ? "is-on" : ""}`}
              >
                <AlignJustify size={12} />
                <span>Justificar</span>
                <kbd>Ctrl+Shift+J</kbd>
              </div>

              {isRoteiro && (
                <>
                  <div className="tw-shortcuts-divider" />
                  <div
                    className={`tw-shortcut-row ${
                      activeScriptRole === "personagem" ? "is-on" : ""
                    }`}
                  >
                    <span>Personagem</span>
                    <kbd>Alt+1</kbd>
                  </div>
                  <div className={`tw-shortcut-row ${activeScriptRole === "fala" ? "is-on" : ""}`}>
                    <span>Fala</span>
                    <kbd>Alt+2</kbd>
                  </div>
                  <div
                    className={`tw-shortcut-row ${activeScriptRole === "rubrica" ? "is-on" : ""}`}
                  >
                    <span>Rubrica</span>
                    <kbd>Alt+3</kbd>
                  </div>
                </>
              )}

              {showEmotionsTool && emotions.length > 0 && (
                <>
                  <div className="tw-shortcuts-divider" />
                  {emotions.slice(0, 7).map((em, i) => (
                    <div
                      key={em.id}
                      className={`tw-shortcut-row ${
                        activeMarks.emotionId === em.id ? "is-on" : ""
                      }`}
                    >
                      <span className="emotion-dot" style={{ backgroundColor: em.color }} />
                      <span>{em.name}</span>
                      <kbd>Alt+Shift+{i + 1}</kbd>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </aside>
      )}

      {/* Modal Histórico de Versões */}
      {showVersionsModal && activeDoc && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowVersionsModal(false)}
        >
          <div
            className="modal-panel is-fixed-shell modal-wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div>
                <h2 style={{ margin: 0, fontSize: "1.18rem" }}>
                  Histórico de versões — {activeDoc.title}
                </h2>
                <p className="field-help" style={{ marginTop: 4 }}>
                  Salve rascunhos antes de grandes mudanças e volte para qualquer versão anterior.
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowVersionsModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-scroll">
              <form
                onSubmit={handleSaveVersionSnapshot}
                style={{ display: "flex", gap: 8, marginBottom: 14 }}
              >
                <input
                  className="text-input"
                  value={versionLabelDraft}
                  onChange={(e) => setVersionLabelDraft(e.target.value)}
                  placeholder="Nome do rascunho (ex.: Antes de cortar o final)..."
                />
                <button type="submit" className="primary-button">
                  <Plus size={14} /> Salvar rascunho agora
                </button>
              </form>

              {versions.length === 0 ? (
                <p className="field-help">Nenhum rascunho salvo ainda para este texto.</p>
              ) : (
                <div className="backup-snapshots-list">
                  {versions.map((ver) => (
                    <div key={ver.id} className="backup-snapshot-row">
                      <div>
                        <strong>{ver.label || ver.title}</strong>
                        <div className="field-help">
                          {new Intl.DateTimeFormat("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(ver.createdAt))}{" "}
                          · {ver.wordCount} palavras
                        </div>
                        {ver.plainText && (
                          <small className="field-help">
                            "{ver.plainText.slice(0, 120)}
                            {ver.plainText.length > 120 ? "..." : ""}"
                          </small>
                        )}
                      </div>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        onClick={() => void handleRestoreVersion(ver)}
                      >
                        <RotateCcw size={13} /> Voltar a esta versão
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="modal-actions modal-actions-sticky">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setShowVersionsModal(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Gerenciar Emoções */}
      {showEmotionsManager && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowEmotionsManager(false)}
        >
          <div
            className="modal-panel is-fixed-shell modal-wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div>
                <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Emoções do projeto</h2>
                <p className="field-help" style={{ marginTop: 4 }}>
                  Crie novas emoções ou renomeie/recolora as existentes. Apagar uma emoção remove
                  apenas a marcação colorida, nunca o texto.
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowEmotionsManager(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-scroll">
              <form onSubmit={handleCreateEmotion} className="emotion-create-row">
                <input
                  className="text-input"
                  value={newEmotionName}
                  onChange={(e) => setNewEmotionName(e.target.value)}
                  placeholder="Nova emoção (ex.: Melancolia, Tensão)..."
                />
                <input
                  type="color"
                  value={newEmotionColor}
                  onChange={(e) => setNewEmotionColor(e.target.value)}
                  title="Escolher cor"
                  className="emotion-color-input"
                />
                <button type="submit" className="primary-button">
                  <Plus size={14} /> Nova emoção
                </button>
              </form>

              <div className="emotions-manage-list">
                {emotions.map((em) => {
                  const isEditing = editingEmotion?.id === em.id;
                  return (
                    <div key={em.id} className="emotions-manage-row">
                      {isEditing ? (
                        <form
                          onSubmit={handleSaveEditedEmotion}
                          style={{ display: "flex", gap: 8, flex: 1, alignItems: "center" }}
                        >
                          <input
                            className="text-input"
                            value={editingEmotion.name}
                            onChange={(e) =>
                              setEditingEmotion({ ...editingEmotion, name: e.target.value })
                            }
                          />
                          <input
                            type="color"
                            className="emotion-color-input"
                            value={editingEmotion.color}
                            onChange={(e) =>
                              setEditingEmotion({ ...editingEmotion, color: e.target.value })
                            }
                          />
                          <button type="submit" className="primary-button gm-mini-btn">
                            <Check size={13} /> Salvar
                          </button>
                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => setEditingEmotion(null)}
                          >
                            Cancelar
                          </button>
                        </form>
                      ) : (
                        <>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              className="emotion-dot"
                              style={{ backgroundColor: em.color, width: 14, height: 14 }}
                            />
                            <strong>{em.name}</strong>
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="ghost-button gm-mini-btn"
                              onClick={() => setEditingEmotion({ ...em })}
                            >
                              <Edit3 size={13} /> Editar
                            </button>
                            <button
                              type="button"
                              className="ghost-button gm-mini-btn"
                              onClick={() => setConfirmDeleteEmotion(em)}
                            >
                              <Trash2 size={13} /> Apagar
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="modal-actions modal-actions-sticky">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setShowEmotionsManager(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar apagar emoção (remove só marcação, nunca texto) */}
      {confirmDeleteEmotion && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteEmotion(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
              Apagar emoção "{confirmDeleteEmotion.name}"?
            </h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              O texto escrito será mantido intacto — apenas o destaque colorido desta emoção será
              removido.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDeleteEmotion(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const target = confirmDeleteEmotion;
                  setConfirmDeleteEmotion(null);
                  await deleteEmotion(worldId, target.id);
                  await loadAll();
                  flashNotice(`Emoção "${target.name}" removida (textos preservados).`);
                }}
              >
                Apagar marcação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer lateral de entidade */}
      {openEntity && (
        <div className="gm-side-drawer-overlay" onClick={() => setOpenEntityId(null)}>
          <div className="gm-side-drawer-shell" onClick={(e) => e.stopPropagation()}>
            <EntityDetailDrawer
              worldId={worldId}
              entity={openEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setOpenEntityId(null)}
              onSelectEntity={(id) => setOpenEntityId(id)}
              onDataChanged={loadAll}
              onRequestDelete={(entity) => setConfirmDeleteEntity(entity)}
            />
          </div>
        </div>
      )}

      {confirmDeleteEntity && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteEntity(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
              Excluir "{confirmDeleteEntity.name}"?
            </h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              Você poderá desfazer esta exclusão logo em seguida.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDeleteEntity(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const target = confirmDeleteEntity;
                  setConfirmDeleteEntity(null);
                  const res = await deleteEntity(worldId, target.id);
                  setOpenEntityId(null);
                  await loadAll();
                  if (res.snapshot) {
                    const snap: DeletedEntitySnapshot = res.snapshot;
                    showUndo(`"${target.name}" excluída.`, async () => {
                      await restoreEntity(worldId, snap);
                      await loadAll();
                    });
                  }
                }}
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {showQuickFormatModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowQuickFormatModal(false)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-sticky">
              <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Livro ou roteiro?</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowQuickFormatModal(false)}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <p className="field-help" style={{ marginTop: 6 }}>
              Escolha como quer começar — você pode trocar depois a qualquer momento.
            </p>
            <div className="new-doc-format-grid">
              <button
                type="button"
                className="new-doc-format-card"
                onClick={() => void handleQuickCreateWithFormat("prosa")}
              >
                <BookOpen size={20} className="accent-icon" />
                <strong>Livro</strong>
                <small>Texto corrido em prosa, sem botões de roteiro.</small>
              </button>
              <button
                type="button"
                className="new-doc-format-card"
                onClick={() => void handleQuickCreateWithFormat("roteiro")}
              >
                <FileText size={20} className="accent-icon" />
                <strong>Roteiro</strong>
                <small>Peça de teatro com Personagem, Fala e Rubrica.</small>
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateDocModal && renderCreateDocModal(parents)}
      {showExportModal && renderExportModal()}
      {showGoogleDocsModal && (
        <GoogleDocsImportModal
          worldId={worldId}
          worldKind={worldKind}
          onImported={async (res) => {
            await loadAll();
            if (res.createdDocumentIds.length > 0) {
              setSelectedDocId(res.createdDocumentIds[0]);
            }
            showUndo(res.summaryText, async () => {
              await undoGoogleDocsImport(worldId, res.batchId);
              await loadAll();
            });
          }}
          onClose={() => setShowGoogleDocsModal(false)}
        />
      )}
      {renderConfirmDeleteDocModal()}
      {renderUndoToast()}
    </section>
  );
}
