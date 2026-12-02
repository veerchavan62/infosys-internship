import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  User as UserIcon,
  Send,
  Sparkles,
  BookOpen,
  ShieldCheck,
  FileText,
  Trash2,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Database,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  BookMarked,
  Key,
  X,
  Cpu,
  Check,
  AlertCircle
} from 'lucide-react';
import { api } from '../services/api';
import { KnowledgeCitation, SafetyDocument, GeminiLlmStatus } from '../types';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  relevant_policy?: string;
  document_reference?: string;
  page_reference?: number;
  supporting_excerpt?: string;
  citations?: KnowledgeCitation[];
  suggested_followups?: string[];
  has_relevant_documents?: boolean;
  llm_provider?: string;
  intent?: string;
  show_citations?: boolean;
}

export const KnowledgeAssistantPage: React.FC = () => {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: 'Hello! I am your SafeVision AI Safety Knowledge Assistant. I can help you understand workplace safety policies, mandatory PPE requirements, OSHA standards, and inspection procedures. What would you like to know?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      llm_provider: 'Google Gemini 2.5 Flash',
      intent: 'general_chat',
      show_citations: false,
      suggested_followups: [
        'What are the mandatory PPE requirements for construction workers?',
        'Why is wearing a helmet important?',
        'Which OSHA standards apply to head protection?'
      ]
    }
  ]);

  const [inputQuestion, setInputQuestion] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [suggestedCatalog, setSuggestedCatalog] = useState<Record<string, string[]>>({});
  const [documents, setDocuments] = useState<SafetyDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [stats, setStats] = useState<any>(null);

  // Gemini LLM Configuration state
  const [llmStatus, setLlmStatus] = useState<GeminiLlmStatus | null>(null);
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [keyValidationMsg, setKeyValidationMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [isTestingKey, setIsTestingKey] = useState<boolean>(false);
  const [isSavingKey, setIsSavingKey] = useState<boolean>(false);

  // On-demand citations expansion state (per message)
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchLlmStatus = () => {
    api.getGeminiLlmStatus()
      .then(setLlmStatus)
      .catch(() => {});
  };

  useEffect(() => {
    api.getSuggestedQuestions().then(setSuggestedCatalog).catch(() => {});
    api.listDocuments().then(setDocuments).catch(() => {});
    api.getKnowledgeStats().then(setStats).catch(() => {});
    fetchLlmStatus();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const toggleSourceDetails = (msgId: string) => {
    setExpandedSources(prev => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  const handleSend = async (questionText?: string) => {
    const q = (questionText || inputQuestion).trim();
    if (!q || isLoading) return;

    const userMessage: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    setInputQuestion('');
    setIsLoading(true);

    try {
      const history = messages
        .filter(m => m.id !== 'welcome-msg')
        .slice(-6)
        .map(m => ({ role: m.role, content: m.content }));

      const res = await api.askKnowledgeAssistant({
        question: q,
        conversation_history: history,
        document_id: selectedDocId ? Number(selectedDocId) : undefined,
        top_k: 5
      });

      const assistantMessage: AssistantMessage = {
        id: `assist-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        relevant_policy: res.relevant_policy,
        document_reference: res.document_reference,
        page_reference: res.page_reference,
        supporting_excerpt: res.supporting_excerpt,
        citations: res.citations || [],
        suggested_followups: res.suggested_followups || [],
        has_relevant_documents: res.has_relevant_documents,
        llm_provider: res.llm_provider || 'Google Gemini API',
        intent: res.intent || 'company_policy',
        show_citations: res.show_citations || false
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (err: any) {
      const errorMessage: AssistantMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `Error: ${err?.message || 'Server timeout'}. Please verify backend status and retry.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        has_relevant_documents: false,
        intent: 'general_chat',
        show_citations: false,
        llm_provider: 'System'
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: 'Conversation history cleared. Ask me any question regarding workplace safety policies, OSHA requirements, or site procedures.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        llm_provider: 'Google Gemini 2.5 Flash',
        intent: 'general_chat',
        show_citations: false,
        suggested_followups: [
          'What are the mandatory PPE requirements for construction workers?',
          'Why is wearing a helmet important?',
          'Which OSHA standards apply to head protection?'
        ]
      }
    ]);
    setExpandedSources({});
  };

  const handleTestKey = async () => {
    if (!apiKeyInput.trim()) {
      setKeyValidationMsg({ text: 'Please enter a Gemini API Key to test.', isError: true });
      return;
    }
    setIsTestingKey(true);
    setKeyValidationMsg(null);
    try {
      const res = await api.testGeminiKey(apiKeyInput.trim());
      if (res.is_valid) {
        setKeyValidationMsg({ text: 'Success: Google Gemini API Key verified and active!', isError: false });
      } else {
        setKeyValidationMsg({ text: res.message || 'Validation failed. Please verify key.', isError: true });
      }
    } catch (err: any) {
      setKeyValidationMsg({ text: err?.message || 'Failed to connect to Google Gemini API.', isError: true });
    } finally {
      setIsTestingKey(false);
    }
  };

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) {
      setKeyValidationMsg({ text: 'Please enter a Gemini API Key.', isError: true });
      return;
    }
    setIsSavingKey(true);
    setKeyValidationMsg(null);
    try {
      const res = await api.configureGeminiKey(apiKeyInput.trim());
      setKeyValidationMsg({ text: 'Gemini API Key configured and saved successfully!', isError: false });
      setLlmStatus(res.status);
      setApiKeyInput('');
      setTimeout(() => {
        setShowKeyModal(false);
        setKeyValidationMsg(null);
      }, 1500);
    } catch (err: any) {
      setKeyValidationMsg({ text: err?.message || 'Failed to configure Gemini API Key.', isError: true });
    } finally {
      setIsSavingKey(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 text-slate-800 dark:text-slate-100 transition-colors">
      
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span>AI Safety Knowledge Assistant</span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-linear-to-r from-amber-500/20 to-indigo-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  Google Gemini LLM
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Intelligent conversational assistant for workplace safety policies, PPE compliance, and OSHA standards.
              </p>
            </div>
          </div>
        </div>

        {/* Vector DB Stats & LLM Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Gemini LLM Badge / Settings button */}
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all shadow-xs cursor-pointer ${
              llmStatus?.has_key
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100'
            }`}
            title="Configure or test Google Gemini API LLM key"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <span>Gemini 2.5 Flash</span>
            <span className={`h-2 w-2 rounded-full ${llmStatus?.has_key ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
            <span className="text-[10px] font-normal opacity-80">
              {llmStatus?.has_key ? (llmStatus.masked_key || 'Connected') : 'Set API Key'}
            </span>
          </button>

          {stats && (
            <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex items-center gap-2 shadow-xs text-xs font-semibold">
              <Database className="h-3.5 w-3.5 text-amber-500" />
              <span className="text-slate-500 dark:text-slate-400">Knowledge Base:</span>
              <span className="font-mono text-slate-900 dark:text-white font-bold">
                {stats.ready_documents || 11} Docs ({stats.chromadb?.total_embedded_chunks?.toLocaleString() || stats.sqlite_chunks || '4,106'} Chunks)
              </span>
            </div>
          )}

          <button
            onClick={handleClearChat}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500 dark:hover:text-rose-400 shadow-xs text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Chat</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Sidebar + Chat Window */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        
        {/* Left Column: Suggested Questions & Filters */}
        <div className="space-y-4 lg:col-span-1">
          
          {/* Document Scope Selector */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <BookMarked className="h-3.5 w-3.5 text-amber-500" />
              <span>Target Knowledge Base</span>
            </label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
            >
              <option value="">All Uploaded Documents (Global RAG)</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title.length > 32 ? d.title.substring(0, 32) + '...' : d.title}
                </option>
              ))}
            </select>
          </div>

          {/* Suggested Questions Catalog */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Verified Query Catalog
              </h2>
            </div>

            <div className="space-y-3">
              {Object.entries(suggestedCatalog).map(([category, questions]) => (
                <div key={category} className="space-y-1.5">
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wide block">
                    {category}
                  </span>
                  <div className="space-y-1">
                    {questions.slice(0, 3).map((q, qIdx) => (
                      <button
                        key={qIdx}
                        onClick={() => handleSend(q)}
                        disabled={isLoading}
                        className="w-full text-left p-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-amber-50/60 dark:hover:bg-slate-800/80 border border-transparent hover:border-amber-200 dark:hover:border-amber-900/50 transition-colors flex items-start gap-1.5 cursor-pointer leading-tight group"
                      >
                        <ChevronRight className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500 group-hover:text-amber-500 mt-0.5 transition-colors" />
                        <span>{q}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Column: Chat History & Input */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col h-[740px] overflow-hidden">
          
          {/* Messages Area */}
          <div className="flex-1 p-5 overflow-y-auto space-y-5">
            {messages.map((msg) => {
              const isSourceExpanded = msg.show_citations || expandedSources[msg.id] || false;
              const hasSources = msg.citations && msg.citations.length > 0;
              const isChatIntent = msg.intent === 'general_chat';

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-4xl ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
                >
                  {/* Avatar */}
                  <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold shadow-xs ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-amber-500 text-slate-950 dark:bg-slate-800 dark:text-amber-400 border border-slate-200 dark:border-slate-700'
                  }`}>
                    {msg.role === 'user' ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>

                  {/* Message Content */}
                  <div className={`space-y-2.5 ${msg.role === 'user' ? 'items-end' : 'flex-1'}`}>
                    
                    {/* Bubble */}
                    <div className={`p-4 rounded-2xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-amber-500 text-slate-950 font-semibold rounded-tr-none'
                        : 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 rounded-tl-none shadow-xs'
                    }`}>
                      
                      {/* LLM Provider Indicator (Subtle header) */}
                      {msg.role === 'assistant' && msg.llm_provider && (
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-500 mb-1.5">
                          <Sparkles className="h-3 w-3 text-amber-500" />
                          <span>{msg.llm_provider}</span>
                        </div>
                      )}

                      {/* Clean Markdown Prose */}
                      <div className="whitespace-pre-line space-y-2 text-xs leading-relaxed">
                        {msg.content}
                      </div>

                      {/* On-Demand Source Details Button (Shown when sources exist and not general chat) */}
                      {msg.role === 'assistant' && hasSources && !isChatIntent && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => toggleSourceDetails(msg.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs hover:border-amber-400 transition-all cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-amber-500" />
                            <span>{isSourceExpanded ? 'Hide Supporting Sources' : `View Supporting Sources (${msg.citations!.length})`}</span>
                            <ChevronDown className={`h-3 w-3 transition-transform ${isSourceExpanded ? 'rotate-180' : ''}`} />
                          </button>
                          {msg.page_reference && !isSourceExpanded && (
                            <span className="text-[10px] font-mono text-slate-400">
                              Ref: Page {msg.page_reference}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Collapsible Verified Citations & References Mode */}
                      {msg.role === 'assistant' && isSourceExpanded && hasSources && (
                        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700/80 space-y-3 animate-in fade-in duration-150">
                          
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                              <span>Verified Document Sources ({msg.citations!.length})</span>
                            </span>
                          </div>

                          <div className="space-y-2">
                            {msg.citations!.map((cite, cIdx) => (
                              <div
                                key={cIdx}
                                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1.5 shadow-2xs"
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                    <FileText className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                    <span>{cite.document_title}</span>
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0">
                                    Page {cite.page_number}
                                  </span>
                                </div>

                                {cite.section_title && (
                                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    {cite.section_title}
                                  </p>
                                )}

                                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border-l-2 border-amber-500 text-[11px] text-slate-600 dark:text-slate-300 font-serif italic leading-relaxed">
                                  "{cite.supporting_excerpt}"
                                </div>
                              </div>
                            ))}
                          </div>

                        </div>
                      )}

                    </div>

                    {/* Dynamic Suggested Follow-ups */}
                    {msg.suggested_followups && msg.suggested_followups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {msg.suggested_followups.map((fUp, fIdx) => (
                          <button
                            key={fIdx}
                            onClick={() => handleSend(fUp)}
                            disabled={isLoading}
                            className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer transition-colors flex items-center gap-1"
                          >
                            <span>{fUp}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Timestamp */}
                    <span className="text-[10px] text-slate-400 block px-1">
                      {msg.timestamp}
                    </span>

                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex gap-3 max-w-4xl">
                <div className="h-8 w-8 rounded-xl bg-amber-500 text-slate-950 dark:bg-slate-800 dark:text-amber-400 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4 animate-spin" />
                </div>
                <div className="p-4 rounded-2xl rounded-tl-none bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 text-amber-500 animate-spin" />
                  <span>Thinking & consulting safety knowledge base...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 focus-within:ring-2 focus-within:ring-amber-500 focus-within:border-amber-500 transition-all">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={inputQuestion}
                onChange={(e) => setInputQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a workplace safety question, request policies, or ask for citations..."
                disabled={isLoading}
                className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={!inputQuestion.trim() || isLoading}
                className="p-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 pt-1.5">
              <span>Direct contextual answers • Verified policy citations available on-demand</span>
              <span className="font-mono">Google Gemini 2.5 Flash</span>
            </div>
          </div>

        </div>

      </div>

      {/* Gemini API Key Configuration Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Sparkles className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">
                  Google Gemini API LLM Configuration
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setShowKeyModal(false); setKeyValidationMsg(null); }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <span className="font-bold flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-amber-500" />
                  Primary Model: gemini-2.5-flash (with gemini-flash-latest fallback)
                </span>
                <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                  Connect SafeVision AI to Google's official Gemini API to synthesize deep, conversational, policy-grounded answers from your uploaded ChromaDB safety documentation.
                </p>
              </div>

              {/* Status Display */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400">Current Status:</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    llmStatus?.has_key
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}>
                    {llmStatus?.has_key ? 'Active & Configured' : 'Needs API Key'}
                  </span>
                </div>
                {llmStatus?.masked_key && (
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Configured Key:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{llmStatus.masked_key}</span>
                  </div>
                )}
              </div>

              {/* Key Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>{llmStatus?.has_key ? 'Replace / Update Gemini API Key:' : 'Enter Gemini API Key:'}</span>
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-600 dark:text-amber-400 font-normal hover:underline inline-flex items-center gap-1"
                  >
                    <span>Get free key</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full text-xs font-mono px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Key is saved in backend environment (`.env`) and used for RAG synthesis.
                </p>
              </div>

              {/* Validation / Status Message */}
              {keyValidationMsg && (
                <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 font-medium border ${
                  keyValidationMsg.isError
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                }`}>
                  {keyValidationMsg.isError ? (
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  )}
                  <span>{keyValidationMsg.text}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestKey}
                disabled={isTestingKey || !apiKeyInput.trim()}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isTestingKey ? 'animate-spin' : ''}`} />
                <span>{isTestingKey ? 'Testing...' : 'Test Key'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setShowKeyModal(false); setKeyValidationMsg(null); }}
                  className="px-3 py-1.5 bg-transparent hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveKey}
                  disabled={isSavingKey || !apiKeyInput.trim()}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Key className="h-3.5 w-3.5" />
                  <span>{isSavingKey ? 'Saving...' : 'Save & Enable'}</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
