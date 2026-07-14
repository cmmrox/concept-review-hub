import { SubmitButton } from "@/components/ui/submit-button";
import { requireWorkspaceRole } from "@/features/auth/session";
import { uploadConceptAction } from "@/features/ingestion/actions";

export default async function UploadConceptPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireWorkspaceRole(["OWNER", "ADMIN"]);
  const { error } = await searchParams;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <form
        action={uploadConceptAction}
        className="rounded border border-border bg-background p-6 shadow-panel"
      >
        <p className="text-sm text-muted-foreground">Upload Concept ZIP</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Create a reviewable concept</h1>
        {error ? (
          <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <label className="mt-6 block text-sm font-medium" htmlFor="title">
          Concept name
          <input
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="title"
            name="title"
            required
            type="text"
          />
        </label>
        <div className="mt-6 rounded border border-dashed border-border bg-surface p-10 text-center">
          <p className="font-medium">Drag ZIP here</p>
          <p className="mt-2 text-sm text-muted-foreground">
            HTML, CSS, JavaScript, images, fonts, and static assets are accepted.
          </p>
          <input
            aria-label="Concept ZIP file"
            accept=".zip,application/zip"
            className="mt-5 w-full rounded border border-border bg-background px-3 py-2 text-sm"
            name="zipFile"
            required
            type="file"
          />
        </div>
        <SubmitButton className="mt-6" pendingLabel="Ingesting concept…">
          Start ingestion
        </SubmitButton>
      </form>
      <aside className="rounded border border-border bg-background p-5 shadow-panel">
        <h2 className="font-semibold">Ingestion pipeline</h2>
        <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
          <li>1. Validate ZIP</li>
          <li>2. Extract files safely</li>
          <li>3. Detect HTML pages</li>
          <li>4. Generate thumbnails</li>
          <li>5. Run AI navigation review</li>
        </ol>
      </aside>
    </div>
  );
}
