import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText,
  BookOpen,
  Send,
  MessageSquare,
  Sparkles,
  HelpCircle,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Layers,
  ArrowRight,
  HardHat,
  Eye,
  Download,
  Info,
  RefreshCw,
  Trash2,
  User,
  Cpu,
  Activity,
  Check,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { api } from '../services/api';
import { VisionPolicyAnalysisResult, ChatMessage, ModelAuditInfo } from '../types';
import { getMediaUrl } from '../utils/media';

const TASK_CONTEXT_OPTIONS = [
  { id: 'general', name: 'General Construction Zone', ppe: ['Helmet', 'Vest', 'Boots'] },
  { id: 'scaffolding', name: 'Scaffolding & Work at Heights', ppe: ['Helmet', 'Vest', 'Boots', 'Gloves'] },
  { id: 'heavy_machinery', name: 'Heavy Machinery & Crane Operating Lane', ppe: ['Helmet', 'Vest', 'Boots'] },
  { id: 'excavation', name: 'Trenching & Excavation Area', ppe: ['Helmet', 'Vest', 'Boots'] },
  { id: 'chemical', name: 'Chemical & Solvent Handling Facility', ppe: ['Goggles', 'Gloves', 'Boots', 'Vest'] },
  { id: 'welding', name: 'Hot Work & Structural Welding Bay', ppe: ['Goggles', 'Gloves', 'Boots', 'Helmet'] }
];

export const VisionPolicyAnalysisPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Upload & Form State
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [taskContext, setTaskContext] = useState<string>('general');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Analysis Result State
  const [result, setResult] = useState<VisionPolicyAnalysisResult | null>(null);
  const [activeImageView, setActiveImageView] = useState<'annotated' | 'original'>('annotated');
  const [selectedWorkerId, setSelectedWorkerId] = useState<number | null>(null);
  const [showModelDetails, setShowModelDetails] = useState<boolean>(false);
  const [modelAudit, setModelAudit] = useState<ModelAuditInfo | null>(null);

  // Fetch model architecture audit info on mount
  useEffect(() => {
    api.getModelAudit()
      .then((data) => setModelAudit(data))
      .catch((err) => console.warn('Could not load model audit info:', err));
  }, []);

  // Conversational Assistant State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuestion, setInputQuestion] = useState<string>('');
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);

  // Handle Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (selectedFile: File) => {
    setErrorMessage(null);
    const ext = selectedFile.name.split('.').pop()?.toLowerCase();
    const validExts = ['jpg', 'jpeg', 'png', 'webp', 'bmp'];
    if (!ext || !validExts.includes(ext)) {
      setErrorMessage(`Unsupported format '.${ext}'. Please upload an image in JPG, PNG, WEBP, or BMP.`);
      return;
    }
    if (selectedFile.size > 25 * 1024 * 1024) {
      setErrorMessage('Image size exceeds maximum limit of 25 MB.');
      return;
    }

    setFile(selectedFile);
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    setResult(null);
    setMessages([]);
  };

  const handleRemoveImage = () => {
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setResult(null);
    setMessages([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRunAnalysis = async () => {
    if (!file) {
      setErrorMessage('Please select or drag an image to analyze.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);
    setProgressStage('Uploading image to SafeVision AI...');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('task_context', taskContext);
    formData.append('site_id', '1');

    try {
      setTimeout(() => setProgressStage('Running YOLOv8 person localization & anatomical PPE segmentation...'), 800);
      setTimeout(() => setProgressStage('Scanning Document Knowledge Base for matching company policies...'), 1800);
      setTimeout(() => setProgressStage('Synthesizing RAG compliance grounding & risk classifications...'), 2600);

      const data = await api.analyzeVisionPolicy(formData);
      setResult(data);
      setActiveImageView('annotated');

      // Initialize initial welcome message in conversational assistant
      const initialGreeting: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: `I've analyzed **${file.name}** under the **${TASK_CONTEXT_OPTIONS.find((t) => t.id === taskContext)?.name || 'General Construction'}** context.\n\n` +
          `• **Workers Detected**: ${data.total_workers}\n` +
          `• **Overall Safety Score**: **${data.safety_score.toFixed(1)}/100** [${data.status}]\n` +
          `• **Identified Violations**: ${data.violations.length}\n\n` +
          `You can ask me questions about the detected workers, evidence from the image, company policy mandates, or recommended corrective actions.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggested_followups: data.suggested_questions.slice(0, 3)
      };
      setMessages([initialGreeting]);
    } catch (err: any) {
      setErrorMessage(err.message || 'Vision Policy Analysis failed. Please check backend connection.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputQuestion).trim();
    if (!query || isChatLoading) return;

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputQuestion('');
    setIsChatLoading(true);

    try {
      const response = await api.chatVisionPolicyAssistant({
        question: query,
        analysis_context: result || {},
        messages: messages.map((m) => ({ role: m.role, content: m.content }))
      });

      const assistantMessage: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        citations: response.citations,
        is_company_policy: response.is_company_policy,
        suggested_followups: response.suggested_followups
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: `Error retrieving policy response: ${err.message || 'Network error'}. Please try again.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsChatLoading(false);
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <ScanEye className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-heading font-black text-slate-900 dark:text-white tracking-tight">
                AI Vision Policy Analysis & RAG
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Detect workers and PPE with YOLOv8, retrieve grounded company safety policies via RAG, and interact with the Conversational Safety Assistant.
              </p>
            </div>
          </div>
        </div>

        {result && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleRemoveImage}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>New Analysis</span>
            </button>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5 shadow-xs">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* SECTION 1: UPLOAD & PRE-ANALYSIS INTERFACE */}
      {!result && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !previewUrl && fileInputRef.current?.click()}
            className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-10 flex flex-col items-center justify-center transition-all min-h-[360px] text-center ${
              isDragging
                ? 'border-amber-500 bg-amber-500/5 scale-[1.01]'
                : previewUrl
                ? 'border-emerald-500/50 bg-emerald-50/10 dark:bg-emerald-950/10'
                : 'border-slate-300 dark:border-slate-800 hover:border-amber-500 dark:hover:border-amber-500 bg-white dark:bg-slate-900/80 cursor-pointer shadow-xs'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.bmp"
              onChange={handleFileChange}
              className="hidden"
            />

            {previewUrl ? (
              <div className="space-y-5 w-full flex flex-col items-center">
                <div className="relative max-h-[340px] w-full max-w-lg rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700 bg-slate-950 flex items-center justify-center">
                  <img
                    src={previewUrl}
                    alt="Uploaded Workplace Preview"
                    className="max-h-[340px] w-auto object-contain"
                  />
                  <div className="absolute top-2.5 right-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage();
                      }}
                      className="p-1.5 rounded-lg bg-slate-950/80 hover:bg-rose-600 text-white text-xs transition-colors backdrop-blur-xs border border-white/20"
                      title="Remove image"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="text-center">
                  <p className="font-heading font-bold text-sm text-slate-900 dark:text-white">
                    {file?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {file ? (file.size / (1024 * 1024)).toFixed(2) : '0'} MB • Ready for YOLOv8 Vision & Policy RAG
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md">
                  <button
                    type="button"
                    onClick={handleRunAnalysis}
                    disabled={isAnalyzing}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-heading font-extrabold text-xs rounded-xl transition-all shadow-md shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isAnalyzing ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin text-slate-950" />
                        <span>Analyzing Image with YOLO & RAG...</span>
                      </>
                    ) : (
                      <>
                        <ScanEye className="h-4 w-4" />
                        <span>Analyze Image with YOLOv8 & RAG</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:w-auto px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    Choose Different Image
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-16 w-16 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center mx-auto shadow-xs border border-amber-500/20">
                  <UploadCloud className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="font-heading font-extrabold text-base text-slate-900 dark:text-white">
                    Drag & Drop Workplace Safety Image
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                    Upload construction site photos or CCTV snapshots. Supports JPG, PNG, WEBP, and BMP up to 25 MB.
                  </p>
                </div>
                <button
                  type="button"
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold transition-all shadow-xs"
                >
                  Browse Files
                </button>
              </div>
            )}
          </div>

          {/* Hint Notice */}
          <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/60 text-xs text-slate-700 dark:text-amber-200 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Info className="h-4 w-4 text-amber-500 shrink-0" />
              <span>YOLOv8 detects workers and PPE compliance, automatically grounded against company policies via RAG.</span>
            </span>
            <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-bold hidden sm:inline">
              YOLOv8 + Okapi BM25 RAG
            </span>
          </div>
        </div>
      )}

      {/* Global Processing Overlay */}
      {isAnalyzing && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex flex-col items-center justify-center p-6 text-white text-center">
          <div className="animate-scan-line"></div>
          <RefreshCw className="h-12 w-12 text-amber-400 animate-spin mb-4" />
          <p className="font-heading font-extrabold text-lg tracking-tight mb-1">
            SafeVision Vision Policy Intelligence
          </p>
          <p className="text-xs text-slate-400 font-mono animate-pulse max-w-md">
            {progressStage}
          </p>
        </div>
      )}

      {/* SECTION 2: RESULTS DASHBOARD & CONVERSATIONAL RAG ASSISTANT */}
      {result && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Top Outcome Banner */}
          <div className={`p-4 rounded-2xl border shadow-sm flex items-center justify-between gap-4 ${
            result.status === 'PASS'
              ? 'bg-emerald-600 dark:bg-emerald-700 text-white border-emerald-700'
              : result.status === 'FAIL'
              ? 'bg-[#E13434] text-white border-red-700'
              : 'bg-amber-500 text-slate-950 border-amber-600'
          }`}>
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
                {result.status === 'PASS' ? (
                  <ShieldCheck className="h-6 w-6 text-white" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-white" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-black/20 tracking-wider">
                    VISION POLICY OUTCOME
                  </span>
                  <span className="text-xl font-heading font-black tracking-wide">{result.status}</span>
                </div>
                <p className="text-xs mt-0.5 opacity-90 font-medium">
                  Overall Workplace Safety Score: <b>{result.safety_score.toFixed(1)}/100</b> • Workers Detected: {result.total_workers} • Violations: {result.violations.length}
                </p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <span className="text-xs bg-white/20 px-3 py-1.5 rounded-xl font-bold">
                Context: {TASK_CONTEXT_OPTIONS.find((t) => t.id === result.task_context)?.name || 'General Construction'}
              </span>
            </div>
          </div>

          {/* Main Grid: Detection Media & Violation Cards (7 cols) + AI Assistant Panel (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LEFT COLUMN: Media Viewport & Violation Summaries (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Media Card */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700">
                    <button
                      onClick={() => setActiveImageView('annotated')}
                      className={`px-3 py-1 rounded-md transition-all font-bold cursor-pointer ${
                        activeImageView === 'annotated'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      YOLOv8 Detection Overlay
                    </button>
                    <button
                      onClick={() => setActiveImageView('original')}
                      className={`px-3 py-1 rounded-md transition-all font-bold cursor-pointer ${
                        activeImageView === 'original'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      Raw Source Image
                    </button>
                  </div>

                  <a
                    href={getMediaUrl(activeImageView === 'annotated' ? result.annotated_image_url : result.original_image_url)}
                    download
                    className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <Download className="h-3.5 w-3.5" /> Save Asset
                  </a>
                </div>

                {/* Viewport */}
                <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-900 min-h-[380px] max-h-[500px] flex items-center justify-center relative">
                  <img
                    src={getMediaUrl(activeImageView === 'annotated' ? result.annotated_image_url : result.original_image_url)}
                    alt="Workplace Safety Detection"
                    className="w-full h-full object-contain max-h-[480px]"
                  />
                </div>

                {/* Legend Bar */}
                <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
                      Compliant PPE
                    </span>
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span>
                      Potential Violation
                    </span>
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-400"></span>
                      Unable to Verify
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                    SafeSight YOLOv8s PPE (19 Classes)
                  </span>
                </div>
              </div>

              {/* SECTION: PPE COMPLIANCE INDEX */}
              {(() => {
                const helmetComp = result.helmet_compliance ?? (
                  result.workers.length > 0
                    ? (result.workers.filter((w) => w.ppe_state?.helmet?.detected === true).length / result.workers.length) * 100
                    : 100
                );
                const vestComp = result.vest_compliance ?? (
                  result.workers.length > 0
                    ? (result.workers.filter((w) => w.ppe_state?.vest?.detected === true).length / result.workers.length) * 100
                    : 100
                );
                const bootsComp = result.boots_compliance ?? (
                  result.workers.length > 0
                    ? (result.workers.filter((w) => w.ppe_state?.boots?.detected === true).length / result.workers.length) * 100
                    : 100
                );
                const audit = result.model_audit || modelAudit;

                return (
                  <>
                    {/* CARD 1: PPE COMPLIANCE INDEX */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            <HardHat className="h-4 w-4" />
                          </div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            PPE Compliance Index
                          </h3>
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                          Overall: {result.safety_score.toFixed(1)}/100
                        </span>
                      </div>

                      <div className="space-y-3">
                        {/* Safety Helmet / Hard Hat */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Safety Helmet / Hard Hat</span>
                            <span className={`font-mono font-bold ${helmetComp >= 90 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {helmetComp.toFixed(1)}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                            <div
                              className={`h-2.5 rounded-full transition-all duration-500 ${helmetComp >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.max(2, Math.min(100, helmetComp))}%` }}
                            />
                          </div>
                        </div>

                        {/* Reflective Safety Vest */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Reflective Safety Vest</span>
                            <span className={`font-mono font-bold ${vestComp >= 90 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {vestComp.toFixed(1)}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                            <div
                              className={`h-2.5 rounded-full transition-all duration-500 ${vestComp >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.max(2, Math.min(100, vestComp))}%` }}
                            />
                          </div>
                        </div>

                        {/* Certified Safety Boots */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Certified Safety Boots</span>
                            <span className={`font-mono font-bold ${bootsComp >= 85 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {bootsComp.toFixed(1)}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                            <div
                              className={`h-2.5 rounded-full transition-all duration-500 ${bootsComp >= 85 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.max(2, Math.min(100, bootsComp))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* CARD 2: WORKER-BY-WORKER INSPECTION BREAKDOWN */}
                    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                              Worker-by-Worker Inspection Breakdown
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Individual anatomical assessment and spatial PPE association for each detected worker
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {result.workers.length} {result.workers.length === 1 ? 'Worker' : 'Workers'} Localized
                        </span>
                      </div>

                      <div className="space-y-3.5">
                        {result.workers.length === 0 ? (
                          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-xs italic text-center">
                            No human workers detected in the current image.
                          </div>
                        ) : (
                          result.workers.map((w) => {
                            const isSelected = selectedWorkerId === w.worker_id;
                            const isWorkerViolating = Object.values(w.ppe_state || {}).some(
                              (p: any) => p.is_required && p.detected === false
                            );

                            return (
                              <div
                                key={w.worker_id}
                                onClick={() => setSelectedWorkerId(isSelected ? null : w.worker_id)}
                                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-amber-500 bg-amber-50/10 dark:bg-amber-950/20 shadow-sm ring-1 ring-amber-500/50'
                                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-850/50'
                                }`}
                              >
                                {/* Worker Title Row */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                                  <div className="flex items-center gap-2.5">
                                    <span className="h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-800 font-mono text-xs font-black flex items-center justify-center text-slate-700 dark:text-slate-300">
                                      W{w.worker_id}
                                    </span>
                                    <div>
                                      <h4 className="font-heading font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                                        <span>{w.worker_label}</span>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                          isWorkerViolating
                                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900'
                                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                                        }`}>
                                          {isWorkerViolating ? 'Safety Infraction' : 'Fully Compliant'}
                                        </span>
                                      </h4>
                                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                                        <span>Detection Conf: <b>{(w.confidence * 100).toFixed(1)}%</b></span>
                                        <span>•</span>
                                        <span>BBox: [{w.bbox.join(', ')}]</span>
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSendMessage(`Give me a detailed safety report for ${w.worker_label}, including its detected PPE and bounding box.`);
                                    }}
                                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 self-start sm:self-auto bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20"
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    <span>Ask AI about {w.worker_label}</span>
                                  </button>
                                </div>

                                {/* PPE State Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                                  {['helmet', 'vest', 'boots'].map((item) => {
                                    const state = w.ppe_state?.[item];
                                    if (!state) return null;
                                    const itemName = item === 'helmet' ? 'Safety Helmet' : item === 'vest' ? 'Safety Vest' : 'Safety Boots';
                                    const isPass = state.detected === true;
                                    const isFail = state.detected === false && state.is_required;

                                    return (
                                      <div
                                        key={item}
                                        className={`p-2.5 rounded-lg border text-xs flex flex-col justify-between ${
                                          isPass
                                            ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                                            : isFail
                                            ? 'bg-rose-500/5 dark:bg-rose-950/20 border-rose-500/30 text-rose-900 dark:text-rose-200'
                                            : 'bg-slate-100/50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between mb-1">
                                          <span className="font-bold text-[11px]">{itemName}</span>
                                          {isPass ? (
                                            <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                              <Check className="h-3 w-3 stroke-[3]" /> Pass
                                            </span>
                                          ) : isFail ? (
                                            <span className="flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                              <X className="h-3 w-3 stroke-[3]" /> Missing
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-semibold text-slate-500">Unverified</span>
                                          )}
                                        </div>
                                        <div className="text-[10px] opacity-75 font-mono">
                                          Conf: {(state.confidence * 100).toFixed(1)}%
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Sub-boxes & Detected PPE Evidence */}
                                {w.associated_ppe && w.associated_ppe.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-slate-200/40 dark:border-slate-800/40 flex flex-wrap items-center gap-1.5 text-[10px]">
                                    <span className="text-slate-400 font-semibold">Associated YOLO Detections:</span>
                                    {w.associated_ppe.map((p: any, pIdx: number) => (
                                      <span
                                        key={pIdx}
                                        className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] border border-slate-300/60 dark:border-slate-700"
                                      >
                                        {p.class_name} ({(p.confidence * 100).toFixed(0)}%)
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* CARD 3: TECHNICAL MODEL ARCHITECTURE & ACCURACY AUDIT */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowModelDetails(!showModelDetails)}
                        className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-500 border border-sky-500/20">
                            <Cpu className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="font-heading font-extrabold text-xs uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                              <span>YOLOv8 Neural Model Specifications & Audit</span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-500/20">
                                SafeSight YOLOv8s Active
                              </span>
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Ultralytics YOLOv8s custom-trained on workplace PPE dataset (19 classes, NMS IoU 0.45)
                            </p>
                          </div>
                        </div>
                        <div className="text-slate-400">
                          {showModelDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </div>
                      </button>

                      {showModelDetails && (
                        <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-4 text-xs">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[11px]">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block font-sans font-semibold">Architecture</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {audit?.model_architecture || 'YOLOv8s-Detection'}
                              </span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block font-sans font-semibold">Checkpoint File</span>
                              <span className="font-bold text-amber-600 dark:text-amber-400">
                                {audit?.weights_file || 'ppe_yolov8s.pt'}
                              </span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block font-sans font-semibold">Class Count</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {audit?.num_classes || 19} Classes
                              </span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] text-slate-400 block font-sans font-semibold">NMS IoU Threshold</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {audit?.nms_iou_threshold || 0.45}
                              </span>
                            </div>
                          </div>

                          {audit?.classes && (
                            <div className="space-y-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block font-sans">
                                Trained Dataset Classes ({audit.classes.length}):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {audit.classes.map((clsName: string, idx: number) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-mono text-[10px] border border-slate-200 dark:border-slate-800"
                                  >
                                    {clsName}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 text-sky-900 dark:text-sky-200 text-[11px] flex items-center gap-2">
                            <Info className="h-4 w-4 shrink-0 text-sky-500" />
                            <span>
                              Bounding boxes strictly adhere to neural tensor predictions with letterbox coordinate normalization. No simulated or arbitrary crops are generated.
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}

              {/* Identified Safety Violations & RAG Grounding Cards */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-500" />
                    Identified Violations & Grounded Company Policies
                  </h3>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {result.violations.length} {result.violations.length === 1 ? 'Item' : 'Items'} Detected
                  </span>
                </div>

                {result.violations.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <p className="font-bold">Zero Violations Detected</p>
                      <p className="text-[11px] opacity-90 mt-0.5">
                        All detected workers are fully equipped with required PPE adhering to company safety guidelines.
                      </p>
                    </div>
                  </div>
                ) : (
                  result.violations.map((v) => (
                    <div
                      key={v.id}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                    >
                      {/* Violation Header & Badges */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-heading font-extrabold text-sm text-rose-700 dark:text-rose-400">
                              {v.violation_id}: {v.title.toUpperCase()}
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold mt-0.5">
                            Target: {v.worker_label} • Detection Confidence: <b>{(v.confidence * 100).toFixed(1)}%</b>
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 self-start sm:self-auto">
                          {/* Risk Level Badge */}
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            v.risk_level === 'High'
                              ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                              : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          }`}>
                            {v.risk_level} Risk
                          </span>

                          {/* Analysis Status */}
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {v.analysis_status}
                          </span>
                        </div>
                      </div>

                      {/* Evidence from Image */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Visual Evidence
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-750 font-mono text-[11px]">
                          {v.evidence}
                        </p>
                      </div>

                      {/* RAG-Retrieved Company Safety Policy Card */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                          RAG Retrieved Company Policy Match
                        </span>

                        {v.policy.policy_matched ? (
                          <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-850 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <h5 className="font-bold text-sky-900 dark:text-sky-300 text-xs uppercase tracking-tight">
                                {v.policy.policy_id ? `${v.policy.policy_id} • ` : ''}{v.policy.section_number} - {v.policy.policy_name}
                              </h5>
                              <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-300 text-[10px] font-bold shrink-0">
                                Grounded from PDF
                              </span>
                            </div>

                            {/* Verbatim Excerpt */}
                            <blockquote className="border-l-2 border-sky-400 pl-3 italic text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                              "{v.policy.supporting_excerpt}"
                            </blockquote>

                            {/* Explanation */}
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                              <b>Policy Rationale</b>: {v.policy.explanation}
                            </p>

                            {/* Recommended Corrective Action */}
                            <div className="pt-2 border-t border-sky-200/60 dark:border-sky-900/60 flex items-start gap-1.5 text-[11px] text-sky-950 dark:text-sky-200 font-semibold">
                              <span className="text-amber-500 font-bold shrink-0">Action Directive:</span>
                              <span>{v.policy.recommended_corrective_action}</span>
                            </div>

                            <p className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                              Source Document: "{v.policy.source_document}" (Page {v.policy.page_number || 1})
                            </p>
                          </div>
                        ) : (
                          <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-850 space-y-1.5 text-xs">
                            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                              <AlertTriangle className="h-4 w-4" />
                              <span>No matching company policy found in Document Knowledge Base.</span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              {v.policy.explanation}
                            </p>
                            <p className="text-[10px] text-slate-400 italic">
                              Recommendation: Upload project-specific safety manuals to the Safety Documents repository.
                            </p>
                          </div>
                        )}
                      </div>

                    </div>
                  ))
                )}
              </div>

            </div>

            {/* RIGHT COLUMN: Interactive Conversational RAG Chatbot (5 cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col h-[750px] sticky top-20 overflow-hidden">
              
              {/* Chat Header */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shadow-xs">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-heading font-extrabold text-sm text-slate-900 dark:text-white">
                      AI Safety Assistant (Conversational RAG)
                    </h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Context-aware assistant for this image & company documentation
                    </p>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold border border-emerald-300 dark:border-emerald-800">
                  RAG Active
                </span>
              </div>

              {/* Chat Messages Viewport */}
              <div className="flex-1 p-4 overflow-y-auto space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] p-3.5 rounded-2xl text-xs space-y-2 leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-amber-500 text-slate-950 font-semibold rounded-tr-xs shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 rounded-tl-xs border border-slate-200/80 dark:border-slate-750'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>

                      {/* Document Citations if returned */}
                      {m.citations && m.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                            Knowledge Base Citations:
                          </span>
                          {m.citations.map((c, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                            >
                              <div className="font-bold text-sky-800 dark:text-sky-300">
                                {c.document_title} • {c.section_title} (Page {c.page_number})
                              </div>
                              <p className="italic text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                "{c.snippet}"
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="text-[9px] opacity-60 text-right">
                        {m.timestamp}
                      </div>
                    </div>

                    {/* Follow-up question pills from assistant */}
                    {m.role === 'assistant' && m.suggested_followups && m.suggested_followups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2 max-w-[90%]">
                        {m.suggested_followups.map((sQuestion, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSendMessage(sQuestion)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-900 dark:text-amber-300 transition-colors text-left"
                          >
                            + {sQuestion}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {isChatLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 italic p-2">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-500" />
                    <span>Consulting Knowledge Base & formulating grounded answer...</span>
                  </div>
                )}

                <div ref={chatBottomRef} />
              </div>

              {/* Suggested Questions Quick Tray */}
              {result.suggested_questions && result.suggested_questions.length > 0 && messages.length <= 2 && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <HelpCircle className="h-3 w-3 text-amber-500" />
                    Suggested Questions
                  </span>
                  <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                    {result.suggested_questions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendMessage(q)}
                        className="text-left text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 truncate"
                      >
                        → {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Input Bar */}
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={inputQuestion}
                    onChange={(e) => setInputQuestion(e.target.value)}
                    placeholder="Ask about this worker, confidence, or company policy..."
                    className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={!inputQuestion.trim() || isChatLoading}
                    className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold transition-all shadow-xs disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
};
export default VisionPolicyAnalysisPage;

