import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Calendar,
  Building2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  FileSpreadsheet,
  ExternalLink,
  Eye,
  RefreshCw,
  HardHat,
  AlertOctagon,
  Layers,
  Wrench,
  TrendingUp,
  BarChart3
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';
import { api } from '../services/api';
import { Site, ReportItem, ReportPreviewData } from '../types';

interface ReportTypeMeta {
  key: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tag: string;
}

const REPORT_TYPES: ReportTypeMeta[] = [
  {
    key: 'workplace_safety_inspection',
    title: 'Workplace Safety Inspection Report',
    description: 'Comprehensive audit of all visual YOLOv8 PPE inspections, worker counts, and overall safety scores.',
    icon: HardHat,
    tag: 'Inspections'
  },
  {
    key: 'ppe_violation',
    title: 'PPE Violation Report',
    description: 'Detailed incident log of detected Personal Protective Equipment violations, worker labels, and severity.',
    icon: AlertTriangle,
    tag: 'PPE Violations'
  },
  {
    key: 'resolved_pending_violations',
    title: 'Resolved and Pending Violations Report',
    description: 'Resolution pipeline tracking open, under-review, and resolved workplace PPE infractions.',
    icon: Wrench,
    tag: 'Resolution Status'
  },
  {
    key: 'workplace_compliance',
    title: 'Workplace Compliance Report',
    description: 'Multi-point analysis of helmet, high-vis vest, and safety footwear compliance against OSHA benchmarks.',
    icon: ShieldCheck,
    tag: 'Compliance'
  },
  {
    key: 'safety_risk_summary',
    title: 'Safety Risk Summary',
    description: 'Risk stratification (Critical, High, Medium, Low) and prioritized corrective directives across workzones.',
    icon: AlertOctagon,
    tag: 'Risk Summary'
  },
  {
    key: 'monthly_performance',
    title: 'Monthly Safety Performance & Governance',
    description: 'Executive 30-day safety synthesis, compliance trajectories, and OSHA governance verification.',
    icon: TrendingUp,
    tag: 'Executive Summary'
  },
  {
    key: 'workzone_compliance',
    title: 'Workzone & Site Comparative Report',
    description: 'Comparative safety index evaluation benchmarking performance across individual facility workzones.',
    icon: Layers,
    tag: 'Facility Comparison'
  }
];

