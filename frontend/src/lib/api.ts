import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach token to every request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Handle 401 errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  register: (email: string, password: string, full_name: string, role?: string) =>
    api.post('/auth/register', { email, password, full_name, role }),
  me: () => api.get('/auth/me'),
};

// Company
export const companyApi = {
  search: (q: string) => api.get('/company/search', { params: { q } }),
  getMyCompanies: () => api.get('/company/my-companies'),
  getById: (id: string) => api.get(`/company/${id}`),
  getGroups: () => api.get('/company/groups'),
  create: (data: any) => api.post('/company', data),
  createGroup: (name: string, description?: string) =>
    api.post('/company/group', { name, description }),
  assignAccess: (data: any) => api.post('/company/access', data),
};

// Finance
export const financeApi = {
  searchPublic: (q: string) => api.get('/finance/search', { params: { q } }),
  getQuote: (ticker: string) => api.get(`/finance/quote/${ticker}`),
  fetchFinancials: (companyId: string, ticker: string) =>
    api.post(`/finance/${companyId}/fetch?ticker=${ticker}`),
  getBalanceSheet: (companyId: string) =>
    api.get(`/finance/${companyId}/balance-sheet`),
  getIncomeStatement: (companyId: string) =>
    api.get(`/finance/${companyId}/income-statement`),
  getCashFlow: (companyId: string) =>
    api.get(`/finance/${companyId}/cash-flow`),
  getSummary: (companyId: string) =>
    api.get(`/finance/${companyId}/summary`),
};

// Chat
export const chatApi = {
  sendMessage: (data: {
    company_id: string;
    message: string;
    conversation_id?: string;
    document_id?: string;
  }) => api.post('/chat/message', data),
  getConversations: () => api.get('/chat/conversations'),
  getMessages: (conversationId: string) =>
    api.get(`/chat/conversations/${conversationId}`),
  deleteConversation: (id: string) => api.delete(`/chat/conversations/${id}`),
};

// PDF
export const pdfApi = {
  upload: (file: File, companyId: string) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/pdf/upload?company_id=${companyId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getStatus: (id: string) => api.get(`/pdf/${id}/status`),
  getCompanyDocs: (companyId: string) =>
    api.get(`/pdf/company/${companyId}`),
  delete: (id: string) => api.delete(`/pdf/${id}`),
};

// Analytics
export const analyticsApi = {
  getTokenUsage: () => api.get('/analytics/tokens'),
  getTokensByUser: () => api.get('/analytics/tokens/by-user'),
  getConversationStats: () => api.get('/analytics/conversations'),
};

// Evals
export const evalApi = {
  addCase: (data: any) => api.post('/eval/add-case', data),
  run: (companyId?: string) =>
    api.post('/eval/run', null, { params: { company_id: companyId } }),
  getResults: (companyId?: string) =>
    api.get('/eval/results', { params: { company_id: companyId } }),
};

export default api;
