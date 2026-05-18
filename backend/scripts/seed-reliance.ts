/**
 * Seed Reliance Group hierarchy with test users + access control
 *
 * Run: cd backend && npx ts-node scripts/seed-reliance.ts
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const yfModule = require('yahoo-finance2');
const YahooFinance = yfModule.default || yfModule.YahooFinance || yfModule;

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const COMMON_PASSWORD = 'Reliance@123';

// NOTE: JIO Platforms and Reliance Retail Ventures are PRIVATE subsidiaries,
// so they have no public Yahoo Finance data. We use the actually-listed
// Reliance group companies instead so the demo shows real financial data.
const USERS = [
  {
    email: 'admin@finanalyst.com',
    full_name: 'Platform Admin',
    role: 'admin',
    // admin role bypasses access checks at app level — no per-company grant needed
    accessTarget: null,
  },
  {
    email: 'ambani@reliance.com',
    full_name: 'Mukesh Ambani',
    role: 'group_owner',
    accessTarget: { group: 'Reliance Group' },
  },
  {
    email: 'jio.ceo@reliance.com',
    full_name: 'CEO - Jio Financial Services',
    role: 'ceo',
    accessTarget: { company: 'Jio Financial Services' },
  },
  {
    email: 'retail.ceo@reliance.com',
    full_name: 'CEO - Network 18 Media',
    role: 'ceo',
    accessTarget: { company: 'Network 18 Media & Investments' },
  },
  {
    email: 'ril.analyst@reliance.com',
    full_name: 'Reliance Group Analyst',
    role: 'analyst',
    // Analyst assigned to TWO companies (vs CEO's one) to make the role tiers visible
    accessTarget: { companies: ['Reliance Industries Limited', 'Network 18 Media & Investments'] },
  },
];

async function ensureCompanies() {
  console.log('\n[1/4] Ensuring Reliance Group + companies...');

  // Group
  const { data: existingGroup } = await admin
    .from('company_groups')
    .select('id')
    .eq('name', 'Reliance Group')
    .maybeSingle();

  let groupId = existingGroup?.id;
  if (!groupId) {
    const { data, error } = await admin
      .from('company_groups')
      .insert({ name: 'Reliance Group', description: 'Reliance Industries and its subsidiaries' })
      .select('id')
      .single();
    if (error) throw error;
    groupId = data.id;
    console.log('  Created group:', groupId);
  } else {
    console.log('  Group exists:', groupId);
  }

  // Rename legacy private-subsidiary rows (JIO Platforms, Reliance Retail Ventures)
  // to the listed entities so financial data fetch works. UUIDs preserved → existing
  // user_company_access rows remain valid.
  await renameIfExists('JIO Platforms', 'Jio Financial Services', 'JIOFIN.NS');
  await renameIfExists(
    'Reliance Retail Ventures',
    'Network 18 Media & Investments',
    'NETWORK18.NS',
  );

  // Parent: RIL (listed)
  const ril = await upsertCompany({
    name: 'Reliance Industries Limited',
    ticker: 'RELIANCE.NS',
    exchange: 'NSE',
    group_id: groupId,
    parent_company_id: null,
    sector: 'Energy',
    industry: 'Oil & Gas Refining & Marketing',
    country: 'IN',
  });

  // Subsidiaries (both real listed Reliance group companies)
  const jio = await upsertCompany({
    name: 'Jio Financial Services',
    ticker: 'JIOFIN.NS',
    exchange: 'NSE',
    group_id: groupId,
    parent_company_id: ril,
    sector: 'Financial Services',
    industry: 'Asset Management',
    country: 'IN',
  });

  const net18 = await upsertCompany({
    name: 'Network 18 Media & Investments',
    ticker: 'NETWORK18.NS',
    exchange: 'NSE',
    group_id: groupId,
    parent_company_id: ril,
    sector: 'Communication Services',
    industry: 'Broadcasting',
    country: 'IN',
  });

  return { groupId, companyIds: { ril, jio, net18 } };
}

async function renameIfExists(oldName: string, newName: string, newTicker: string) {
  const { data } = await admin
    .from('companies')
    .select('id')
    .eq('name', oldName)
    .maybeSingle();
  if (!data) return;
  const { error } = await admin
    .from('companies')
    .update({ name: newName, ticker: newTicker })
    .eq('id', data.id);
  if (error) throw error;
  console.log(`  Renamed: ${oldName} → ${newName} (${newTicker})`);
}

async function upsertCompany(c: any): Promise<string> {
  const { data: existing } = await admin
    .from('companies')
    .select('id')
    .eq('name', c.name)
    .maybeSingle();

  if (existing) {
    const { error } = await admin
      .from('companies')
      .update({
        ticker: c.ticker,
        exchange: c.exchange,
        group_id: c.group_id,
        parent_company_id: c.parent_company_id,
        sector: c.sector,
        industry: c.industry,
        country: c.country,
      })
      .eq('id', existing.id);
    if (error) throw error;
    console.log(`  Company updated: ${c.name} (${existing.id})`);
    return existing.id;
  }

  const { data, error } = await admin
    .from('companies')
    .insert(c)
    .select('id')
    .single();
  if (error) throw error;
  console.log(`  Company created: ${c.name} (${data.id})`);
  return data.id;
}

async function ensureUser(email: string, password: string, full_name: string, role: string) {
  // Check if user exists
  const { data: existingList } = await admin.auth.admin.listUsers();
  const users = (existingList?.users || []) as Array<{ id: string; email?: string }>;
  const found = users.find((u) => u.email === email);

  let userId: string;
  if (found) {
    userId = found.id;
    console.log(`  User exists: ${email} (${userId})`);
    // Reset password to known value so demo is always usable
    await admin.auth.admin.updateUserById(userId, { password });
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role },
    });
    if (error) throw error;
    userId = data.user.id;
    console.log(`  User created: ${email} (${userId})`);
  }

  // Update profile role (trigger may have set default 'analyst')
  const { error: profErr } = await admin
    .from('profiles')
    .upsert({ id: userId, email, full_name, role }, { onConflict: 'id' });
  if (profErr) throw profErr;

  return userId;
}

async function setAccess(
  userId: string,
  target: { group?: string; company?: string; companies?: string[] },
) {
  // Clear existing access for clean state
  await admin.from('user_company_access').delete().eq('user_id', userId);

  if (target.group) {
    const { data: grp } = await admin
      .from('company_groups')
      .select('id')
      .eq('name', target.group)
      .single();
    if (!grp) throw new Error(`Group not found: ${target.group}`);
    const { error } = await admin.from('user_company_access').insert({
      user_id: userId,
      company_group_id: grp.id,
      access_level: 'admin',
    });
    if (error) throw error;
    console.log(`    → group access: ${target.group}`);
  }

  const companyNames = [
    ...(target.company ? [target.company] : []),
    ...(target.companies || []),
  ];
  for (const name of companyNames) {
    const { data: comp } = await admin
      .from('companies')
      .select('id')
      .eq('name', name)
      .single();
    if (!comp) throw new Error(`Company not found: ${name}`);
    const { error } = await admin.from('user_company_access').insert({
      user_id: userId,
      company_id: comp.id,
      access_level: 'analyze',
    });
    if (error) throw error;
    console.log(`    → company access: ${name}`);
  }
}

const yf: any = (() => {
  try {
    return new YahooFinance();
  } catch {
    return YahooFinance;
  }
})();

async function fetchAndStoreFinancials(companyId: string, ticker: string) {
  console.log(`    Yahoo fetch: ${ticker}...`);
  const fetchModule = async (module: string) => {
    try {
      return await yf.fundamentalsTimeSeries(ticker, {
        period1: '2020-01-01',
        type: 'annual',
        module,
      });
    } catch {
      return [];
    }
  };

  const [balanceSheet, incomeStatement, cashFlow] = await Promise.all([
    fetchModule('balance-sheet'),
    fetchModule('income-statement'),
    fetchModule('cash-flow'),
  ]);

  const buildRows = (
    arr: any[],
    statement_type: 'balance_sheet' | 'income_statement' | 'cash_flow',
  ) =>
    (arr || [])
      .map((item: any) => {
        const date = item.date || item.endDate;
        const year = date ? new Date(date).getFullYear().toString() : 'unknown';
        return {
          company_id: companyId,
          fiscal_year: year,
          fiscal_quarter: 'annual',
          statement_type,
          data: item,
          source: 'yahoo',
        };
      })
      .filter((r) => r.fiscal_year !== 'unknown');

  const inserts = [
    ...buildRows(balanceSheet, 'balance_sheet'),
    ...buildRows(incomeStatement, 'income_statement'),
    ...buildRows(cashFlow, 'cash_flow'),
  ];

  if (inserts.length === 0) {
    console.log(`    ⚠ No Yahoo data for ${ticker}`);
    return;
  }

  const { error } = await admin.from('financial_data').upsert(inserts, {
    onConflict: 'company_id,fiscal_year,fiscal_quarter,statement_type',
  });
  if (error) {
    console.log(`    ✗ Upsert failed: ${error.message}`);
    return;
  }
  console.log(`    ✓ Stored ${inserts.length} rows (BS:${balanceSheet.length} IS:${incomeStatement.length} CF:${cashFlow.length})`);
}

async function main() {
  const { companyIds } = await ensureCompanies();

  console.log('\n[2/4] Creating users...');
  const userIds: Record<string, string> = {};
  for (const u of USERS) {
    const id = await ensureUser(u.email, COMMON_PASSWORD, u.full_name, u.role);
    userIds[u.email] = id;
  }

  console.log('\n[3/4] Assigning hierarchical access...');
  for (const u of USERS) {
    console.log(`  ${u.email} (${u.role}):`);
    if (!u.accessTarget) {
      console.log('    → no per-company grant (admin bypasses)');
      continue;
    }
    await setAccess(userIds[u.email], u.accessTarget);
  }

  console.log('\n[3.5/4] Fetching Yahoo Finance data for each company...');
  await fetchAndStoreFinancials(companyIds.ril, 'RELIANCE.NS');
  await fetchAndStoreFinancials(companyIds.jio, 'JIOFIN.NS');
  await fetchAndStoreFinancials(companyIds.net18, 'NETWORK18.NS');

  console.log('\n[4/4] Done! Test credentials:');
  console.log('  Password for all: ' + COMMON_PASSWORD);
  for (const u of USERS) {
    const t: any = u.accessTarget;
    const target = !t ? 'EVERYTHING (admin bypass)' : (t.group || t.company || (t.companies || []).join(' + '));
    console.log(`  ${u.role.padEnd(12)} | ${u.email.padEnd(30)} | sees: ${target}`);
  }
  console.log('\nLogin and verify each user sees only their authorized data.');
}

main().catch((err) => {
  console.error('SEED FAILED:', err);
  process.exit(1);
});
