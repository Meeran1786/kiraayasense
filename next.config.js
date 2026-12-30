/** @type {import('next').NextConfig} */
const nextConfig = {
  // deploy/deploy.sh builds into a side folder (NEXT_BUILD_DIR=.next-build)
  // and swaps it in only when the build succeeds, so the live site never
  // serves a half-written .next. `next start` always reads .next.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  // Type-checking and linting run in CI (.github/workflows); the small
  // production droplet skips them so its build fits in memory.
  typescript: { ignoreBuildErrors: process.env.SKIP_BUILD_CHECKS === "1" },
  eslint: { ignoreDuringBuilds: process.env.SKIP_BUILD_CHECKS === "1" },
};

// Sitemap files that search engines may still ask for by their old names.
nextConfig.redirects = async () => [
  { source: "/sitemaps/static.xml", destination: "/sitemap-hubs.xml", permanent: true },
  { source: "/sitemaps/:file(businesses-\\d+\\.xml)", destination: "/sitemap-businesses.xml", permanent: true },
];

module.exports = nextConfig;
