'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { financeApi, companyApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, Loader2 } from 'lucide-react';
import { SearchResult } from '@/types';

export default function CompanySearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const router = useRouter();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    try {
      const { data } = await financeApi.searchPublic(query);
      setResults(data);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddCompany = async (result: SearchResult) => {
    setAdding(result.symbol);
    try {
      // Create company in our DB
      const { data: company } = await companyApi.create({
        name: result.name,
        ticker: result.symbol,
        exchange: result.exchange,
        sector: result.sector,
        industry: result.industry,
        country: result.symbol.endsWith('.NS') || result.symbol.endsWith('.BO') ? 'IN' : 'US',
      });

      // Fetch financial data from Yahoo Finance
      await financeApi.fetchFinancials(company.id, result.symbol);

      // Navigate to company page
      router.push(`/dashboard/company/${company.id}`);
    } catch (error: any) {
      console.error('Failed to add company:', error);
      alert(error.response?.data?.message || 'Failed to add company');
    } finally {
      setAdding(null);
    }
  };

  return (
    <>
      <Topbar title="Search Companies" />
      <div className="p-6">
        <div className="mx-auto max-w-3xl">
          <h2 className="mb-2 text-2xl font-bold">Search Public Companies</h2>
          <p className="mb-6 text-muted-foreground">
            Search for any publicly listed company to fetch their financial data
          </p>

          <form onSubmit={handleSearch} className="mb-8 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by company name or ticker (e.g., Reliance, AAPL, TCS)"
                className="pl-10"
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
            </Button>
          </form>

          {results.length > 0 && (
            <div className="space-y-3">
              {results.map((result) => (
                <Card key={result.symbol}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{result.name}</span>
                        <Badge variant="secondary">{result.symbol}</Badge>
                      </div>
                      <div className="mt-1 flex gap-2 text-sm text-muted-foreground">
                        {result.exchange && <span>{result.exchange}</span>}
                        {result.sector && (
                          <>
                            <span>-</span>
                            <span>{result.sector}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleAddCompany(result)}
                      disabled={adding === result.symbol}
                    >
                      {adding === result.symbol ? (
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="mr-2 h-3 w-3" />
                      )}
                      Add & Analyze
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!loading && results.length === 0 && query && (
            <div className="text-center text-muted-foreground">
              No results found. Try a different search term.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
