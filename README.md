# FinAnalyst AI — Balance Sheet Analyst Platform

A ChatGPT-style platform for financial analysts and top management to analyze company balance sheets, ask questions over annual reports (RAG), visualize trends, and track usage — with role-based hierarchical access.

Built as a tech assignment.

---

## Live Demo

| | URL |
|---|---|
| Frontend | https://finanalyst-ai.vercel.app |
| Backend | https://finanalyst-ai.onrender.com |
| GitHub | https://github.com/sailingsam/FinAnalyst-Ai |

### Demo credentials

All passwords: `Reliance@123`

| Email | Role | Sees |
|---|---|---|
| `admin@finanalyst.com` | admin | Everything + admin dashboard (run/manage evals) |
| `ambani@reliance.com` | group_owner | All 3 Reliance Group companies |
| `jio.ceo@reliance.com` | ceo | Jio Financial Services only |
| `retail.ceo@reliance.com` | ceo | Network 18 Media only |
| `ril.analyst@reliance.com` | analyst | Reliance Industries + Network 18 (multi-company analyst) |

This setup demonstrates the assignment's access-control requirement: a Group Owner (Ambani) sees the whole group, individual CEOs see only their own company, and an Analyst can be assigned to a curated subset of companies.

---

## Assignment Requirements — Coverage

| Requirement | Status | Where |
|---|---|---|
| Logins for Analysts and Top Management | Done | Supabase Auth + 4 roles (`analyst`, `ceo`, `group_owner`, `admin`) |
| Hierarchical access control | Done | `user_company_access` table + group-level access + RLS; demo: Reliance Group |
| PDF processing (RIL annual report) | Done | `pdf-parse` → chunking → OpenAI embeddings → pgvector |
| AI chat with document references | Done | RAG with cited page numbers in answers |
| Visualizations / charts | Done | Recharts — balance sheet, P&L, cash flow, growth |
| Public company search | Done | Yahoo Finance integration (`yahoo-finance2`) |
| Eval framework | Done | `evals` table + admin dashboard |
| Token analytics | Done | Per-message tracking in `token_analytics` table + dashboard |
| Traceability of every request | Done | Tracing interceptor logs every API call; messages store references + tokens + latency |
| Multi-turn conversation memory | Done | Conversation history passed to LLM on every turn |
| Public deployment | Done | Vercel (frontend) + Render (backend) |

---

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router) + TailwindCSS + Recharts |
| Backend | NestJS |
| Database / Auth / Storage | Supabase (Postgres 15 + pgvector + Auth + Storage) |
| LLM | OpenAI `gpt-4o-mini` |
| Embeddings | OpenAI `text-embedding-3-small` (768-dim, configured to match pgvector column) |
| Financial data | Yahoo Finance (`yahoo-finance2`), with optional FMP fallback |
| PDF | `pdf-parse` |
| Deployment | Vercel (frontend) + Render (backend) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                  Frontend (Next.js · Vercel)                 │
│   Login · Dashboard · Company · Chat · Analytics · Admin     │
└──────────────────────────────┬───────────────────────────────┘
                               │ REST + JWT
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                   Backend (NestJS · Render)                  │
│ ┌──────┐ ┌────────┐ ┌────────┐ ┌──────┐ ┌──────┐ ┌────────┐ │
│ │ Auth │ │Company │ │Finance │ │ PDF  │ │ Chat │ │  Eval  │ │
│ └──────┘ └────────┘ └────────┘ └──────┘ └──────┘ └────────┘ │
│ ┌─────────┐ ┌──────────┐ ┌───────────┐                      │
│ │Analytics│ │Embedding │ │  Tracing  │                      │
│ └─────────┘ └──────────┘ └───────────┘                      │
└──────────────┬─────────────────┬──────────────┬─────────────┘
               ▼                 ▼              ▼
       ┌──────────────┐   ┌──────────┐  ┌──────────────┐
       │   Supabase   │   │  OpenAI  │  │Yahoo Finance │
       │ (Postgres +  │   │          │  │              │
       │  pgvector +  │   │          │  │              │
       │  Auth + S3)  │   │          │  │              │
       └──────────────┘   └──────────┘  └──────────────┘
