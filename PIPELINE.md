# Auto Pipeline Instructions
When I give you a requirement, follow these steps IN ORDER. 
Do not ask me questions. Make decisions yourself. Tell me only when done or if something is truly blocked.
## Step 1 — PM (Think & Plan)
- Analyze the requirement deeply
- Write `pipeline/1_pm_brief.md` with: problem statement, user stories, acceptance criteria, scope, risks
## Step 2 — Design
- Read the PM brief
- Write `pipeline/2_design_spec.md` with: components, layout, interactions, edge cases
## Step 3 — Develop
- Read PM brief + design spec
- Write and edit the actual code files in the project
- Run the app locally to verify it works (`npm run dev` or equivalent)
- Fix any errors before moving on
## Step 4 — QA
- Write `pipeline/4_qa_results.md`
- Run existing tests (`npm test`)
- Do a manual check of the running app
- List any bugs found and fix them
## Step 5 — Deploy
- Run `git add . && git commit -m "[requirement summary]" && git push`
- Cloudflare Pages auto-deploys on push — live at `https://burn-cash.pages.dev`
- Confirm the live URL works
## Done
- Tell me: "✅ Deployed: [live URL]" and a 3-line summary of what was built
