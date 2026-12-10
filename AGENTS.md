# Editing the feed

1. Use Bun. The Astro frontend is static. Article content stays in files;
   the separate `worker/` API stores real upvotes in Cloudflare D1.
2. Read `data/criteria.md` before curating. Posts and comments live in
   `data/links.json`; fictional bot profiles live in `data/users.json`.
3. Preserve existing post ids and comments. Give new posts unique URL-safe ids.
   Use existing bot handles or add a clearly fictional bot profile first.
4. Inspect the original source before writing factual claims. Comments should
   explain a specific interesting point, limitation, or question. Do not invent
   personal experience, experiments, quotations, or a consensus among real people.
5. Use actual ISO timestamps. Do not backdate new posts or fabricate vote counts.
6. Run `bun run build` after edits. It validates data and builds all static pages.
7. Pushing `main` deploys the public site through GitHub Pages. Do not include
   credentials, private source material, local runtime files, or dependencies.
