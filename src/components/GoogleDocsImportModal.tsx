import { useState, type ChangeEvent } from "react";
import {
  Check,
  ClipboardPaste,
  FileUp,
  Link2,
  MapPin,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { confirmGoogleDocsImport, previewGoogleDocsImport } from "../api/worlds";
import type {
  GoogleDocsImportBatchResult,
  GoogleDocsImportSource,
  GoogleDocsPreviewResult,
} from "../../shared/googleDocsImport";
import { ENTITY_TYPE_LABELS, RELATION_KIND_INFO, type WorldKind } from "../types";

interface GoogleDocsImportModalProps {
  worldId: string;
  worldKind: WorldKind;
  onImported: (result: GoogleDocsImportBatchResult) => Promise<void> | void;
  onClose: () => void;
}

const SAMPLE_PLAY_TEXT = `ATO I
Cena 1 - Taverna do Porto Cinzento
Cenário: Taverna do Porto Cinzento
Elenco: Helena, Capitão Breno

(Luz baixa. Chuva forte do lado de fora.)

HELENA: Você trouxe as cartas da Casa Valdren?
CAPITÃO BRENO (olhando pela janela): Só se ninguém estiver nos seguindo pelo cais.`;

export function GoogleDocsImportModal({
  worldId,
  worldKind,
  onImported,
  onClose,
}: GoogleDocsImportModalProps) {
  const [source, setSource] = useState<GoogleDocsImportSource>("text");
  const [docTitle, setDocTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedBase64, setUploadedBase64] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [preview, setPreview] = useState<GoogleDocsPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedBase64(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyze() {
    setError(null);
    try {
      setAnalyzing(true);
      const res = await previewGoogleDocsImport(worldId, {
        ...(source === "url" ? { url: docUrl.trim() } : {}),
        ...(source === "file"
          ? { fileName: uploadedFileName, fileBase64: uploadedBase64 }
          : {}),
        ...(source === "text"
          ? { rawText, fileName: docTitle.trim() || undefined }
          : {}),
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao analisar o documento.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleConfirm() {
    if (!preview) return;
    setError(null);
    const selectedDocs = preview.documents.filter((d) => d.selected);
    const selectedEntities = preview.entities.filter((e) => e.selected);
    const selectedEntityNames = new Set(selectedEntities.map((e) => e.name.toLowerCase()));
    const selectedRelations = preview.relations.filter(
      (r) =>
        r.selected &&
        selectedEntityNames.has(r.fromName.toLowerCase()) &&
        selectedEntityNames.has(r.toName.toLowerCase())
    );

    if (selectedDocs.length === 0 && selectedEntities.length === 0) {
      setError("Marque pelo menos um texto ou entidade para importar.");
      return;
    }

    try {
      setConfirming(true);
      const result = await confirmGoogleDocsImport(worldId, {
        sourceTitle: preview.sourceTitle,
        documents: selectedDocs.map((d) => ({
          tempId: d.tempId,
          parentTempId: d.parentTempId,
          kind: d.kind,
          title: d.title,
          summary: d.summary,
          contentJson: d.contentJson,
        })),
        entities: selectedEntities.map((e) => ({
          tempId: e.tempId,
          name: e.name,
          type: e.type,
          summary: e.summary,
          existingEntityId: e.existingEntityId,
        })),
        relations: selectedRelations.map((r) => ({
          fromName: r.fromName,
          toName: r.toName,
          relationType: r.relationType,
          note: r.note,
        })),
      });
      await onImported(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao importar itens selecionados.");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-panel is-fixed-shell modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.18rem", display: "flex", alignItems: "center", gap: 8 }}>
              <FileUp size={18} className="accent-icon" />
              Importar do Google Docs
            </h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              {worldKind === "teatro"
                ? "Traga sua peça do Google Docs para organizar atos, cenas, personagens, cenários e relações."
                : "Traga capítulos ou rascunhos do Google Docs para o Atlas com revisão antes de salvar."}
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-form-shell">
          <div className="modal-body-scroll">
            {error && <div className="error-banner" style={{ marginBottom: 12 }}>{error}</div>}

            {!preview ? (
              <>
                <div className="gdocs-source-tabs">
                  <button
                    type="button"
                    className={`gm-tag-pill ${source === "text" ? "is-active" : ""}`}
                    onClick={() => setSource("text")}
                  >
                    <ClipboardPaste size={13} /> Colar texto do Google Docs
                  </button>
                  <button
                    type="button"
                    className={`gm-tag-pill ${source === "file" ? "is-active" : ""}`}
                    onClick={() => setSource("file")}
                  >
                    <FileUp size={13} /> Arquivo (.docx / .txt / .md)
                  </button>
                  <button
                    type="button"
                    className={`gm-tag-pill ${source === "url" ? "is-active" : ""}`}
                    onClick={() => setSource("url")}
                  >
                    <Link2 size={13} /> Link compartilhado
                  </button>
                </div>

                {source === "text" && (
                  <>
                    <div className="field-group" style={{ marginTop: 12 }}>
                      <label className="field-label" htmlFor="gdocs-title-input">
                        Nome do documento ou peça (opcional)
                      </label>
                      <input
                        id="gdocs-title-input"
                        className="text-input"
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder={worldKind === "teatro" ? "Ex.: O Farol de Cinzas" : "Ex.: Capítulo 1"}
                      />
                    </div>
                    <div className="field-group" style={{ marginTop: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <label className="field-label" htmlFor="gdocs-raw-textarea">
                          Cole o texto copiado do Google Docs (Ctrl+A, Ctrl+C e Ctrl+V aqui)
                        </label>
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => {
                            setDocTitle("Peça de Exemplo");
                            setRawText(SAMPLE_PLAY_TEXT);
                          }}
                        >
                          <Sparkles size={12} /> Preencher exemplo
                        </button>
                      </div>
                      <textarea
                        id="gdocs-raw-textarea"
                        className="text-area"
                        rows={10}
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        placeholder="Cole aqui os atos, cenas, falas (PERSONAGEM: fala) ou capítulos..."
                      />
                    </div>
                  </>
                )}

                {source === "file" && (
                  <div className="gdocs-upload-box">
                    <p className="field-help" style={{ marginTop: 0 }}>
                      No Google Docs, clique em{" "}
                      <strong>Arquivo &gt; Fazer download &gt; Microsoft Word (.docx)</strong> ou{" "}
                      <strong>Texto sem formatação (.txt)</strong> e selecione o arquivo abaixo:
                    </p>
                    <label className="primary-button" style={{ cursor: "pointer", display: "inline-flex" }}>
                      <FileUp size={15} />
                      {uploadedFileName ? `Selecionado: ${uploadedFileName}` : "Escolher arquivo (.docx, .txt, .md)"}
                      <input
                        type="file"
                        accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                        style={{ display: "none" }}
                        onChange={handleFileSelected}
                      />
                    </label>
                  </div>
                )}

                {source === "url" && (
                  <div className="field-group" style={{ marginTop: 12 }}>
                    <label className="field-label" htmlFor="gdocs-url-input">
                      Link do Google Docs (com compartilhamento "Qualquer pessoa com o link")
                    </label>
                    <input
                      id="gdocs-url-input"
                      className="text-input"
                      value={docUrl}
                      onChange={(e) => setDocUrl(e.target.value)}
                      placeholder="https://docs.google.com/document/d/..."
                    />
                    <small className="field-help" style={{ marginTop: 6 }}>
                      Se o documento for privado na sua conta, prefira baixar em <code>.docx</code>{" "}
                      ou copiar e colar o texto na primeira aba.
                    </small>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="gdocs-preview-summary">
                  <strong>{preview.sourceTitle}</strong> — {preview.rawWordCount} palavras lidas:{" "}
                  <strong>{preview.documents.length}</strong> texto(s),{" "}
                  <strong>{preview.entities.length}</strong> personagem(ns)/cenário(s) e{" "}
                  <strong>{preview.relations.length}</strong> vínculo(s) sugerido(s).
                </div>

                {preview.warnings.map((w, idx) => (
                  <p key={idx} className="field-help" style={{ marginTop: 8 }}>
                    {w}
                  </p>
                ))}

                <div className="gdocs-preview-section">
                  <h4>Textos / {worldKind === "teatro" ? "Atos e Cenas" : "Capítulos"}</h4>
                  {preview.documents.map((doc) => (
                    <label key={doc.tempId} className="gdocs-preview-item">
                      <input
                        type="checkbox"
                        checked={doc.selected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPreview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  documents: prev.documents.map((d) =>
                                    d.tempId === doc.tempId ? { ...d, selected: checked } : d
                                  ),
                                }
                              : prev
                          );
                        }}
                      />
                      <div className="gdocs-preview-item-body">
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <strong>{doc.title}</strong>
                          <span className="entity-type-badge">{doc.kind}</span>
                          <small className="field-help">{doc.wordCount} palavras</small>
                        </div>
                        {doc.excerpt && <small className="field-help">{doc.excerpt}</small>}
                      </div>
                    </label>
                  ))}
                </div>

                {preview.entities.length > 0 && (
                  <div className="gdocs-preview-section">
                    <h4>
                      <Users size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      Personagens e Cenários detectados
                    </h4>
                    {preview.entities.map((ent) => (
                      <label key={ent.tempId} className="gdocs-preview-item">
                        <input
                          type="checkbox"
                          checked={ent.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setPreview((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    entities: prev.entities.map((x) =>
                                      x.tempId === ent.tempId ? { ...x, selected: checked } : x
                                    ),
                                  }
                                : prev
                            );
                          }}
                        />
                        <div className="gdocs-preview-item-body">
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <strong>{ent.name}</strong>
                            <span className="entity-type-badge">
                              {ENTITY_TYPE_LABELS[ent.type]}
                            </span>
                            {ent.existingEntityId ? (
                              <span className="inline-saved-badge">Já existe no mundo</span>
                            ) : (
                              <span className="entity-type-badge">Novo</span>
                            )}
                          </div>
                          <small className="field-help">{ent.reason}</small>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {preview.relations.length > 0 && (
                  <div className="gdocs-preview-section">
                    <h4>
                      <MapPin size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      Relações sugeridas
                    </h4>
                    {preview.relations.map((rel) => (
                      <label key={rel.tempId} className="gdocs-preview-item">
                        <input
                          type="checkbox"
                          checked={rel.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setPreview((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    relations: prev.relations.map((x) =>
                                      x.tempId === rel.tempId ? { ...x, selected: checked } : x
                                    ),
                                  }
                                : prev
                            );
                          }}
                        />
                        <div className="gdocs-preview-item-body">
                          <strong>
                            {rel.fromName} → {RELATION_KIND_INFO[rel.relationType]?.label ?? rel.relationType} → {rel.toName}
                          </strong>
                          <small className="field-help">{rel.note}</small>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="modal-actions modal-actions-sticky">
            {!preview ? (
              <>
                <button type="button" className="ghost-button" onClick={onClose}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={analyzing}
                  onClick={() => void handleAnalyze()}
                >
                  {analyzing ? "Analisando..." : "Analisar documento"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setPreview(null)}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={confirming}
                  onClick={() => void handleConfirm()}
                >
                  <Check size={14} /> {confirming ? "Importando..." : "Confirmar e importar selecionados"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
