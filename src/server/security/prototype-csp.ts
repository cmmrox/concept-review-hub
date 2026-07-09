import "server-only";

export const prototypeContentSecurityPolicy = [
  "default-src 'self' data: blob:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://unpkg.com",
  "script-src-elem 'self' 'unsafe-inline' blob: https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: blob: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob: https://unpkg.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "frame-ancestors 'self'",
].join("; ");
