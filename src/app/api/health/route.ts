import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "concept-review-hub",
    timestamp: new Date().toISOString(),
  });
}

