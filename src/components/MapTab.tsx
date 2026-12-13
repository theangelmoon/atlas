import { useEffect, useRef, useState, type ChangeEvent, type DragEvent as ReactDragEvent } from "react";
import type Konva from "konva";
import { Circle, Group, Image as KonvaImage, Label, Layer, Rect, Stage, Tag, Text } from "react-konva";
import {
  Check,
  Compass,
  ImagePlus,
  Lock,
  MapPin,
  Maximize2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AiImageModal } from "./AiImageModal";
import {
  createMap,
  createMarker,
  deleteMap,
  deleteMarker,
  listEntities,
  listMaps,
  updateEntity,
  updateMap,
  updateMarker,
} from "../api/worlds";
import {
  ENTITY_TYPE_LABELS,
  PIN_TYPE_LABELS,
  type CreateMarkerInput,
  type EntityType,
  type MapMarker,
  type PinType,
  type WorldEntity,
  type WorldMap,
} from "../types";
import { ColorWheelPicker } from "./ColorWheelPicker";
import { CreateMarkerModal } from "./CreateMarkerModal";

interface MapTabProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
}

const PIN_SHORT_GLYPH: Record<PinType, string> = {
  cidade: "◆",
  casa: "♛",
  regiao: "◈",
  masmorra: "☠",
  taverna: "⌂",
  porto: "⚓",
  ponto: "★",
};

async function prepareMapImage(file: File): Promise<{
  imageDataUrl: string;
  width: number;
  height: number;
}> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo de imagem."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("O arquivo escolhido não é uma imagem válida."));
    el.src = rawDataUrl;
  });

  const maxSide = 2400;
  const longest = Math.max(img.width, img.height);
  if (longest <= maxSide && file.size <= 4 * 1024 * 1024) {
    return {
      imageDataUrl: rawDataUrl,
      width: img.width,
      height: img.height,
    };
  }

  const scale = longest > maxSide ? maxSide / longest : 1;
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { imageDataUrl: rawDataUrl, width: img.width, height: img.height };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
  return {
    imageDataUrl: canvas.toDataURL(mime, 0.88),
    width,
    height,
  };
}

function useLoadedImage(url: string | undefined): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setImage(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setImage(null);
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [url]);

  return image;
}

