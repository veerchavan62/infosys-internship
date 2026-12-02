import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  Upload,
  Layers,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  Trash2,
  ExternalLink,
  BookOpen,
  RefreshCw,
  X,
  History,
  Tag,
  AlertTriangle,
  GraduationCap,
  Shield,
  ClipboardList,
  Copy,
  Check,
  FileSearch,
  ArrowRight,
  BarChart3,
  FileSpreadsheet,
  Info,
  MessageSquare
} from 'lucide-react';
import { api } from '../services/api';
import { SafetyDocument, DocumentChunk, DocumentSearchResult, DocumentErrorItem } from '../types';
import { DocumentRagChat } from '../components/DocumentRagChat';

export const SafetyDocumentsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'chat' | 'search' | 'history'>('chat');
  const [documents, setDocuments] = useState<SafetyDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResult, setSearchResult] = useState<DocumentSearchResult | null>(null);
  const [copiedAnswer, setCopiedAnswer] = useState<boolean>(false);

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Ingestion & Analysis Report modal state (prominently surfaced after upload or on request)
  const [reportDoc, setReportDoc] = useState<SafetyDocument | null>(null);

  // Chunks inspector modal
  const [inspectDoc, setInspectDoc] = useState<SafetyDocument | null>(null);
  const [inspectedChunks, setInspectedChunks] = useState<DocumentChunk[]>([]);
  const [chunkFilter, setChunkFilter] = useState<string>('');
  const [isLoadingChunks, setIsLoadingChunks] = useState<boolean>(false);
  const [copiedChunkId, setCopiedChunkId] = useState<number | null>(null);

  // Errors / Quality Audit standalone modal
  const [auditDoc, setAuditDoc] = useState<SafetyDocument | null>(null);

  const fetchDocuments = async () => {
    setIsLoading(true);
    try {
      const data = await api.listDocuments();
      setDocuments(data);
    } catch (err) {
      console.error('Failed to load documents:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleSearch = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const q = customQuery !== undefined ? customQuery : searchQuery;
    if (!q.trim()) return;

    if (customQuery !== undefined) {
      setSearchQuery(customQuery);
    }

    setIsSearching(true);
    try {
      if (selectedDocId === 'all') {
        const result = await api.searchAllDocuments(q.trim(), 6);
        setSearchResult(result);
      } else {
        const result = await api.searchDocument(selectedDocId, q.trim(), 5);
        setSearchResult(result);
      }
    } catch (err: any) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append('file', uploadFile);
    if (uploadTitle.trim()) {
      formData.append('title', uploadTitle.trim());
    }

    try {
      const newDoc = await api.uploadDocument(formData);
      setIsUploadOpen(false);
      setUploadFile(null);
      setUploadTitle('');
      await fetchDocuments();

      // Set as active selection
      setSelectedDocId(newDoc.id);

      // Do NOT pre-fill or auto-execute questions in search!
      // Keep search clean so user frames questions themselves based on analysis.
      setSearchQuery('');
      setSearchResult(null);

      // Immediately display comprehensive Document Ingestion & Analysis Report
      setReportDoc(newDoc);
    } catch (err: any) {
      setUploadError(err.message || 'Failed to parse and index document');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSeedSample = async () => {
    setIsLoading(true);
    try {
      const sample = await api.seedSampleDocument();
      await fetchDocuments();
      setSelectedDocId(sample.id);

      // Keep search query clean and open report
      setSearchQuery('');
      setSearchResult(null);
      setReportDoc(sample);
    } catch (err) {
      console.error('Failed to seed sample:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this document and all its indexed chunks?')) return;
    try {
      await api.deleteDocument(id);
      if (selectedDocId === id) {
        setSelectedDocId('all');
        setSearchResult(null);
      }
      if (reportDoc?.id === id) {
        setReportDoc(null);
      }
      if (inspectDoc?.id === id) {
        setInspectDoc(null);
      }
      if (auditDoc?.id === id) {
        setAuditDoc(null);
      }
      await fetchDocuments();
    } catch (err) {
      console.error('Failed to delete document:', err);
    }
  };

  const openChunksInspector = async (doc: SafetyDocument) => {
    setInspectDoc(doc);
    setChunkFilter('');
    setIsLoadingChunks(true);
    try {
      const chunks = await api.getDocumentChunks(doc.id);
      setInspectedChunks(chunks);
    } catch (err) {
      console.error('Failed to load chunks:', err);
    } finally {
      setIsLoadingChunks(false);
    }
  };

  const handleCopyAnswer = () => {
    if (!searchResult) return;
    const textToCopy = `${searchResult.ai_answer.summary}\n\nKey Evidentiary Points:\n${searchResult.ai_answer.key_points.map(p => `• ${p}`).join('\n')}\n\nDirective:\n${searchResult.ai_answer.actionable_directive || ''}`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedAnswer(true);
    setTimeout(() => setCopiedAnswer(false), 2000);
  };

  const handleCopyChunk = (chunkId: number, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedChunkId(chunkId);
    setTimeout(() => setCopiedChunkId(null), 2000);
  };

  const getDocTypeBadge = (type?: string) => {
    const t = type || 'General Document';
    if (t.includes('Research Paper')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
          <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
          {t}
        </span>
      );
    } else if (t.includes('Safety Compliance') || t.includes('Standard')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
          <Shield className="h-3.5 w-3.5 text-amber-600" />
          {t}
        </span>
      );
    } else if (t.includes('SOP')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
          <ClipboardList className="h-3.5 w-3.5 text-emerald-600" />
          {t}
        </span>
      );
    } else if (t.includes('Inspection') || t.includes('Audit')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-200 shrink-0">
          <FileSearch className="h-3.5 w-3.5 text-sky-600" />
          {t}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
        <FileText className="h-3.5 w-3.5 text-slate-500" />
        {t}
      </span>
    );
  };

  // Filtered documents for History section
  const filteredDocuments = documents.filter(doc => {
    const matchesType =
      typeFilter === 'all' ||
      (typeFilter === 'research' && (doc.document_type || '').includes('Research Paper')) ||
      (typeFilter === 'safety' && (doc.document_type || '').includes('Safety')) ||
      (typeFilter === 'sop' && (doc.document_type || '').includes('SOP')) ||
      (typeFilter === 'audit' && ((doc.document_type || '').includes('Audit') || (doc.document_type || '').includes('Inspection')));

    const matchesSearch =
      !historySearch.trim() ||
      doc.title.toLowerCase().includes(historySearch.toLowerCase()) ||
      doc.filename.toLowerCase().includes(historySearch.toLowerCase());

    return matchesType && matchesSearch;
  });

  const activeDoc = typeof selectedDocId === 'number' ? documents.find(d => d.id === selectedDocId) : null;

  // Filtered chunks in Chunks Inspector
  const filteredChunks = inspectedChunks.filter(c =>
    !chunkFilter.trim() ||
    c.content.toLowerCase().includes(chunkFilter.toLowerCase()) ||
    (c.section_title || '').toLowerCase().includes(chunkFilter.toLowerCase())
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Sleek Header & Actions Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Safety Documents & AI Intelligence
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
              {documents.length} Indexed
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Document Ingestion Analysis Reports, domain keyword extraction, chunk partitioning, structural error audits & deep semantic Q&A.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleSeedSample}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 transition-colors border border-slate-200"
          >
            <BookOpen className="h-4 w-4 text-amber-600" />
            Load OSHA 1926 Manual
          </button>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-amber-500/20"
          >
            <Upload className="h-4 w-4 stroke-[2.5]" />
            Upload Document
          </button>
        </div>
      </div>

      {/* Main Navigation Tabs: AI Q&A Chat vs Semantic Search vs Document History */}
      <div className="flex flex-wrap items-center border-b border-slate-200 dark:border-slate-800 gap-2">
        <button
          onClick={() => setActiveTab('chat')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-px cursor-pointer ${
            activeTab === 'chat'
              ? 'border-blue-600 text-[#0B192C] dark:text-white font-extrabold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <MessageSquare className={`h-4 w-4 ${activeTab === 'chat' ? 'text-blue-600' : 'text-slate-400'}`} />
          AI Q&amp;A Chat (LangGraph RAG)
        </button>

        <button
          onClick={() => setActiveTab('search')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-px cursor-pointer ${
            activeTab === 'search'
              ? 'border-amber-500 text-slate-950 dark:text-white font-extrabold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className={`h-4 w-4 ${activeTab === 'search' ? 'text-amber-500' : 'text-slate-400'}`} />
          AI Chunk Search
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-px cursor-pointer ${
            activeTab === 'history'
              ? 'border-amber-500 text-slate-950 dark:text-white font-extrabold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <History className={`h-4 w-4 ${activeTab === 'history' ? 'text-amber-500' : 'text-slate-400'}`} />
          Document History &amp; Registry
          <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
            {documents.length}
          </span>
        </button>
      </div>

      {/* TAB 0: RAG + LANGGRAPH QUESTION ANSWERING CHAT */}
      {activeTab === 'chat' && (
        <DocumentRagChat
          documents={documents}
          selectedDocId={selectedDocId}
          onSelectDocId={setSelectedDocId}
        />
      )}

      {/* TAB 1: AI DOCUMENT SEARCH */}
      {activeTab === 'search' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-5">
            {/* Scope Switcher & Active Document Overview Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Search className="h-4 w-4 text-amber-500" />
                  Ask Any Question
                </h2>
                <p className="text-xs text-slate-500">
                  Frame your inquiry to retrieve grounded findings, citations, and actionable compliance directives.
                </p>
              </div>

              {/* Scope Switcher Dropdown */}
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Search In:</span>
                <select
                  value={selectedDocId}
                  onChange={(e) => {
                    const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                    setSelectedDocId(val);
                    setSearchResult(null);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                >
                  <option value="all">🌐 All Indexed Documents ({documents.length})</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      📄 {doc.title} ({doc.chunk_count} chunks)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Active Document Ingestion Banner & Quick Actions */}
            {activeDoc && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50/70 via-slate-50 to-white border border-amber-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-xs">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-bold text-slate-900">{activeDoc.title}</h4>
                      {getDocTypeBadge(activeDoc.document_type)}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {activeDoc.total_pages} page(s) • {activeDoc.chunk_count} semantic chunks • {(activeDoc.file_size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReportDoc(activeDoc)}
                    className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <BarChart3 className="h-3.5 w-3.5 text-amber-600" />
                    View Ingestion Report
                  </button>
                  <button
                    type="button"
                    onClick={() => openChunksInspector(activeDoc)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <Layers className="h-3.5 w-3.5 text-slate-500" />
                    Inspect Chunks ({activeDoc.chunk_count})
                  </button>
                </div>
              </div>
            )}

            {/* Search Input Bar (Starts Clean / User-Framed) */}
            <form onSubmit={handleSearch} className="space-y-3">
              <div className="relative flex items-center">
                <Search className="absolute left-4 h-5 w-5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Frame your question (e.g. 'What is the methodology in section 3?', 'What are the required fall protection heights?')..."
                  className="w-full pl-12 pr-32 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all shadow-inner"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setSearchResult(null); }}
                    className="absolute right-28 text-slate-400 hover:text-slate-600 p-1"
                    title="Clear query"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  className="absolute right-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                >
                  {isSearching ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-400" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      AI Search
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Document Key Concepts Reference Bar (Clicking adds keyword to query, no auto-generated canned question) */}
            {activeDoc && activeDoc.keywords && activeDoc.keywords.length > 0 && (
              <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Tag className="h-3 w-3 text-amber-500" />
                    Top Concepts in "{activeDoc.title}":
                  </span>
                  <span className="text-[10px] text-slate-400">Click to insert concept into your query</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeDoc.keywords.map((kw, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSearchQuery((prev) => (prev ? `${prev} ${kw}` : kw))}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 hover:border-amber-300 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 transition-colors shadow-2xs flex items-center gap-1"
                      title="Insert keyword"
                    >
                      <Tag className="h-2.5 w-2.5 text-amber-500" />
                      #{kw}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Guidance State When No Search Result Yet */}
            {!searchResult && (
              <div className="p-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 text-center space-y-2">
                <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h4 className="text-xs font-bold text-slate-800">
                  Frame Your Own Specific Question
                </h4>
                <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
                  {activeDoc
                    ? `Review the document analysis report, inspect the ${activeDoc.chunk_count} chunk partitions, and type any question above to search across verified passages.`
                    : `Select a document from the dropdown or search across all indexed manuals. Type your query above to generate a synthesized answer.`}
                </p>
                {activeDoc && (
                  <button
                    type="button"
                    onClick={() => setReportDoc(activeDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-bold hover:bg-amber-200 transition-colors mt-2"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Open Ingestion Analysis Report
                  </button>
                )}
              </div>
            )}

            {/* AI Synthesized Answer Card */}
            {searchResult && (
              <div className="bg-gradient-to-br from-amber-50/50 via-white to-slate-50 border border-amber-200/90 rounded-2xl p-6 shadow-xs space-y-4 animate-in fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/60 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-sm">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">AI Synthesized Analysis</h3>
                      <p className="text-[11px] text-slate-500">
                        Grounded in {searchResult.total_chunks_matched} verified document passages
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {searchResult.ai_answer.query_type && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {searchResult.ai_answer.query_type}
                      </span>
                    )}
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {Math.round(searchResult.ai_answer.confidence_score * 100)}% Match
                    </span>
                    <button
                      onClick={handleCopyAnswer}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors ml-1"
                      title="Copy Answer"
                    >
                      {copiedAnswer ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Executive Answer */}
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">Executive Answer:</span>
                  <p className="text-sm text-slate-900 leading-relaxed font-semibold">
                    {searchResult.ai_answer.summary}
                  </p>
                </div>

                {/* Detailed Breakdown */}
                {searchResult.ai_answer.detailed_explanation && (
                  <div className="text-xs text-slate-600 leading-relaxed bg-white/80 p-3.5 rounded-xl border border-slate-200/70 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Contextual Breakdown:</span>
                    <p>{searchResult.ai_answer.detailed_explanation}</p>
                  </div>
                )}

                {/* Actionable Directive Alert */}
                {searchResult.ai_answer.actionable_directive && (
                  <div className="bg-amber-100/60 border-l-4 border-amber-500 rounded-r-xl p-3.5 flex items-start gap-3">
                    <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-xs font-bold text-amber-900 uppercase tracking-wide block">Actionable Directive / Takeaway:</span>
                      <p className="text-xs text-amber-950 mt-0.5 font-medium leading-relaxed">
                        {searchResult.ai_answer.actionable_directive}
                      </p>
                    </div>
                  </div>
                )}

                {/* Key Bulleted Points */}
                {searchResult.ai_answer.key_points && searchResult.ai_answer.key_points.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Verified Evidentiary Findings:</span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {searchResult.ai_answer.key_points.map((pt, idx) => (
                        <div key={idx} className="bg-white/90 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 flex items-start gap-2 shadow-2xs">
                          <span className="h-4 w-4 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="font-medium leading-snug">{pt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Citations Preview */}
                {searchResult.ai_answer.citations && searchResult.ai_answer.citations.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">Citations:</span>
                    {searchResult.ai_answer.citations.map((c, idx) => (
                      <span key={idx} className="px-2.5 py-1 bg-slate-200/80 rounded-lg text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                        <FileCheck2 className="h-3.5 w-3.5 text-slate-600" />
                        Page {c.page_number} • {c.section_title || 'General'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENT HISTORY & REGISTRY (Image 1 Transferred Here) */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5 animate-in fade-in">
          {/* Header & Subtitle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-amber-500" />
                Document Registry & Structural Audit
              </h3>
              <p className="text-xs text-slate-500">
                Automatic identification of document types (Research Papers, Safety Standards, SOPs) with structural quality audits.
              </p>
            </div>

            {/* Type Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                onClick={() => setTypeFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                  typeFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({documents.length})
              </button>
              <button
                onClick={() => setTypeFilter('research')}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                  typeFilter === 'research' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Research Papers
              </button>
              <button
                onClick={() => setTypeFilter('safety')}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                  typeFilter === 'safety' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Safety Standards
              </button>
              <button
                onClick={() => setTypeFilter('sop')}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                  typeFilter === 'sop' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                SOPs
              </button>
            </div>
          </div>

          {/* Quick Search in History */}
          <div className="relative">
            <Search className="absolute left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Filter history by document title or filename..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          {/* Table */}
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin text-amber-500" />
              <span className="text-xs font-semibold">Loading document history...</span>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="py-12 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="h-12 w-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <FileSearch className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800">No Documents Found</h4>
                <p className="text-xs text-slate-500 max-w-sm mt-1">
                  Upload your research paper, site safety SOP, or load the OSHA 1926 construction standard.
                </p>
              </div>
              <button
                onClick={handleSeedSample}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition-all"
              >
                Load OSHA 1926 Standard
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">DOCUMENT TITLE & FILENAME</th>
                    <th className="py-3 px-4">DETECTED TYPE</th>
                    <th className="py-3 px-4">KEY TERMS</th>
                    <th className="py-3 px-4">QUALITY & ERRORS</th>
                    <th className="py-3 px-4">PAGES / CHUNKS</th>
                    <th className="py-3 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDocuments.map((doc) => {
                    const warnings = (doc.detected_errors || []).filter(e => e.severity === 'error' || e.severity === 'warning');
                    const firstError = warnings.length > 0 ? warnings[0].message : null;

                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Title & Filename */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-amber-100/70 border border-amber-200 text-amber-800 flex items-center justify-center font-bold shrink-0">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 leading-snug">{doc.title}</p>
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5">{doc.filename} • {(doc.file_size / 1024).toFixed(1)} KB</p>
                            </div>
                          </div>
                        </td>

                        {/* Detected Type */}
                        <td className="py-3.5 px-4">
                          {getDocTypeBadge(doc.document_type)}
                        </td>

                        {/* Key Terms */}
                        <td className="py-3.5 px-4 max-w-[200px]">
                          <div className="flex flex-wrap gap-1">
                            {(doc.keywords || []).slice(0, 3).map((kw, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium">
                                #{kw}
                              </span>
                            ))}
                            {(doc.keywords || []).length > 3 && (
                              <span className="text-[10px] text-slate-400 font-semibold self-center">
                                +{doc.keywords!.length - 3}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Quality & Errors (Find and Show Error!) */}
                        <td className="py-3.5 px-4 max-w-[220px]">
                          <div className="space-y-1">
                            <button
                              onClick={() => setReportDoc(doc)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
                                warnings.length > 0
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {warnings.length > 0 ? (
                                <>
                                  <AlertTriangle className="h-3 w-3 text-amber-600" />
                                  {warnings.length} Warning{warnings.length > 1 ? 's' : ''}
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                  Clean Audit
                                </>
                              )}
                            </button>
                            {firstError && (
                              <p className="text-[10px] text-amber-800 line-clamp-1 truncate" title={firstError}>
                                {firstError}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Pages / Chunks */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              {doc.total_pages}p
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                              {doc.chunk_count}c
                            </span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Analysis Report Button */}
                            <button
                              onClick={() => setReportDoc(doc)}
                              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-[11px] flex items-center gap-1 transition-all shadow-xs"
                              title="View Document Ingestion & Analysis Report"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              Report
                            </button>

                            {/* Search Button */}
                            <button
                              onClick={() => {
                                setSelectedDocId(doc.id);
                                setSearchQuery('');
                                setSearchResult(null);
                                setActiveTab('search');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors"
                              title="Ask / Search this document"
                            >
                              <Search className="h-3 w-3" />
                              Search
                            </button>

                            {/* Chunks Inspector Button */}
                            <button
                              onClick={() => openChunksInspector(doc)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors"
                              title="Inspect Document Chunks"
                            >
                              <Layers className="h-3.5 w-3.5 text-slate-500" />
                              Chunks
                            </button>

                            {/* External Link */}
                            <a
                              href={doc.file_path}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                              title="View Original File"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>

                            {/* Delete */}
                            <button
                              onClick={() => handleDelete(doc.id)}
                              className="p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete Document"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* COMPREHENSIVE DOCUMENT INGESTION & ANALYSIS REPORT MODAL */}
      {reportDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col p-6 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-amber-600" />
                    Document Ingestion & Analysis Report
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Ingested via {reportDoc.ocr_engine_used}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                  {reportDoc.title}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {reportDoc.filename} • {(reportDoc.file_size / 1024).toFixed(1)} KB • {reportDoc.total_pages} Page(s) • {reportDoc.chunk_count} Chunks
                </p>
              </div>

              <button
                onClick={() => setReportDoc(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
                title="Close Report"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {/* Executive Summary Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* 1. Classification */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Document Type
                  </span>
                  <p className="text-xs font-bold text-slate-900 line-clamp-1">
                    {reportDoc.document_type || 'General Document'}
                  </p>
                  <span className="inline-block text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    High Confidence
                  </span>
                </div>

                {/* 2. Top Keywords */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Domain Keywords
                  </span>
                  <p className="text-sm font-extrabold text-slate-900">
                    {(reportDoc.keywords || []).length} Detected
                  </p>
                  <span className="text-[10px] text-slate-500 block">
                    Ranked acronyms & terms
                  </span>
                </div>

                {/* 3. Chunking Division */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Chunks Partitioned
                  </span>
                  <p className="text-sm font-extrabold text-amber-600">
                    {reportDoc.chunk_count} Chunks
                  </p>
                  <span className="text-[10px] text-slate-500 block">
                    ~550 chars / 100 overlap
                  </span>
                </div>

                {/* 4. Quality & Error Audit */}
                {(() => {
                  const warnings = (reportDoc.detected_errors || []).filter(e => e.severity === 'warning' || e.severity === 'error');
                  return (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                        Quality Audit
                      </span>
                      <p className={`text-sm font-extrabold ${warnings.length > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {warnings.length > 0 ? `${warnings.length} Warning${warnings.length > 1 ? 's' : ''}` : 'Clean Audit'}
                      </p>
                      <span className="text-[10px] text-slate-500 block">
                        {warnings.length > 0 ? 'Review findings below' : '0 structural errors'}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* SECTION 1: TOP KEYWORDS & CONCEPT ANALYSIS */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-amber-500/20 text-amber-900 flex items-center justify-center font-bold">
                      <Tag className="h-4 w-4 text-amber-600" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Top Domain Keywords & Technical Acronyms
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Extracted technical entities, acronyms, and salient vocabulary defining this document.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">
                    {(reportDoc.keywords || []).length} Core Concepts
                  </span>
                </div>

                {(!reportDoc.keywords || reportDoc.keywords.length === 0) ? (
                  <p className="text-xs text-slate-400 italic">No salient keywords extracted.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
                    {reportDoc.keywords.map((kw, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="h-5 w-5 rounded-md bg-amber-100 text-amber-900 flex items-center justify-center text-[10px] font-bold shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 truncate" title={kw}>
                            {kw}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION 2: CHUNKING ARCHITECTURE & DIVISION */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-indigo-500/20 text-indigo-900 flex items-center justify-center font-bold">
                      <Layers className="h-4 w-4 text-indigo-600" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Document Division & Semantic Chunking Architecture
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Document was partitioned into {reportDoc.chunk_count} semantic blocks across {reportDoc.total_pages} page(s).
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const d = reportDoc;
                      setReportDoc(null);
                      openChunksInspector(d);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto shadow-2xs"
                  >
                    <Layers className="h-3.5 w-3.5 text-indigo-600" />
                    Inspect All Chunks ({reportDoc.chunk_count})
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Target Chunk Window</span>
                    <p className="font-bold text-slate-900">~550 Characters / Chunk</p>
                    <p className="text-[10px] text-slate-500">Optimized for semantic boundary retention</p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Context Boundary Overlap</span>
                    <p className="font-bold text-slate-900">100 Characters Overlap</p>
                    <p className="text-[10px] text-slate-500">Prevents sentence fragmentation across blocks</p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Page Distribution</span>
                    <p className="font-bold text-slate-900">
                      {(reportDoc.chunk_count / Math.max(1, reportDoc.total_pages)).toFixed(1)} Chunks / Page Avg
                    </p>
                    <p className="text-[10px] text-slate-500">Indexed for Okapi BM25 & dense vector search</p>
                  </div>
                </div>
              </div>

              {/* SECTION 3: STRUCTURAL QUALITY & ERROR AUDIT */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-amber-500/20 text-amber-900 flex items-center justify-center font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Structural Quality, Compliance & Formatting Error Audit
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Automated audit of versioning, mandatory sections, compliance wording & typography noise.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {(!reportDoc.detected_errors || reportDoc.detected_errors.length === 0) ? (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>Zero errors or anomalies detected. Full structural compliance verified.</span>
                    </div>
                  ) : (
                    reportDoc.detected_errors.map((err, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                          err.severity === 'error'
                            ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                            : err.severity === 'warning'
                            ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                            : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                            {err.severity === 'error' ? (
                              <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                            ) : err.severity === 'warning' ? (
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                            {err.category}
                          </span>
                          {err.page && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white border border-slate-200 text-slate-700">
                              Page {err.page}
                            </span>
                          )}
                        </div>
                        <p className="font-medium leading-relaxed">{err.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Modal Action Footer: Let User Frame the Question */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Info className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  Analysis complete. Frame your own question in AI Search based on the keywords and findings above.
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setReportDoc(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Close Report
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedDocId(reportDoc.id);
                    setSearchQuery('');
                    setSearchResult(null);
                    setReportDoc(null);
                    setActiveTab('search');
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all"
                >
                  Frame a Question About This Document
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROPER DOCUMENT CHUNKS INSPECTOR MODAL */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Document Chunks: {inspectDoc.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Total {inspectedChunks.length} Chunks Partitioned across {inspectDoc.total_pages} Page(s) • {inspectDoc.document_type}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setInspectDoc(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Filter Chunks by Keyword */}
            <div className="relative">
              <Search className="absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={chunkFilter}
                onChange={(e) => setChunkFilter(e.target.value)}
                placeholder="Search across these chunks by keyword..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            {/* Chunks List */}
            {isLoadingChunks ? (
              <div className="py-16 flex flex-col items-center justify-center text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin text-amber-500 mb-2" />
                <span className="text-xs font-semibold">Loading document chunk partitions...</span>
              </div>
            ) : filteredChunks.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No chunks match your keyword filter.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {filteredChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 hover:bg-white transition-colors space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                          Chunk #{chunk.chunk_index}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-700">
                          Page {chunk.page_number}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {chunk.section_title || 'Section'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400 font-mono">
                          ~{chunk.token_count} tokens • chars {chunk.char_start}-{chunk.char_end}
                        </span>
                        <button
                          onClick={() => handleCopyChunk(chunk.id, chunk.content)}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                          title="Copy chunk text"
                        >
                          {copiedChunkId === chunk.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-800 leading-relaxed font-mono bg-white p-3.5 rounded-xl border border-slate-200/70 whitespace-pre-wrap select-text">
                      {chunk.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500 font-medium">
                Showing {filteredChunks.length} of {inspectedChunks.length} chunks
              </span>
              <button
                onClick={() => setInspectDoc(null)}
                className="px-5 py-2.5 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FAST UPLOAD MODAL */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Upload & Index Document</h3>
                  <p className="text-[11px] text-slate-500">PDFs, Research Papers, SOPs, Standards, or Reports</p>
                </div>
              </div>
              <button
                onClick={() => setIsUploadOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Document Title (Optional)</label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. YOLOv8 Safety Compliance Research Paper 2026"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              {/* Drag and Drop Zone */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Select Document File</label>
                <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:border-amber-500 transition-colors bg-slate-50/50">
                  <input
                    type="file"
                    id="docFileInput"
                    accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <label htmlFor="docFileInput" className="cursor-pointer block space-y-2">
                    <FileText className="h-8 w-8 text-amber-500 mx-auto" />
                    {uploadFile ? (
                      <div>
                        <p className="text-xs font-bold text-slate-900">{uploadFile.name}</p>
                        <p className="text-[11px] text-slate-500">{(uploadFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-semibold text-slate-700">Click to choose PDF or Document</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Supports PDF, TXT, MD, CSV, PNG, JPG</p>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading || !uploadFile}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Parsing & Indexing...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      Upload & Index
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default SafetyDocumentsPage;
