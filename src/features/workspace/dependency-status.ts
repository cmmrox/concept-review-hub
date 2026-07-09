import "server-only";

import { access, mkdir } from "node:fs/promises";
import { constants } from "node:fs";

import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

type DependencyStatus = {
  label: string;
  status: "Healthy" | "Degraded";
  detail: string;
};

async function checkDatabase(): Promise<DependencyStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { label: "Database", status: "Healthy", detail: "Postgres reachable" };
  } catch {
    return { label: "Database", status: "Degraded", detail: "Postgres health check failed" };
  }
}

async function checkLocalStorage(): Promise<DependencyStatus> {
  try {
    await mkdir(env.LOCAL_STORAGE_ROOT, { recursive: true });
    await access(env.LOCAL_STORAGE_ROOT, constants.R_OK | constants.W_OK);
    return { label: "Local storage", status: "Healthy", detail: "Filesystem storage writable" };
  } catch {
    return { label: "Local storage", status: "Degraded", detail: "Filesystem storage is not writable" };
  }
}

export async function getDependencyStatuses() {
  return Promise.all([checkDatabase(), checkLocalStorage()]);
}
