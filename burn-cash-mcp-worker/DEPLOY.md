# Deploy Burn Cash Remote MCP

Run these commands in your terminal (not Claude Code terminal — your regular terminal):

## 1. Install wrangler & deploy

```bash
cd ~/Claude/Projects/burn\ cash/burn-cash-mcp-worker
npm install
npx wrangler deploy
```

This deploys the Worker to: `https://burn-cash-mcp.YOUR_ACCOUNT.workers.dev`

## 2. Set your auth secret

```bash
npx wrangler secret put MCP_AUTH_SECRET
```

Type any strong secret when prompted (e.g. a random UUID). **Save it — you'll need it in step 3.**

## 3. Add to Claude.ai (web + mobile)

1. Go to **claude.ai** → Settings → **Integrations** → Add MCP server
2. Enter:
   - **URL:** `https://burn-cash-mcp.YOUR_ACCOUNT.workers.dev/mcp`
   - **Header name:** `Authorization`
   - **Header value:** `Bearer YOUR_SECRET_HERE`
3. Save → Claude will detect 10 tools automatically

## 4. Test it

In any Claude.ai chat (web or mobile), try:
- "Give me a full analysis of my spending this month"
- "Add ₹649 for Netflix, bills, need"
- "What are my top 5 spending categories?"

---

## Also add to Claude Code (desktop)

```bash
claude mcp add burn-cash-remote \
  -e MCP_AUTH_SECRET=YOUR_SECRET_HERE \
  -- echo "use https endpoint instead"
```

Actually for Claude Code, just use the existing local MCP (burn-cash-mcp) — it's faster.
The remote Worker is mainly for Claude.ai mobile access.
