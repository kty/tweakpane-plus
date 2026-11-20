import { beforeEach, vi } from "vitest";

// The kit fetches a relative presets.json by default. Tests that care stub
// fetch themselves; everything else gets a quiet 404 instead of a real request.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("not found", { status: 404 })),
  );
});
