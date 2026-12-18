import { globSync } from "node:fs";
import { defineConfig } from "vitest/config";

const projects = ["packages/*", "apps/*"];

// Vitest refuses to start when `projects` matches nothing. Until the first
// package exists, omit `projects` so `vitest run` exits 0 (passWithNoTests).
const hasProjects = projects.some((glob) => globSync(glob).length > 0);

export default defineConfig({
  test: {
    ...(hasProjects ? { projects } : {}),
    passWithNoTests: true,
  },
});
