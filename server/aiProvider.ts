import {
  DEFAULT_MODELS_BY_PROVIDER,
  DEFAULT_URLS_BY_PROVIDER,
  type AiProviderKind,
} from "../shared/ai.js";

export interface StoredAiConfig {
  id: string;
  provider: AiProviderKind;
  model: string;
  baseUrl: string;
  apiKey: string;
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

const REQUEST_TIMEOUT_MS = 60_000;

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return "";
  if (clean.length <= 6) return "••••••";
  return `${clean.slice(0, 3)}••••${clean.slice(-4)}`;
}

export function resolveEffectiveApiKey(config: StoredAiConfig): string {
  if (config.apiKey.trim()) return config.apiKey.trim();
  if (config.provider === "gemini") {
    return (process.env.GEMINI_API_KEY || "").trim();
  }
  if (config.provider === "openai" || config.provider === "custom_openai") {
    return (process.env.OPENAI_API_KEY || "").trim();
  }
  return "";
}

export class StandardAiTextProvider implements AiTextProvider {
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
