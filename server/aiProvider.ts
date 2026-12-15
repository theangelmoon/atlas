import {
  DEFAULT_IMAGE_MODELS_BY_PROVIDER,
  DEFAULT_IMAGE_URLS_BY_PROVIDER,
  DEFAULT_MODELS_BY_PROVIDER,
  DEFAULT_URLS_BY_PROVIDER,
  type AiImageProviderKind,
  type AiProviderKind,
} from "../shared/ai.js";

export interface StoredAiConfig {
  id: string;
  provider: AiProviderKind;
  model: string;
  baseUrl: string;
  apiKey: string;
  imageProvider: AiImageProviderKind;
  imageModel: string;
  imageBaseUrl: string;
  imageApiKey: string;
  updatedAt: string;
}

export interface GenerateTextRequest {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  jsonMode?: boolean;
}

export interface GenerateTextResult {
  text: string;
  provider: AiProviderKind;
  model: string;
}

export interface AiTextProvider {
  generateText(config: StoredAiConfig, request: GenerateTextRequest): Promise<GenerateTextResult>;
}

export interface GenerateImageRequest {
  prompt: string;
  aspectRatio?: "1:1" | "16:9";
}

export interface GenerateImageResult {
  imageDataUrl: string;
  provider: AiImageProviderKind;
  model: string;
}

export interface AiImageProvider {
  generateImage(config: StoredAiConfig, request: GenerateImageRequest): Promise<GenerateImageResult>;
}

export type AiCombinedProvider = AiTextProvider & AiImageProvider;

const REQUEST_TIMEOUT_MS = 60_000;
const IMAGE_TIMEOUT_MS = 90_000;

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return "";
  if (clean.length <= 6) return "••••••";
  return `${clean.slice(0, 3)}••••${clean.slice(-4)}`;
}

export function resolveEffectiveApiKey(config: StoredAiConfig): string {
  if (config.apiKey.trim()) return config.apiKey.trim();
  if (config.provider === "claude") {
    return (process.env.ANTHROPIC_API_KEY || "").trim();
  }
  if (config.provider === "gemini") {
    return (process.env.GEMINI_API_KEY || "").trim();
  }
  if (config.provider === "openai" || config.provider === "custom_openai") {
    return (process.env.OPENAI_API_KEY || "").trim();
  }
  return "";
}

export function resolveEffectiveImageApiKey(config: StoredAiConfig): string {
  if (config.imageApiKey.trim()) return config.imageApiKey.trim();
  if (config.imageProvider === config.provider && config.apiKey.trim()) {
    return config.apiKey.trim();
  }
  if (config.imageProvider === "gemini") {
    return (process.env.GEMINI_API_KEY || "").trim();
  }
  if (config.imageProvider === "openai" || config.imageProvider === "custom_openai") {
    return (process.env.OPENAI_API_KEY || "").trim();
  }
  return "";
}

export class StandardAiTextProvider implements AiCombinedProvider {
  async generateText(
    config: StoredAiConfig,
    request: GenerateTextRequest
  ): Promise<GenerateTextResult> {
    const provider = config.provider;
    const model = (config.model || DEFAULT_MODELS_BY_PROVIDER[provider]).trim();
    const baseUrl = (config.baseUrl || DEFAULT_URLS_BY_PROVIDER[provider])
      .trim()
      .replace(/\/+$/, "");
    const apiKey = resolveEffectiveApiKey(config);

    if (provider === "ollama") {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          model,
          stream: false,
          options: { temperature: request.temperature ?? 0.7 },
          format: request.jsonMode ? "json" : undefined,
          messages: [
            { role: "system", content: request.systemPrompt },
            { role: "user", content: request.userPrompt },
          ],
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(
          `Ollama respondeu com erro (${res.status}). Confira se o Ollama está rodando e o modelo "${model}" baixado. Detalhe: ${body.slice(0, 180)}`
        );
      }

      const data = (await res.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const text = (data.message?.content ?? data.response ?? "").trim();
      if (!text) {
        throw new Error("O modelo local não retornou texto.");
      }
      return { text, provider, model };
    }

    if (provider === "claude") {
      if (!apiKey) {
        throw new Error(
          "Configure sua chave de API do Claude (Anthropic) em 'Configurar IA' antes de gerar sugestões."
        );
      }
      const systemPrompt = request.jsonMode
        ? `${request.systemPrompt}\n\nResponda exclusivamente com um JSON válido, sem texto extra.`
        : request.systemPrompt;

      const res = await fetch(`${baseUrl}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          temperature: request.temperature ?? 0.7,
          system: systemPrompt,
          messages: [{ role: "user", content: request.userPrompt }],
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Claude retornou erro (${res.status}): ${body.slice(0, 220)}`);
      }

      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = (data.content ?? [])
        .filter((block) => block.type === "text" || typeof block.text === "string")
        .map((block) => block.text ?? "")
        .join("")
        .trim();
      if (!text) {
        throw new Error("O Claude não retornou texto na resposta.");
      }
      return { text, provider, model };
    }

