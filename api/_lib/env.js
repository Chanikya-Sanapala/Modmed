const fs = require("fs");
const path = require("path");

let lastMtimeMs = null;
const loadedKeys = new Set();

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;

  const stat = fs.statSync(envPath);
  if (lastMtimeMs === stat.mtimeMs) return;
  lastMtimeMs = stat.mtimeMs;

  const raw = fs.readFileSync(envPath, "utf8");
  const nextPairs = new Map();

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    nextPairs.set(key, val);
  }

  for (const prevKey of loadedKeys) {
    if (!nextPairs.has(prevKey)) {
      delete process.env[prevKey];
      loadedKeys.delete(prevKey);
    }
  }

  for (const [key, val] of nextPairs.entries()) {
    if (!(key in process.env) || loadedKeys.has(key)) {
      process.env[key] = val;
      loadedKeys.add(key);
    }
  }
}

module.exports = { loadEnv };
