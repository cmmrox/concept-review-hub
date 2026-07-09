import { NextResponse } from "next/server";

import { getDependencyStatuses } from "@/features/workspace/dependency-status";
import { logEvent } from "@/lib/logger";

export async function GET() {
  const dependencies = await getDependencyStatuses();
  const ok = dependencies.every((dependency) => dependency.status === "Healthy");
  const requestId = crypto.randomUUID();
  const headers = new Headers({ "x-request-id": requestId });

  logEvent(ok ? "info" : "warn", "readiness.checked", {
    requestId,
    ok,
    degradedDependencies: dependencies
      .filter((dependency) => dependency.status !== "Healthy")
      .map((dependency) => dependency.label),
  });

  return NextResponse.json(
    {
      ok,
      service: "concept-review-hub",
      dependencies,
      timestamp: new Date().toISOString(),
    },
    { headers, status: ok ? 200 : 503 },
  );
}
