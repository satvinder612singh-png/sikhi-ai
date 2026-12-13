import { defineConfig } from "vite";
import path from "node:path";
const root = path.resolve(__dirname, "../..");
const stub = (f: string) => path.resolve(__dirname, "stubs", f);
export default defineConfig({
  root: __dirname,
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: [
    { find: "next/link", replacement: stub("next-link.tsx") },
    { find: "next/navigation", replacement: stub("next-navigation.ts") },
    { find: "next/dynamic", replacement: stub("next-dynamic.tsx") },
    { find: "@/lib/admin-command", replacement: stub("admin-command.ts") },
    { find: /^@\//, replacement: root + "/" },
  ] },
  build: { outDir: path.resolve(__dirname, "dist"), emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve(__dirname, "index.html") } },
  define: { "process.env.NODE_ENV": '"production"' },
});
