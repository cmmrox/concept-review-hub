/**
 * Generated per-page thumbnail SVGs are stored as ConceptFile rows (so they can be
 * served through the existing prototype file route) under this reserved path prefix.
 * The prefix uses characters that cannot appear in an extracted ZIP entry name, so
 * generated thumbnails never collide with real uploaded files and can be filtered
 * out of "extracted files" views.
 */
export const THUMBNAIL_PATH_PREFIX = "__thumbnails__";

export function thumbnailPathFor(pagePath: string) {
  return `${THUMBNAIL_PATH_PREFIX}/${pagePath}.svg`;
}

export function isThumbnailPath(filePath: string) {
  return filePath.startsWith(`${THUMBNAIL_PATH_PREFIX}/`);
}
