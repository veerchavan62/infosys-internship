import React from 'react';
import {
  ClipboardCheck,
  ShieldAlert,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Info
} from 'lucide-react';
import { DashboardSummary } from '../types';

export interface KpiCardsProps {
  summary: DashboardSummary | null;
  isLoading?: boolean;
  isDemoFallback?: boolean;
  onCardClick?: (metricKey: string, title: string) => void;
}

const DEMO_FALLBACK_SUMMARY: DashboardSummary = {
  total_inspections: 24,
  total_images_analyzed: 19,
  total_videos_analyzed: 5,
  total_workers_detected: 68,
  compliant_workers: 54,
  non_compliant_workers: 14,
  overall_compliance_percentage: 84.5,
  pass_count: 16,
  fail_count: 5,
  review_count: 3,
  total_violations: 18,
  high_risk_violations: 7,
  pending_corrective_actions: 6,
  resolved_violations: 12,
  overdue_actions: 1,
  average_safety_score: 84.5,
  open_violations_count: 6,
  has_historical_trends: false,
};

export const KpiCards: React.FC<KpiCardsProps> = ({
  summary,
  isLoading = false,
  isDemoFallback = false,
  onCardClick
}) => {
  const data = summary || (isDemoFallback ? DEMO_FALLBACK_SUMMARY : null);
  const showTrends = Boolean(data?.has_historical_trends);

  const renderTrendBadge = (val: number | null | undefined, invertGood = false) => {
    if (!showTrends || val === null || val === undefined) return null;
    const isPositive = val >= 0;
    const isGood = invertGood ? val <= 0 : val >= 0;
    const Icon = isPositive ? TrendingUp : TrendingDown;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
          isGood
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
        }`}
      >
        <Icon className="h-3 w-3" />
        {isPositive ? '+' : ''}
        {val}%
      </span>
    );
  };

  const cards = [
    {
      key: 'total_inspections',
      title: 'Total Inspections',
      drillTitle: 'All Workplace Safety Inspections',
      value: isLoading && !data ? '--' : (data?.total_inspections ?? 0).toLocaleString(),
      subtitle: data
        ? `${data.total_images_analyzed} images • ${data.total_videos_analyzed} videos`
        : 'AI visual inspections',
      icon: ClipboardCheck,
      trend: data?.inspections_trend_pct,
      invertGood: false,
      accentBg: 'bg-blue-50 dark:bg-blue-950/50',
      accentText: 'text-[#1e3a8a] dark:text-blue-300',
      accentBorder: 'hover:border-blue-400 dark:hover:border-blue-500',
      valueColor: 'text-slate-900 dark:text-white',
    },
    {
      key: 'violations',
      title: 'Total PPE Violations',
      drillTitle: 'All Detected PPE Violations',
      value: isLoading && !data ? '--' : (data?.total_violations ?? 0).toLocaleString(),
      subtitle: data
        ? `${data.high_risk_violations ?? 0} high-risk flagged`
        : 'Detected safety infractions',
      icon: ShieldAlert,
      trend: data?.violations_trend_pct,
      invertGood: true,
      accentBg: 'bg-rose-50 dark:bg-rose-950/50',
      accentText: 'text-rose-600 dark:text-rose-400',
      accentBorder: 'hover:border-rose-400 dark:hover:border-rose-500',
      valueColor: 'text-rose-600 dark:text-rose-400',
    },
    {
      key: 'resolved',
      title: 'Resolved Violations',
      drillTitle: 'Resolved Safety Violations',
      value: isLoading && !data ? '--' : (data?.resolved_violations ?? 0).toLocaleString(),
      subtitle: data
        ? `${data.pending_corrective_actions ?? data.open_violations_count} pending resolution`
        : 'Remediated incidents',
      icon: CheckCircle2,
      trend: data?.resolved_trend_pct,
      invertGood: false,
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
      accentText: 'text-emerald-600 dark:text-emerald-400',
      accentBorder: 'hover:border-emerald-400 dark:hover:border-emerald-500',
      valueColor: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      key: 'pass',
      title: 'Compliance Percentage',
      drillTitle: 'Compliant Inspections & Adherence',
      value: isLoading && !data ? '--' : `${data?.overall_compliance_percentage ?? 0}%`,
      subtitle: data
        ? `Avg safety score ${data.average_safety_score}/100`
        : 'Weighted PPE adherence',
      icon: ShieldCheck,
      trend: data?.compliance_trend_pct,
      invertGood: false,
      accentBg: 'bg-indigo-50 dark:bg-indigo-950/50',
      accentText: 'text-indigo-700 dark:text-indigo-300',
      accentBorder: 'hover:border-indigo-400 dark:hover:border-indigo-500',
      valueColor: 'text-[#0B192C] dark:text-white',
    },
  ];

  return (
    <div className="space-y-3">
      {isDemoFallback && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2 font-medium">
            <Info className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Demo Data Active:</strong> Backend KPI service is currently unreachable. Displaying clearly labelled demonstration statistics.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-200/70 dark:bg-amber-800/60">
            Demo Mode
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const clickable = Boolean(onCardClick) && !isDemoFallback;
          return (
            <div
              key={card.key}
              onClick={() => clickable && onCardClick && onCardClick(card.key, card.drillTitle)}
              className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs transition-all duration-200 flex flex-col justify-between min-h-[144px] ${
                card.accentBorder
              } ${clickable ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {card.title}
                  </p>
                  <p className={`text-3xl font-heading font-extrabold mt-2 tracking-tight ${card.valueColor}`}>
                    {card.value}
                  </p>
                </div>
                <div className={`h-11 w-11 rounded-xl ${card.accentBg} ${card.accentText} flex items-center justify-center shrink-0`}>
                  <Icon className="h-5 w-5 stroke-[2.2]" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                  {card.subtitle}
                </span>
                {renderTrendBadge(card.trend, card.invertGood)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
