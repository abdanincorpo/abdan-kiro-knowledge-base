/**
 * Minimal, zero-dependency .env loader.
 *
 * Reads KEY=VALUE lines from a .env file and populates process.env for any key
 * that is not already set (so real environment variables still take precedence).
 * Lines that are blank or start with '#' are ignored. Only the first '=' splits
 * the key from the value, so JSON values containing characters are preserved.
 * Surrounding single or double quotes are stripped.
 */
import { existsSync, readFileSync } from "node:fs";

export function loadEnvFile(path = ".env"): boolean {
  if (!existsSync(path)) return false;

  const content = readFileSync(path, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;

    const eq = line.indexOf("=");
    if (eq === -1) continue;

    const key = line.slice(0, eq).trim();
    if (key === "") continue;

    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return true;
}
