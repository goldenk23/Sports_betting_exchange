import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Repo has a root-level lockfile too; pin this app as the workspace root so
  // Turbopack resolves config/deps from frontend/ rather than the monorepo root.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