export const ReportsPage: React.FC = () => {
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [days, setDays] = useState<number>(30);
  const [selectedReportType, setSelectedReportType] = useState<string>('workplace_safety_inspection');

  // Preview data state
  const [previewData, setPreviewData] = useState<ReportPreviewData | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(true);

  // Archive history state
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(true);

  // Action states
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [isOpeningPdf, setIsOpeningPdf] = useState<boolean>(false);
  const [isExportingCsv, setIsExportingCsv] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
    loadArchiveHistory();
  }, []);

  const loadArchiveHistory = () => {
    setIsLoadingHistory(true);
    api.listReports()
      .then((data) => {
        setReports(data);
        setIsLoadingHistory(false);
      })
      .catch(() => setIsLoadingHistory(false));
  };

  const loadPreview = async (type: string, siteIdStr: string, daysVal: number) => {
    setIsLoadingPreview(true);
    try {
      const siteId = siteIdStr ? Number(siteIdStr) : undefined;
      const data = await api.previewReport(type, siteId, daysVal);
      setPreviewData(data);
    } catch (err: any) {
      console.error('Failed to load report preview:', err);
      setFeedbackMsg({ text: 'Failed to generate report preview. Please retry.', type: 'error' });
    } finally {
      setIsLoadingPreview(false);
    }
  };

  useEffect(() => {
    loadPreview(selectedReportType, selectedSiteId, days);
  }, [selectedReportType, selectedSiteId, days]);

  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setFeedbackMsg(null);
    try {
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      await api.downloadReportPdf(selectedReportType, siteId, days);
      setFeedbackMsg({ text: 'Official Compliance Audit PDF generated and downloaded successfully!', type: 'success' });
      loadArchiveHistory();
    } catch (err: any) {
      console.error('PDF generation error:', err);
      setFeedbackMsg({ text: 'Error generating PDF report.', type: 'error' });
    } finally {
      setIsGeneratingPdf(false);
      setTimeout(() => setFeedbackMsg(null), 5000);
    }
  };

  const handleViewPdfInBrowser = async () => {
    setIsOpeningPdf(true);
    try {
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      const url = api.getReportPdfUrl(selectedReportType, siteId, days, true);
      await api.openPdfInNewTab(url);
    } catch (err: any) {
      console.error('Failed to view PDF in browser:', err);
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      const fallbackUrl = api.getReportPdfUrl(selectedReportType, siteId, days, true);
      window.open(fallbackUrl, '_blank');
    } finally {
      setIsOpeningPdf(false);
    }
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    setFeedbackMsg(null);
    try {
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      await api.downloadReportCsv(selectedReportType, siteId, days);
      setFeedbackMsg({ text: 'Tabular dataset exported to CSV successfully!', type: 'success' });
    } catch (err: any) {
      console.error('CSV export error:', err);
      setFeedbackMsg({ text: 'Error exporting CSV report.', type: 'error' });
    } finally {
      setIsExportingCsv(false);
      setTimeout(() => setFeedbackMsg(null), 5000);
    }
  };

  const handleDownloadArchived = async (r: ReportItem) => {
    try {
      const filename = r.file_path.split('/').pop() || `${r.title}.pdf`;
      await api.downloadDirectFile(r.file_path, filename);
    } catch (err: any) {
      console.error('Failed to download archived report:', err);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-500/20">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-heading font-extrabold text-slate-900 dark:text-white">
                VisionDesk AI — Compliance &amp; Safety Reports
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generate inspection, PPE violation, resolution, and risk reports grounded in live YOLOv8 records &amp; safety documents.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf || isLoadingPreview}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download Official PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handleViewPdfInBrowser}
            disabled={isOpeningPdf || isLoadingPreview}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-300 rounded-xl text-xs font-bold transition-all border border-amber-200/80 dark:border-slate-700 cursor-pointer disabled:opacity-50"
            title="Open and preview PDF directly in new tab"
          >
            <Eye className="h-4 w-4" />
            <span>{isOpeningPdf ? 'Opening...' : 'View in Browser'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExportingCsv || isLoadingPreview}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{isExportingCsv ? 'Exporting...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className={`p-3 rounded-xl text-xs flex items-center gap-2 font-medium border ${
          feedbackMsg.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
        }`}>
          {feedbackMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          )}
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {/* Report Types Grid Tabs */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <FileText className="h-4 w-4 text-amber-500" />
            <span>Select Regulatory Report Type (7 Specialized Templates)</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Active: <b className="text-amber-600 dark:text-amber-400">{REPORT_TYPES.find(t => t.key === selectedReportType)?.tag}</b>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {REPORT_TYPES.map((t) => {
            const Icon = t.icon;
            const isSelected = selectedReportType === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedReportType(t.key)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-amber-500/10 dark:bg-amber-500/20 border-amber-500 text-slate-900 dark:text-white shadow-xs'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className={`p-1.5 rounded-lg ${isSelected ? 'bg-amber-500 text-white' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-400'}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    isSelected
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                  }`}>
                    {t.tag}
                  </span>
                </div>
                <div>
                  <h4 className="text-xs font-bold leading-tight line-clamp-1">{t.title}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                    {t.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Scope Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
          <Building2 className="h-4 w-4 text-amber-500" />
          <span>Audit Scope & Reporting Range:</span>
        </div>

        <div className="flex items-center flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-slate-400 text-[11px]">Workzone:</span>
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value="">All Operating Facilities (Global)</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-400 text-[11px]">Timeline:</span>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value={7}>Last 7 Days (Weekly Audit)</option>
              <option value={14}>Last 14 Days (Bi-Weekly)</option>
              <option value={30}>Last 30 Days (Monthly Governance)</option>
              <option value={90}>Last Quarter (90 Days)</option>
              <option value={365}>Full Year (Annual Compliance)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => loadPreview(selectedReportType, selectedSiteId, days)}
            disabled={isLoadingPreview}
            className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            title="Refresh Live Preview"
          >
            <RefreshCw className={`h-4 w-4 ${isLoadingPreview ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Live Interactive In-Browser Report Preview */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Preview Top Ribbon */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Interactive In-Browser Report Preview
            </h3>
            <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-mono">
              Live Verified DB Records
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf || isLoadingPreview}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handleViewPdfInBrowser}
              disabled={isOpeningPdf || isLoadingPreview}
              className="px-3 py-1.5 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold rounded-lg border border-slate-200 dark:border-slate-600 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Full Tab</span>
            </button>
          </div>
        </div>

        {/* Preview Body */}
        {isLoadingPreview ? (
          <div className="p-16 text-center text-xs text-slate-400 dark:text-slate-500 font-mono flex flex-col items-center justify-center gap-2">
            <RefreshCw className="h-6 w-6 text-amber-500 animate-spin" />
            <span>Compiling live audit preview from database records & ChromaDB policy vectors...</span>
          </div>
        ) : !previewData ? (
          <div className="p-16 text-center text-xs text-slate-400 italic">
            No report data available for the chosen parameters.
          </div>
        ) : (
          <div className="p-6 md:p-8 space-y-6 bg-slate-50/30 dark:bg-slate-900/40">
            
            {/* Formal Report Header */}
            <div className="p-6 bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-extrabold uppercase">
                    Official Safety Audit
                  </span>
                  <span className="text-slate-400 text-xs">•</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    ID: SV-REP-{selectedReportType.toUpperCase().replace(/_/g, '-')}-2026
                  </span>
                </div>
                <h2 className="text-lg md:text-xl font-heading font-extrabold text-slate-900 dark:text-white">
                  {previewData.report_title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {previewData.description}
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1 min-w-[220px]">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Audit Scope:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{previewData.site_name}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Reporting Period:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{previewData.reporting_period}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Auditor:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{previewData.generated_by}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Timestamp:</span>
                  <span className="font-mono text-[11px] text-slate-500">{previewData.generated_at}</span>
                </div>
              </div>
            </div>

            {/* Executive KPI Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              <div className="p-4 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Inspections</span>
                <span className="text-xl font-heading font-extrabold text-slate-900 dark:text-white">
                  {previewData.kpis.total_inspections}
                </span>
                <span className="text-[10px] text-slate-400 block">{previewData.kpis.total_workers_detected} workers screened</span>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Violations</span>
                <span className="text-xl font-heading font-extrabold text-rose-600 dark:text-rose-400">
                  {previewData.kpis.total_violations}
                </span>
                <span className="text-[10px] text-rose-500 font-semibold block">{previewData.kpis.high_risk_violations} high-risk</span>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Resolved Violations</span>
                <span className="text-xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400">
                  {previewData.kpis.resolved_violations}
                </span>
                <span className="text-[10px] text-slate-400 block">{previewData.kpis.resolution_rate}% resolution rate</span>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Pending Violations</span>
                <span className="text-xl font-heading font-extrabold text-amber-600 dark:text-amber-400">
                  {previewData.kpis.pending_violations ?? previewData.kpis.open_violations}
                </span>
                <span className="text-[10px] text-slate-400 block">Open &amp; under review</span>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Compliance %</span>
                <span className="text-xl font-heading font-extrabold text-blue-700 dark:text-blue-400">
                  {previewData.kpis.compliance_percentage}%
                </span>
                <span className="text-[10px] text-slate-400 block">Avg score {previewData.kpis.average_safety_score}%</span>
              </div>
            </div>

            {/* Interactive Charts & Visual Analytics (Module 5.3) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-blue-600" />
                  <span>PPE Compliance Analytics (%)</span>
                </h4>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: 'Helmets', compliance: previewData.kpis.helmet_compliance },
                        { name: 'Vests', compliance: previewData.kpis.vest_compliance },
                        { name: 'Boots', compliance: previewData.kpis.boots_compliance },
                        { name: 'Overall', compliance: previewData.kpis.compliance_percentage }
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                      <XAxis dataKey="name" fontSize={11} stroke="#64748b" />
                      <YAxis domain={[0, 100]} fontSize={11} stroke="#64748b" />
                      <Tooltip />
                      <Bar dataKey="compliance" name="Compliance %" radius={[6, 6, 0, 0]}>
                        <Cell fill="#1e3a8a" />
                        <Cell fill="#2563eb" />
                        <Cell fill="#0ea5e9" />
                        <Cell fill="#10b981" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertOctagon className="h-4 w-4 text-rose-500" />
                  <span>Risk &amp; Resolution Analytics</span>
                </h4>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={previewData.risk_classifications.map((rc) => ({
                        name: rc.risk_level,
                        count: rc.count
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                      <XAxis dataKey="name" fontSize={11} stroke="#64748b" />
                      <YAxis allowDecimals={false} fontSize={11} stroke="#64748b" />
                      <Tooltip />
                      <Bar dataKey="count" name="Incidents" radius={[6, 6, 0, 0]}>
                        <Cell fill="#dc2626" />
                        <Cell fill="#ea580c" />
                        <Cell fill="#f59e0b" />
                        <Cell fill="#3b82f6" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Key Observations & Identified Safety Risks */}
            {(previewData.observations?.length || previewData.safety_risks?.length) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="h-4 w-4 text-blue-600" />
                    <span>Relevant Observations</span>
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {(previewData.observations || []).map((obs, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0"></span>
                        <span>{obs}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-500" />
                    <span>Identified Safety Risks</span>
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {(previewData.safety_risks || []).map((risk, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0"></span>
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Section 1: PPE Compliance Benchmark Table */}
            <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>1. Mandatory PPE Compliance Benchmark</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mandatory protective equipment evaluated against OSHA & ANSI regulatory standards
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-4">Protective Gear Category</th>
                      <th className="py-2.5 px-3">Regulatory Benchmark</th>
                      <th className="py-2.5 px-3">Observed Compliance</th>
                      <th className="py-2.5 px-4 text-right">Compliance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-medium">
                    <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <HardHat className="h-4 w-4 text-amber-500" />
                        <span>Safety Helmet / Hard Hat (ANSI Z89.1)</span>
                      </td>
                      <td className="py-3 px-3 text-slate-500">95.0% Mandatory</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {previewData.kpis.helmet_compliance}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          previewData.kpis.helmet_compliance >= 90
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                        }`}>
                          {previewData.kpis.helmet_compliance >= 90 ? 'COMPLIANT' : 'ATTENTION REQUIRED'}
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-amber-500" />
                        <span>High-Visibility Safety Vest (ANSI/ISEA 107)</span>
                      </td>
                      <td className="py-3 px-3 text-slate-500">95.0% Mandatory</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {previewData.kpis.vest_compliance}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          previewData.kpis.vest_compliance >= 90
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                        }`}>
                          {previewData.kpis.vest_compliance >= 90 ? 'COMPLIANT' : 'ATTENTION REQUIRED'}
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-blue-500" />
                        <span>Certified Safety Footwear / Steel-Toe Boots (ASTM F2413)</span>
                      </td>
                      <td className="py-3 px-3 text-slate-500">90.0% Recommended</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {previewData.kpis.boots_compliance}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          previewData.kpis.boots_compliance >= 85
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                        }`}>
                          {previewData.kpis.boots_compliance >= 85 ? 'COMPLIANT' : 'REVIEW'}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: Infractions Breakdown & Risk Stratification */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  <span>2. Safety Infractions by Category</span>
                </h4>
                <div className="space-y-2">
                  {previewData.violation_categories.length === 0 ? (
                    <div className="text-xs text-slate-400 italic py-4 text-center">No safety infractions detected.</div>
                  ) : (
                    previewData.violation_categories.map((vc) => (
                      <div key={vc.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{vc.category}</span>
                          <span className="font-mono text-slate-600 dark:text-slate-400 font-bold">
                            {vc.count} ({vc.percentage}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="h-1.5 rounded-full bg-rose-500"
                            style={{ width: `${Math.min(100, vc.percentage)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertOctagon className="h-4 w-4 text-amber-500" />
                  <span>3. Risk Stratification Matrix</span>
                </h4>
                <div className="space-y-2">
                  {previewData.risk_classifications.map((rc) => (
                    <div key={rc.risk_level} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                      <div>
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                          rc.risk_level === 'CRITICAL' ? 'bg-rose-500 text-white' :
                          rc.risk_level === 'HIGH' ? 'bg-amber-500 text-white' :
                          rc.risk_level === 'MEDIUM' ? 'bg-blue-500 text-white' :
                          'bg-emerald-500 text-white'
                        }`}>
                          {rc.risk_level}
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{rc.description}</p>
                      </div>
                      <span className="text-base font-heading font-extrabold text-slate-900 dark:text-white font-mono ml-3">
                        {rc.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Section 3: Recent Audit Log Sample */}
            <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                <span>4. Recent Workplace Audit Log (Inspection Records Sample)</span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Inspected Asset</th>
                      <th className="py-2.5 px-3">Workers</th>
                      <th className="py-2.5 px-3">Score</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-medium">
                    {previewData.inspections_sample.length === 0 ? (
                      <tr><td colSpan={6} className="py-4 text-center text-slate-400">No inspections in this period.</td></tr>
                    ) : (
                      previewData.inspections_sample.slice(0, 5).map((ins) => (
                        <tr key={ins.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                          <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">#{ins.id}</td>
                          <td className="py-2 px-3 text-slate-500">{ins.date}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate max-w-xs">{ins.filename}</td>
                          <td className="py-2 px-3">{ins.workers}</td>
                          <td className="py-2 px-3 font-mono font-bold">{ins.score.toFixed(1)}%</td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ins.status === 'PASS' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                            }`}>
                              {ins.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 4 & 5: Regulatory Grounding & Recommendations */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  <span>5. Regulatory Policy Grounding (OSHA Standards)</span>
                </h4>
                <div className="space-y-2.5">
                  {previewData.relevant_policies.map((p) => (
                    <div key={p.standard} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                          {p.standard}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{p.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {p.requirement}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-amber-500" />
                  <span>6. Corrective Directives & Supervisor Actions</span>
                </h4>
                <div className="space-y-2">
                  {previewData.recommendations.map((rec, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 flex items-start gap-2.5">
                      <span className="h-5 w-5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                        {rec}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* In-Preview Action Bar */}
            <div className="p-4 bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Official document ready for audit sign-off, regulatory inspection, and archival.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isGeneratingPdf}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download This Report as PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={isExportingCsv}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Export as CSV</span>
                </button>
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Generated Reports History Registry */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">
              Archived Audit Reports Registry
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audit log of verified PDF documents compiled and stored in persistent filesystem storage
            </p>
          </div>
          <button
            type="button"
            onClick={loadArchiveHistory}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            title="Refresh Registry"
          >
            <RefreshCw className={`h-4 w-4 ${isLoadingHistory ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="overflow-x-auto">
          {isLoadingHistory ? (
            <div className="p-8 text-center text-xs text-slate-400 font-mono">Loading report registry...</div>
          ) : reports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 italic">
              No formal audit reports generated yet. Click "Download Official PDF" above to generate your first document.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-bold text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Report Title</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3">Generated At</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{r.title}</td>
                    <td className="py-3 px-3 uppercase text-slate-500 dark:text-slate-400">{r.report_type.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-3 font-mono uppercase text-amber-600 dark:text-amber-400 font-bold">{r.format}</td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400">{new Date(r.created_at).toLocaleString()}</td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDownloadArchived(r)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded text-xs transition-colors inline-flex items-center gap-1 cursor-pointer"
                        title="Download PDF to computer"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => api.openPdfInNewTab(r.file_path)}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-semibold rounded text-xs transition-colors inline-flex items-center gap-1 cursor-pointer"
                        title="View PDF directly in browser"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
