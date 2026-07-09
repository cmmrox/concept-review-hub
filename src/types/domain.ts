export type ConceptReviewTarget =
  | { type: "page"; pagePath: string }
  | {
      type: "area";
      pagePath: string;
      x: number;
      y: number;
      viewportWidth: number;
      viewportHeight: number;
      scrollX: number;
      scrollY: number;
    }
  | {
      type: "element";
      pagePath: string;
      selector: string;
      textSnippet?: string;
      x?: number;
      y?: number;
    };

export type ClaudeReadyExport = {
  schemaVersion: "1.0";
  exportedAt: string;
  workspace: {
    name: string;
  };
  instructionsForClaude: string;
  concepts: Array<{
    id: string;
    title: string;
    entryPage: string | null;
    pages: Array<{
      id: string;
      path: string;
      title: string | null;
      screenshotUrl: string | null;
    }>;
    comments: Array<{
      id: string;
      pagePath: string;
      targetType: "page" | "area" | "element";
      body: string;
      status: string;
      attachments: Array<{ url: string; type: string }>;
    }>;
  }>;
};

