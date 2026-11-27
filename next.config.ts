import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Week 1 linked to /patients/[id]; the brief's details page lives at /patient/[id].
    return [{ source: "/patients/:id", destination: "/patient/:id", permanent: false }];
  },
};

export default nextConfig;
