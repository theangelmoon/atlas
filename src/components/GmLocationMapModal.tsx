import { useMemo, useState } from "react";
import { Map as MapIcon, MapPin, Search, X } from "lucide-react";
import { ENTITY_TYPE_LABELS, type WorldEntity, type WorldMap } from "../types";

interface GmLocationMapModalProps {
  maps: WorldMap[];
  entities: WorldEntity[];
  currentLocationIds: string[];
  onSelectEntityLocation: (entityId: string) => Promise<void>;
  onClose: () => void;
}

export function GmLocationMapModal({
  maps,
  entities,
  currentLocationIds,
  onSelectEntityLocation,
  onClose,
}: GmLocationMapModalProps) {
  const [selectedMapId, setSelectedMapId] = useState<string>(maps[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const activeMap = useMemo(
    () => maps.find((m) => m.id === selectedMapId) ?? maps[0] ?? null,
    [maps, selectedMapId]
  );

  const linkedMarkers = useMemo(() => {
    if (!activeMap) return [];
    return activeMap.markers.filter((marker) => Boolean(marker.entityId && marker.entity));
  }, [activeMap]);

  const placeEntities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...entities].sort((a, b) => {
      if (a.type === "local" && b.type !== "local") return -1;
      if (a.type !== "local" && b.type === "local") return 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });
    if (!q) return sorted;
    return sorted.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        ENTITY_TYPE_LABELS[e.type].toLowerCase().includes(q)
    );
  }, [entities, query]);

  async function handleChoose(entityId: string) {
    try {
      setBusy(true);
      await onSelectEntityLocation(entityId);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-panel is-fixed-shell modal-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Trocar lugar atual (mapa ou lista)</h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Clique num pino do mapa ou escolha qualquer lugar salvo do mundo.
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body-scroll">
          {maps.length > 0 && activeMap ? (
            <div className="gm-mini-map-section">
              {maps.length > 1 && (
                <div className="gm-map-switcher">
                  {maps.map((map) => (
                    <button
                      key={map.id}
                      type="button"
                      className={`gm-map-tab-pill ${map.id === activeMap.id ? "is-active" : ""}`}
                      onClick={() => setSelectedMapId(map.id)}
                    >
                      <MapIcon size={13} /> {map.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="gm-mini-map-frame">
                <img
                  src={activeMap.imageUrl}
                  alt={activeMap.name}
                  className="gm-mini-map-image"
                />
                {activeMap.markers.map((marker) => {
                  const isActive =
                    marker.entityId !== null && currentLocationIds.includes(marker.entityId);
                  const title = marker.entity?.name ?? "Pino sem entidade vinculada";
                  return (
                    <button
                      key={marker.id}
                      type="button"
                      disabled={!marker.entityId || busy}
                      className={`gm-mini-map-pin ${isActive ? "is-active" : ""}`}
                      style={{
                        left: `${marker.x * 100}%`,
                        top: `${marker.y * 100}%`,
                        backgroundColor: marker.color || "#22a2e0",
                      }}
                      title={
                        marker.entityId
                          ? `Ir para ${title}`
                          : "Pino sem entidade ligada — vincule na aba Mapa"
                      }
                      onClick={() => marker.entityId && handleChoose(marker.entityId)}
                    >
                      <span className="gm-mini-map-pin-label">{title}</span>
                    </button>
                  );
                })}
              </div>

              {linkedMarkers.length === 0 && (
                <p className="field-help" style={{ marginTop: 6 }}>
                  Este mapa ainda não tem pinos ligados a entidades. Use a busca abaixo ou marque
                  locais na aba Mapa.
                </p>
              )}
            </div>
          ) : (
            <p className="field-help" style={{ marginBottom: 12 }}>
              Nenhum mapa importado ainda — escolha um lugar da lista abaixo.
            </p>
          )}

          <div className="field-group" style={{ marginTop: 14 }}>
            <label className="gm-search-input-wrap">
              <Search size={15} />
              <input
                className="text-input"
                placeholder="Buscar região, reino, cidade, taverna..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>

            <div className="gm-location-picker-list">
              {placeEntities.length === 0 ? (
                <p className="field-help">Nenhum lugar encontrado com esse nome.</p>
              ) : (
                placeEntities.map((entity) => {
                  const active = currentLocationIds.includes(entity.id);
                  return (
                    <button
                      key={entity.id}
                      type="button"
                      disabled={busy}
                      className={`gm-location-pick-item ${active ? "is-active" : ""}`}
                      onClick={() => handleChoose(entity.id)}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <MapPin size={15} />
                        <strong>{entity.name}</strong>
                        <span className="entity-type-badge">{ENTITY_TYPE_LABELS[entity.type]}</span>
                      </div>
                      {entity.summary && <small>{entity.summary}</small>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="modal-actions modal-actions-sticky">
          <button type="button" className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
