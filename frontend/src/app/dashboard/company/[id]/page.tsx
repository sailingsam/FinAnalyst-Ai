'use client';

import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { companyApi, financeApi, pdfApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  RevenueChart,
  AssetsLiabilitiesChart,
  GrowthChart,
  CashFlowChart,
} from '@/components/charts/FinancialCharts';
import { MessageSquare, FileText, RefreshCw, Loader2, Upload, Trash2 } from 'lucide-react';
import { Company, FinancialData, Document as DocType } from '@/types';

export default function CompanyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [company, setCompany] = useState<Company | null>(null);
  const [financials, setFinancials] = useState<{
    balanceSheet: FinancialData[];
    incomeStatement: FinancialData[];
    cashFlow: FinancialData[];
  }>({ balanceSheet: [], incomeStatement: [], cashFlow: [] });
  const [documents, setDocuments] = useState<DocType[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [companyRes, summaryRes, docsRes] = await Promise.all([
        companyApi.getById(id),
        financeApi.getSummary(id),
        pdfApi.getCompanyDocs(id).catch(() => ({ data: [] })),
      ]);

      setCompany(companyRes.data);
      setFinancials(summaryRes.data);
      setDocuments(docsRes.data);
    } catch (error) {
      console.error('Failed to fetch company data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshFinancials = async () => {
    if (!company?.ticker) return;
    setRefreshing(true);
    try {
      await financeApi.fetchFinancials(id, company.ticker);
      await fetchData();
    } catch (error) {
      console.error('Failed to refresh:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      await pdfApi.upload(file, id);
      await fetchData();
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <>
        <Topbar title="Company Details" />
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </>
    );
  }

  if (!company) {
    return (
      <>
        <Topbar title="Company Not Found" />
        <div className="p-6 text-center text-muted-foreground">Company not found</div>
      </>
    );
  }

  const hasFinancials =
    financials.balanceSheet.length > 0 ||
    financials.incomeStatement.length > 0 ||
    financials.cashFlow.length > 0;

  return (
    <>
      <Topbar title={company.name} />
      <div className="p-6">
        {/* Company Header */}
        <div className="mb-6 flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{company.name}</h2>
            <div className="mt-1 flex items-center gap-2">
              {company.ticker && <Badge variant="secondary">{company.ticker}</Badge>}
              {company.exchange && <Badge variant="outline">{company.exchange}</Badge>}
              {company.sector && (
                <span className="text-sm text-muted-foreground">{company.sector}</span>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleRefreshFinancials} disabled={refreshing}>
              {refreshing ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-2 h-3 w-3" />}
              Refresh Data
            </Button>
            <Link href={`/dashboard/company/${id}/chat`}>
              <Button size="sm">
                <MessageSquare className="mr-2 h-3 w-3" />
                Chat with AI
              </Button>
            </Link>
          </div>
        </div>

        <Tabs defaultValue="charts">
          <TabsList>
            <TabsTrigger value="charts">Financial Charts</TabsTrigger>
            <TabsTrigger value="documents">Documents ({documents.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="charts" className="mt-4">
            {hasFinancials ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <RevenueChart data={financials.incomeStatement} />
                <AssetsLiabilitiesChart data={financials.balanceSheet} />
                <GrowthChart data={financials.incomeStatement} />
                <CashFlowChart data={financials.cashFlow} />
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center p-12">
                  <p className="text-muted-foreground">
                    No financial data yet. Click &quot;Refresh Data&quot; to fetch from Yahoo Finance.
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="documents" className="mt-4">
            <div className="mb-4">
              <label className="cursor-pointer inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">
                {uploading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3" />
                )}
                Upload PDF
                <input
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={handleUploadPdf}
                />
              </label>
            </div>

            {documents.length > 0 ? (
              <div className="space-y-3">
                {documents.map((doc) => (
                  <Card key={doc.id}>
                    <CardContent className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-3">
                        <FileText className="h-8 w-8 text-red-500" />
                        <div>
                          <p className="font-medium">{doc.file_name}</p>
                          <p className="text-sm text-muted-foreground">
                            {doc.page_count ? `${doc.page_count} pages` : ''} - Status:{' '}
                            <Badge
                              variant={
                                doc.status === 'ready'
                                  ? 'default'
                                  : doc.status === 'processing'
                                    ? 'secondary'
                                    : 'destructive'
                              }
                            >
                              {doc.status}
                            </Badge>
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {doc.status === 'ready' && (
                          <Link href={`/dashboard/company/${id}/chat?doc=${doc.id}`}>
                            <Button size="sm" variant="outline">
                              <MessageSquare className="mr-2 h-3 w-3" />
                              Chat
                            </Button>
                          </Link>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            if (!confirm('Delete this document?')) return;
                            try {
                              await pdfApi.delete(doc.id);
                              await fetchData();
                            } catch (e) {
                              console.error('Delete failed:', e);
                            }
                          }}
                        >
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center p-12">
                  <FileText className="mb-4 h-12 w-12 text-muted-foreground" />
                  <p className="text-muted-foreground">No documents uploaded yet</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
