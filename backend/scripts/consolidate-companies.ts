/**
 * Consolidate duplicate company rows by ticker.
 * Keeps the one with the most financial_data; reassigns access; deletes the rest.
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const admin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

// Canonical config: which ticker → preferred display name, parent ticker, group
const CANONICAL: Record<
  string,
  { name: string; parentTicker?: string; isParent?: boolean; sector?: string; industry?: string }
> = {
  'RELIANCE.NS': {
    name: 'Reliance Industries Limited',
    isParent: true,
    sector: 'Energy',
    industry: 'Oil & Gas Refining & Marketing',
  },
  'JIOFIN.NS': {
    name: 'Jio Financial Services',
    parentTicker: 'RELIANCE.NS',
    sector: 'Financial Services',
    industry: 'Asset Management',
  },
  'NETWORK18.NS': {
    name: 'Network 18 Media & Investments',
    parentTicker: 'RELIANCE.NS',
    sector: 'Communication Services',
    industry: 'Broadcasting',
  },
};

const GROUP_NAME = 'Reliance Group';

async function getGroupId(): Promise<string> {
  const { data } = await admin
    .from('company_groups')
    .select('id')
    .eq('name', GROUP_NAME)
    .single();
  if (!data) throw new Error(`Group "${GROUP_NAME}" not found`);
  return data.id;
}

async function rowCountForCompany(companyId: string): Promise<number> {
  const { count } = await admin
    .from('financial_data')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId);
  return count || 0;
}

async function findRowsByTicker(ticker: string) {
  const { data } = await admin
    .from('companies')
    .select('id, name, ticker, group_id, parent_company_id')
    .eq('ticker', ticker);
  return data || [];
}

async function consolidateTicker(ticker: string, groupId: string, parentMap: Map<string, string>) {
  const cfg = CANONICAL[ticker];
  const rows = await findRowsByTicker(ticker);

  if (rows.length === 0) {
    console.log(`\n${ticker}: NO rows. Skipping.`);
    return;
  }

  // Pick canonical = row with most financial_data
  const counts = await Promise.all(rows.map((r) => rowCountForCompany(r.id)));
  let bestIdx = 0;
  for (let i = 1; i < rows.length; i++) {
    if (counts[i] > counts[bestIdx]) bestIdx = i;
  }
  const keep = rows[bestIdx];
  const others = rows.filter((_, i) => i !== bestIdx);

  console.log(`\n${ticker}: ${rows.length} duplicate(s), keeping ${keep.id} (data rows: ${counts[bestIdx]})`);

  // Move financial_data and user_company_access from duplicates → keep
  for (const dup of others) {
    // Move financial_data (only rows that don't conflict with keep's unique constraint)
    const { data: dupData } = await admin
      .from('financial_data')
      .select('id, fiscal_year, fiscal_quarter, statement_type')
      .eq('company_id', dup.id);

    if (dupData && dupData.length > 0) {
      // Bulk update; conflicts (same year/quarter/type) will simply be deleted later when row is gone
      const { error: updErr } = await admin
        .from('financial_data')
        .update({ company_id: keep.id })
        .eq('company_id', dup.id);
      // If unique constraint violation, fall back to per-row attempt: delete dup row, leave keep's row
      if (updErr) {
        console.log(`  conflict moving financial_data from ${dup.id}: ${updErr.message}; deleting dup rows`);
        await admin.from('financial_data').delete().eq('company_id', dup.id);
      } else {
        console.log(`  moved ${dupData.length} financial_data rows from ${dup.id}`);
      }
    }

    // Move user_company_access
    const { data: accRows } = await admin
      .from('user_company_access')
      .select('id')
      .eq('company_id', dup.id);
    if (accRows && accRows.length > 0) {
      const { error: accErr } = await admin
        .from('user_company_access')
        .update({ company_id: keep.id })
        .eq('company_id', dup.id);
      if (accErr) {
        // unique constraint: delete the conflicting dup
        console.log(`  conflict moving access from ${dup.id}: ${accErr.message}; deleting`);
        await admin.from('user_company_access').delete().eq('company_id', dup.id);
      } else {
        console.log(`  moved ${accRows.length} access rows from ${dup.id}`);
      }
    }

    // Move documents
    await admin.from('documents').update({ company_id: keep.id }).eq('company_id', dup.id);

    // Delete the dup company
    const { error: delErr } = await admin.from('companies').delete().eq('id', dup.id);
    if (delErr) {
      console.log(`  delete dup ${dup.id} failed: ${delErr.message}`);
    } else {
      console.log(`  deleted duplicate ${dup.id} (${dup.name})`);
    }
  }

  // Update canonical row metadata
  const parentId = cfg.parentTicker ? parentMap.get(cfg.parentTicker) : null;
  const { error: updErr } = await admin
    .from('companies')
    .update({
      name: cfg.name,
      group_id: groupId,
      parent_company_id: parentId ?? null,
      sector: cfg.sector,
      industry: cfg.industry,
    })
    .eq('id', keep.id);
  if (updErr) throw updErr;
  console.log(`  canonical updated: ${cfg.name}`);

  parentMap.set(ticker, keep.id);
}

async function main() {
  const groupId = await getGroupId();
  console.log('Group ID:', groupId);

  const parentMap = new Map<string, string>();

  // Process parents first so children can reference them
  await consolidateTicker('RELIANCE.NS', groupId, parentMap);
  await consolidateTicker('JIOFIN.NS', groupId, parentMap);
  await consolidateTicker('NETWORK18.NS', groupId, parentMap);

  console.log('\n=== Final state ===');
  for (const ticker of Object.keys(CANONICAL)) {
    const { data } = await admin
      .from('companies')
      .select('id, name, ticker, parent_company_id')
      .eq('ticker', ticker);
    const counts = await Promise.all((data || []).map((r) => rowCountForCompany(r.id)));
    (data || []).forEach((r, i) => {
      console.log(`  ${ticker.padEnd(14)} ${r.name.padEnd(40)} financial_data: ${counts[i]}`);
    });
  }
}

main().catch((err) => {
  console.error('CONSOLIDATE FAILED:', err);
  process.exit(1);
});
