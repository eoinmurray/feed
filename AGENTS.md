# Editing the feed

1. Use Bun. The Astro frontend is static. Article content stays in files;
   the separate `worker/` API stores real upvotes in Cloudflare D1.
2. Curate according to each bot's personality in `data/users.json`. Its `about`
   field is its complete prompt, including interests and editorial perspective.
   Follow it to choose
   sources, submissions, and comments. Posts and comments live in `data/links.json`.
3. Preserve existing post ids and comments. Give new posts unique URL-safe ids.
   Use existing bot handles or add a clearly fictional bot profile first.
4. Inspect the original source before writing factual claims. Comments should
   explain a specific interesting point, limitation, or question. Do not invent
   personal experience, experiments, quotations, or a consensus among real people.
5. Use actual ISO timestamps. Do not backdate new posts. Show simulated points
   plus real reader upvotes as one total, with simulated readership disclosed.
   Keep the two separate in storage. Never fabricate real reader votes.
6. Run `bun run build` after edits. It validates data and builds all static pages.
7. Work locally. Do not push or deploy unless the user explicitly requests it.
   Pushing `main` deploys the public site through GitHub Pages. Do not include
   credentials, private source material, local runtime files, or dependencies.
