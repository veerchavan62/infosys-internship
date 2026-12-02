import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Filter,
  Calendar,
  Building2,
  PieChart as PieIcon,
  ShieldCheck,
  AlertTriangle,
  Film,
  Download,
  RotateCcw,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertOctagon,
  X,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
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
import { Site, AiAnalyticalInsights, AnalyticsDrilldownResult } from '../types';

export const AnalyticsPage: React.FC = () => {
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [days, setDays] = useState<number>(30);
  const [mediaType, setMediaType] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [aiInsights, setAiInsights] = useState<AiAnalyticalInsights | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Drilldown Modal
  const [drilldownData, setDrilldownData] = useState<AnalyticsDrilldownResult | null>(null);
  const [isLoadingDrilldown, setIsLoadingDrilldown] = useState<boolean>(false);
  const [drilldownTitle, setDrilldownTitle] = useState<string>('');

  const fetchAnalytics = async () => {
    setIsLoading(true);
    try {
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      const [analytics, insights] = await Promise.all([
        api.getComplianceAnalytics({
          site_id: siteId,
          days,
          media_type: mediaType || undefined,
          status_filter: statusFilter || undefined
        }),
        api.getAiAnalyticalInsights(siteId, days).catch(() => null)
      ]);
      setAnalyticsData(analytics);
      setAiInsights(insights);
    } catch (err) {
      console.error('Failed to load analytics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [selectedSiteId, days, mediaType, statusFilter]);

  const resetFilters = () => {
    setSelectedSiteId('');
    setDays(30);
    setMediaType('');
    setStatusFilter('');
  };

  const openDrilldown = async (metricKey: string, title: string) => {
    setDrilldownTitle(title);
    setIsLoadingDrilldown(true);
    try {
      const siteId = selectedSiteId ? Number(selectedSiteId) : undefined;
      const res = await api.getAnalyticsDrilldown(metricKey, siteId, days);
      setDrilldownData(res);
    } catch (err) {
      console.error('Failed to load drilldown:', err);
    } finally {
      setIsLoadingDrilldown(false);
    }
  };

  const closeDrilldown = () => {
    setDrilldownData(null);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title & Action Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-500/20">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-heading font-extrabold text-slate-900 dark:text-white">
                Workplace Safety Intelligence & Analytics
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Empirical statistical breakdown of worker PPE compliance trends, hazard distribution, and AI operational summaries.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={api.getSummaryPdfUrl(selectedSiteId ? Number(selectedSiteId) : undefined, days)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold transition-all shadow-xs"
          >
            <Download className="h-4 w-4" />
            <span>Export Analytics Report</span>
          </a>
        </div>
      </div>

      {/* AI Grounded Operational Insights Banner */}
      {aiInsights && aiInsights.has_data && (
        <div className="p-5 rounded-2xl bg-linear-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900 border border-amber-500/30 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-amber-500 text-slate-950 rounded-lg">
                <Sparkles className="h-4 w-4" />
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                AI Operational Grounding & Compliance Trajectory
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                aiInsights.compliance_trajectory.status === 'improving'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : aiInsights.compliance_trajectory.status === 'declining'
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
              }`}>
                {aiInsights.compliance_trajectory.status === 'improving' ? (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                ) : aiInsights.compliance_trajectory.status === 'declining' ? (
                  <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5 text-slate-500" />
                )}
                <span className="capitalize">{aiInsights.compliance_trajectory.status} Trajectory</span>
                <span className="font-mono text-[10px]">
                  ({aiInsights.compliance_trajectory.score_delta > 0 ? '+' : ''}{aiInsights.compliance_trajectory.score_delta} pts)
                </span>
              </span>

              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-200">
                Resolution: <b>{aiInsights.resolution_rate}%</b>
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
            {aiInsights.narrative_summary}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-amber-200/60 dark:border-slate-700/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Top Infraction</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{aiInsights.top_violation.category}</span>
              </div>
              <span className="text-xs font-mono font-extrabold text-rose-600 dark:text-rose-400">
                {aiInsights.top_violation.percentage}%
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-amber-200/60 dark:border-slate-700/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Lowest Compliance Zone</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                  {aiInsights.lowest_compliance_zone ? aiInsights.lowest_compliance_zone.site_name : 'N/A'}
                </span>
              </div>
              <span className="text-xs font-mono font-extrabold text-amber-600 dark:text-amber-400">
                {aiInsights.lowest_compliance_zone ? `${aiInsights.lowest_compliance_zone.score.toFixed(1)}%` : '100%'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-amber-200/60 dark:border-slate-700/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Critical Open Violations</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Pending Review</span>
              </div>
              <span className="text-xs font-mono font-extrabold text-rose-600 dark:text-rose-400">
                {aiInsights.critical_unresolved_count} incidents
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Filter className="h-4 w-4 text-amber-500" />
          <span>Dynamic Analytic Filters</span>
        </div>

        <div className="flex items-center flex-wrap gap-2 text-xs">
          {/* Site Filter */}
          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
          >
            <option value="">All Construction Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {/* Time range */}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={365}>Full Year</option>
          </select>

          {/* Media Type */}
          <select
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
          >
            <option value="">All Media (Images & Feeds)</option>
            <option value="image">Still Images</option>
            <option value="video">Video Feeds</option>
          </select>

          {/* Result Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
          >
            <option value="">All Outcomes</option>
            <option value="PASS">PASS Compliant Only</option>
            <option value="FAIL">FAIL Non-Compliant Only</option>
            <option value="REVIEW">REVIEW Flagged Only</option>
          </select>

          <button
            onClick={resetFilters}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors"
            title="Reset Filters"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-16 text-center text-xs text-slate-400 dark:text-slate-500 font-mono">
          Recalculating analytics dataset from database records & ChromaDB vectors...
        </div>
      ) : !analyticsData ? (
        <div className="p-16 text-center text-xs text-slate-400 italic">
          No analytics data available for this selection.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Row 1: Timeline Trend & PASS/FAIL Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Timeline Area Chart (8 cols) */}
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Safety Score & Compliance Over Time</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Historical performance aggregated across active site inspections</p>
                </div>
                <button
                  type="button"
                  onClick={() => openDrilldown('inspections', 'All Inspection Records in Period')}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Drill down</span>
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>

              <div className="h-64 w-full">
                {analyticsData.timeline_trend.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs italic">
                    No trend records available for this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analyticsData.timeline_trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="anScoreGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35}/>
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '12px' }} />
                      <Area type="monotone" dataKey="avg_score" name="Avg Safety Score" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#anScoreGrad)" />
                      <Area type="monotone" dataKey="helmet_comp" name="Helmet Comp %" stroke="#f59e0b" strokeWidth={1.5} fill="none" />
                      <Area type="monotone" dataKey="vest_comp" name="Vest Comp %" stroke="#3b82f6" strokeWidth={1.5} fill="none" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* PASS vs FAIL Donut (4 cols) */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Outcome Distribution</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Pass / Fail / Review breakdown</p>
                </div>
              </div>

              <div className="h-52 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analyticsData.status_distribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {analyticsData.status_distribution.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                {analyticsData.status_distribution.map((d: any) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => openDrilldown(d.name.toLowerCase(), `${d.name} Inspections`)}
                    className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-center"
                  >
                    <span className="text-[10px] font-bold block uppercase" style={{ color: d.color }}>{d.name}</span>
                    <span className="font-heading font-extrabold text-sm text-slate-800 dark:text-slate-200">{d.value}</span>
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* Row 2: Category Compliance Bars + Most Common Violations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Category Compliance Bar Chart (6 cols) */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Category Compliance vs Target</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Compliance percentage compared to mandatory OSHA safety targets</p>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analyticsData.category_compliance} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '12px' }} />
                    <Bar dataKey="compliance" name="Actual %" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="target" name="Target %" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Most Common Violations (6 cols) */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Most Frequent Infractions</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Breakdown of safety infractions detected on job sites</p>
                </div>
              </div>

              <div className="h-56 w-full">
                {analyticsData.violation_breakdown.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs italic">
                    No safety violations recorded in this time range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={analyticsData.violation_breakdown} margin={{ top: 10, right: 20, left: 40, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                      <YAxis dataKey="type" type="category" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '12px' }} />
                      <Bar dataKey="count" name="Violations" fill="#ef4444" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

          </div>

          {/* Row 3: Corrective Action Tracking Pipeline Cards */}
          {analyticsData.corrective_action_tracking && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">
                    Corrective Action & Remediation Pipeline
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Resolution status and turnaround of safety work orders
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <button
                  type="button"
                  onClick={() => openDrilldown('total_violations', 'All Logged Safety Violations')}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Violations</span>
                  <span className="text-lg font-heading font-extrabold text-slate-900 dark:text-white font-mono">
                    {analyticsData.corrective_action_tracking.total_violations}
                  </span>
                  <span className="text-[10px] text-slate-400 block">Logged to date</span>
                </button>

                <button
                  type="button"
                  onClick={() => openDrilldown('pending', 'Open Safety Violations')}
                  className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-900/40 text-left hover:bg-rose-100/60 transition-colors cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-rose-500 uppercase block">Open / Unresolved</span>
                  <span className="text-lg font-heading font-extrabold text-rose-600 dark:text-rose-400 font-mono">
                    {analyticsData.corrective_action_tracking.open_violations}
                  </span>
                  <span className="text-[10px] text-rose-400 block">Requires supervisor fix</span>
                </button>

                <button
                  type="button"
                  onClick={() => openDrilldown('pending', 'Under Review Violations')}
                  className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 text-left hover:bg-amber-100/60 transition-colors cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-amber-500 uppercase block">Under Review</span>
                  <span className="text-lg font-heading font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                    {analyticsData.corrective_action_tracking.under_review}
                  </span>
                  <span className="text-[10px] text-amber-400 block">In progress</span>
                </button>

                <button
                  type="button"
                  onClick={() => openDrilldown('resolved', 'Resolved Safety Violations')}
                  className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/40 text-left hover:bg-emerald-100/60 transition-colors cursor-pointer"
                >
                  <span className="text-[10px] font-bold text-emerald-500 uppercase block">Resolved Actions</span>
                  <span className="text-lg font-heading font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                    {analyticsData.corrective_action_tracking.resolved_violations}
                  </span>
                  <span className="text-[10px] text-emerald-400 block">Verified compliant</span>
                </button>

                <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/40 text-left">
                  <span className="text-[10px] font-bold text-indigo-500 uppercase block">Resolution Rate</span>
                  <span className="text-lg font-heading font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
                    {analyticsData.corrective_action_tracking.resolution_percentage}%
                  </span>
                  <span className="text-[10px] text-indigo-400 block">Remediation velocity</span>
                </div>
              </div>
            </div>
          )}

          {/* Row 4: Score Distribution Bins & Site Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Score Bins (5 cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Safety Score Tiers</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of inspections across safety rating brackets</p>
              </div>

              <div className="space-y-3 pt-2">
                {analyticsData.score_bins.map((bin: any) => (
                  <div key={bin.range} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{bin.range}</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{bin.count} inspections</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-2 rounded-full bg-amber-500 transition-all"
                        style={{ width: `${Math.min(100, (bin.count / (analyticsData.timeline_trend.length || 1)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Site Comparison Table (7 cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200/80 dark:border-slate-800">
                <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white">Workplace Site Comparison</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Cross-project safety score benchmarking</p>
              </div>

              <div className="flex-1 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Construction Site</th>
                      <th className="py-2.5 px-3">Inspections</th>
                      <th className="py-2.5 px-3">Avg Score</th>
                      <th className="py-2.5 px-3">Violations</th>
                      <th className="py-2.5 px-4">Safety Tier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                    {analyticsData.site_comparison.map((sc: any) => (
                      <tr key={sc.site_name} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{sc.site_name}</td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{sc.inspections} audits</td>
                        <td className="py-3 px-3 font-mono font-extrabold text-slate-800 dark:text-slate-200">{sc.avg_score}%</td>
                        <td className="py-3 px-3 text-rose-600 dark:text-rose-400 font-bold">{sc.violations}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            sc.avg_score >= 90 ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' :
                            sc.avg_score >= 75 ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                          }`}>
                            {sc.avg_score >= 90 ? 'Excellent' : sc.avg_score >= 75 ? 'Good' : 'Critical'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* Drilldown Modal */}
      {drilldownData && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold font-heading text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-amber-500" />
                  <span>Drilldown Records: {drilldownTitle}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {drilldownData.count} empirical records retrieved from database
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrilldown}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {isLoadingDrilldown ? (
                <div className="p-12 text-center text-xs text-slate-400 font-mono">Loading records...</div>
              ) : drilldownData.records.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-400 italic">No matching records found.</div>
              ) : drilldownData.return_type === 'inspections' ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-bold text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">Site</th>
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Workers</th>
                      <th className="py-2.5 px-3">Score</th>
                      <th className="py-2.5 px-3">Violations</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                    {drilldownData.records.map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">#{r.id}</td>
                        <td className="py-2.5 px-3">{r.site_name}</td>
                        <td className="py-2.5 px-3 text-slate-500">{new Date(r.upload_timestamp).toLocaleString()}</td>
                        <td className="py-2.5 px-3">{r.workers_detected}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">{r.safety_score}%</td>
                        <td className="py-2.5 px-3 text-rose-600 font-bold">{r.violations_count}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.status === 'PASS' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-bold text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">Worker</th>
                      <th className="py-2.5 px-3">Violation Type</th>
                      <th className="py-2.5 px-3">Severity</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                    {drilldownData.records.map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">#{r.id}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200">{r.worker_label}</td>
                        <td className="py-2.5 px-3 capitalize">{r.violation_type.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            r.severity === 'critical' ? 'bg-rose-500 text-white' :
                            r.severity === 'high' ? 'bg-amber-500 text-white' :
                            'bg-blue-500 text-white'
                          }`}>
                            {r.severity}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{new Date(r.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={closeDrilldown}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
