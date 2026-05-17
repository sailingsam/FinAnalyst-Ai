'use client';

import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FinancialData } from '@/types';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

function formatNumber(num: number): string {
  if (Math.abs(num) >= 1e12) return (num / 1e12).toFixed(1) + 'T';
  if (Math.abs(num) >= 1e9) return (num / 1e9).toFixed(1) + 'B';
  if (Math.abs(num) >= 1e6) return (num / 1e6).toFixed(1) + 'M';
  if (Math.abs(num) >= 1e3) return (num / 1e3).toFixed(1) + 'K';
  return num.toFixed(0);
}

function extractKeyMetrics(data: FinancialData[]): Record<string, any>[] {
  return data
    .sort((a, b) => a.fiscal_year.localeCompare(b.fiscal_year))
    .map((item) => {
      const d = item.data;
      return {
        year: item.fiscal_year,
        ...d,
      };
    });
}

export function RevenueChart({ data }: { data: FinancialData[] }) {
  const metrics = extractKeyMetrics(data);

  // Try to find revenue-like fields
  const revenueKeys = ['totalRevenue', 'revenue', 'Total Revenue', 'totalRevenueExpense', 'operatingRevenue'];
  const revenueKey = revenueKeys.find((key) =>
    metrics.some((m) => m[key] !== undefined && m[key] !== null),
  );

  const netIncomeKeys = ['netIncome', 'Net Income', 'netIncomeCommonStockholders'];
  const netIncomeKey = netIncomeKeys.find((key) =>
    metrics.some((m) => m[key] !== undefined && m[key] !== null),
  );

  if (!revenueKey && !netIncomeKey) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Revenue & Net Income</CardTitle>
        </CardHeader>
        <CardContent className="flex h-64 items-center justify-center text-muted-foreground">
          No revenue data available
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Revenue & Net Income</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={metrics}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={formatNumber} />
            <Tooltip formatter={(value: any) => formatNumber(Number(value))} />
            <Legend />
            {revenueKey && (
              <Bar dataKey={revenueKey} name="Revenue" fill="#3b82f6" />
            )}
            {netIncomeKey && (
              <Bar dataKey={netIncomeKey} name="Net Income" fill="#10b981" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function AssetsLiabilitiesChart({ data }: { data: FinancialData[] }) {
  const metrics = extractKeyMetrics(data);

  const assetsKeys = ['totalAssets', 'Total Assets'];
  const liabilitiesKeys = ['totalLiabilities', 'Total Liabilities Net Minority Interest', 'totalLiabilitiesNetMinorityInterest'];
  const equityKeys = ['totalEquityGrossMinorityInterest', 'stockholdersEquity', 'Total Stockholder Equity'];

  const assetsKey = assetsKeys.find((k) => metrics.some((m) => m[k]));
  const liabKey = liabilitiesKeys.find((k) => metrics.some((m) => m[k]));
  const equityKey = equityKeys.find((k) => metrics.some((m) => m[k]));

  if (!assetsKey && !liabKey) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Assets vs Liabilities</CardTitle>
        </CardHeader>
        <CardContent className="flex h-64 items-center justify-center text-muted-foreground">
          No balance sheet data available
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Assets vs Liabilities</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={metrics}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={formatNumber} />
            <Tooltip formatter={(value: any) => formatNumber(Number(value))} />
            <Legend />
            {assetsKey && (
              <Bar dataKey={assetsKey} name="Total Assets" fill="#3b82f6" />
            )}
            {liabKey && (
              <Bar dataKey={liabKey} name="Total Liabilities" fill="#ef4444" />
            )}
            {equityKey && (
              <Bar dataKey={equityKey} name="Equity" fill="#10b981" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function GrowthChart({ data }: { data: FinancialData[] }) {
  const metrics = extractKeyMetrics(data);

  // Calculate YoY growth
  const revenueKeys = ['totalRevenue', 'revenue', 'Total Revenue'];
  const revenueKey = revenueKeys.find((k) => metrics.some((m) => m[k]));

  if (!revenueKey || metrics.length < 2) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Growth Trend</CardTitle>
        </CardHeader>
        <CardContent className="flex h-64 items-center justify-center text-muted-foreground">
          Not enough data for growth analysis
        </CardContent>
      </Card>
    );
  }

  const growthData = metrics.slice(1).map((item, i) => {
    const prev = metrics[i][revenueKey];
    const curr = item[revenueKey];
    return {
      year: item.year,
      growth: prev ? ((curr - prev) / Math.abs(prev)) * 100 : 0,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Revenue Growth (YoY %)</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={growthData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={(v) => `${v.toFixed(0)}%`} />
            <Tooltip formatter={(value: any) => `${Number(value).toFixed(1)}%`} />
            <Line
              type="monotone"
              dataKey="growth"
              name="Revenue Growth"
              stroke="#8b5cf6"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function CashFlowChart({ data }: { data: FinancialData[] }) {
  const metrics = extractKeyMetrics(data);

  const opKeys = ['operatingCashFlow', 'totalCashFromOperatingActivities'];
  const invKeys = ['capitalExpenditure', 'totalCashflowsFromInvestingActivities'];
  const finKeys = ['financingCashFlow', 'totalCashFromFinancingActivities'];

  const opKey = opKeys.find((k) => metrics.some((m) => m[k]));
  const invKey = invKeys.find((k) => metrics.some((m) => m[k]));
  const finKey = finKeys.find((k) => metrics.some((m) => m[k]));

  if (!opKey) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cash Flow</CardTitle>
        </CardHeader>
        <CardContent className="flex h-64 items-center justify-center text-muted-foreground">
          No cash flow data available
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Cash Flow Statement</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={metrics}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={formatNumber} />
            <Tooltip formatter={(value: any) => formatNumber(Number(value))} />
            <Legend />
            {opKey && (
              <Bar dataKey={opKey} name="Operating" fill="#10b981" />
            )}
            {invKey && (
              <Bar dataKey={invKey} name="Investing" fill="#f59e0b" />
            )}
            {finKey && (
              <Bar dataKey={finKey} name="Financing" fill="#3b82f6" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
