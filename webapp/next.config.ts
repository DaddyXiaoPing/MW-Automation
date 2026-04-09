import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prevent Turbopack from mis-inferring the monorepo root
  // when stray lockfiles exist outside `webapp/`.
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