```

### Data flows

**1. Company financial data**
```
Search "Tata Motors" → backend /company/search → Yahoo Finance
  → store in financial_data (JSONB) → return → Recharts on frontend
```

**2. PDF RAG**
```
Upload RIL annual report
  → Supabase Storage
  → pdf-parse extracts text
  → chunker: 1000-token chunks, 200-token overlap
  → OpenAI text-embedding-3-small → 768-dim vectors
  → pgvector (document_chunks.embedding)

User asks question
  → embed question → similarity search (vector → text → fallback)
  → top-K chunks + question + history → gpt-4o-mini
  → answer with cited page numbers stored in messages.chunk_references
```

**3. Access control**
```
JWT verified locally (cached) on every request
  → role + user_id pulled from profile
  → company.service.userCanAccessCompany() checks:
      direct company access OR group-level access
  → admin role bypasses (controller-level check)
  → RLS as defence in depth at DB layer
```

---

## Database Schema

Tables (see `supabase/schema.sql` for full DDL):

- `profiles` — extends `auth.users` with `role` (`analyst` / `ceo` / `group_owner` / `admin`)
- `company_groups` — e.g. "Reliance Group"
- `companies` — `group_id`, `parent_company_id` (self-FK for hierarchy), `ticker`, `exchange`
- `user_company_access` — either a specific `company_id` or a whole `company_group_id`
- `financial_data` — JSONB rows keyed by `(company, year, quarter, statement_type)`
- `documents` — uploaded PDFs (status: processing / ready / failed)
- `document_chunks` — chunk text + `embedding VECTOR(768)` (ivfflat index)
- `conversations` — one per user × company chat
- `messages` — role / content / chunk_references / token_usage / model / latency_ms
- `token_analytics` — per-message cost tracking
- `evals` — test cases + scores

RLS is enabled on user-scoped tables (`profiles`, `companies`, `financial_data`, `conversations`). An `is_admin()` SECURITY DEFINER function avoids RLS-recursion when admin-checks happen inside policies. The service-role client used by the backend bypasses RLS — access enforcement therefore also happens at the application layer (`userCanAccessCompany`).

---

## Key Design Decisions

**Why OpenAI, not the originally-planned Gemini?**
Gemini's free tier rate limits made the chat experience inconsistent during development. OpenAI `gpt-4o-mini` is cheap, fast, and reliable; embeddings come from the same vendor so dimensions stay consistent (768 to match pgvector column).

**Why pass financial data and RAG chunks in the system prompt, not as tool calls?**
Simpler, deterministic, and avoids extra LLM round-trips. The LLM gets all relevant context up front + the conversation history; this preserves multi-turn continuity ("compare 2024 to 2023" works as a follow-up).

**Why both RLS and app-level access checks?**
The backend uses the service role to perform admin operations (seeding, fetching data on behalf of users). Service role bypasses RLS, so app-level checks (`userCanAccessCompany`) are the primary gate. RLS remains enabled as defence in depth for any path that uses anon/auth keys.

**Why a separate `user_company_access` row for group-level access?**
Single table, single query — `company_id` set means specific company; `company_group_id` set means whole group. Cleaner than two tables, scales to mixed grants (e.g. an analyst with one full group + two extra individual companies).

**3-tier RAG retrieval (vector → text → fallback)**
Vector search is the primary path. If similarity scores are too low, fall back to Postgres full-text search over chunk content. If still nothing, hand the LLM a "no specific document context found" hint so it can answer from structured financial data instead. Prevents hallucinated citations when the question is off-topic for the uploaded PDF.

---

## Local Setup

### Prerequisites
- Node 20+
- A Supabase project (https://supabase.com)
- An OpenAI API key

### 1. Database
Apply schema and functions in the Supabase SQL editor in this order:
1. `supabase/schema.sql`
2. `supabase/functions.sql`
3. `supabase/fix_rls.sql`
4. `supabase/fix_documents_rls.sql`

### 2. Backend
```bash
cd backend
cp .env.example .env       # fill SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY
npm install
npm run start:dev          # http://localhost:3001
```

### 3. Frontend
```bash
cd frontend
cp .env.example .env.local # fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev                # http://localhost:3000
```

### 4. Seed the Reliance demo
```bash
cd backend
npx ts-node scripts/seed-reliance.ts
```
Creates the 5 test users (1 admin + 4 role-based demo users), the Reliance Group, 3 companies, access grants, and fetches Yahoo Finance data.

If Yahoo DNS resolution fails inside the short-lived seed script (`EAI_AGAIN`), the seed still creates users and companies — click "Refresh Data" in the UI to fetch financial data through the long-running backend instead.

---

## Project Structure

```
elimentry/
├── backend/                NestJS
│   ├── src/
│   │   ├── auth/           Supabase JWT verification, roles guard
│   │   ├── company/        CRUD + access check
│   │   ├── finance/        Yahoo Finance integration
│   │   ├── pdf/            Upload, parse, chunk
│   │   ├── embedding/      OpenAI embeddings
│   │   ├── chat/           RAG + LLM orchestration + conversation history
│   │   ├── analytics/      Token usage tracking
│   │   ├── eval/           Test cases + scoring
│   │   └── common/         Supabase client, tracing interceptor
│   └── scripts/
│       ├── seed-reliance.ts        Demo data
│       └── consolidate-companies.ts Cleanup duplicates
├── frontend/               Next.js (App Router)
│   └── src/
│       ├── app/dashboard/  Pages: company, chat, analytics, admin
│       └── components/     ChatWindow, charts, company search
├── supabase/               SQL: schema, functions, RLS
└── README.md
```

---

## Eval Framework

Test cases live in the `evals` table. Each case has: `question`, `expected_answer`, `company_id`, `eval_type` (`factual` / `numerical` / `analytical`).

**Scoring uses an LLM-as-judge pattern (two-call flow per case):**

1. **Generate** — the financial-analyst LLM is given the company's Yahoo financial data + the question, and produces an actual answer.
2. **Judge** — a second LLM call compares the actual answer against the expected answer (and is told the `eval_type` so it can apply tighter or looser matching), returning a numeric score in `[0, 1]`.

Type-specific scoring rules are not hard-coded in JS; the judge prompt instructs the LLM to apply ~5% numerical tolerance and key-insight matching for analytical cases.

**Dashboard** (`/dashboard/admin/evals`, admin-only):
- Shows pending cases (question + expected, no score yet) so the user knows what's already in the DB
- "Run All Evals" re-runs every case (overwrites previous `actual_answer` / `score`)
- Delete button per case
- Metrics: "run / total" count, average score (over run cases only), pass rate (cases scoring ≥ 0.8)

Test cases are added through the UI — no pre-seeded cases. Admin picks the company from a dropdown.

---

## Token Analytics & Traceability

Every LLM call records `prompt_tokens`, `completion_tokens`, `total_tokens`, `model`, `latency_ms` into both `messages.token_usage` and the dedicated `token_analytics` table. The analytics dashboard (`/dashboard/analytics`) shows per-user totals and time-series. Admins can drill down by user.

Every API request is logged by `TracingInterceptor` with a trace ID. Combined with the per-message `chunk_references` JSONB (chunk IDs + page numbers) and `latency_ms`, any LLM answer can be traced back to: which chunks were retrieved, what model was used, how long it took, and how many tokens it cost.

---

## Known Limitations

- **Network 18** returns no income statement data from Yahoo (genuine API gap, not a bug). Revenue/Growth charts correctly show "not enough data" for that company.
- **JIO Platforms / Reliance Retail** are private; not on Yahoo. The demo uses `Jio Financial Services` and `Network 18` as listed Reliance-group stand-ins.
- **Yahoo DNS quirk**: short-lived Node processes occasionally fail to resolve `finance.yahoo.com` with `EAI_AGAIN`. Long-running backend (warm DNS) is unaffected.
- **Eval coverage**: no test cases are pre-seeded; the admin adds them through the dashboard. Building a curated, version-controlled eval set is future work.
