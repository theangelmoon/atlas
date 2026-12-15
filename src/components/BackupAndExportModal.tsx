import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Check,
  Database,
  Download,
  FileCode2,
  FileText,
  FileUp,
  FolderSync,
  HardDriveDownload,
  History,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  getBackupOverview,
  getWorldExportUrl,
  importWorldFromJson,
  restoreBackupSnapshot,
  runBackupNow,
  updateBackupConfig,
} from "../api/worlds";
import type { BackupOverview, BackupSnapshotEntry, ExportFormat } from "../../shared/backup";
import type { WorldSummary } from "../types";

interface BackupAndExportModalProps {
  world?: WorldSummary;
  initialMode?: "export" | "backup";
  onClose: () => void;
  onWorldRestored?: (world: WorldSummary) => Promise<void> | void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Nunca executado ainda";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

const EXPORT_OPTIONS: Array<{
  format: ExportFormat;
  title: string;
  ext: string;
  description: string;
}> = [
  {
    format: "markdown",
    title: "Markdown completo",
    ext: ".md",
    description:
      "Documento organizado com entidades, relações [[Nome]], fichas, sessões e capturas. Abre no Obsidian, Notion e editores de texto.",
  },
  {
    format: "txt",
    title: "Texto comum",
    ext: ".txt",
    description:
      "Arquivo de texto limpo e fácil de ler ou enviar por e-mail/WhatsApp sem precisar de nenhum programa especial.",
  },
  {
    format: "json",
    title: "Dados completos em JSON",
    ext: ".json",
    description:
      "Todos os registros estruturados do projeto para integração ou arquivamento técnico.",
  },
  {
    format: "sqlite",
    title: "Arquivo do mundo (SQLite)",
    ext: ".sqlite",
    description:
      "Cópia fiel do banco do mundo com mapas, imagens e histórico para guardar ou levar para outro computador.",
  },
];

export function BackupAndExportModal({
  world,
  initialMode,
  onClose,
  onWorldRestored,
}: BackupAndExportModalProps) {
  const [mode, setMode] = useState<"export" | "backup">(
    initialMode ?? (world ? "export" : "backup")
  );
  const [overview, setOverview] = useState<BackupOverview | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [backupDir, setBackupDir] = useState("");
  const [keepVersions, setKeepVersions] = useState(5);
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<BackupSnapshotEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getBackupOverview(world?.id);
      setOverview(data);
      setEnabled(data.config.enabled);
      setBackupDir(data.config.backupDir);
      setKeepVersions(data.config.keepVersions);
      setIntervalMinutes(data.config.intervalMinutes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar backups.");
    } finally {
      setLoading(false);
    }
  }, [world?.id]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleSaveConfig(event: FormEvent) {
    event.preventDefault();
    try {
      setSaving(true);
      setError(null);
      await updateBackupConfig({
        enabled,
        backupDir,
        keepVersions,
        intervalMinutes,
      });
      await loadOverview();
      setNotice("Configurações de backup salvas.");
      window.setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a pasta de backup.");
    } finally {
      setSaving(false);
    }
  }

