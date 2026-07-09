import { z } from "zod";

const envSchema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  LOCAL_STORAGE_ROOT: z.string().min(1).default("./storage"),
  LLM_PROVIDER: z.enum(["codex-sdk", "deterministic"]).default("codex-sdk"),
  CODEX_HOME: z.string().optional(),
  CODEX_CLI_PATH: z.string().optional(),
  CODEX_MODEL: z.string().optional(),
  CODEX_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),
  CODEX_AUTH_REQUIRED: z.coerce.boolean().default(true),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_FROM: z.string().min(1).default("Concept Review Hub <no-reply@concept-review-hub.local>"),
});

export const env = envSchema.parse(process.env);
