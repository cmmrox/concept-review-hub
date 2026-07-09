import type { ConceptStatus } from "@prisma/client";

export function humanConceptStatus(status: ConceptStatus) {
  switch (status) {
    case "NEEDS_REVIEW":
      return "Needs review";
    case "PROCESSING":
      return "Processing";
    case "READY":
      return "Ready";
    case "FAILED":
      return "Failed";
    case "ARCHIVED":
      return "Archived";
  }
}

export function parseConceptStatusFilter(value: string | undefined) {
  switch (value) {
    case "PROCESSING":
    case "READY":
    case "FAILED":
    case "NEEDS_REVIEW":
    case "ARCHIVED":
      return value;
    default:
      return "ALL";
  }
}

