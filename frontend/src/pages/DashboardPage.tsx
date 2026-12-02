import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Users,
  HardHat,
  ScanEye,
  Film,
  FileText,
  Download,
  ArrowUpRight,
  TrendingUp,
  Clock,
  Eye,
  Building2,
  CheckCircle2,
  AlertCircle,
  Filter,
  RefreshCw,
  X,
  ExternalLink,
  Bot,
  Activity,
  CheckCircle,
  XCircle,
  Sparkles,
  BarChart3,
  Calendar
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { api } from '../services/api';
import { DashboardSummary, Inspection, Violation, Site } from '../types';
import { InspectionDetailModal } from '../components/InspectionDetailModal';
import { ViolationDetailModal } from '../components/ViolationDetailModal';
import { KpiCards } from '../components/KpiCards';

interface DashboardPageProps {
  selectedSiteId?: number;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ selectedSiteId }) => {
  const navigate = useNavigate();

  // Filters State
  const [days, setDays] = useState<number>(30);
  const [siteFilter, setSiteFilter] = useState<string>(selectedSiteId ? selectedSiteId.toString() : '');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [riskFilter, setRiskFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [sites, setSites] = useState<Site[]>([]);

  // Data State
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [statusDist, setStatusDist] = useState<any[]>([]);
  const [categoryComp, setCategoryComp] = useState<any[]>([]);
  const [violationBreakdown, setViolationBreakdown] = useState<any[]>([]);
  const [severityDist, setSeverityDist] = useState<any[]>([]);
  const [siteComparison, setSiteComparison] = useState<any[]>([]);
  const [correctiveActions, setCorrectiveActions] = useState<any>(null);
  const [recentInspections, setRecentInspections] = useState<Inspection[]>([]);
  const [recentViolations, setRecentViolations] = useState<Violation[]>([]);
  const [aiInsights, setAiInsights] = useState<any>(null);

  // Modals & Drilldown State
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null);
  const [selectedViolation, setSelectedViolation] = useState<Violation | null>(null);
  const [drilldownModalOpen, setDrilldownModalOpen] = useState<boolean>(false);
  const [drilldownTitle, setDrilldownTitle] = useState<string>('');
  const [drilldownData, setDrilldownData] = useState<any>(null);
  const [isDrilldownLoading, setIsDrilldownLoading] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemoFallback, setIsDemoFallback] = useState<boolean>(false);

  // Load sites once
  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
  }, []);

  // Update site filter if parent prop changes
  useEffect(() => {
    if (selectedSiteId) {
      setSiteFilter(selectedSiteId.toString());
    }
  }, [selectedSiteId]);

  const loadDashboardData = async () => {
    setIsLoading(true);
    const activeSiteId = siteFilter ? Number(siteFilter) : undefined;
    try {
      const [sumRes, compRes, insRes, violRes, insightsRes] = await Promise.all([
        api.getDashboardSummary({
          site_id: activeSiteId,
          days,
          category: categoryFilter || undefined,
          risk: riskFilter || undefined,
          status: statusFilter || undefined
        }),
        api.getComplianceAnalytics({
          site_id: activeSiteId,
          days,
          violation_category: categoryFilter || undefined,
          risk_level: riskFilter || undefined,
          status_filter: statusFilter || undefined
        }),
        api.listInspections({ site_id: activeSiteId, limit: 8 }),
        api.listViolations({ site_id: activeSiteId, limit: 6 }),
        api.getAiAnalyticalInsights(activeSiteId, days).catch(() => null)
      ]);

      setSummary(sumRes);
      setTrendData(compRes.timeline_trend || []);
      setStatusDist(compRes.status_distribution || []);
      setCategoryComp(compRes.category_compliance || []);
      setViolationBreakdown(compRes.violation_breakdown || []);
      setSeverityDist(compRes.severity_distribution || []);
      setSiteComparison(compRes.site_comparison || []);
      setCorrectiveActions(compRes.corrective_action_tracking || null);
      setRecentInspections(insRes);
      setRecentViolations(violRes);
      setAiInsights(insightsRes);
      setIsDemoFallback(false);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setIsDemoFallback(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [siteFilter, days, categoryFilter, riskFilter, statusFilter]);

  const handleOpenDrilldown = async (metricKey: string, title: string) => {
    setDrilldownTitle(title);
    setDrilldownModalOpen(true);
    setIsDrilldownLoading(true);
    try {
      const activeSiteId = siteFilter ? Number(siteFilter) : undefined;
      const res = await api.getAnalyticsDrilldown(metricKey, activeSiteId, days);
      setDrilldownData(res);
    } catch (err) {
      console.error('Error fetching drilldown:', err);
      setDrilldownData({ return_type: 'violations', count: 0, records: [] });
    } finally {
      setIsDrilldownLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-800 dark:text-slate-100 transition-colors">
      
      {/* Top Welcome Section & Quick Actions */}
      <div className="bg-gradient-to-r from-[#0B192C] via-[#13294B] to-[#1e3a8a] rounded-2xl p-6 sm:p-7 text-white border border-blue-900/60 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
              VisionDesk AI • Enterprise Safety Intelligence
            </span>
          </div>
          <h2 className="text-2xl md:text-3xl font-heading font-extrabold tracking-tight text-white">
            Welcome to VisionDesk AI
          </h2>
          <p className="text-xs sm:text-sm text-blue-100/85 mt-1.5 max-w-2xl leading-relaxed">
            Monitor workplace safety, detect violations, and improve compliance with AI-powered insights.
          </p>
        </div>

        {/* Quick Action Badges */}
        <div className="flex items-center flex-wrap gap-2.5 shrink-0">
          <button
            onClick={() => navigate('/image-detection')}
            className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-blue-50 active:scale-95 text-[#0B192C] font-heading font-extrabold rounded-xl text-xs transition-all shadow-md cursor-pointer"
          >
            <ScanEye className="h-4 w-4 text-blue-600" />
            <span>Image Detection</span>
          </button>

          <button
            onClick={() => navigate('/video-detection')}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs border border-white/15 transition-colors cursor-pointer"
          >
            <Film className="h-4 w-4 text-blue-300" />
            <span>Video Detection</span>
          </button>

          <button
            onClick={() => navigate('/documents')}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs border border-white/15 transition-colors cursor-pointer"
          >
            <Bot className="h-4 w-4 text-emerald-300" />
            <span>Documents &amp; AI Q&amp;A</span>
          </button>
        </div>
      </div>

      {/* Primary Reusable Workplace Safety KPI Cards (Module 2) */}
      <KpiCards
        summary={summary}
        isLoading={isLoading}
        isDemoFallback={isDemoFallback}
        onCardClick={handleOpenDrilldown}
      />

      {/* Interactive Global Filters Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3 transition-colors">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Filter className="h-4 w-4 text-amber-500" />
          <span>Dashboard Filters:</span>
        </div>

        <div className="flex items-center flex-wrap gap-2 text-xs">
          
          {/* Date Range Selector */}
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 1 Year</option>
            </select>
          </div>

          {/* Workzone Selector */}
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Workzones</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {/* Violation Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Categories</option>
            <option value="missing_helmet">Missing Helmet</option>
            <option value="missing_vest">Missing Vest</option>
            <option value="missing_boots">Missing Boots</option>
            <option value="multiple_violations">Multiple Violations</option>
          </select>

          {/* Risk Level Filter */}
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Risk Levels</option>
            <option value="critical">Critical Risk</option>
            <option value="high">High Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="low">Low Risk</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Outcomes</option>
            <option value="PASS">PASS Only</option>
            <option value="FAIL">FAIL Only</option>
            <option value="REVIEW">REVIEW Only</option>
          </select>

          <button
            onClick={loadDashboardData}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-500 shadow-xs cursor-pointer transition-colors"
            title="Refresh dashboard metrics"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* AI Analytical Executive Insight Card */}
      {aiInsights && aiInsights.has_data && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900 p-4 rounded-2xl border border-amber-500/30 flex items-start gap-3 shadow-xs">
          <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0 mt-0.5">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                AI Operational Intelligence Summary
              </span>
              <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold uppercase ${
                aiInsights.compliance_trajectory.status === 'improving'
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
              }`}>
                Trend: {aiInsights.compliance_trajectory.status} ({aiInsights.compliance_trajectory.score_delta > 0 ? '+' : ''}{aiInsights.compliance_trajectory.score_delta}%)
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              {aiInsights.narrative_summary}
            </p>
          </div>
        </div>
      )}

      {/* 10 Dashboard KPIs Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        
        {/* KPI 1: Total Workplace Inspections */}
        <div
          onClick={() => handleOpenDrilldown('total_inspections', 'All Workplace Inspections Audit')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-amber-400/80 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Total Inspections</span>
            <ScanEye className="h-4 w-4 text-slate-400 group-hover:text-amber-500 transition-colors" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-slate-900 dark:text-white mt-1">
            {summary ? summary.total_inspections : '--'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
            <span>{summary?.total_images_analyzed || 0} imgs</span> • <span>{summary?.total_videos_analyzed || 0} vids</span>
          </span>
        </div>

        {/* KPI 2: Total Workers Detected */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Workers Detected</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-slate-900 dark:text-white mt-1">
            {summary ? summary.total_workers_detected : '--'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-medium">
            Active Workforce Log
          </span>
        </div>

        {/* KPI 3: Compliant Workers */}
        <div
          onClick={() => handleOpenDrilldown('pass', 'Compliant Inspections & Workers')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-emerald-400 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Compliant Workers</span>
            <CheckCircle className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {summary?.compliant_workers ?? '--'}
          </p>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold flex items-center gap-0.5">
            <TrendingUp className="h-3 w-3" /> Full PPE Adherence
          </span>
        </div>

        {/* KPI 4: Non-Compliant Workers */}
        <div
          onClick={() => handleOpenDrilldown('fail', 'Non-Compliant Infractions & Workers')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-rose-400 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Non-Compliant Workers</span>
            <XCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {summary?.non_compliant_workers ?? '--'}
          </p>
          <span className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 font-semibold block">
            Infractions Flagged
          </span>
        </div>

        {/* KPI 5: Overall Workplace Safety Score */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Overall Safety Score</span>
            <HardHat className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-amber-500 mt-1">
            {summary ? `${summary.average_safety_score}/100` : '--'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-medium">
            {summary && summary.average_safety_score >= 85 ? 'High Compliance' : 'Review Required'}
          </span>
        </div>

        {/* KPI 6: PPE Compliance Percentage */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">PPE Compliance %</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {summary ? `${summary.overall_compliance_percentage}%` : '--'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-medium">
            Weighted PPE Index
          </span>
        </div>

        {/* KPI 7: Total Safety Violations */}
        <div
          onClick={() => handleOpenDrilldown('violations', 'All Safety Violations Audit')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-rose-400 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Total Violations</span>
            <AlertTriangle className="h-4 w-4 text-rose-500 group-hover:scale-110 transition-transform" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {summary ? summary.total_violations : '--'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-medium">
            Click to drill down
          </span>
        </div>

        {/* KPI 8: High-Risk Violations */}
        <div
          onClick={() => handleOpenDrilldown('high_risk', 'High-Risk & Critical Safety Violations')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-rose-500 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">High-Risk Violations</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-rose-700 dark:text-rose-300 mt-1">
            {summary?.high_risk_violations ?? '--'}
          </p>
          <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold mt-1 block">
            Critical Severity Tier
          </span>
        </div>

        {/* KPI 9: Pending Corrective Actions */}
        <div
          onClick={() => handleOpenDrilldown('pending', 'Pending Corrective Actions (Open & Under Review)')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-amber-400 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pending Actions</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {summary?.pending_corrective_actions ?? '--'}
          </p>
          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-1 block">
            {summary?.overdue_actions ? `${summary.overdue_actions} Overdue` : 'Supervisor Queue'}
          </span>
        </div>

        {/* KPI 10: Resolved Violations */}
        <div
          onClick={() => handleOpenDrilldown('resolved', 'Resolved Workplace Safety Violations')}
          className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-emerald-400 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Resolved Violations</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {summary?.resolved_violations ?? '--'}
          </p>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 block">
            Remediated In Full
          </span>
        </div>

      </div>

      {/* Visualizations Grid: Row 1 (Trend + Category Distribution) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Viz 1: Safety Compliance Trend Over Time */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-amber-500" />
                <span>Safety Compliance Trend Over Time</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Timeline tracking average safety score and gear compliance across active days.</p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-bold">
              <span className="flex items-center gap-1 text-amber-500"><span className="h-2 w-2 rounded-full bg-amber-500"></span> Safety Score</span>
              <span className="flex items-center gap-1 text-emerald-500"><span className="h-2 w-2 rounded-full bg-emerald-500"></span> Helmet</span>
              <span className="flex items-center gap-1 text-blue-500"><span className="h-2 w-2 rounded-full bg-blue-500"></span> Vest</span>
            </div>
          </div>

          <div className="h-64 w-full pt-2">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="helmetGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px', color: '#fff' }}
                  />
                  <Area type="monotone" dataKey="avg_score" name="Safety Score" stroke="#f59e0b" strokeWidth={2.5} fillOpacity={1} fill="url(#scoreGrad)" />
                  <Area type="monotone" dataKey="helmet_comp" name="Helmet Comp." stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#helmetGrad)" />
                  <Area type="monotone" dataKey="vest_comp" name="Vest Comp." stroke="#3b82f6" strokeWidth={1.5} fillOpacity={0} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No trend records available for the selected filters.
              </div>
            )}
          </div>
        </div>

        {/* Viz 2: Violation Breakdown by Category */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
          <div>
            <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              <span>Violation Distribution</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Infractions by PPE deficiency category.</p>
          </div>

          <div className="space-y-3 pt-1">
            {violationBreakdown.length > 0 ? (
              violationBreakdown.map((item, idx) => {
                const total = summary?.total_violations || 1;
                const pct = Math.round((item.count / total) * 100);
                return (
                  <div
                    key={idx}
                    onClick={() => handleOpenDrilldown(item.type, `${item.type} Infractions`)}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50/60 dark:hover:bg-slate-800 cursor-pointer transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{item.type}</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{item.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-rose-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate-400 italic">No violation records match filters.</div>
            )}
          </div>
        </div>

      </div>

      {/* Visualizations Grid: Row 2 (Risk Distribution + PPE Benchmark + Corrective Actions) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Viz 3: Risk Stratification */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <span>Risk Stratification</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Critical, High, Medium, and Low risk severity distribution.</p>
          </div>

          <div className="space-y-2 pt-1">
            {severityDist.map((s, idx) => (
              <div
                key={idx}
                onClick={() => handleOpenDrilldown(s.name, `${s.name} Risk Incidents`)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }}></span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{s.name} Risk</span>
                </div>
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">{s.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Viz 4: PPE Category Compliance vs Benchmark Target */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>PPE Benchmark Compliance</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Observed compliance percentage vs 95% safety target.</p>
          </div>

          <div className="space-y-3 pt-1">
            {categoryComp.map((c, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">{c.category}</span>
                  <span className={`font-mono font-bold ${c.compliance >= c.target ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {c.compliance}% <span className="text-[10px] text-slate-400">/ {c.target}% target</span>
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${c.compliance >= c.target ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    style={{ width: `${Math.min(100, c.compliance)}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Viz 5: Corrective Action Tracking */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-500" />
              <span>Corrective Action Pipeline</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Supervisory resolution turnaround rate.</p>
          </div>

          {correctiveActions ? (
            <div className="space-y-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Resolution Rate</span>
                <span className="text-base font-heading font-extrabold text-emerald-600 dark:text-emerald-400">
                  {correctiveActions.resolution_rate}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div
                  onClick={() => handleOpenDrilldown('open', 'Open Safety Violations')}
                  className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase">Open</span>
                  <p className="text-sm font-mono font-bold text-rose-700 dark:text-rose-400">{correctiveActions.open}</p>
                </div>
                <div
                  onClick={() => handleOpenDrilldown('pending', 'Under Review Violations')}
                  className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">Review</span>
                  <p className="text-sm font-mono font-bold text-amber-700 dark:text-amber-400">{correctiveActions.under_review}</p>
                </div>
                <div
                  onClick={() => handleOpenDrilldown('resolved', 'Resolved Violations')}
                  className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">Resolved</span>
                  <p className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400">{correctiveActions.resolved}</p>
                </div>
              </div>
              {correctiveActions.overdue > 0 && (
                <div className="p-2 rounded-lg bg-rose-100/70 dark:bg-rose-950/70 text-rose-900 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{correctiveActions.overdue} action items overdue (&gt; 7 days unaddressed).</span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">Loading pipeline status...</div>
          )}
        </div>

      </div>

      {/* Visualizations Grid: Row 3 (Workzone Performance Comparison) */}
      {siteComparison.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-500" />
                <span>Workzone Comparative Performance</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Safety index comparison across active work sites and facility zones.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {siteComparison.map((s, sIdx) => (
              <div
                key={sIdx}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900 dark:text-white">{s.site_name}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    s.avg_score >= 85
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                  }`}>
                    {s.avg_score}% Index
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium block">Inspections</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{s.inspections} audits</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium block">Violations</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{s.violations} logged</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inspection History Log Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-colors">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-heading font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ScanEye className="h-4 w-4 text-amber-500" />
              <span>Inspection History & Audit Evidence</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Recent visual workplace safety assessments.</p>
          </div>
          <button
            onClick={() => navigate('/history')}
            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View Full Archive</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-850 border-b border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Audit ID</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Workzone</th>
                <th className="py-3 px-3">Safety Score</th>
                <th className="py-3 px-3">Outcome</th>
                <th className="py-3 px-3">Workers</th>
                <th className="py-3 px-3">Helmet Comp.</th>
                <th className="py-3 px-3">Vest Comp.</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {recentInspections.map((ins) => (
                <tr key={ins.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                    #{ins.id}
                  </td>
                  <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                    {new Date(ins.upload_timestamp).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-3 text-slate-800 dark:text-slate-200">
                    {ins.site_name || 'Active Zone'}
                  </td>
                  <td className="py-3 px-3 font-mono font-bold">
                    <span className={ins.safety_score >= 85 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {ins.safety_score.toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      ins.status === 'PASS'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : ins.status === 'FAIL'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    }`}>
                      {ins.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                    {ins.workers_detected}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                    {ins.helmet_compliance.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                    {ins.vest_compliance.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => setSelectedInspection(ins)}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white font-semibold rounded text-xs transition-colors cursor-pointer"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drill-down Records Modal */}
      {drilldownModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-extrabold text-sm text-slate-900 dark:text-white">
                  {drilldownTitle}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Underlying empirical records ({drilldownData?.count || 0} items found).
                </p>
              </div>
              <button
                onClick={() => setDrilldownModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {isDrilldownLoading ? (
                <div className="p-12 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-5 w-5 animate-spin text-amber-500" />
                  <span>Loading drill-down records...</span>
                </div>
              ) : drilldownData?.records?.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-400 italic">
                  No matching records for this category.
                </div>
              ) : drilldownData?.return_type === 'inspections' ? (
                <div className="space-y-2">
                  {drilldownData.records.map((rec: any) => (
                    <div
                      key={rec.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">Audit #{rec.id}</span>
                          <span className={`px-2 py-0.2 rounded text-[10px] font-bold ${
                            rec.status === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {rec.status}
                          </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">{rec.site_name} • Score: {rec.safety_score.toFixed(1)}% • {rec.workers_detected} Workers</p>
                      </div>
                      <button
                        onClick={() => {
                          setDrilldownModalOpen(false);
                          navigate(`/history?highlight=${rec.id}`);
                        }}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-xs cursor-pointer"
                      >
                        View Audit
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {drilldownData.records.map((viol: any) => (
                    <div
                      key={viol.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">#{viol.id}</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{viol.worker_label}</span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                            {viol.violation_type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">{viol.site_name} • Severity: {viol.severity} • Status: {viol.status}</p>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedViolation(viol);
                        }}
                        className="px-2.5 py-1 bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 text-white dark:text-slate-950 font-semibold rounded text-xs cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setDrilldownModalOpen(false)}
                className="px-4 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Inspection Detail Modal */}
      {selectedInspection && (
        <InspectionDetailModal
          inspection={selectedInspection}
          onClose={() => setSelectedInspection(null)}
          onUpdated={loadDashboardData}
        />
      )}

      {/* Violation Detail Modal */}
      {selectedViolation && (
        <ViolationDetailModal
          violation={selectedViolation}
          onClose={() => setSelectedViolation(null)}
          onUpdated={loadDashboardData}
        />
      )}

    </div>
  );
};