  async function handleBackupNow() {
    try {
      setRunningBackup(true);
      setError(null);
      // Save latest folder settings first before running backup
      await updateBackupConfig({
        enabled,
        backupDir,
        keepVersions,
        intervalMinutes,
      });
      const res = await runBackupNow(world?.id);
      setOverview(res.overview);
      setNotice(
        res.created.length > 0
          ? `Backup concluído! ${res.created.length} arquivo(s) salvo(s) na pasta.`
          : "Backup executado (nenhum projeto encontrado para copiar)."
      );
      window.setTimeout(() => setNotice(null), 3200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao fazer backup agora.");
    } finally {
      setRunningBackup(false);
    }
  }

  async function handleConfirmRestore() {
    if (!confirmRestore) return;
    const snap = confirmRestore;
    setConfirmRestore(null);
    try {
      setSaving(true);
      setError(null);
      const restored = await restoreBackupSnapshot(snap.fileName);
      setNotice(`"${restored.name}" restaurado a partir do backup (cópia de segurança salva em _lixeira).`);
      await onWorldRestored?.(restored);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao restaurar backup.");
    } finally {
      setSaving(false);
    }
  }

  async function handleJsonImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setSaving(true);
      setError(null);
      const raw = await file.text();
      const parsed = JSON.parse(raw) as unknown;
      const imported = await importWorldFromJson(parsed);
      setNotice(
        `Projeto "${imported.name}" importado do JSON preservando textos, formato e classificação!`
      );
      await onWorldRestored?.(imported);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao importar arquivo JSON.");
    } finally {
      setSaving(false);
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
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
              {world ? `Backup e Exportação — ${world.name}` : "Backup automático dos mundos"}
            </h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Seus projetos sempre ficam no seu controle, com cópias automáticas e exportação livre.
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body-scroll">
          {world && (
            <div className="marker-mode-switch" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`kind-option ${mode === "export" ? "is-active" : ""}`}
                onClick={() => setMode("export")}
              >
                <Download size={14} /> Exportar este projeto
              </button>
              <button
                type="button"
                className={`kind-option ${mode === "backup" ? "is-active" : ""}`}
                onClick={() => setMode("backup")}
              >
                <FolderSync size={14} /> Backup automático
              </button>
            </div>
          )}

          {error && <div className="error-banner" style={{ marginBottom: 12 }}>{error}</div>}
          {notice && (
            <div className="inline-saved-badge" style={{ marginBottom: 12 }}>
              <Check size={14} /> {notice}
            </div>
          )}