export function MapTab({ worldId, onEntitiesCountChange }: MapTabProps) {
  const [maps, setMaps] = useState<WorldMap[]>([]);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [activeMapId, setActiveMapId] = useState<string | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [isAddingMode, setIsAddingMode] = useState(false);
  const [allPinsLocked, setAllPinsLocked] = useState(false);
  const [pendingCoords, setPendingCoords] = useState<{ x: number; y: number } | null>(null);

  const [mapNameDraft, setMapNameDraft] = useState("");
  const mapNameDebounceRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [confirmDeleteMap, setConfirmDeleteMap] = useState(false);
  const [confirmDeleteMarker, setConfirmDeleteMarker] = useState<MapMarker | null>(null);
  const [undoMarker, setUndoMarker] = useState<{
    mapId: string;
    x: number;
    y: number;
    pinType: PinType;
    color: string;
    pinScale: number;
    locked: boolean;
    entityId: string | null;
    labelName: string;
  } | null>(null);

  // Side-sheet editing state
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<EntityType>("local");
  const [editSummary, setEditSummary] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [pinScaleDraft, setPinScaleDraft] = useState(1);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const entityDebounceRef = useRef<number | null>(null);
  const scaleDebounceRef = useRef<number | null>(null);

  // Konva viewport state
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const [viewport, setViewport] = useState({ width: 800, height: 520 });
  const [stageScale, setStageScale] = useState(1);
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });

  const activeMap = maps.find((m) => m.id === activeMapId) ?? maps[0] ?? null;
  const loadedImage = useLoadedImage(activeMap?.imageUrl);
  const selectedMarker = activeMap?.markers.find((m) => m.id === selectedMarkerId) ?? null;

  async function reloadData(preferMapId?: string) {
    const [mapsData, entitiesData] = await Promise.all([listMaps(worldId), listEntities(worldId)]);
    setMaps(mapsData.maps);
    setEntities(entitiesData.entities);
    onEntitiesCountChange?.(entitiesData.entities.length);

    if (preferMapId && mapsData.maps.some((m) => m.id === preferMapId)) {
      setActiveMapId(preferMapId);
    } else if (mapsData.maps.length > 0 && (!activeMapId || !mapsData.maps.some((m) => m.id === activeMapId))) {
      setActiveMapId(mapsData.maps[0].id);
    } else if (mapsData.maps.length === 0) {
      setActiveMapId(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedMarkerId(null);
    setPendingCoords(null);
    setIsAddingMode(false);

    void reloadData()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erro ao carregar mapas.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [worldId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeMap?.id]);

  function fitMapToScreen(map: WorldMap, box = viewport) {
    const padding = 36;
    const availW = Math.max(120, box.width - padding * 2);
    const availH = Math.max(120, box.height - padding * 2);
    const scale = Math.min(availW / map.width, availH / map.height, 1.4);
    const x = (box.width - map.width * scale) / 2;
    const y = (box.height - map.height * scale) / 2;
    setStageScale(scale);
    setStagePos({ x, y });
  }

  useEffect(() => {
    if (activeMap) {
      setMapNameDraft(activeMap.name);
      fitMapToScreen(activeMap, viewport);
    } else {
      setMapNameDraft("");
    }
  }, [activeMap?.id]);

  // Sync side-sheet inputs when selecting a marker
  useEffect(() => {
    if (selectedMarker) {
      setPinScaleDraft(selectedMarker.pinScale);
    }
    if (selectedMarker?.entity) {
      setEditName(selectedMarker.entity.name);
      setEditType(selectedMarker.entity.type);
      setEditSummary(selectedMarker.entity.summary);
      setEditNotes(selectedMarker.entity.data.notas ?? "");
    } else {
      setEditName("");
      setEditType("local");
      setEditSummary("");
      setEditNotes("");
    }
  }, [selectedMarker?.id, selectedMarker?.entity?.id]);

  useEffect(() => {
    return () => {
      if (entityDebounceRef.current !== null) window.clearTimeout(entityDebounceRef.current);
      if (scaleDebounceRef.current !== null) window.clearTimeout(scaleDebounceRef.current);
      if (mapNameDebounceRef.current !== null) window.clearTimeout(mapNameDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isAddingMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsAddingMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAddingMode]);

  async function saveMapName(mapId: string, nextName: string) {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    try {
      await updateMap(worldId, mapId, { name: trimmed });
      setMaps((prev) => prev.map((m) => (m.id === mapId ? { ...m, name: trimmed } : m)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao renomear mapa.");
    }
  }

  function handleMapNameChange(next: string) {
    setMapNameDraft(next);
    if (!activeMap) return;
    if (mapNameDebounceRef.current !== null) {
      window.clearTimeout(mapNameDebounceRef.current);
    }
    const targetId = activeMap.id;
    mapNameDebounceRef.current = window.setTimeout(() => {
      void saveMapName(targetId, next);
    }, 450);
  }

  async function handleImportImageFile(file: File, replaceExistingMap = false) {
    setError(null);
    setUploading(true);
    try {
      const prepared = await prepareMapImage(file);
      if (replaceExistingMap && activeMap) {
        const updated = await updateMap(worldId, activeMap.id, {
          imageDataUrl: prepared.imageDataUrl,
          width: prepared.width,
          height: prepared.height,
        });
        await reloadData(updated.id);
        fitMapToScreen(updated);
      } else {
        const baseName = file.name.replace(/\.[^.]+$/, "").trim() || "Mapa do mundo";
        const created = await createMap(worldId, {
          name: baseName,
          imageDataUrl: prepared.imageDataUrl,
          width: prepared.width,
          height: prepared.height,
        });
        await reloadData(created.id);
        fitMapToScreen(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao importar imagem do mapa.");
    } finally {
      setUploading(false);
    }
  }

  const [aiMapMode, setAiMapMode] = useState<"create" | "replace" | null>(null);

  async function handleAcceptAiMapImage(imageDataUrl: string) {
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth || 1600, height: img.naturalHeight || 900 });
      img.onerror = () => resolve({ width: 1600, height: 900 });
      img.src = imageDataUrl;
    });

    if (aiMapMode === "replace" && activeMap) {
      const updated = await updateMap(worldId, activeMap.id, {
        imageDataUrl,
        width: dims.width,
        height: dims.height,
      });
      await reloadData(updated.id);
      fitMapToScreen(updated);
    } else {
      const created = await createMap(worldId, {
        name: maps.length === 0 ? "Mapa principal" : `Mapa ${maps.length + 1}`,
        imageDataUrl,
        width: dims.width,
        height: dims.height,
      });
      await reloadData(created.id);
      fitMapToScreen(created);
    }
  }

  const aiMapModal = aiMapMode ? (
    <AiImageModal
      worldId={worldId}
      targetKind="map"
      defaultPrompt={
        activeMap && aiMapMode === "replace"
          ? `Mapa cartográfico para ${activeMap.name}, com relevo claro, caminhos e regiões distintas`
          : "Mapa cartográfico completo com regiões, montanhas, florestas, litoral e rotas de viagem"
      }
      onAcceptImage={handleAcceptAiMapImage}
      onClose={() => setAiMapMode(null)}
    />
  ) : null;

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>, replaceExisting = false) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleImportImageFile(file, replaceExisting);
    }
  }

  function handleDrop(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      void handleImportImageFile(file, false);
    }
  }

  function handleWheel(event: Konva.KonvaEventObject<WheelEvent>) {
    event.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const oldScale = stageScale;
    const direction = event.evt.deltaY > 0 ? -1 : 1;
    const factor = 1.12;
    const nextScale = Math.max(0.15, Math.min(6, direction > 0 ? oldScale * factor : oldScale / factor));

    const mousePointTo = {
      x: (pointer.x - stagePos.x) / oldScale,
      y: (pointer.y - stagePos.y) / oldScale,
    };

    setStageScale(nextScale);
    setStagePos({
      x: pointer.x - mousePointTo.x * nextScale,
      y: pointer.y - mousePointTo.y * nextScale,
    });
  }

  function zoomBy(multiplier: number) {
    const center = { x: viewport.width / 2, y: viewport.height / 2 };
    const oldScale = stageScale;
    const nextScale = Math.max(0.15, Math.min(6, oldScale * multiplier));
    const pointTo = {
      x: (center.x - stagePos.x) / oldScale,
      y: (center.y - stagePos.y) / oldScale,
    };
    setStageScale(nextScale);
    setStagePos({
      x: center.x - pointTo.x * nextScale,
      y: center.y - pointTo.y * nextScale,
    });
  }

  function openMarkerModalAtPointer(stage: Konva.Stage) {
    if (!activeMap) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const imgX = (pointer.x - stagePos.x) / stageScale;
    const imgY = (pointer.y - stagePos.y) / stageScale;
    const x = Math.max(0, Math.min(1, imgX / activeMap.width));
    const y = Math.max(0, Math.min(1, imgY / activeMap.height));

    setPendingCoords({ x, y });
    setIsAddingMode(false);
  }

  function handleStageClick(event: Konva.KonvaEventObject<MouseEvent>) {
    if (!activeMap) return;
    const clickedStageOrImage =
      event.target === event.target.getStage() || event.target.name() === "map-base-image";

    if (isAddingMode && clickedStageOrImage) {
      const stage = event.target.getStage();
      if (stage) {
        openMarkerModalAtPointer(stage);
      }
      return;
    }

    if (clickedStageOrImage) {
      setSelectedMarkerId(null);
    }
  }

  function handleStageDoubleClick(event: Konva.KonvaEventObject<MouseEvent>) {
    if (!activeMap) return;
    const clickedStageOrImage =
      event.target === event.target.getStage() || event.target.name() === "map-base-image";
    if (!clickedStageOrImage) return;

    const stage = event.target.getStage();
    if (stage) {
      openMarkerModalAtPointer(stage);
    }
  }

  async function handleCreateMarkerConfirm(input: Omit<CreateMarkerInput, "x" | "y">) {
    if (!activeMap || !pendingCoords) return;
    const created = await createMarker(worldId, activeMap.id, {
      ...input,
      x: pendingCoords.x,
      y: pendingCoords.y,
    });
    setPendingCoords(null);
    await reloadData(activeMap.id);
    setSelectedMarkerId(created.id);
  }

  async function handleMarkerDragEnd(
    marker: MapMarker,
    event: Konva.KonvaEventObject<globalThis.DragEvent>
  ) {
    if (!activeMap) return;
    const node = event.target;
    const nextX = Math.max(0, Math.min(1, node.x() / activeMap.width));
    const nextY = Math.max(0, Math.min(1, node.y() / activeMap.height));

    node.x(nextX * activeMap.width);
    node.y(nextY * activeMap.height);

    setSaveState("saving");
    try {
      await updateMarker(worldId, marker.id, { x: nextX, y: nextY });
      await reloadData(activeMap.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao mover marcador.");
    } finally {
      setSaveState("saved");
    }
  }

  function scheduleEntitySave(
    entityId: string,
    next: { name: string; type: EntityType; summary: string; notas: string }
  ) {
    if (entityDebounceRef.current !== null) {
      window.clearTimeout(entityDebounceRef.current);
    }
    if (!next.name.trim()) return;

    setSaveState("saving");
    entityDebounceRef.current = window.setTimeout(async () => {
      try {
        await updateEntity(worldId, entityId, {
          name: next.name.trim(),
          type: next.type,
          summary: next.summary,
          data: { notas: next.notas },
        });
        await reloadData(activeMap?.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao salvar entidade.");
      } finally {
        setSaveState("saved");
      }
    }, 400);
  }

  async function handleMarkerPatch(
    markerId: string,
    patch: {
      pinType?: PinType;
      color?: string;
      pinScale?: number;
      locked?: boolean;
      entityId?: string | null;
    }
  ) {
    setSaveState("saving");
    try {
      await updateMarker(worldId, markerId, patch);
      await reloadData(activeMap?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar marcador.");
    } finally {
      setSaveState("saved");
    }
  }

  function handlePinScaleChange(markerId: string, nextScale: number) {
    setPinScaleDraft(nextScale);
    // Update locally right away for instant canvas feedback
    if (activeMap) {
      setMaps((prev) =>
        prev.map((m) =>
          m.id === activeMap.id
            ? {
                ...m,
                markers: m.markers.map((mk) =>
                  mk.id === markerId ? { ...mk, pinScale: nextScale } : mk
                ),
              }
            : m
        )
      );
    }
    if (scaleDebounceRef.current !== null) {
      window.clearTimeout(scaleDebounceRef.current);
    }
    setSaveState("saving");
    scaleDebounceRef.current = window.setTimeout(() => {
      void handleMarkerPatch(markerId, { pinScale: nextScale });
    }, 250);
  }

  async function handleConfirmDeleteMarker() {
    if (!confirmDeleteMarker || !activeMap) return;
    const target = confirmDeleteMarker;
    setConfirmDeleteMarker(null);
    try {
      await deleteMarker(worldId, target.id);
      if (selectedMarkerId === target.id) {
        setSelectedMarkerId(null);
      }
      setUndoMarker({
        mapId: activeMap.id,
        x: target.x,
        y: target.y,
        pinType: target.pinType,
        color: target.color,
        pinScale: target.pinScale,
        locked: target.locked,
        entityId: target.entityId,
        labelName: target.entity?.name ?? "Marcador",
      });
      await reloadData(activeMap.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar marcador.");
    }
  }

  async function handleUndoDeleteMarker() {
    if (!undoMarker) return;
    const snap = undoMarker;
    setUndoMarker(null);
    try {
      const recreated = await createMarker(worldId, snap.mapId, {
        x: snap.x,
        y: snap.y,
        pinType: snap.pinType,
        color: snap.color,
        pinScale: snap.pinScale,
        locked: snap.locked,
        entityId: snap.entityId ?? undefined,
      });
      await reloadData(snap.mapId);
      setSelectedMarkerId(recreated.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar o marcador.");
    }
  }

  async function handleDeleteMap() {
    if (!activeMap) return;
    setConfirmDeleteMap(false);
    try {
      await deleteMap(worldId, activeMap.id);
      setSelectedMarkerId(null);
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar mapa.");
    }
  }

  if (loading) {
    return (
      <div className="panel-card" style={{ textAlign: "center", padding: 48 }}>
        Carregando mapas...
      </div>
    );
  }

  if (!activeMap) {
    return (
      <div
        className={`empty-state map-dropzone ${isDragOver ? "is-drag-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        <div className="empty-state-icon">
          <Compass size={30} />
        </div>
        <h2>Traga o mapa do seu mundo</h2>
        <p>
          Importe um desenho à mão, foto de um rascunho em papel ou imagem gerada por IA (PNG, JPG ou
          WebP). Depois você poderá marcar cidades, casas e locais ligados às entidades do projeto.
        </p>
        {error ? <div className="error-banner">{error}</div> : null}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <label className="btn btn-primary" style={{ cursor: "pointer" }}>
            <ImagePlus size={18} />
            {uploading ? "Importando mapa..." : "Importar imagem do mapa"}
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              disabled={uploading}
              onChange={(event) => handleFileInputChange(event, false)}
            />
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setAiMapMode("create")}
          >
            <Sparkles size={16} />
            Gerar mapa com IA
          </button>
        </div>
        <p className="resolution-hint" style={{ marginTop: 14 }}>
          Recomendado para mapas: <strong>1600×900 px a 2400×1600 px</strong> (PNG, JPG ou WebP — imagens
          maiores são ajustadas automaticamente para manter o zoom leve).
        </p>
        {aiMapModal}
      </div>
    );
  }

  return (
    <div className="map-workspace">
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="map-toolbar">
        <div className="map-toolbar-left">
          {maps.length > 1 ? (
            <select
              className="field-input map-select"
              value={activeMap.id}
              aria-label="Escolher mapa"
              onChange={(event) => {
                setActiveMapId(event.target.value);
                setSelectedMarkerId(null);
              }}
            >
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}

          <input
            type="text"
            className="map-name-input"
            value={mapNameDraft}
            aria-label="Nome do mapa"
            title="Clique para renomear este mapa"
            placeholder="Nome do mapa"
            onChange={(event) => handleMapNameChange(event.target.value)}
            onBlur={() => void saveMapName(activeMap.id, mapNameDraft)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
          />

          <button
            type="button"
            className={`btn ${isAddingMode ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setIsAddingMode((prev) => !prev)}
          >
            <MapPin size={16} />
            {isAddingMode ? "Clique no mapa (Esc cancela)" : "Novo marcador"}
          </button>

          <button
            type="button"
            className={`btn btn-secondary ${allPinsLocked ? "is-lock-active" : ""}`}
            title={
              allPinsLocked
                ? "Todos os pinos estão travados no lugar. Clique para destravar."
                : "Travar todos os pinos para não mover sem querer"
            }
            onClick={() => setAllPinsLocked((prev) => !prev)}
          >
            {allPinsLocked ? <Lock size={15} /> : <Unlock size={15} />}
            {allPinsLocked ? "Pinos travados" : "Travar pinos"}
          </button>

          <span className="map-marker-count">
            {activeMap.markers.length}{" "}
            {activeMap.markers.length === 1 ? "marcador" : "marcadores"}
          </span>
        </div>

        <div className="map-toolbar-right">
          <div className="map-zoom-controls">
            <button
              type="button"
              className="btn btn-secondary map-icon-btn"
              title="Diminuir zoom"
              aria-label="Diminuir zoom"
              onClick={() => zoomBy(1 / 1.2)}
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary map-icon-btn"
              title="Ajustar à tela"
              aria-label="Ajustar à tela"
              onClick={() => fitMapToScreen(activeMap)}
            >
              <Maximize2 size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary map-icon-btn"
              title="Aumentar zoom"
              aria-label="Aumentar zoom"
              onClick={() => zoomBy(1.2)}
            >
              <ZoomIn size={16} />
            </button>
          </div>

          <label
            className="btn btn-secondary"
            style={{ cursor: "pointer", padding: "8px 12px" }}
            title="Recomendado: 1600×900 px a 2400×1600 px (PNG, JPG ou WebP)"
          >
            <ImagePlus size={15} />
            Trocar imagem
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              disabled={uploading}
              onChange={(event) => handleFileInputChange(event, true)}
            />
          </label>

          <label
            className="btn btn-secondary"
            style={{ cursor: "pointer", padding: "8px 12px" }}
            title="Recomendado: 1600×900 px a 2400×1600 px (PNG, JPG ou WebP)"
          >
            <Plus size={15} />
            Outro mapa
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              disabled={uploading}
              onChange={(event) => handleFileInputChange(event, false)}
            />
          </label>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "8px 12px" }}
            onClick={() => setAiMapMode("replace")}
            title="Gerar nova imagem para este mapa mantendo o estilo visual do mundo"
          >
            <Sparkles size={15} />
            Gerar com IA
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            title="Apagar este mapa"
            aria-label="Apagar este mapa"
            onClick={() => setConfirmDeleteMap(true)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="map-stage-row">
        <div
          ref={containerRef}
          className={`map-canvas-shell ${isAddingMode ? "is-adding" : ""}`}
        >
          <Stage
            ref={stageRef}
            width={viewport.width}
            height={viewport.height}
            scaleX={stageScale}
            scaleY={stageScale}
            x={stagePos.x}
            y={stagePos.y}
            draggable={!isAddingMode}
            onWheel={handleWheel}
            onClick={handleStageClick}
            onDblClick={handleStageDoubleClick}
            onDragEnd={(event) => {
              if (event.target === event.target.getStage()) {
                setStagePos({ x: event.target.x(), y: event.target.y() });
              }
            }}
          >
            <Layer>
              {loadedImage ? (
                <KonvaImage
                  name="map-base-image"
                  image={loadedImage}
                  width={activeMap.width}
                  height={activeMap.height}
                />
              ) : (
                <Rect
                  name="map-base-image"
                  width={activeMap.width}
                  height={activeMap.height}
                  fill="#19202a"
                />
              )}

              {activeMap.markers.map((marker) => {
                const isSelected = marker.id === selectedMarkerId;
                const isMarkerLocked = allPinsLocked || marker.locked;
                const labelText = marker.entity?.name ?? "Sem entidade";
                const invScale = 1 / stageScale;
                const pinScale = marker.pinScale || 1;

                return (
                  <Group
                    key={marker.id}
                    x={marker.x * activeMap.width}
                    y={marker.y * activeMap.height}
                    scaleX={invScale}
                    scaleY={invScale}
                    draggable={!isAddingMode && !isMarkerLocked}
                    onClick={(event) => {
                      event.cancelBubble = true;
                      if (!isAddingMode) {
                        setSelectedMarkerId(marker.id);
                      }
                    }}
                    onTap={(event) => {
                      event.cancelBubble = true;
                      if (!isAddingMode) {
                        setSelectedMarkerId(marker.id);
                      }
                    }}
                    onDragStart={(event) => {
                      event.cancelBubble = true;
                    }}
                    onDragEnd={(event) => {
                      event.cancelBubble = true;
                      void handleMarkerDragEnd(marker, event);
                    }}
                  >
                    <Group scaleX={pinScale} scaleY={pinScale}>
                      {isSelected ? (
                        <Circle
                          radius={21}
                          fill="rgba(34, 162, 224, 0.28)"
                          stroke="#22a2e0"
                          strokeWidth={2}
                        />
                      ) : null}

                      <Circle
                        radius={14}
                        fill={marker.color}
                        stroke="#e5e7ea"
                        strokeWidth={2.5}
                        shadowColor="rgba(0,0,0,0.55)"
                        shadowBlur={8}
                        shadowOffsetY={2}
                      />

                      <Text
                        text={PIN_SHORT_GLYPH[marker.pinType]}
                        fontSize={12}
                        fill="#09131a"
                        fontStyle="bold"
                        width={28}
                        height={28}
                        offsetX={14}
                        offsetY={14}
                        align="center"
                        verticalAlign="middle"
                        listening={false}
                      />

                      {marker.locked ? (
                        <Circle
                          x={11}
                          y={-11}
                          radius={5.5}
                          fill="#11161d"
                          stroke="#e5e7ea"
                          strokeWidth={1.5}
                          listening={false}
                        />
                      ) : null}
                    </Group>

                    <Label x={0} y={16 * pinScale + 2} listening={true}>
                      <Tag
                        fill="rgba(17, 22, 29, 0.9)"
                        stroke={isSelected ? "#22a2e0" : "rgba(229, 231, 234, 0.3)"}
                        strokeWidth={1}
                        cornerRadius={6}
                        pointerDirection="up"
                        pointerWidth={8}
                        pointerHeight={5}
                      />
                      <Text
                        text={labelText}
                        fontSize={12}
                        fontStyle="bold"
                        fill="#e5e7ea"
                        padding={5}
                      />
                    </Label>
                  </Group>
                );
              })}
            </Layer>
          </Stage>

          <div className="map-hint-pill">
            Arraste o mapa para mover · Roda do mouse para zoom · Duplo clique para marcar um lugar
          </div>
        </div>

        {selectedMarker ? (
          <aside className="map-drawer" aria-label="Ficha do marcador selecionado">
            <div className="map-drawer-header">
              <div>
                <span className="map-drawer-badge">
                  {selectedMarker.entity
                    ? ENTITY_TYPE_LABELS[selectedMarker.entity.type]
                    : "Sem entidade"}
                </span>
                <h3>{selectedMarker.entity?.name ?? "Marcador"}</h3>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
                  <Check size={13} />
                  {saveState === "saving" ? "Salvando..." : "Salvo"}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label="Fechar ficha"
                  onClick={() => setSelectedMarkerId(null)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="map-drawer-body">
              {selectedMarker.entity ? (
                <>
                  <div className="field-group">
                    <label className="field-label" htmlFor="drawer-entity-name">
                      Nome
                    </label>
                    <input
                      id="drawer-entity-name"
                      type="text"
                      className="field-input"
                      value={editName}
                      onChange={(event) => {
                        const nextName = event.target.value;
                        setEditName(nextName);
                        scheduleEntitySave(selectedMarker.entity!.id, {
                          name: nextName,
                          type: editType,
                          summary: editSummary,
                          notas: editNotes,
                        });
                      }}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="drawer-entity-type">
                      Tipo
                    </label>
                    <select
                      id="drawer-entity-type"
                      className="field-input"
                      value={editType}
                      onChange={(event) => {
                        const nextType = event.target.value as EntityType;
                        setEditType(nextType);
                        scheduleEntitySave(selectedMarker.entity!.id, {
                          name: editName,
                          type: nextType,
                          summary: editSummary,
                          notas: editNotes,
                        });
                      }}
                    >
                      {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((key) => (
                        <option key={key} value={key}>
                          {ENTITY_TYPE_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="drawer-entity-summary">
                      Resumo rápido
                    </label>
                    <textarea
                      id="drawer-entity-summary"
                      className="field-textarea"
                      rows={3}
                      placeholder="Clima, quem governa, o que torna esse lugar único..."
                      value={editSummary}
                      onChange={(event) => {
                        const nextSummary = event.target.value;
                        setEditSummary(nextSummary);
                        scheduleEntitySave(selectedMarker.entity!.id, {
                          name: editName,
                          type: editType,
                          summary: nextSummary,
                          notas: editNotes,
                        });
                      }}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="drawer-entity-notes">
                      Segredo ou anotação de improviso
                      <span className="field-hint">(opcional)</span>
                    </label>
                    <textarea
                      id="drawer-entity-notes"
                      className="field-textarea"
                      rows={3}
                      placeholder="Ganchos, rumores ou NPCs que aparecem aqui..."
                      value={editNotes}
                      onChange={(event) => {
                        const nextNotes = event.target.value;
                        setEditNotes(nextNotes);
                        scheduleEntitySave(selectedMarker.entity!.id, {
                          name: editName,
                          type: editType,
                          summary: editSummary,
                          notas: nextNotes,
                        });
                      }}
                    />
                  </div>
                </>
              ) : null}

              <div className="field-group">
                <label className="field-label" htmlFor="drawer-link-entity">
                  Entidade vinculada a este pino
                </label>
                <select
                  id="drawer-link-entity"
                  className="field-input"
                  value={selectedMarker.entityId ?? ""}
                  onChange={(event) =>
                    void handleMarkerPatch(selectedMarker.id, {
                      entityId: event.target.value || null,
                    })
                  }
                >
                  <option value="">Sem vínculo</option>
                  {entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name} ({ENTITY_TYPE_LABELS[ent.type]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="drawer-pin-type">
                  Ícone do pino
                </label>
                <select
                  id="drawer-pin-type"
                  className="field-input"
                  value={selectedMarker.pinType}
                  onChange={(event) =>
                    void handleMarkerPatch(selectedMarker.id, {
                      pinType: event.target.value as PinType,
                    })
                  }
                >
                  {(Object.keys(PIN_TYPE_LABELS) as PinType[]).map((key) => (
                    <option key={key} value={key}>
                      {PIN_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <div className="pin-scale-header">
                  <label className="field-label" htmlFor="drawer-pin-scale" style={{ marginBottom: 0 }}>
                    Tamanho do pino ({Math.round(pinScaleDraft * 100)}%)
                  </label>
                  <div className="pin-scale-presets">
                    <button
                      type="button"
                      className="dice-preset-chip"
                      onClick={() => handlePinScaleChange(selectedMarker.id, 0.75)}
                    >
                      P
                    </button>
                    <button
                      type="button"
                      className="dice-preset-chip"
                      onClick={() => handlePinScaleChange(selectedMarker.id, 1)}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className="dice-preset-chip"
                      onClick={() => handlePinScaleChange(selectedMarker.id, 1.45)}
                    >
                      G
                    </button>
                  </div>
                </div>
                <input
                  id="drawer-pin-scale"
                  type="range"
                  min={0.6}
                  max={2.2}
                  step={0.05}
                  value={pinScaleDraft}
                  className="pin-scale-slider"
                  onChange={(event) =>
                    handlePinScaleChange(selectedMarker.id, Number(event.target.value))
                  }
                />
              </div>

              <div className="field-group">
                <span className="field-label">Cor do pino</span>
                <ColorWheelPicker
                  value={selectedMarker.color}
                  onChange={(hex) => void handleMarkerPatch(selectedMarker.id, { color: hex })}
                />
              </div>

              <div className="field-group">
                <button
                  type="button"
                  className={`btn btn-secondary ${selectedMarker.locked ? "is-lock-active" : ""}`}
                  style={{ width: "100%" }}
                  onClick={() =>
                    void handleMarkerPatch(selectedMarker.id, { locked: !selectedMarker.locked })
                  }
                >
                  {selectedMarker.locked ? <Lock size={15} /> : <Unlock size={15} />}
                  {selectedMarker.locked
                    ? "Pino travado (clique para destravar)"
                    : "Travar este pino no lugar"}
                </button>
              </div>

              {selectedMarker.entity ? (
                <div className="info-box" style={{ marginBottom: 14 }}>
                  <span style={{ color: "var(--text-muted)" }}>
                    Esta é uma entidade única do mundo (UUID):
                  </span>
                  <code>{selectedMarker.entity.id}</code>
                </div>
              ) : null}

              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: "100%", color: "var(--danger)" }}
                onClick={() => setConfirmDeleteMarker(selectedMarker)}
              >
                <Trash2 size={15} /> Remover marcador do mapa
              </button>
            </div>
          </aside>
        ) : null}
      </div>

      {pendingCoords ? (
        <CreateMarkerModal
          entities={entities}
          onClose={() => setPendingCoords(null)}
          onConfirm={handleCreateMarkerConfirm}
        />
      ) : null}

      {confirmDeleteMarker ? (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteMarker(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <h2>Remover marcador?</h2>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDeleteMarker(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.6 }}>
              O pino de <strong>{confirmDeleteMarker.entity?.name ?? "Marcador"}</strong> sairá do mapa. A
              entidade continua salva no mundo, e você poderá desfazer a remoção logo em seguida.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmDeleteMarker(null)}
              >
                Cancelar
              </button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteMarker}>
                Remover marcador
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDeleteMap ? (
        <div className="modal-backdrop" onClick={() => setConfirmDeleteMap(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <h2>Apagar "{activeMap.name}"?</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDeleteMap(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.6 }}>
              Isso removerá este mapa e os marcadores posicionados nele. As entidades criadas continuam
              salvas no banco do projeto.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmDeleteMap(false)}
              >
                Cancelar
              </button>
              <button type="button" className="btn btn-danger" onClick={handleDeleteMap}>
                Apagar mapa
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {undoMarker ? (
        <div className="toast-bar" role="status">
          <span>
            Marcador <strong>{undoMarker.labelName}</strong> removido do mapa.
          </span>
          <button type="button" className="btn btn-secondary" onClick={handleUndoDeleteMarker}>
            <RotateCcw size={15} /> Desfazer
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setUndoMarker(null)}>
            Fechar
          </button>
        </div>
      ) : null}

      {aiMapModal}
    </div>
  );
}
