import type { StorageLocationInfo } from "../../shared/repository";
import type { CreateWorldInput, UpdateWorldInput, WorldSummary } from "../types";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });

  if (!response.ok) {
    let message = "Ocorreu um erro inesperado ao comunicar com o Atlas.";
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) {
        message = data.error;
      }
    } catch {
      // Ignore invalid JSON error bodies
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function listWorlds(): Promise<{
  worlds: WorldSummary[];
  storageInfo: StorageLocationInfo;
}> {
  return request("/api/worlds");
}

export function getWorld(id: string): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}`);
}

export function createWorld(input: CreateWorldInput): Promise<WorldSummary> {
  return request("/api/worlds", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteWorld(id: string): Promise<{ deletedId: string; name: string }> {
  return request(`/api/worlds/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function restoreWorld(id: string): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
}
