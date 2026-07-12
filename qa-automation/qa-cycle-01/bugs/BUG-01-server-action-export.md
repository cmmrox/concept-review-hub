# BUG-01 - Server action module exported a value

Status: Resolved

## Reproduction

Open a concept detail page after the initial page manager implementation.

## Expected

The page manager renders and its save action is callable.

## Actual

Next.js rejected the `use server` module because it exported an initial-state object in addition to async functions.

## Resolution

Moved the initial action-state value into the client component and kept only the async action plus erased TypeScript types in the server-action module.
