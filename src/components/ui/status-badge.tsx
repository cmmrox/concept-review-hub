const statusClasses: Record<string, string> = {
  Ready: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Processing: "bg-blue-50 text-blue-700 ring-blue-200",
  "Needs review": "bg-amber-50 text-amber-700 ring-amber-200",
  Failed: "bg-red-50 text-red-700 ring-red-200",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded px-2 py-1 text-xs font-medium ring-1 ring-inset ${
        statusClasses[status] ?? "bg-muted text-muted-foreground ring-border"
      }`}
    >
      {status}
    </span>
  );
}

