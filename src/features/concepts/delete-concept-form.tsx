"use client";

import { useState } from "react";

import { SubmitButton } from "@/components/ui/submit-button";
import { deleteConceptAction } from "@/features/concepts/deletion-actions";

export function DeleteConceptForm({ conceptId, conceptTitle }: { conceptId: string; conceptTitle: string }) {
  const [confirmation, setConfirmation] = useState("");
  const confirmed = confirmation === conceptTitle;

  return (
    <form action={deleteConceptAction} className="mt-4 space-y-3">
      <input name="conceptId" type="hidden" value={conceptId} />
      <label className="block text-sm font-medium" htmlFor="delete-concept-confirmation">
        Type <span className="font-semibold">{conceptTitle}</span> to confirm
      </label>
      <input
        autoComplete="off"
        className="focus-ring h-10 w-full rounded border border-red-300 bg-background px-3 text-sm"
        id="delete-concept-confirmation"
        name="confirmation"
        onChange={(event) => setConfirmation(event.target.value)}
        value={confirmation}
      />
      <SubmitButton
        className="w-full"
        disabled={!confirmed}
        pendingLabel="Deleting…"
        variant="danger"
      >
        Delete concept permanently
      </SubmitButton>
    </form>
  );
}
