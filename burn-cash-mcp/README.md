# Burn Cash MCP Server

Connect Claude to your Burn Cash Cloudflare D1 database for analysis, queries, and writing expenses.

## Setup

### 1. Install dependencies
```bash
cd burn-cash-mcp
npm install
npm run build
```

### 2. Get your credentials
- **Account ID**: Cloudflare dashboard → right sidebar → "Account ID"
- **API Token**: dash.cloudflare.com → My Profile → API Tokens → Create Token
  - Template: "Edit Cloudflare Workers"
  - Add permission: Account → D1 → Edit
- **Database ID**: Already pre-filled (`8b901fbe-b9f5-4961-a193-a18fc6c252e2`)

### 3. Add to Claude Code
```bash
claude mcp add burn-cash \
  -e CF_ACCOUNT_ID=your_account_id \
  -e CF_API_TOKEN=your_api_token \
  -e CF_D1_DATABASE_ID=8b901fbe-b9f5-4961-a193-a18fc6c252e2 \
  -- node /Users/manavladha/Claude/Projects/burn\ cash/burn-cash-mcp/dist/index.js
```

## Available Tools

| Tool | Description |
|------|-------------|
| `run_sql` | Run any SELECT query against the DB |
| `get_monthly_summary` | Spending totals + budget health |
| `get_expenses` | List expenses with filters |
| `get_spending_trends` | Month-over-month trends |
| `get_budget_health` | Budget vs actual per category |
| `get_emi_overview` | All EMIs with progress |
| `get_recurring_overview` | Active subscriptions + total |
| `get_splits_outstanding` | Who owes you what |
| `add_expense` | Create a new expense |
| `get_full_analysis` | Everything in one call |

## Example prompts once connected

- "Analyse my spending for June 2025"
- "Which categories am I overspending on?"
- "What's my total monthly fixed commitment between EMIs and subscriptions?"
- "Add ₹649 for Netflix, category bills, bucket need"
- "Show me my top 5 impulse purchases this month"
- "Compare my spending across the last 6 months"
- "How much do people owe me in splits?"
