/**
 * Side-effect module: load .env before any other module reads process.env.
 * Must be imported FIRST (before config.js) so env-derived values are present.
 */
import { loadEnvFile } from "./loadEnv.js";

loadEnvFile();
