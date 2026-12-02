import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  User as UserIcon,
  Send,
  Trash2,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  BookOpen,
  ScanEye,
  GitBranch,
  RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import { SafetyDocument, Site, KnowledgeCitation, WorkflowVisualFinding } from '../types';

interface RagChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  intent?: string;
  validationStatus?: string;
  validationNotes?: string;
  executionTrace?: string[];
  citations?: KnowledgeCitation[];
  visualFindings?: WorkflowVisualFinding[];
  visualSummary?: Record<string, any>;
  llmProvider?: string;
  suggestedFollowups?: string[];
  isError?: boolean;
}

interface DocumentRagChatProps {
  documents: SafetyDocument[];
  selectedDocId: number | 'all';
  onSelectDocId: (val: number | 'all') => void;
}

const STARTER_PROMPTS = [
  'What are the mandatory PPE requirements for construction workers?',
  'Which OSHA policy applies to our recent missing helmet violations?',
  'How many inspections and PPE violations are recorded in the system?',
  'What are the fall protection rules and height thresholds?'
];

export const DocumentRagChat: React.FC<DocumentRagChatProps> = ({
  documents,
  selectedDocId,
  onSelectDocId
}) => {
  const [messages, setMessages] = useState<RagChatMessage[]>(() => [
    {
      id: 'welcome-rag-chat',
      role: 'assistant',
      content:
        'Hello! Ask any question about your uploaded workplace safety PDFs, OSHA compliance rules, or recent visual detection results. I use a 5-node LangGraph workflow combining ChromaDB document search and live inspection records, with verified source citations.',
      timestamp: 'Ready',
      intent: 'general',
      validationStatus: 'DIRECT_CHAT',
      llmProvider: 'VisionDesk LangGraph Workflow',
      suggestedFollowups: STARTER_PROMPTS
    }
  ]);

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [question, setQuestion] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = async (customText?: string) => {
    const q = (customText !== undefined ? customText : question).trim();
    if (!q || isLoading) return;

    setErrorBanner(null);
    const userMsg: RagChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (customText === undefined) setQuestion('');
    setIsLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== 'welcome-rag-chat' && !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await api.askWorkflow({
        question: q,
        conversation_history: history,
        document_id: typeof selectedDocId === 'number' ? selectedDocId : undefined,
        site_id: selectedSiteId ? Number(selectedSiteId) : undefined,
        top_k: 5
      });

      const aiMsg: RagChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        intent: res.intent,
        validationStatus: res.validation_status,
        validationNotes: res.validation_notes,
        executionTrace: res.execution_trace,
        citations: res.citations || [],
        visualFindings: res.visual_findings || [],
        visualSummary: res.visual_summary || {},
        llmProvider: res.llm_provider,
        suggestedFollowups: res.suggested_followups || []
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      const msg = err?.message || 'Unable to process question via LangGraph RAG service.';
      setErrorBanner(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `I encountered an issue executing the workflow: ${msg}. Please verify your connection or uploaded documents and try again.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
          validationStatus: 'ERROR'
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearChat = () => {
    setErrorBanner(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content:
          'Chat cleared. Ask a new question about your uploaded safety documents, OSHA policies, or visual PPE inspections.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        intent: 'general',
        validationStatus: 'DIRECT_CHAT',
        suggestedFollowups: STARTER_PROMPTS
      }
    ]);
  };

  const renderValidationBadge = (status?: string) => {
    if (!status) return null;
    if (status === 'VALID' || status === 'REGENERATED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
          <CheckCircle2 className="h-3 w-3" />
          {status === 'REGENERATED' ? 'Validated (Refined)' : 'Answer Validated'}
        </span>
      );
    }
    if (status === 'INSUFFICIENT_INFO') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
          <AlertTriangle className="h-3 w-3" />
          Insufficient Context
        </span>
      );
    }
    if (status === 'ERROR') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <AlertCircle className="h-3 w-3" />
          Error
        </span>
      );
    }
    return null;
  };

  const renderRouteLabel = (intent?: string) => {
    if (!intent || intent === 'general') return null;
    const labels: Record<string, string> = {
      document: 'Route: Document RAG (ChromaDB)',
      visual: 'Route: Visual Detection Records',
      both: 'Route: Parallel Document RAG + Visual Detection'
    };
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
        <GitBranch className="h-3 w-3" />
        {labels[intent] || `Route: ${intent}`}
      </span>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
      {/* Chat Toolbar */}
      <div className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#0B192C] text-white flex items-center justify-center shadow-xs shrink-0">
            <Bot className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
                VisionDesk AI — Document &amp; Safety Q&amp;A
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                LangGraph + ChromaDB
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ask questions grounded in uploaded PDFs and live YOLOv8 safety records with verified page citations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedDocId}
            onChange={(e) => onSelectDocId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Documents ({documents.filter((d) => d.status === 'READY').length})</option>
            {documents
              .filter((d) => d.status === 'READY')
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} ({doc.total_pages}p)
                </option>
              ))}
          </select>

          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="">All Workzones (Visual Context)</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleClearChat}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-300 hover:text-rose-600 border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Chat</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorBanner && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Conversation History Area */}
      <div className="p-5 space-y-5 max-h-[540px] min-h-[360px] overflow-y-auto bg-slate-50/40 dark:bg-slate-950/40">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {!isUser && (
                <div className="h-8 w-8 rounded-xl bg-[#0B192C] text-white flex items-center justify-center shrink-0 mt-1 shadow-xs">
                  <Bot className="h-4 w-4 text-blue-400" />
                </div>
              )}

              <div className={`max-w-[88%] sm:max-w-[78%] space-y-2.5 ${isUser ? 'items-end' : 'items-start'}`}>
                {/* Main Bubble */}
                <div
                  className={`rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed shadow-2xs ${
                    isUser
                      ? 'bg-[#0B192C] text-white rounded-tr-xs'
                      : msg.isError
                      ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-tl-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {!isUser && (msg.validationStatus || msg.intent) && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      {renderValidationBadge(msg.validationStatus)}
                      {renderRouteLabel(msg.intent)}
                      {msg.llmProvider && (
                        <span className="text-[10px] text-slate-400 font-medium ml-auto">
                          {msg.llmProvider} • {msg.timestamp}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Visual Detection Findings Summary (when LangGraph routed to visual or both) */}
                {!isUser && msg.visualFindings && msg.visualFindings.length > 0 && (
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/70 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                        <ScanEye className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        Retrieved Visual Detection &amp; Violation Records
                      </span>
                      {msg.visualSummary?.total_inspections !== undefined && (
                        <span className="text-[10px] font-mono font-bold text-blue-700 dark:text-blue-300">
                          {msg.visualSummary.total_inspections} Inspections • {msg.visualSummary.total_violations} Violations
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.visualFindings.slice(0, 4).map((vf, idx) => (
                        <div
                          key={`${vf.record_type}-${vf.id}-${idx}`}
                          className="bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800 rounded-lg p-2.5 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
                            <span>
                              {vf.record_type === 'inspection'
                                ? `Inspection #${vf.id} (${vf.media_type})`
                                : `${vf.worker_label} — ${vf.violation_type}`}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] uppercase ${
                                vf.status === 'PASS' || vf.status === 'Resolved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {vf.status}
                            </span>
                          </div>
                          <p className="text-slate-500 dark:text-slate-400 truncate">
                            {vf.site_name} • {vf.record_type === 'inspection' ? `Score ${vf.safety_score}%` : `${vf.severity} Risk`}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Source Citations Card (Module 3.8 & Module 4.5) */}
                {!isUser && msg.citations && msg.citations.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                        Supporting Source Citations ({msg.citations.length})
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">ChromaDB Vector Grounded</span>
                    </div>

                    <div className="space-y-2">
                      {msg.citations.map((cit, cIdx) => (
                        <div
                          key={`${cit.document_id}-${cit.page_number}-${cIdx}`}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                              <FileText className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                              <span>{cit.document_title}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-[10px] font-bold">
                                Page {cit.page_number}
                              </span>
                              {cit.section_title && (
                                <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-medium max-w-[180px] truncate">
                                  {cit.section_title}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 italic leading-relaxed border-l-2 border-blue-400 pl-2">
                            "{cit.supporting_excerpt}"
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Suggested Follow-ups */}
                {!isUser && msg.suggestedFollowups && msg.suggestedFollowups.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {msg.suggestedFollowups.map((fq, fIdx) => (
                      <button
                        key={fIdx}
                        type="button"
                        onClick={() => handleSend(fq)}
                        disabled={isLoading}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200 dark:border-slate-700 hover:border-blue-300 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {fq}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isUser && (
                <div className="h-8 w-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-1 shadow-xs">
                  <UserIcon className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-xl bg-[#0B192C] text-white flex items-center justify-center shrink-0">
              <RefreshCw className="h-4 w-4 text-blue-400 animate-spin" />
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-tl-xs px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-blue-600 animate-pulse" />
              <span>Executing LangGraph workflow: Analyzing query → Retrieving ChromaDB &amp; Vision records → Validating answer...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about uploaded safety PDFs, OSHA policies, or recent PPE inspection findings..."
          disabled={isLoading}
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={isLoading || !question.trim()}
          className="px-4 py-2.5 rounded-xl bg-[#0B192C] hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
        >
          <Send className="h-4 w-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};