          {mode === "export" && world ? (
            <div className="backup-export-section">
              <div className="backup-export-grid">
                {EXPORT_OPTIONS.map((opt) => (
                  <a
                    key={opt.format}
                    href={getWorldExportUrl(world.id, opt.format)}
                    download
                    className="backup-export-card"
                  >
                    <div className="backup-export-card-top">
                      <span className="backup-export-icon">
                        {opt.format === "sqlite" ? (
                          <Database size={18} />
                        ) : opt.format === "json" ? (
                          <FileCode2 size={18} />
                        ) : (
                          <FileText size={18} />
                        )}
                      </span>
                      <div>
                        <strong>{opt.title}</strong>
                        <span className="entity-type-badge" style={{ marginLeft: 8 }}>
                          {opt.ext}
                        </span>
                      </div>
                    </div>
                    <p>{opt.description}</p>
                    <span className="accent-link-text backup-download-cue">
                      <HardDriveDownload size={14} /> Baixar {opt.ext}
                    </span>
                  </a>
                ))}
              </div>
              <div className="backup-import-box" style={{ marginTop: 14 }}>
                <div>
                  <strong>Importar projeto de arquivo JSON</strong>
                  <p className="field-help" style={{ marginTop: 2 }}>
                    Cria uma cópia restaurada a partir de um <code>.json</code> exportado do Atlas,
                    preservando textos, formato (Livro ou Roteiro) e classificação sem apagar o projeto
                    atual.
                  </p>
                </div>
                <label className="ghost-button" style={{ cursor: "pointer", flexShrink: 0 }}>
                  <FileUp size={14} /> Selecionar .json
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: "none" }}
                    disabled={saving}
                    onChange={(e) => void handleJsonImportFile(e)}
                  />
                </label>
              </div>
              <p className="field-help" style={{ marginTop: 12 }}>
                Dica: para exportar capítulos ou roteiro formatado em <strong>PDF</strong> ou{" "}
                <strong>Word (.docx)</strong>, abra a aba <strong>Escrita</strong> e clique em{" "}
                <strong>Ferramentas &gt; Exportar</strong>.
              </p>
            </div>
          ) : loading && !overview ? (
            <p className="field-help">Carregando configuração de backup...</p>
          ) : (
            <div className="backup-config-section">
              <form onSubmit={handleSaveConfig} className="backup-form">
                <label className="backup-toggle-row">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  <div>
                    <strong>Ativar backup automático periódico</strong>
                    <p className="field-help">
                      Salva cópias de segurança dos seus bancos SQLite na pasta abaixo e mantém só
                      as versões mais recentes.
                    </p>
                  </div>
                </label>

                <label className="field-group" style={{ marginTop: 12 }}>
                  <span className="field-label">
                    Pasta de destino (ex.: Google Drive, OneDrive ou pasta local)
                  </span>
                  <input
                    className="text-input"
                    value={backupDir}
                    onChange={(e) => setBackupDir(e.target.value)}
                    placeholder="Ex.: C:\Users\SeuNome\Google Drive\Backups Atlas"
                  />
                </label>

                {overview && overview.suggestions.length > 0 && (
                  <div className="backup-suggestions-wrap">
                    <span>Sugestões detectadas no seu computador:</span>
                    <div className="backup-suggestion-chips">
                      {overview.suggestions.map((sug) => (
                        <button
                          key={sug.path}
                          type="button"
                          className={`gm-tag-pill ${backupDir === sug.path ? "is-active" : ""}`}
                          onClick={() => setBackupDir(sug.path)}
                        >
                          {sug.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="gm-modal-row-3" style={{ marginTop: 12 }}>
                  <label className="field-group" style={{ flex: 1 }}>
                    <span className="field-label">Versões guardadas por mundo</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      className="text-input"
                      value={keepVersions}
                      onChange={(e) =>
                        setKeepVersions(
                          Math.max(1, Math.min(30, Number.parseInt(e.target.value, 10) || 5))
                        )
                      }
                    />
                  </label>

                  <label className="field-group" style={{ flex: 1 }}>
                    <span className="field-label">Frequência (minutos)</span>
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      className="text-input"
                      value={intervalMinutes}
                      onChange={(e) =>
                        setIntervalMinutes(
                          Math.max(1, Math.min(1440, Number.parseInt(e.target.value, 10) || 15))
                        )
                      }
                    />
                  </label>
                </div>

                <div className="backup-actions-bar">
                  <div className="field-help">
                    <ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    Último backup:{" "}
                    <strong>{formatDateTime(overview?.config.lastBackupAt ?? null)}</strong>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="submit" className="ghost-button" disabled={saving}>
                      {saving ? "Salvando..." : "Salvar configurações"}
                    </button>
                    <button
                      type="button"
                      className="primary-button"
                      disabled={runningBackup || !backupDir.trim()}
                      onClick={() => void handleBackupNow()}
                    >
                      <FolderSync size={15} />{" "}
                      {runningBackup ? "Copiando..." : "Fazer backup agora"}
                    </button>
                  </div>
                </div>
              </form>

              <div className="backup-snapshots-box">
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                  <History size={16} className="accent-icon" />
                  <h4 style={{ margin: 0 }}>
                    Versões salvas ({overview?.snapshots.length ?? 0})
                  </h4>
                </div>

                {!overview || overview.snapshots.length === 0 ? (
                  <p className="field-help">
                    Nenhuma cópia encontrada nessa pasta ainda. Clique em{" "}
                    <strong>Fazer backup agora</strong> para criar a primeira versão.
                  </p>
                ) : (
                  <div className="backup-snapshots-list">
                    {overview.snapshots.map((snap) => (
                      <div key={snap.fileName} className="backup-snapshot-row">
                        <div>
                          <strong>{snap.worldName}</strong>
                          <div className="field-help">
                            {formatDateTime(snap.createdAt)} · {formatBytes(snap.sizeBytes)} ·{" "}
                            <code>{snap.fileName}</code>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => setConfirmRestore(snap)}
                        >
                          <RotateCcw size={13} /> Restaurar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="modal-actions modal-actions-sticky">
          <button type="button" className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>

        {confirmRestore && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmRestore(null)}
          >
            <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
              <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
                Restaurar "{confirmRestore.worldName}"?
              </h2>
              <p className="field-help" style={{ marginBottom: 16 }}>
                Isso vai voltar este projeto para a versão de{" "}
                <strong>{formatDateTime(confirmRestore.createdAt)}</strong>. Antes de substituir, o
                Atlas guarda uma cópia do estado atual na pasta <code>_lixeira</code>.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setConfirmRestore(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void handleConfirmRestore()}
                >
                  Confirmar restauração
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
