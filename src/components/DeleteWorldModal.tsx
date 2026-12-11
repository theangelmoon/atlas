import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { WorldSummary } from "../types";

interface DeleteWorldModalProps {
  world: WorldSummary;
  onClose: () => void;
  onConfirm: (world: WorldSummary) => Promise<void>;
}

export function DeleteWorldModal({ world, onClose, onConfirm }: DeleteWorldModalProps) {
  const [deleting, setDeleting] = useState(false);

  async function handleConfirm() {
    setDeleting(true);
    try {
      await onConfirm(world);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-world-title"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AlertTriangle size={22} color="#df646b" />
            <h2 id="delete-world-title">Apagar "{world.name}"?</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, margin: "0 0 12px" }}>
          O mundo sairá da sua tela inicial. Por segurança, o arquivo{" "}
          <code style={{ color: "var(--text-primary)" }}>{world.fileName}</code> será guardado na pasta{" "}
          <code style={{ color: "var(--text-primary)" }}>mundos/_lixeira</code> e você poderá desfazer a
          exclusão na barra que aparece logo abaixo.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={deleting}>
            Cancelar
          </button>
          <button type="button" className="btn btn-danger" onClick={handleConfirm} disabled={deleting}>
            {deleting ? "Apagando..." : "Sim, apagar mundo"}
          </button>
        </div>
      </div>
    </div>
  );
}
