import { app, BrowserWindow, shell } from "electron";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAtlasServer } from "../server/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// dist-electron/electron/main.js -> project or app root is ../..
const APP_ROOT = path.resolve(__dirname, "../..");
const DIST_DIR = path.join(APP_ROOT, "dist");

function resolveIconPath(): string | undefined {
  const candidates = [
    path.join(DIST_DIR, "atlas-icon.ico"),
    path.join(APP_ROOT, "public", "atlas-icon.ico"),
    path.join(DIST_DIR, "atlas-icon-256.png"),
    path.join(APP_ROOT, "public", "atlas-icon-256.png"),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function resolveWorldsDirectory(): string {
  const envDir = process.env.ATLAS_WORLDS_DIR?.trim();
  if (envDir) {
    fs.mkdirSync(envDir, { recursive: true });
    return envDir;
  }

  if (!app.isPackaged) {
    const devDir = path.join(APP_ROOT, "mundos");
    fs.mkdirSync(devDir, { recursive: true });
    return devDir;
  }

  // Portable mode if user placed a "mundos" folder next to the portable/installed .exe
  const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
  const portableDir = path.join(exeDir, "mundos");
  if (fs.existsSync(portableDir)) {
    return portableDir;
  }

  // Default persistent location in user's Documents\Atlas\mundos
  const docsDir = path.join(app.getPath("documents"), "Atlas", "mundos");
  fs.mkdirSync(docsDir, { recursive: true });
  return docsDir;
}

let httpServer: http.Server | null = null;
let mainWindow: BrowserWindow | null = null;

async function startDesktopApp(): Promise<void> {
  const worldsDir = resolveWorldsDirectory();
  const expressApp = await createAtlasServer(worldsDir, {
    isProduction: true,
    distDir: DIST_DIR,
  });

  httpServer = http.createServer(expressApp);
  await new Promise<void>((resolve) => {
    httpServer!.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = httpServer.address();
  if (!addr || typeof addr !== "object") {
    throw new Error("Não foi possível iniciar o servidor interno do Atlas.");
  }
  const appUrl = `http://127.0.0.1:${addr.port}`;

  const smokeOutPath = process.env.ATLAS_DESKTOP_SMOKE_OUT?.trim();
  const isSmokeMode = Boolean(smokeOutPath);

  mainWindow = new BrowserWindow({
    title: "Atlas",
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: !isSmokeMode,
    autoHideMenuBar: true,
    backgroundColor: "#0e151b",
    icon: resolveIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const isInternalAppUrl =
      url === appUrl || url.startsWith(`${appUrl}/`) || url.startsWith(`${appUrl}#`);
    if (isInternalAppUrl) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          title: "Atlas — Escudo do Mestre",
          width: 1280,
          height: 860,
          minWidth: 820,
          minHeight: 560,
          autoHideMenuBar: true,
          backgroundColor: "#0e151b",
          icon: resolveIconPath(),
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }
    if (url.startsWith("http://") || url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-create-window", (childWindow) => {
    childWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("http://") || url.startsWith("https://")) {
        void shell.openExternal(url);
      }
      return { action: "deny" };
    });
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(appUrl);

  if (isSmokeMode && smokeOutPath) {
    try {
      const result = await mainWindow.webContents.executeJavaScript(
        `fetch('/api/health').then(r => r.json()).then(h => ({ ok: Boolean(h.ok), title: document.title, rootHtmlLen: document.getElementById('root')?.innerHTML.length ?? 0 }))`
      );
      fs.writeFileSync(smokeOutPath, JSON.stringify({ ...result, worldsDir }), "utf8");
    } catch (err) {
      fs.writeFileSync(
        smokeOutPath,
        JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        "utf8"
      );
    } finally {
      app.quit();
    }
  }
}

const isSmokeRun = Boolean(process.env.ATLAS_DESKTOP_SMOKE_OUT?.trim());
if (isSmokeRun) {
  app.setPath("userData", path.join(os.tmpdir(), `atlas-smoke-${Date.now()}`));
}

const gotSingleLock = isSmokeRun ? true : app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const targetWindow = mainWindow ?? BrowserWindow.getAllWindows()[0] ?? null;
    if (targetWindow) {
      if (targetWindow.isMinimized()) targetWindow.restore();
      targetWindow.focus();
    }
  });

  app.whenReady().then(() => {
    void startDesktopApp().catch((err) => {
      console.error("Erro fatal ao iniciar Atlas Desktop:", err);
      app.quit();
    });
  });

  app.on("window-all-closed", () => {
    if (httpServer) {
      httpServer.close();
      httpServer = null;
    }
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
