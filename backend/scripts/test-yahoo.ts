// eslint-disable-next-line @typescript-eslint/no-require-imports
const yfModule = require('yahoo-finance2');
const YahooFinance = yfModule.default || yfModule.YahooFinance || yfModule;

async function main() {
  const yf: any = (() => {
    try {
      return new YahooFinance();
    } catch {
      return YahooFinance;
    }
  })();

  const ticker = 'RELIANCE.NS';

  console.log('--- fundamentalsTimeSeries (balance-sheet) ---');
  try {
    const r = await yf.fundamentalsTimeSeries(ticker, {
      period1: '2020-01-01',
      type: 'annual',
      module: 'balance-sheet',
    });
    console.log('type:', typeof r, 'isArray:', Array.isArray(r), 'len:', r?.length);
    console.log('sample:', JSON.stringify(r?.[0], null, 2)?.slice(0, 500));
  } catch (e: any) {
    console.log('error:', e.message);
  }

  console.log('\n--- quoteSummary (balanceSheetHistory) ---');
  try {
    const s = await yf.quoteSummary(ticker, {
      modules: ['balanceSheetHistory', 'incomeStatementHistory', 'cashflowStatementHistory'],
    });
    console.log('keys:', Object.keys(s || {}));
    console.log('BS count:', s?.balanceSheetHistory?.balanceSheetStatements?.length);
    console.log('IS count:', s?.incomeStatementHistory?.incomeStatementHistory?.length);
    console.log('CF count:', s?.cashflowStatementHistory?.cashflowStatements?.length);
    console.log('BS sample:', JSON.stringify(s?.balanceSheetHistory?.balanceSheetStatements?.[0], null, 2)?.slice(0, 400));
  } catch (e: any) {
    console.log('error:', e.message);
  }

  console.log('\n--- quote ---');
  try {
    const q = await yf.quote(ticker);
    console.log('symbol:', q.symbol, 'price:', q.regularMarketPrice);
  } catch (e: any) {
    console.log('error:', e.message);
  }
}

main();
