import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // Pin tracing to this project so an ancestor package-lock.json (monorepo, CI
  // checkout, nested folder) can never move server.js into a sub-folder.
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  // Unpublished research is kept outside this repository. If someone has a local copy,
  // it must still never be copied into a deployment.
  outputFileTracingExcludes: { "/**": ["./data/private/**"] },
  // The published edition of the Khoji research is read by the server when a page is asked for.
  outputFileTracingIncludes: { "/dictionary": ["./data/dictionary-public/words.gz"], "/dictionary/**": ["./data/dictionary-public/words.gz"], "/api/dictionary": ["./data/dictionary-public/words.gz"], "/api/dictionary/**": ["./data/dictionary-public/words.gz"], "/": ["./data/gurus-public/edition.json"], "/sikhstacks": ["./data/gurus-public/edition.json"], "/gurus": ["./data/gurus-public/edition.json"], "/gurus/**": ["./data/gurus-public/edition.json"], "/api/gurus": ["./data/gurus-public/edition.json"], "/khoji/**": ["./data/khoji-public/dataset.json", "./data/gurus-public/edition.json"], "/khoji": ["./data/khoji-public/dataset.json", "./data/gurus-public/edition.json"], "/api/khoji/one": ["./data/khoji-public/dataset.json", "./data/gurus-public/edition.json"], "/api/khoji/desk": ["./data/khoji-public/dataset.json", "./data/gurus-public/edition.json"], "/api/khoji/public-search": ["./data/khoji-public/dataset.json"], "/api/founder/papers": ["./data/khoji-public/dataset.json"], "/api/founder/papers/[slug]": ["./data/khoji-public/dataset.json"], "/sikhstacks/papers/[slug]/pdf": ["./assets/paper-fonts/*"] },
  // The PDF writer reads its own files from disk, so it is not bundled.
  serverExternalPackages: ["pdfkit"],
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      canvas: false,
    };
    return config;
  },
  // Old addresses that moved when the site was simplified (see lib/legacy-links.ts for the full list and tests).
  // Config redirects send a relative Location, so the visitor stays on the exact host they used, and Next.js
  // carries every query parameter across (including repeated ones). Temporary (307): the change stays reversible.
  // /write and /auth are handled by their own server pages, which also keep every parameter.
  async redirects() {
    // Pages closed for the reading-first release: lib/closed-pages.json.
    const closed = JSON.parse(readFileSync(new URL("./lib/closed-pages.json", import.meta.url), "utf8"));
    const tab = (value) => [{ type: "query", key: "tab", value }];
    const article = [{ type: "query", key: "article", value: "(?<slug>[^/]+)" }];
    return [
      { source: "/", has: article, destination: "/sikhstacks/:slug", permanent: false },
      { source: "/sangat", has: article, destination: "/sikhstacks/:slug", permanent: false },
      { source: "/publications", has: article, destination: "/sikhstacks/:slug", permanent: false },
      { source: "/publications", has: [{ type: "query", key: "compose" }], destination: "/studio", permanent: false },
      { source: "/", has: tab("(?:lounge|sikhinterest)"), destination: "/sangat", permanent: false },
      { source: "/", has: tab("sikhstacks"), destination: "/sikhstacks", permanent: false },
      { source: "/sangat", has: tab("sikhstacks"), destination: "/sikhstacks", permanent: false },
      ...Object.entries(closed).map(([source, destination]) => ({ source, destination, permanent: false })),
    ];
  },
  async headers() {
    const digitisationCsp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
      "worker-src 'self' blob:",
      "connect-src 'self' data: blob: https://*.googleapis.com https://*.firebaseio.com https://api.banidb.com https://*.archive.org http://127.0.0.1:8080 http://127.0.0.1:9099",
      "img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org https://archive.org https://*.archive.org https://*.googleusercontent.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; ");

    return [
      {
        source: "/digitisation",
        headers: [
          {
            key: "Content-Security-Policy",
            value: digitisationCsp,
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
