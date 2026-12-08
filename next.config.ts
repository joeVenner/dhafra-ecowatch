import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The role panels moved into the staff console (8 Dec); old links and bookmarks still land.
  redirects() {
    return [
      { source: "/admin", destination: "/console", permanent: false },
      { source: "/supervise", destination: "/console/review", permanent: false },
      { source: "/work", destination: "/console/work", permanent: false },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
