import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const admin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

async function main() {
  const { data: allRel } = await admin
    .from('companies')
    .select('id, name, ticker')
    .ilike('name', '%reliance industries%');
  console.log('Reliance companies:');
  for (const c of allRel || []) {
    const { count } = await admin
      .from('financial_data')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', c.id);
    console.log(`  ${c.id}  ${c.name}  → financial_data rows: ${count}`);
  }

  // pick the one with most rows
  let best = '';
  let bestCount = -1;
  for (const c of allRel || []) {
    const { count } = await admin
      .from('financial_data')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', c.id);
    if ((count || 0) > bestCount) {
      bestCount = count || 0;
      best = c.id;
    }
  }
  const ril = (allRel || []).find((c) => c.id === best);
  if (!ril || bestCount === 0) {
    console.log('No row has financial data');
    return;
  }
  console.log(`\nInspecting: ${ril.name} (${ril.id})  rows=${bestCount}`);

  for (const type of ['balance_sheet', 'income_statement', 'cash_flow']) {
    const { data } = await admin
      .from('financial_data')
      .select('fiscal_year, data')
      .eq('company_id', ril.id)
      .eq('statement_type', type)
      .order('fiscal_year', { ascending: false });
    console.log(`\n=== ${type} (${data?.length || 0} rows) ===`);
    if (!data || data.length === 0) {
      console.log('  NO ROWS');
      continue;
    }
    for (const r of data) {
      const obj = r.data as any;
      const has = (k: string) => obj && obj[k] !== undefined && obj[k] !== null;
      const samples = ['totalRevenue', 'netIncome', 'totalAssets', 'operatingCashFlow'].filter(has).join(', ');
      console.log(`  FY${r.fiscal_year}: keys=${obj ? Object.keys(obj).length : 0}  has: ${samples}`);
    }
  }
}

main().catch(console.error);
