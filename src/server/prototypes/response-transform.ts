const svgTemplateAttributeFallbacks: Record<string, string> = {
  cx: "0",
  cy: "0",
  d: "M0 0",
  height: "0",
  points: "0,0",
  r: "0",
  rx: "0",
  ry: "0",
  width: "0",
  x: "0",
  y: "0",
};

const supportRuntimePatchNeedle = "let key = name;";
const supportRuntimePatch = `let key = name;
      if (key.startsWith("data-dc-svg-")) {
        key = key.slice("data-dc-svg-".length);
      }`;

export function transformPrototypeResponseBody(filePath: string, body: Buffer) {
  if (/\.html?$/i.test(filePath)) {
    return Buffer.from(transformPrototypeHtml(body.toString("utf8")));
  }
  if (/\.js$/i.test(filePath)) {
    return Buffer.from(transformPrototypeSupportRuntime(body.toString("utf8")));
  }
  return body;
}

export function transformPrototypeHtml(html: string) {
  return html.replace(
    /\s(d|x|y|width|height|points|cx|cy|r|rx|ry)="(\s*\{\{[\s\S]*?\}\}\s*)"/g,
    (match, attribute: string, value: string) => {
      const fallback = svgTemplateAttributeFallbacks[attribute] ?? "";
      return ` ${attribute}="${fallback}" data-dc-svg-${attribute}="${escapeHtmlAttribute(value)}"`;
    },
  );
}

export function transformPrototypeSupportRuntime(source: string) {
  if (source.includes('key.startsWith("data-dc-svg-")')) {
    return source;
  }
  return source.replace(supportRuntimePatchNeedle, supportRuntimePatch);
}

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
