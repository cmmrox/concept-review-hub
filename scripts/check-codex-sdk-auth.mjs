import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const codexHome = process.env.CODEX_HOME || join(process.env.HOME || "", ".codex");
const authPath = join(codexHome, "auth.json");

try {
  await access(authPath, constants.R_OK);
  console.log(`Codex SDK auth cache found at ${authPath}`);
} catch {
  console.error(`Codex SDK auth cache was not found at ${authPath}`);
  console.error("Run `codex login` on the host, or seed CODEX_HOME for Docker using docs/codex-sdk-auth.md.");
  process.exit(1);
}
