import { execFileSync } from "node:child_process";
import { join } from "node:path";

const gameDir =
  process.env.CP77_GAME_DIR ??
  "/mnt/g/SteamLibrary/steamapps/common/Cyberpunk 2077";

const modDir =
  process.env.CP77_MOD_DIR ?? join(gameDir, "archive", "pc", "mod");

const archiveDir = join(gameDir, "archive", "pc", "content");

export function getGameDir(): string {
  return gameDir;
}

export function getModDir(): string {
  return modDir;
}

export function getArchiveDir(): string {
  return archiveDir;
}

export function toWindowsPath(wslPath: string): string {
  try {
    return execFileSync("wslpath", ["-w", wslPath], {
      encoding: "utf-8",
    }).trim();
  } catch {
    // Fallback: manual conversion for /mnt/<drive>/... paths
    const match = wslPath.match(/^\/mnt\/([a-zA-Z])\/(.*)$/);
    if (match) {
      return `${match[1].toUpperCase()}:\\${match[2].replace(/\//g, "\\")}`;
    }
    return wslPath;
  }
}

export function toWslPath(winPath: string): string {
  try {
    return execFileSync("wslpath", ["-u", winPath], {
      encoding: "utf-8",
    }).trim();
  } catch {
    // Fallback: manual conversion for <DRIVE>:\... paths
    const match = winPath.match(/^([a-zA-Z]):\\(.*)$/);
    if (match) {
      return `/mnt/${match[1].toLowerCase()}/${match[2].replace(/\\/g, "/")}`;
    }
    return winPath;
  }
}
