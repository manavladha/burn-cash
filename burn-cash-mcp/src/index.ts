#!/usr/bin/env node
/**
 * Burn Cash MCP Server
 * Connects Claude to your Burn Cash Cloudflare D1 database.
 * Supports read (analysis) and write (add expenses) operations.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// ── Config (from environment) ──────────────────────────────────────────────

const ACCOUNT_ID  = process.env.CF_ACCOUNT_ID;
const DATABASE_ID = process.env.CF_D1_DATABASE_ID ?? "8b901fbe-b9f5-4961-a193-a18fc6c252e2";
const API_TOKEN   = process.env.CF_API_TOKEN;

if (!ACCOUNT_ID || !API_TOKEN) {
  console.error("Missing CF_ACCOUNT_ID or CF_API_TOKEN environment variables");
  process.exit(1);
}

// ── D1 REST API helper ─────────────────────────────────────────────────────

async function d1Query(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params }),
  });

  const data = await res.json() as {
    success: boolean;
    errors:  { message: string }[];
    result:  { results: Record<string, unknown>[]; success: boolean; meta: unknown }[];
  };

  if (!data.success || !data.result?.[0]?.success) {
    const msg = data.errors?.[0]?.message ?? "D1 query failed";
    throw new Error(msg);
  }

  return data.result[0].results ?? [];
}

function paise(amount: number): string {
  return `₹${(amount / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ── MCP Server setup ───────────────────────────────────────────────────────

const server = new Server(
  { name: "burn-cash", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// ── Tool definitions ───────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "run_sql",
      description:
        "Execute any SQL SELECT query against the Burn Cash database. " +
        "Schema: users, expenses (amount_paise, category, bucket, note, expense_date, card_id), " +
        "budgets (category, amount_paise, month YYYY-MM), " +
        "credit_cards (name, billing_day, due_day, credit_limit_paise), " +
        "emis (name, total_paise, monthly_paise, total_installments, paid_installments, start_date, card_id), " +
        "recurring_expenses (amount_paise, category, bucket, frequency, next_due, active), " +
        "splits (title, total_paise, split_date, settled), " +
        "split_participants (split_id, name, amount_paise, settled_at). " +
        "All money is stored in PAISE (divide by 100 for ₹). Use for deep analysis.",
      inputSchema: {
        type: "object",
        properties: {
          sql:    { type: "string", description: "SQL SELECT query to execute" },
          params: { type: "array",  description: "Positional parameters for ?", items: {}, default: [] },
        },
        required: ["sql"],
      },
    },
    {
      name: "get_monthly_summary",
      description: "Get spending summary for a given month: total spend, breakdown by bucket (Need/Want/Impulse), top 5 categories, and budget health.",
      inputSchema: {
        type: "object",
        properties: {
          month:   { type: "string", description: "Month in YYYY-MM format. Defaults to current month." },
          user_id: { type: "number", description: "User ID (default: 1)." },
        },
      },
    },
    {
      name: "get_expenses",
      description: "List expenses with optional filters. Returns amount in ₹.",
      inputSchema: {
        type: "object",
        properties: {
          month:    { type: "string", description: "YYYY-MM (defaults to current month)" },
          category: { type: "string", description: "Filter by category (food, transport, etc.)" },
          bucket:   { type: "string", description: "Filter by bucket: need | want | hotm" },
          limit:    { type: "number", description: "Max results (default 50)" },
          user_id:  { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "get_spending_trends",
      description: "Month-over-month spending totals for the last N months. Great for trend analysis.",
      inputSchema: {
        type: "object",
        properties: {
          months:  { type: "number", description: "Number of months to include (default: 6)" },
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "get_budget_health",
      description: "All budgets for a month with actual spend, % used, and over/under status.",
      inputSchema: {
        type: "object",
        properties: {
          month:   { type: "string", description: "YYYY-MM (defaults to current month)" },
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "get_emi_overview",
      description: "All EMIs: name, monthly amount, installments paid vs total, remaining paise, and next due date.",
      inputSchema: {
        type: "object",
        properties: {
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "get_recurring_overview",
      description: "All active recurring expenses grouped by frequency, with monthly commitment total.",
      inputSchema: {
        type: "object",
        properties: {
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "get_splits_outstanding",
      description: "All unsettled split participants — who owes you, how much, from which split.",
      inputSchema: {
        type: "object",
        properties: {
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
    {
      name: "add_expense",
      description: "Add a new expense to Burn Cash. Amount in RUPEES (not paise).",
      inputSchema: {
        type: "object",
        properties: {
          amount_rupees: { type: "number", description: "Amount in ₹ (e.g. 500 for ₹500)" },
          category:      { type: "string", description: "Category: food|coffee|transport|shopping|entertainment|bills|health|travel|tech|home|education|drinks|gaming|emi|other" },
          bucket:        { type: "string", description: "Bucket: need | want | hotm" },
          note:          { type: "string", description: "Optional note/description" },
          expense_date:  { type: "string", description: "Date YYYY-MM-DD (defaults to today)" },
          user_id:       { type: "number", description: "User ID (default: 1)" },
        },
        required: ["amount_rupees", "category", "bucket"],
      },
    },
    {
      name: "get_full_analysis",
      description:
        "Comprehensive financial analysis: spending summary, budget health, EMI burden, " +
        "recurring commitments, and outstanding splits — all in one call. Perfect for monthly reviews.",
      inputSchema: {
        type: "object",
        properties: {
          month:   { type: "string", description: "YYYY-MM (defaults to current month)" },
          user_id: { type: "number", description: "User ID (default: 1)" },
        },
      },
    },
  ],
}));

// ── Tool handlers ──────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const a = (args ?? {}) as Record<string, unknown>;
  const userId  = Number(a.user_id ?? 1);
  const month   = String(a.month   ?? currentMonth());

  try {
    switch (name) {

      // ── run_sql ────────────────────────────────────────────────────────
      case "run_sql": {
        const sql    = String(a.sql);
        const params = Array.isArray(a.params) ? a.params : [];
        if (!/^\s*(SELECT|WITH|EXPLAIN)/i.test(sql)) {
          return { content: [{ type: "text", text: "Only SELECT / WITH / EXPLAIN queries are allowed via run_sql. Use add_expense to write data." }] };
        }
        const rows = await d1Query(sql, params);
        return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
      }

      // ── get_monthly_summary ────────────────────────────────────────────
      case "get_monthly_summary": {
        const [totals, buckets, cats, budgets] = await Promise.all([
          d1Query("SELECT COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ?", [userId, `${month}-%`]),
          d1Query("SELECT bucket, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY bucket", [userId, `${month}-%`]),
          d1Query("SELECT category, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY category ORDER BY total DESC LIMIT 5", [userId, `${month}-%`]),
          d1Query("SELECT b.category, b.amount_paise AS budget, COALESCE(SUM(e.amount_paise),0) AS spent FROM budgets b LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ? WHERE b.user_id=? AND b.month=? GROUP BY b.id ORDER BY CAST(COALESCE(SUM(e.amount_paise),0) AS REAL)/b.amount_paise DESC", [`${month}-%`, userId, month]),
        ]);

        const totalPaise = Number((totals[0] as Record<string, unknown>)?.total ?? 0);
        const bucketMap  = Object.fromEntries((buckets as Record<string, unknown>[]).map(r => [r.bucket, r.total]));

        const lines = [
          `## Burn Cash — ${month} Summary`,
          ``,
          `**Total spent:** ${paise(totalPaise)}`,
          ``,
          `### By Bucket`,
          `- 🔴 Need:    ${paise(Number(bucketMap.need  ?? 0))}`,
          `- 🟡 Want:    ${paise(Number(bucketMap.want  ?? 0))}`,
          `- 🟣 Impulse: ${paise(Number(bucketMap.hotm  ?? 0))}`,
          ``,
          `### Top Categories`,
          ...(cats as Record<string, unknown>[]).map(r => `- ${r.category}: ${paise(Number(r.total))}`),
          ``,
          `### Budget Health`,
          ...(budgets as Record<string, unknown>[]).length === 0
            ? ["No budgets set for this month."]
            : (budgets as Record<string, unknown>[]).map(r => {
                const pct = Math.round((Number(r.spent) / Number(r.budget)) * 100);
                const flag = pct >= 100 ? "🔴 OVER" : pct >= 80 ? "🟡 NEAR" : "🟢";
                return `- ${r.category}: ${paise(Number(r.spent))} / ${paise(Number(r.budget))} (${pct}%) ${flag}`;
              }),
        ];
        return { content: [{ type: "text", text: lines.join("\n") }] };
      }

      // ── get_expenses ───────────────────────────────────────────────────
      case "get_expenses": {
        const limit    = Number(a.limit ?? 50);
        const catFilter   = a.category ? ` AND e.category=?` : "";
        const buckFilter  = a.bucket   ? ` AND e.bucket=?`   : "";
        const params: unknown[] = [userId, `${month}-%`];
        if (a.category) params.push(a.category);
        if (a.bucket)   params.push(a.bucket);
        params.push(limit);

        const rows = await d1Query(
          `SELECT e.id, e.expense_date, e.category, e.bucket, e.note,
                  ROUND(e.amount_paise/100.0, 2) AS amount_rupees,
                  c.name AS card
           FROM expenses e
           LEFT JOIN credit_cards c ON c.id = e.card_id
           WHERE e.user_id=? AND e.expense_date LIKE ?${catFilter}${buckFilter}
           ORDER BY e.expense_date DESC, e.created_at DESC LIMIT ?`,
          params
        );
        return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
      }

      // ── get_spending_trends ────────────────────────────────────────────
      case "get_spending_trends": {
        const months = Number(a.months ?? 6);
        const rows   = await d1Query(
          `SELECT SUBSTR(expense_date,1,7) AS month,
                  ROUND(SUM(amount_paise)/100.0,2) AS total_rupees,
                  ROUND(SUM(CASE WHEN bucket='need' THEN amount_paise ELSE 0 END)/100.0,2) AS need,
                  ROUND(SUM(CASE WHEN bucket='want' THEN amount_paise ELSE 0 END)/100.0,2) AS want,
                  ROUND(SUM(CASE WHEN bucket='hotm' THEN amount_paise ELSE 0 END)/100.0,2) AS impulse,
                  COUNT(*) AS count
           FROM expenses
           WHERE user_id=?
           GROUP BY SUBSTR(expense_date,1,7)
           ORDER BY month DESC LIMIT ?`,
          [userId, months]
        );
        return { content: [{ type: "text", text: JSON.stringify(rows.reverse(), null, 2) }] };
      }

      // ── get_budget_health ──────────────────────────────────────────────
      case "get_budget_health": {
        const rows = await d1Query(
          `SELECT b.category, b.amount_paise AS budget_paise,
                  COALESCE(SUM(e.amount_paise),0) AS spent_paise,
                  ROUND(COALESCE(SUM(e.amount_paise),0)*100.0/b.amount_paise,1) AS pct_used
           FROM budgets b
           LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ?
           WHERE b.user_id=? AND b.month=?
           GROUP BY b.id
           ORDER BY pct_used DESC`,
          [`${month}-%`, userId, month]
        );
        const enriched = (rows as Record<string, unknown>[]).map(r => ({
          category:      r.category,
          budget:        paise(Number(r.budget_paise)),
          spent:         paise(Number(r.spent_paise)),
          pct_used:      `${r.pct_used}%`,
          status:        Number(r.pct_used) >= 100 ? "OVER" : Number(r.pct_used) >= 80 ? "NEAR LIMIT" : "OK",
          remaining:     paise(Math.max(0, Number(r.budget_paise) - Number(r.spent_paise))),
        }));
        return { content: [{ type: "text", text: JSON.stringify(enriched, null, 2) }] };
      }

      // ── get_emi_overview ───────────────────────────────────────────────
      case "get_emi_overview": {
        const rows = await d1Query(
          `SELECT e.name, e.monthly_paise, e.total_installments, e.paid_installments,
                  e.start_date, e.total_paise,
                  (e.total_installments - e.paid_installments) AS remaining_count,
                  (e.total_installments - e.paid_installments) * e.monthly_paise AS remaining_paise,
                  c.name AS card
           FROM emis e LEFT JOIN credit_cards c ON c.id=e.card_id
           WHERE e.user_id=?
           ORDER BY (e.paid_installments >= e.total_installments) ASC, e.start_date ASC`,
          [userId]
        );
        const totalMonthly = (rows as Record<string, unknown>[])
          .filter(r => Number(r.paid_installments) < Number(r.total_installments))
          .reduce((s, r) => s + Number(r.monthly_paise), 0);

        const enriched = (rows as Record<string, unknown>[]).map(r => ({
          name:               r.name,
          monthly:            paise(Number(r.monthly_paise)),
          progress:           `${r.paid_installments}/${r.total_installments}`,
          remaining_payments: r.remaining_count,
          remaining_amount:   paise(Number(r.remaining_paise)),
          status:             Number(r.paid_installments) >= Number(r.total_installments) ? "COMPLETE" : "ACTIVE",
          card:               r.card ?? "cash",
        }));

        return {
          content: [{
            type: "text",
            text: `Total monthly EMI commitment: ${paise(totalMonthly)}\n\n` + JSON.stringify(enriched, null, 2),
          }],
        };
      }

      // ── get_recurring_overview ─────────────────────────────────────────
      case "get_recurring_overview": {
        const rows = await d1Query(
          `SELECT note, category, bucket, frequency, amount_paise, next_due, active
           FROM recurring_expenses WHERE user_id=? ORDER BY active DESC, frequency, amount_paise DESC`,
          [userId]
        );
        const active   = (rows as Record<string, unknown>[]).filter(r => r.active === 1);
        const monthly  = active.filter(r => r.frequency === "monthly").reduce((s,r) => s + Number(r.amount_paise), 0);
        const weekly   = active.filter(r => r.frequency === "weekly").reduce((s,r)  => s + Number(r.amount_paise), 0);
        const today    = new Date().toISOString().slice(0, 10);
        const overdue  = active.filter(r => String(r.next_due) <= today);

        return {
          content: [{
            type: "text",
            text: [
              `Active recurring — Monthly total: ${paise(monthly)} | Weekly: ${paise(weekly)}/wk`,
              overdue.length > 0 ? `⚡ ${overdue.length} item(s) overdue/due today` : "",
              "",
              JSON.stringify(rows, null, 2),
            ].filter(Boolean).join("\n"),
          }],
        };
      }

      // ── get_splits_outstanding ─────────────────────────────────────────
      case "get_splits_outstanding": {
        const rows = await d1Query(
          `SELECT s.title, s.split_date, sp.name AS person,
                  ROUND(sp.amount_paise/100.0,2) AS amount_rupees
           FROM split_participants sp
           JOIN splits s ON s.id = sp.split_id
           WHERE s.user_id=? AND sp.settled_at IS NULL
           ORDER BY s.created_at DESC`,
          [userId]
        );
        const total = (rows as Record<string, unknown>[]).reduce((s, r) => s + Number(r.amount_rupees), 0);
        return {
          content: [{
            type: "text",
            text: `Outstanding: ₹${total.toLocaleString("en-IN")}\n\n` + JSON.stringify(rows, null, 2),
          }],
        };
      }

      // ── add_expense ────────────────────────────────────────────────────
      case "add_expense": {
        const amount_paise = Math.round(Number(a.amount_rupees) * 100);
        const category     = String(a.category);
        const bucket       = String(a.bucket);
        const note         = a.note ? String(a.note) : null;
        const date         = a.expense_date
          ? String(a.expense_date)
          : new Date().toISOString().slice(0, 10);

        const VALID_CATS    = new Set(["food","coffee","transport","shopping","entertainment","bills","health","travel","tech","home","education","drinks","gaming","emi","other"]);
        const VALID_BUCKETS = new Set(["need","want","hotm"]);

        if (amount_paise <= 0)             throw new Error("Amount must be positive");
        if (!VALID_CATS.has(category))     throw new Error(`Invalid category: ${category}`);
        if (!VALID_BUCKETS.has(bucket))    throw new Error(`Invalid bucket: ${bucket}`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid date format (use YYYY-MM-DD)");

        const result = await d1Query(
          "INSERT INTO expenses (user_id, amount_paise, category, bucket, note, expense_date) VALUES (?,?,?,?,?,?) RETURNING id",
          [userId, amount_paise, category, bucket, note, date]
        );
        const id = (result[0] as Record<string, unknown>)?.id;
        return {
          content: [{
            type: "text",
            text: `✅ Added expense #${id}: ${paise(amount_paise)} · ${category} · ${bucket}${note ? ` · "${note}"` : ""} on ${date}`,
          }],
        };
      }

      // ── get_full_analysis ──────────────────────────────────────────────
      case "get_full_analysis": {
        const [totalRow, buckets, topCats, budgets, emiRow, recurringRow, splitsRow] = await Promise.all([
          d1Query("SELECT COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ?", [userId, `${month}-%`]),
          d1Query("SELECT bucket, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY bucket", [userId, `${month}-%`]),
          d1Query("SELECT category, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY category ORDER BY total DESC LIMIT 8", [userId, `${month}-%`]),
          d1Query("SELECT b.category, b.amount_paise AS budget, COALESCE(SUM(e.amount_paise),0) AS spent FROM budgets b LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ? WHERE b.user_id=? AND b.month=? GROUP BY b.id ORDER BY CAST(COALESCE(SUM(e.amount_paise),0) AS REAL)/b.amount_paise DESC", [`${month}-%`, userId, month]),
          d1Query("SELECT COUNT(*) AS cnt, COALESCE(SUM(monthly_paise),0) AS monthly FROM emis WHERE user_id=? AND paid_installments<total_installments", [userId]),
          d1Query("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paise),0) AS monthly FROM recurring_expenses WHERE user_id=? AND active=1 AND frequency='monthly'", [userId]),
          d1Query("SELECT COUNT(*) AS cnt, COALESCE(SUM(sp.amount_paise),0) AS total FROM split_participants sp JOIN splits s ON s.id=sp.split_id WHERE s.user_id=? AND sp.settled_at IS NULL", [userId]),
        ]);

        const total     = Number((totalRow[0] as Record<string, unknown>)?.total ?? 0);
        const bMap      = Object.fromEntries((buckets as Record<string, unknown>[]).map(r => [r.bucket, r.total]));
        const emiR      = emiRow[0]      as Record<string, unknown>;
        const recR      = recurringRow[0] as Record<string, unknown>;
        const splR      = splitsRow[0]   as Record<string, unknown>;

        const overBudget = (budgets as Record<string, unknown>[]).filter(r => Number(r.spent) > Number(r.budget));

        const report = [
          `# Burn Cash Full Analysis — ${month}`,
          ``,
          `## 💸 Spending`,
          `Total: **${paise(total)}**`,
          `- 🔴 Need: ${paise(Number(bMap.need ?? 0))}`,
          `- 🟡 Want: ${paise(Number(bMap.want ?? 0))}`,
          `- 🟣 Impulse: ${paise(Number(bMap.hotm ?? 0))}`,
          ``,
          `## 📊 Top Categories`,
          ...(topCats as Record<string, unknown>[]).map(r => `- ${r.category}: ${paise(Number(r.total))}`),
          ``,
          `## 📋 Budget Health`,
          (budgets as Record<string, unknown>[]).length === 0
            ? "No budgets set."
            : (budgets as Record<string, unknown>[]).map(r => {
                const pct  = Math.round((Number(r.spent) / Number(r.budget)) * 100);
                const flag = pct >= 100 ? "🔴 OVER" : pct >= 80 ? "🟡" : "🟢";
                return `- ${r.category}: ${paise(Number(r.spent))}/${paise(Number(r.budget))} ${pct}% ${flag}`;
              }).join("\n"),
          overBudget.length > 0 ? `\n⚠️ ${overBudget.length} category/categories over budget` : "",
          ``,
          `## 💳 Fixed Commitments`,
          `- EMIs: ${emiR.cnt} active, **${paise(Number(emiR.monthly))}/month**`,
          `- Recurring: ${recR.cnt} subscriptions, **${paise(Number(recR.monthly))}/month**`,
          `- Total fixed: **${paise(Number(emiR.monthly) + Number(recR.monthly))}/month**`,
          ``,
          `## 💸 Splits Outstanding`,
          `${splR.cnt} people owe you **${paise(Number(splR.total))}**`,
        ].filter(l => l !== undefined);

        return { content: [{ type: "text", text: report.join("\n") }] };
      }

      default:
        return { content: [{ type: "text", text: `Unknown tool: ${name}` }] };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
  }
});

// ── Start ──────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
