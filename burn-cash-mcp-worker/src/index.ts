/**
 * Burn Cash — Remote MCP Server (Cloudflare Worker)
 *
 * Implements MCP Streamable HTTP protocol so Claude.ai (web + mobile) can
 * read and write your Burn Cash data from any device.
 *
 * Auth: Bearer token via Authorization header.
 * Set your secret: wrangler secret put MCP_AUTH_SECRET
 */

// ── Types ──────────────────────────────────────────────────────────────────

export interface Env {
  DB:               D1Database;
  MCP_AUTH_SECRET?: string;  // set via: wrangler secret put MCP_AUTH_SECRET
}

interface JsonRpcRequest {
  jsonrpc: '2.0';
  method:  string;
  params?: Record<string, unknown>;
  id?:     string | number | null;
}

// ── CORS / helpers ─────────────────────────────────────────────────────────

const CORS: HeadersInit = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, mcp-session-id, Accept',
  'Access-Control-Max-Age':       '86400',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

function rpcOk(id: string | number | null | undefined, result: unknown): Response {
  return json({ jsonrpc: '2.0', id: id ?? null, result });
}

function rpcErr(id: string | number | null | undefined, code: number, message: string): Response {
  return json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
}

function paise(amount: number): string {
  return `₹${(amount / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// ── Tool definitions ───────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'run_sql',
    description:
      'Execute any SQL SELECT/WITH/EXPLAIN query against the Burn Cash database. ' +
      'Schema: users, expenses (amount_paise, category, bucket, note, expense_date, card_id), ' +
      'budgets (category, amount_paise, month YYYY-MM-01), ' +
      'credit_cards (name, billing_day, due_day, credit_limit_paise), ' +
      'emis (name, total_paise, monthly_paise, total_installments, paid_installments, start_date, card_id), ' +
      'recurring_expenses (amount_paise, category, bucket, frequency, next_due, active), ' +
      'splits (title, total_paise, split_date), ' +
      'split_participants (split_id, name, amount_paise, settled_at). ' +
      'All money stored in PAISE (÷100 for ₹).',
    inputSchema: {
      type: 'object',
      properties: {
        sql:    { type: 'string', description: 'SQL SELECT/WITH/EXPLAIN query' },
        params: { type: 'array',  items: {}, description: 'Positional ? params', default: [] },
      },
      required: ['sql'],
    },
  },
  {
    name: 'get_monthly_summary',
    description: 'Total spend for a month, breakdown by Need/Want/Impulse buckets, top 5 categories, budget health.',
    inputSchema: {
      type: 'object',
      properties: {
        month:   { type: 'string', description: 'YYYY-MM (default: current month)' },
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_expenses',
    description: 'List expenses with optional filters. Returns amount in ₹.',
    inputSchema: {
      type: 'object',
      properties: {
        month:    { type: 'string', description: 'YYYY-MM (default: current month)' },
        category: { type: 'string', description: 'Filter by category' },
        bucket:   { type: 'string', description: 'Filter by bucket: need | want | hotm' },
        limit:    { type: 'number', description: 'Max rows (default: 50)' },
        user_id:  { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_spending_trends',
    description: 'Month-over-month spending totals for the last N months.',
    inputSchema: {
      type: 'object',
      properties: {
        months:  { type: 'number', description: 'How many months back (default: 6)' },
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_budget_health',
    description: 'All budgets for a month with actual spend, % used, and over/near/ok status.',
    inputSchema: {
      type: 'object',
      properties: {
        month:   { type: 'string', description: 'YYYY-MM (default: current month)' },
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_emi_overview',
    description: 'All EMIs: name, monthly amount, installments paid/total, remaining amount, card.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_recurring_overview',
    description: 'All active recurring expenses grouped by frequency, with monthly commitment total.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'get_splits_outstanding',
    description: 'All unsettled split participants — who owes you, how much, from which split.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
  {
    name: 'add_expense',
    description: 'Add a new expense. Amount in RUPEES (not paise).',
    inputSchema: {
      type: 'object',
      properties: {
        amount_rupees: { type: 'number', description: 'Amount in ₹ (e.g. 500 for ₹500)' },
        category:      { type: 'string', description: 'food|coffee|transport|shopping|entertainment|bills|health|travel|tech|home|education|drinks|gaming|emi|other' },
        bucket:        { type: 'string', description: 'need | want | hotm' },
        note:          { type: 'string', description: 'Optional description' },
        expense_date:  { type: 'string', description: 'YYYY-MM-DD (default: today)' },
        user_id:       { type: 'number', description: 'User ID (default: 1)' },
      },
      required: ['amount_rupees', 'category', 'bucket'],
    },
  },
  {
    name: 'get_full_analysis',
    description: 'Comprehensive overview: spend summary, budget health, EMI burden, recurring, splits — all in one call.',
    inputSchema: {
      type: 'object',
      properties: {
        month:   { type: 'string', description: 'YYYY-MM (default: current month)' },
        user_id: { type: 'number', description: 'User ID (default: 1)' },
      },
    },
  },
];

// ── Tool execution ─────────────────────────────────────────────────────────

async function executeTool(
  name:   string,
  args:   Record<string, unknown>,
  env:    Env,
): Promise<{ content: { type: string; text: string }[] }> {
  const userId = Number(args.user_id ?? 1);
  const month  = String(args.month   ?? currentMonth());

  const db = env.DB;

  switch (name) {

    // ── run_sql ────────────────────────────────────────────────────────────
    case 'run_sql': {
      const sql    = String(args.sql);
      const params = Array.isArray(args.params) ? args.params : [];
      if (!/^\s*(SELECT|WITH|EXPLAIN)/i.test(sql)) {
        return { content: [{ type: 'text', text: 'Only SELECT / WITH / EXPLAIN queries allowed. Use add_expense to write data.' }] };
      }
      const stmt   = db.prepare(sql);
      const result = await (params.length ? stmt.bind(...params) : stmt).all();
      return { content: [{ type: 'text', text: JSON.stringify(result.results, null, 2) }] };
    }

    // ── get_monthly_summary ────────────────────────────────────────────────
    case 'get_monthly_summary': {
      const pattern = `${month}-%`;
      const [totals, buckets, cats, budgets] = await Promise.all([
        db.prepare('SELECT COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ?').bind(userId, pattern).all(),
        db.prepare('SELECT bucket, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY bucket').bind(userId, pattern).all(),
        db.prepare('SELECT category, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY category ORDER BY total DESC LIMIT 5').bind(userId, pattern).all(),
        db.prepare(
          'SELECT b.category, b.amount_paise AS budget, COALESCE(SUM(e.amount_paise),0) AS spent FROM budgets b ' +
          'LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ? ' +
          'WHERE b.user_id=? AND b.month=? GROUP BY b.id ORDER BY CAST(COALESCE(SUM(e.amount_paise),0) AS REAL)/b.amount_paise DESC'
        ).bind(pattern, userId, month).all(),
      ]);

      type R = Record<string, unknown>;
      const totalPaise = Number((totals.results[0] as R)?.total ?? 0);
      const bMap       = Object.fromEntries((buckets.results as R[]).map(r => [r.bucket, r.total]));

      const lines = [
        `## Burn Cash — ${month} Summary`,
        '',
        `**Total spent:** ${paise(totalPaise)}`,
        '',
        '### By Bucket',
        `- 🔴 Need:    ${paise(Number(bMap.need  ?? 0))}`,
        `- 🟡 Want:    ${paise(Number(bMap.want  ?? 0))}`,
        `- 🟣 Impulse: ${paise(Number(bMap.hotm  ?? 0))}`,
        '',
        '### Top Categories',
        ...(cats.results as R[]).map(r => `- ${r.category}: ${paise(Number(r.total))}`),
        '',
        '### Budget Health',
        ...(budgets.results as R[]).length === 0
          ? ['No budgets set for this month.']
          : (budgets.results as R[]).map(r => {
              const pct  = Math.round((Number(r.spent) / Number(r.budget)) * 100);
              const flag = pct >= 100 ? '🔴 OVER' : pct >= 80 ? '🟡 NEAR' : '🟢';
              return `- ${r.category}: ${paise(Number(r.spent))} / ${paise(Number(r.budget))} (${pct}%) ${flag}`;
            }),
      ];
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    // ── get_expenses ───────────────────────────────────────────────────────
    case 'get_expenses': {
      const limit  = Number(args.limit ?? 50);
      const parts: string[] = ['e.user_id=?', 'e.expense_date LIKE ?'];
      const params: unknown[] = [userId, `${month}-%`];

      if (args.category) { parts.push('e.category=?'); params.push(args.category); }
      if (args.bucket)   { parts.push('e.bucket=?');   params.push(args.bucket); }
      params.push(limit);

      const result = await db.prepare(
        `SELECT e.id, e.expense_date, e.category, e.bucket, e.note,
                ROUND(e.amount_paise/100.0,2) AS amount_rupees, c.name AS card
         FROM expenses e LEFT JOIN credit_cards c ON c.id=e.card_id
         WHERE ${parts.join(' AND ')}
         ORDER BY e.expense_date DESC, e.id DESC LIMIT ?`
      ).bind(...params).all();

      return { content: [{ type: 'text', text: JSON.stringify(result.results, null, 2) }] };
    }

    // ── get_spending_trends ────────────────────────────────────────────────
    case 'get_spending_trends': {
      const months = Number(args.months ?? 6);
      const result = await db.prepare(
        `SELECT SUBSTR(expense_date,1,7) AS month,
                ROUND(SUM(amount_paise)/100.0,2)                                                   AS total_rupees,
                ROUND(SUM(CASE WHEN bucket='need' THEN amount_paise ELSE 0 END)/100.0,2)           AS need,
                ROUND(SUM(CASE WHEN bucket='want' THEN amount_paise ELSE 0 END)/100.0,2)           AS want,
                ROUND(SUM(CASE WHEN bucket='hotm' THEN amount_paise ELSE 0 END)/100.0,2)           AS impulse,
                COUNT(*) AS count
         FROM expenses WHERE user_id=?
         GROUP BY SUBSTR(expense_date,1,7)
         ORDER BY month DESC LIMIT ?`
      ).bind(userId, months).all();

      return { content: [{ type: 'text', text: JSON.stringify((result.results as unknown[]).reverse(), null, 2) }] };
    }

    // ── get_budget_health ──────────────────────────────────────────────────
    case 'get_budget_health': {
      const result = await db.prepare(
        `SELECT b.category, b.amount_paise AS budget_paise,
                COALESCE(SUM(e.amount_paise),0) AS spent_paise,
                ROUND(COALESCE(SUM(e.amount_paise),0)*100.0/b.amount_paise,1) AS pct_used
         FROM budgets b
         LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ?
         WHERE b.user_id=? AND b.month=?
         GROUP BY b.id ORDER BY pct_used DESC`
      ).bind(`${month}-%`, userId, month).all();

      type R = Record<string, unknown>;
      const enriched = (result.results as R[]).map(r => ({
        category:  r.category,
        budget:    paise(Number(r.budget_paise)),
        spent:     paise(Number(r.spent_paise)),
        pct_used:  `${r.pct_used}%`,
        status:    Number(r.pct_used) >= 100 ? 'OVER' : Number(r.pct_used) >= 80 ? 'NEAR LIMIT' : 'OK',
        remaining: paise(Math.max(0, Number(r.budget_paise) - Number(r.spent_paise))),
      }));
      return { content: [{ type: 'text', text: JSON.stringify(enriched, null, 2) }] };
    }

    // ── get_emi_overview ───────────────────────────────────────────────────
    case 'get_emi_overview': {
      const result = await db.prepare(
        `SELECT e.name, e.monthly_paise, e.total_installments, e.paid_installments,
                e.start_date, e.total_paise,
                (e.total_installments - e.paid_installments) AS remaining_count,
                (e.total_installments - e.paid_installments) * e.monthly_paise AS remaining_paise,
                c.name AS card
         FROM emis e LEFT JOIN credit_cards c ON c.id=e.card_id
         WHERE e.user_id=?
         ORDER BY (e.paid_installments >= e.total_installments) ASC, e.start_date ASC`
      ).bind(userId).all();

      type R = Record<string, unknown>;
      const rows = result.results as R[];
      const monthlyCommitment = rows
        .filter(r => Number(r.paid_installments) < Number(r.total_installments))
        .reduce((s, r) => s + Number(r.monthly_paise), 0);

      const enriched = rows.map(r => ({
        name:               r.name,
        monthly:            paise(Number(r.monthly_paise)),
        progress:           `${r.paid_installments}/${r.total_installments}`,
        remaining_payments: r.remaining_count,
        remaining_amount:   paise(Number(r.remaining_paise)),
        status:             Number(r.paid_installments) >= Number(r.total_installments) ? 'COMPLETE' : 'ACTIVE',
        card:               r.card ?? 'cash',
      }));

      return {
        content: [{
          type: 'text',
          text: `Total monthly EMI commitment: ${paise(monthlyCommitment)}\n\n${JSON.stringify(enriched, null, 2)}`,
        }],
      };
    }

    // ── get_recurring_overview ─────────────────────────────────────────────
    case 'get_recurring_overview': {
      const result = await db.prepare(
        `SELECT note, category, bucket, frequency, amount_paise, next_due, active
         FROM recurring_expenses WHERE user_id=?
         ORDER BY active DESC, frequency, amount_paise DESC`
      ).bind(userId).all();

      type R = Record<string, unknown>;
      const rows    = result.results as R[];
      const active  = rows.filter(r => r.active === 1);
      const monthly = active.filter(r => r.frequency === 'monthly').reduce((s, r) => s + Number(r.amount_paise), 0);
      const weekly  = active.filter(r => r.frequency === 'weekly').reduce((s, r)  => s + Number(r.amount_paise), 0);
      const today   = new Date().toISOString().slice(0, 10);
      const overdue = active.filter(r => String(r.next_due) <= today);

      return {
        content: [{
          type: 'text',
          text: [
            `Active recurring — Monthly total: ${paise(monthly)} | Weekly: ${paise(weekly)}/wk`,
            overdue.length > 0 ? `⚡ ${overdue.length} item(s) overdue / due today` : '',
            '',
            JSON.stringify(rows, null, 2),
          ].filter(Boolean).join('\n'),
        }],
      };
    }

    // ── get_splits_outstanding ─────────────────────────────────────────────
    case 'get_splits_outstanding': {
      const result = await db.prepare(
        `SELECT s.title, s.split_date, sp.name AS person,
                ROUND(sp.amount_paise/100.0,2) AS amount_rupees
         FROM split_participants sp
         JOIN splits s ON s.id = sp.split_id
         WHERE s.user_id=? AND sp.settled_at IS NULL
         ORDER BY s.created_at DESC`
      ).bind(userId).all();

      type R = Record<string, unknown>;
      const rows  = result.results as R[];
      const total = rows.reduce((s, r) => s + Number(r.amount_rupees), 0);
      return {
        content: [{
          type: 'text',
          text: `Outstanding: ₹${total.toLocaleString('en-IN')}\n\n${JSON.stringify(rows, null, 2)}`,
        }],
      };
    }

    // ── add_expense ────────────────────────────────────────────────────────
    case 'add_expense': {
      const VALID_CATS    = new Set(['food','coffee','transport','shopping','entertainment','bills','health','travel','tech','home','education','drinks','gaming','emi','other']);
      const VALID_BUCKETS = new Set(['need','want','hotm']);

      const amountPaise = Math.round(Number(args.amount_rupees) * 100);
      const category    = String(args.category);
      const bucket      = String(args.bucket);
      const note        = args.note ? String(args.note) : null;
      const date        = args.expense_date
        ? String(args.expense_date)
        : new Date().toISOString().slice(0, 10);

      if (amountPaise <= 0)          throw new Error('Amount must be positive');
      if (!VALID_CATS.has(category)) throw new Error(`Invalid category: ${category}. Valid: ${[...VALID_CATS].join(', ')}`);
      if (!VALID_BUCKETS.has(bucket))throw new Error(`Invalid bucket: ${bucket}. Valid: need, want, hotm`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid date format — use YYYY-MM-DD');

      const result = await db.prepare(
        'INSERT INTO expenses (user_id, amount_paise, category, bucket, note, expense_date) VALUES (?,?,?,?,?,?) RETURNING id'
      ).bind(userId, amountPaise, category, bucket, note, date).all();

      type R = Record<string, unknown>;
      const id = (result.results[0] as R)?.id;
      return {
        content: [{
          type: 'text',
          text: `✅ Added expense #${id}: ${paise(amountPaise)} · ${category} · ${bucket}${note ? ` · "${note}"` : ''} on ${date}`,
        }],
      };
    }

    // ── get_full_analysis ──────────────────────────────────────────────────
    case 'get_full_analysis': {
      const pattern = `${month}-%`;
      const [totalRow, buckets, topCats, budgets, emiRow, recRow, splRow] = await Promise.all([
        db.prepare('SELECT COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ?').bind(userId, pattern).all(),
        db.prepare('SELECT bucket, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY bucket').bind(userId, pattern).all(),
        db.prepare('SELECT category, COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE user_id=? AND expense_date LIKE ? GROUP BY category ORDER BY total DESC LIMIT 8').bind(userId, pattern).all(),
        db.prepare(
          'SELECT b.category, b.amount_paise AS budget, COALESCE(SUM(e.amount_paise),0) AS spent FROM budgets b ' +
          'LEFT JOIN expenses e ON e.user_id=b.user_id AND e.category=b.category AND e.expense_date LIKE ? ' +
          'WHERE b.user_id=? AND b.month=? GROUP BY b.id ORDER BY CAST(COALESCE(SUM(e.amount_paise),0) AS REAL)/b.amount_paise DESC'
        ).bind(pattern, userId, month).all(),
        db.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(monthly_paise),0) AS monthly FROM emis WHERE user_id=? AND paid_installments<total_installments').bind(userId).all(),
        db.prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paise),0) AS monthly FROM recurring_expenses WHERE user_id=? AND active=1 AND frequency='monthly'").bind(userId).all(),
        db.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(sp.amount_paise),0) AS total FROM split_participants sp JOIN splits s ON s.id=sp.split_id WHERE s.user_id=? AND sp.settled_at IS NULL').bind(userId).all(),
      ]);

      type R = Record<string, unknown>;
      const total = Number((totalRow.results[0] as R)?.total ?? 0);
      const bMap  = Object.fromEntries((buckets.results as R[]).map(r => [r.bucket, r.total]));
      const emi   = emiRow.results[0] as R;
      const rec   = recRow.results[0] as R;
      const spl   = splRow.results[0] as R;

      const over  = (budgets.results as R[]).filter(r => Number(r.spent) > Number(r.budget));

      const lines = [
        `# Burn Cash Full Analysis — ${month}`,
        '',
        '## 💸 Spending',
        `Total: **${paise(total)}**`,
        `- 🔴 Need:    ${paise(Number(bMap.need  ?? 0))}`,
        `- 🟡 Want:    ${paise(Number(bMap.want  ?? 0))}`,
        `- 🟣 Impulse: ${paise(Number(bMap.hotm  ?? 0))}`,
        '',
        '## 📊 Top Categories',
        ...(topCats.results as R[]).map(r => `- ${r.category}: ${paise(Number(r.total))}`),
        '',
        '## 📋 Budget Health',
        ...(budgets.results as R[]).length === 0
          ? ['No budgets set.']
          : (budgets.results as R[]).map(r => {
              const pct  = Math.round((Number(r.spent) / Number(r.budget)) * 100);
              const flag = pct >= 100 ? '🔴 OVER' : pct >= 80 ? '🟡' : '🟢';
              return `- ${r.category}: ${paise(Number(r.spent))}/${paise(Number(r.budget))} ${pct}% ${flag}`;
            }),
        over.length > 0 ? `\n⚠️ ${over.length} category/categories over budget` : '',
        '',
        '## 💳 Fixed Commitments',
        `- EMIs:       ${emi.cnt} active — **${paise(Number(emi.monthly))}/month**`,
        `- Recurring:  ${rec.cnt} subscriptions — **${paise(Number(rec.monthly))}/month**`,
        `- Total fixed: **${paise(Number(emi.monthly) + Number(rec.monthly))}/month**`,
        '',
        '## 💸 Splits Outstanding',
        `${spl.cnt} people owe you **${paise(Number(spl.total))}**`,
      ].filter(l => l !== undefined);

      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ── Main fetch handler ─────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env): Promise<Response> {

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);

    // Health check
    if (url.pathname === '/' || url.pathname === '') {
      return new Response(
        'Burn Cash MCP Server\n\nEndpoint: POST /mcp\nAuth:     Authorization: Bearer <MCP_AUTH_SECRET>',
        { headers: CORS }
      );
    }

    if (url.pathname !== '/mcp') {
      return new Response('Not found', { status: 404, headers: CORS });
    }

    // ── Auth ───────────────────────────────────────────────────────────────
    if (env.MCP_AUTH_SECRET) {
      const authHeader = request.headers.get('Authorization') ?? '';
      const token      = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
      if (token !== env.MCP_AUTH_SECRET) {
        return new Response(
          JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Unauthorized — wrong or missing Bearer token' } }),
          { status: 401, headers: { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer', ...CORS } }
        );
      }
    }

    // ── MCP JSON-RPC ───────────────────────────────────────────────────────
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: CORS });
    }

    let body: JsonRpcRequest;
    try {
      body = await request.json() as JsonRpcRequest;
    } catch {
      return rpcErr(null, -32700, 'Parse error — invalid JSON');
    }

    const { method, params, id } = body;

    try {
      switch (method) {

        case 'initialize':
          return rpcOk(id, {
            protocolVersion: '2024-11-05',
            capabilities:    { tools: {} },
            serverInfo:      { name: 'burn-cash', version: '1.0.0' },
          });

        case 'notifications/initialized':
          return new Response(null, { status: 202, headers: CORS });

        case 'ping':
          return rpcOk(id, {});

        case 'tools/list':
          return rpcOk(id, { tools: TOOLS });

        case 'tools/call': {
          const p    = (params ?? {}) as Record<string, unknown>;
          const name = String(p.name ?? '');
          const args = (p.arguments ?? {}) as Record<string, unknown>;
          const result = await executeTool(name, args, env);
          return rpcOk(id, result);
        }

        default:
          return rpcErr(id, -32601, `Method not found: ${method}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return rpcErr(id, -32000, `Error: ${msg}`);
    }
  },
} satisfies ExportedHandler<Env>;