    if (provider === "gemini") {
      if (!apiKey) {
        throw new Error(
          "Configure sua chave de API do Google Gemini em 'Configurar IA' antes de gerar sugestões."
        );
      }
      const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: request.userPrompt }] }],
          generationConfig: {
            temperature: request.temperature ?? 0.7,
            ...(request.jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(
          `Gemini retornou erro (${res.status}): ${body.slice(0, 220)}`
        );
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";
      if (!text) {
        throw new Error("O Gemini não retornou texto na resposta.");
      }
      return { text, provider, model };
    }

    // openai & custom_openai
    if (provider === "openai" && !apiKey) {
      throw new Error(
        "Configure sua chave de API da OpenAI em 'Configurar IA' antes de gerar sugestões."
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        temperature: request.temperature ?? 0.7,
        ...(request.jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: request.systemPrompt },
          { role: "user", content: request.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Provedor OpenAI retornou erro (${res.status}): ${body.slice(0, 220)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = (data.choices?.[0]?.message?.content ?? "").trim();
    if (!text) {
      throw new Error("O provedor de IA não retornou texto.");
    }
    return { text, provider, model };
  }

  async generateImage(
    config: StoredAiConfig,
    request: GenerateImageRequest
  ): Promise<GenerateImageResult> {
    const provider = config.imageProvider;
    const model = (config.imageModel || DEFAULT_IMAGE_MODELS_BY_PROVIDER[provider]).trim();
    const baseUrl = (config.imageBaseUrl || DEFAULT_IMAGE_URLS_BY_PROVIDER[provider])
      .trim()
      .replace(/\/+$/, "");
    const apiKey = resolveEffectiveImageApiKey(config);

    if (provider === "gemini") {
      if (!apiKey) {
        throw new Error(
          "Configure sua chave de API do Google Gemini em 'Configurar IA' antes de gerar imagens."
        );
      }

      if (model.toLowerCase().includes("imagen")) {
        const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:predict?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
          body: JSON.stringify({
            instances: [{ prompt: request.prompt }],
            parameters: {
              sampleCount: 1,
              aspectRatio: request.aspectRatio === "16:9" ? "16:9" : "1:1",
            },
          }),
        });

        if (!res.ok) {
          const body = await res.text();
          throw new Error(`Gemini Imagen retornou erro (${res.status}): ${body.slice(0, 220)}`);
        }

        const data = (await res.json()) as {
          predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
        };
        const pred = data.predictions?.[0];
        if (!pred?.bytesBase64Encoded) {
          throw new Error("O Gemini Imagen não retornou nenhuma imagem na resposta.");
        }
        const mime = pred.mimeType || "image/png";
        return {
          imageDataUrl: `data:${mime};base64,${pred.bytesBase64Encoded}`,
          provider,
          model,
        };
      }

      const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Gemini retornou erro (${res.status}): ${body.slice(0, 220)}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
          };
        }>;
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const imgPart = parts.find((p) => p.inlineData?.data);
      if (!imgPart?.inlineData?.data) {
        throw new Error("O modelo Gemini não retornou imagem na resposta.");
      }
      const mime = imgPart.inlineData.mimeType || "image/png";
      return {
        imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
        provider,
        model,
      };
    }

    // openai & custom_openai
    if (provider === "openai" && !apiKey) {
      throw new Error(
        "Configure sua chave de API da OpenAI em 'Configurar IA' antes de gerar imagens."
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const isDallE = model.toLowerCase().startsWith("dall-e");
    const size =
      request.aspectRatio === "16:9"
        ? isDallE
          ? "1792x1024"
          : "1536x1024"
        : "1024x1024";

    const res = await fetch(`${baseUrl}/images/generations`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        prompt: request.prompt,
        n: 1,
        size,
        ...(isDallE || provider === "custom_openai" ? { response_format: "b64_json" } : {}),
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(
        `Provedor de imagem retornou erro (${res.status}): ${body.slice(0, 220)}`
      );
    }

    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data.data?.[0];
    if (item?.b64_json) {
      return {
        imageDataUrl: `data:image/png;base64,${item.b64_json}`,
        provider,
        model,
      };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
      if (!imgRes.ok) {
        throw new Error(`Falha ao baixar a imagem gerada (${imgRes.status}).`);
      }
      const mime = imgRes.headers.get("content-type")?.split(";")[0] || "image/png";
      const buf = Buffer.from(await imgRes.arrayBuffer());
      return {
        imageDataUrl: `data:${mime};base64,${buf.toString("base64")}`,
        provider,
        model,
      };
    }

    throw new Error("O provedor de IA não retornou dados de imagem.");
  }
}

export function extractJsonObjectSafe<T>(rawText: string): T | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
