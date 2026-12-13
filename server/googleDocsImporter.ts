import zlib from "node:zlib";

export function extractGoogleDocId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const match = trimmed.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/i);
  if (match) return match[1];
  return null;
}

export async function fetchGoogleDocAsPlainText(
  rawUrl: string
): Promise<{ title: string; text: string }> {
  const docId = extractGoogleDocId(rawUrl);
  if (!docId) {
    throw new Error(
      "Link do Google Docs não reconhecido. Cole um link como https://docs.google.com/document/d/..."
    );
  }

  const exportUrl = `https://docs.google.com/document/d/${encodeURIComponent(docId)}/export?format=txt`;
  const res = await fetch(exportUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(25_000),
  });

  const body = await res.text();
  if (!res.ok || body.trimStart().startsWith("<!DOCTYPE html") || body.includes("accounts.google.com")) {
    throw new Error(
      "Esse Google Docs está privado ou protegido. No Google Docs, clique em Compartilhar > 'Qualquer pessoa com o link' OU vá em Arquivo > Fazer download > Microsoft Word (.docx) ou Texto (.txt) e envie o arquivo."
    );
  }

  let title = "Peça do Google Docs";
  const disp = res.headers.get("content-disposition") ?? "";
  const fileMatch = disp.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  if (fileMatch) {
    try {
      title = decodeURIComponent(fileMatch[1]).replace(/\.(txt|docx)$/i, "").trim() || title;
    } catch {
      title = fileMatch[1].replace(/\.(txt|docx)$/i, "").trim() || title;
    }
  }

  const cleanText = body.replace(/^\uFEFF/, "").trim();
  if (!cleanText) {
    throw new Error("O documento do Google Docs está vazio.");
  }

  return { title, text: cleanText };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)));
}

/**
 * Extracts readable paragraph text from a .docx ZIP archive (word/document.xml)
 * using only Node's built-in zlib so no external unzip dependency is needed.
 */
export function extractTextFromDocxBuffer(buffer: Buffer): string {
  // Locate End of Central Directory (PK\x05\x06) scanning backwards from the tail
  const minOffset = Math.max(0, buffer.length - 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset < 0) {
    throw new Error("O arquivo .docx parece inválido ou corrompido.");
  }

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  const centralDirEnd = centralDirOffset + centralDirSize;

  let cursor = centralDirOffset;
  let documentXmlBuffer: Buffer | null = null;

  while (cursor + 46 <= centralDirEnd && cursor + 46 <= buffer.length) {
    if (
      buffer[cursor] !== 0x50 ||
      buffer[cursor + 1] !== 0x4b ||
      buffer[cursor + 2] !== 0x01 ||
      buffer[cursor + 3] !== 0x02
    ) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const fileName = buffer.toString("utf8", cursor + 46, cursor + 46 + fileNameLen);
    cursor += 46 + fileNameLen + extraLen + commentLen;

    if (fileName === "word/document.xml") {
      const localFileNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localFileNameLen + localExtraLen;
      const compressedSlice = buffer.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        documentXmlBuffer = compressedSlice;
      } else if (compressionMethod === 8) {
        documentXmlBuffer = zlib.inflateRawSync(compressedSlice);
      } else {
        throw new Error(`Método de compressão do .docx não suportado (${compressionMethod}).`);
      }
      break;
    }
  }

  if (!documentXmlBuffer) {
    throw new Error("Não foi possível localizar o texto principal dentro do arquivo .docx.");
  }

  const xml = documentXmlBuffer.toString("utf8");
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];

  for (const pBlock of pMatches) {
    const withBreaks = pBlock
      .replace(/<w:tab\b[^>]*\/>/g, " ")
      .replace(/<w:br\b[^>]*\/>/g, "\n");
    const textRuns = Array.from(withBreaks.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)).map(
      (m) => decodeXmlEntities(m[1])
    );
    const line = textRuns.join("").trimEnd();
    paragraphs.push(line);
  }

  return paragraphs.join("\n").trim();
}

export function extractTextFromUploadedFile(fileName: string, fileBase64: string): {
  title: string;
  text: string;
} {
  const cleanName = fileName.trim() || "documento.txt";
  const baseTitle = cleanName.replace(/\.[^.]+$/, "").trim() || "Documento importado";
  const commaIdx = fileBase64.indexOf(",");
  const pureBase64 = commaIdx >= 0 ? fileBase64.slice(commaIdx + 1) : fileBase64;
  const buf = Buffer.from(pureBase64, "base64");

  if (/\.docx$/i.test(cleanName)) {
    const text = extractTextFromDocxBuffer(buf);
    if (!text) {
      throw new Error("O arquivo .docx enviado não contém texto legível.");
    }
    return { title: baseTitle, text };
  }

  const text = buf.toString("utf8").replace(/^\uFEFF/, "").trim();
  if (!text) {
    throw new Error("O arquivo enviado está vazio.");
  }
  return { title: baseTitle, text };
}
