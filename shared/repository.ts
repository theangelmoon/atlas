import type { CreateWorldInput, UpdateWorldInput, WorldSummary } from "./world.js";

export interface StorageLocationInfo {
  mode: "local-sqlite";
  folderPath: string;
}

export interface WorldRepository {
  listWorlds(): Promise<WorldSummary[]>;
  getWorld(id: string): Promise<WorldSummary | null>;
  createWorld(input: CreateWorldInput): Promise<WorldSummary>;
  updateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary | null>;
  deleteWorld(id: string): Promise<{ deletedId: string; name: string } | null>;
  restoreWorld(id: string): Promise<WorldSummary | null>;
  getStorageInfo(): Promise<StorageLocationInfo>;
}
