'use client';

import { useState, useEffect } from 'react';
import { evalApi, companyApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Loader2, Play, Plus, CheckCircle, XCircle, Trash2 } from 'lucide-react';

export default function EvalsPage() {
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  // Add test case form
  const [question, setQuestion] = useState('');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [evalType, setEvalType] = useState('factual');
  const [addLoading, setAddLoading] = useState(false);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    fetchResults();
    companyApi.getMyCompanies().then(({ data }) => {
      setCompanies(data || []);
      if (data?.length && !companyId) setCompanyId(data[0].id);
    });
  }, []);

  const fetchResults = async () => {
    try {
      const { data } = await evalApi.getResults();
      setResults(data);
    } catch (error) {
      console.error('Failed to fetch eval results:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRunEvals = async () => {
    setRunning(true);
    try {
      const { data } = await evalApi.run();
      setResults(data);
      await fetchResults();
    } catch (error) {
      console.error('Failed to run evals:', error);
    } finally {
      setRunning(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this test case?')) return;
    try {
      await evalApi.deleteCase(id);
      await fetchResults();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to delete');
    }
  };

  const handleAddCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddLoading(true);
    try {
      await evalApi.addCase({
        question,
        expected_answer: expectedAnswer,
        company_id: companyId,
        eval_type: evalType,
      });
      setQuestion('');
      setExpectedAnswer('');
      alert('Test case added!');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to add test case');
    } finally {
      setAddLoading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 0.8) return 'text-green-600';
    if (score >= 0.5) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <>
      <Topbar title="Evaluations" />
      <div className="p-6">
        {/* Summary */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">Evaluation Dashboard</h2>
            <p className="text-muted-foreground">
              Test accuracy of AI responses against expected answers
            </p>
          </div>
          <Button onClick={handleRunEvals} disabled={running}>
            {running ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-2 h-4 w-4" />
            )}
            Run All Evals
          </Button>
        </div>

        {/* Score Summary */}
        {results && (
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground">Test Cases (run / total)</p>
                <p className="text-3xl font-bold">
                  {results.runEvals || 0} / {results.totalEvals || 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground">Average Score</p>
                <p className={`text-3xl font-bold ${getScoreColor(results.averageScore || 0)}`}>
                  {((results.averageScore || 0) * 100).toFixed(1)}%
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground">Pass Rate (&gt;80%)</p>
                <p className="text-3xl font-bold text-green-600">
                  {results.results
                    ? (() => {
                        const run = results.results.filter((r: any) => r.actual_answer !== null);
                        const passed = run.filter((r: any) => r.score >= 0.8).length;
                        return ((passed / (run.length || 1)) * 100).toFixed(0);
                      })()
                    : 0}
                  %
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Add Test Case */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Plus className="h-4 w-4" />
                Add Test Case
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddCase} className="space-y-3">
                <div className="space-y-1">
                  <Label>Company</Label>
                  <select
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    required
                  >
                    {companies.length === 0 && (
                      <option value="">Loading companies...</option>
                    )}
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Question</Label>
                  <Textarea
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="What was the total revenue in FY2024?"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Expected Answer</Label>
                  <Textarea
                    value={expectedAnswer}
                    onChange={(e) => setExpectedAnswer(e.target.value)}
                    placeholder="The total revenue was..."
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Type</Label>
                  <select
                    value={evalType}
                    onChange={(e) => setEvalType(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                  >
                    <option value="factual">Factual</option>
                    <option value="numerical">Numerical</option>
                    <option value="analytical">Analytical</option>
                  </select>
                </div>
                <Button type="submit" disabled={addLoading} className="w-full">
                  {addLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Add Test Case
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Results */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Eval Results</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex h-48 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : results?.results?.length > 0 ? (
                  <div className="space-y-3">
                    {results.results.map((result: any) => (
                      <div key={result.id} className="rounded-lg border p-3">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="font-medium">{result.question}</p>
                            <Badge variant="outline" className="mt-1">
                              {result.eval_type}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            {result.actual_answer === null ? (
                              <Badge variant="secondary">Pending</Badge>
                            ) : (
                              <>
                                {result.score >= 0.8 ? (
                                  <CheckCircle className="h-5 w-5 text-green-500" />
                                ) : (
                                  <XCircle className="h-5 w-5 text-red-500" />
                                )}
                                <span className={`font-bold ${getScoreColor(result.score)}`}>
                                  {(result.score * 100).toFixed(0)}%
                                </span>
                              </>
                            )}
                            <button
                              onClick={() => handleDelete(result.id)}
                              className="ml-2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                              title="Delete test case"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
                          <div>
                            <p className="font-medium text-muted-foreground">Expected:</p>
                            <p className="whitespace-pre-wrap">{result.expected_answer}</p>
                          </div>
                          <div>
                            <p className="font-medium text-muted-foreground">Actual:</p>
                            <p className="whitespace-pre-wrap text-muted-foreground">
                              {result.actual_answer || 'Not yet run — click "Run All Evals" to generate'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex h-48 items-center justify-center text-muted-foreground">
                    No eval results yet. Add test cases and run evaluations.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
