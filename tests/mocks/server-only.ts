// Vitest runs outside Next.js's server/client module graph, so the real
// "server-only" package's runtime guard would throw on import. This stub
// is aliased in vitest.config.ts so server-only modules remain importable
// in unit tests without weakening the guard in the actual app build.
export {};
