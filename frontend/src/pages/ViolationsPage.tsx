import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ArrowUpDown,
  Building2,
  Eye,
  Edit3,
  RefreshCw,
  AlertOctagon,
  FileText
} from 'lucide-react';
import { api } from '../services/api';
import { Violation, Site } from '../types';
import { ViolationDetailModal } from '../components/ViolationDetailModal';

export const ViolationsPage: React.FC = () => {
  const [violations, setViolations] = useState<Violation[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedViolation, setSelectedViolation] = useState<Violation | null>(null);

  const fetchViolations = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await api.listViolations({
        site_id: selectedSiteId ? Number(selectedSiteId) : undefined,
        violation_type: typeFilter || undefined,
        severity: severityFilter || undefined,
        status_filter: statusFilter || undefined,
        search: search || undefined
      });
      setViolations(data);
    } catch (err: any) {
      console.error('Error fetching violations:', err);
      setErrorMessage(err?.message || 'Failed to load safety violation records. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    fetchViolations();
  }, [selectedSiteId, typeFilter, severityFilter, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchViolations();
  };

  // Stat counters
  const totalCount = violations.length;
  const openCount = violations.filter(v => v.status === 'Open').length;
  const reviewCount = violations.filter(v => v.status === 'Under Review').length;
  const resolvedCount = violations.filter(v => v.status === 'Resolved').length;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-800 dark:text-slate-100 transition-colors">
      
      {/* Title & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-rose-500" />
            <h1 className="text-xl font-heading font-extrabold text-slate-900 dark:text-white">
              Safety Violations & Non-Compliance Tracker
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Comprehensive log of all PPE infractions detected by YOLOv8, severity indices, and supervisor resolution workflows.
          </p>
        </div>

        {/* Quick KPI Badges */}
        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex items-center gap-2 shadow-xs text-xs font-semibold">
            <span className="text-slate-400 dark:text-slate-500">Total:</span>
            <span className="text-slate-900 dark:text-white font-mono font-bold">{totalCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center gap-2 shadow-xs text-xs font-semibold text-rose-700 dark:text-rose-400">
            <span>Open:</span>
            <span className="font-mono font-bold">{openCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center gap-2 shadow-xs text-xs font-semibold text-amber-700 dark:text-amber-400">
            <span>Review:</span>
            <span className="font-mono font-bold">{reviewCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-center gap-2 shadow-xs text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <span>Resolved:</span>
            <span className="font-mono font-bold">{resolvedCount}</span>
          </div>
          <button
            onClick={fetchViolations}
            disabled={isLoading}
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-500 dark:hover:text-amber-400 shadow-xs cursor-pointer transition-colors"
            title="Refresh records"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Error Banner if any */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={fetchViolations}
            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer transition-colors"
          >
            Retry Now
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3 transition-colors">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[240px]">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              placeholder="Search by worker (e.g. Worker #2) or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </form>

        {/* Filters */}
        <div className="flex items-center flex-wrap gap-2 text-xs">
          {/* Site */}
          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {/* Type */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Violation Types</option>
            <option value="missing_helmet">Missing Helmet</option>
            <option value="missing_vest">Missing Vest</option>
            <option value="missing_boots">Missing Boots</option>
            <option value="multiple_violations">Multiple Violations</option>
            <option value="uncertain_detection">Uncertain Detection</option>
          </select>

          {/* Severity */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {/* Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Under Review">Under Review</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
      </div>

      {/* Violations Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-colors">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-14 text-center text-xs text-slate-400 dark:text-slate-500 font-mono flex flex-col items-center justify-center gap-2">
              <RefreshCw className="h-5 w-5 animate-spin text-amber-500" />
              <span>Loading safety incident records...</span>
            </div>
          ) : violations.length === 0 ? (
            <div className="p-14 text-center text-xs text-slate-400 dark:text-slate-500 italic">
              No safety violations match the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-850 border-b border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Violation Type</th>
                  <th className="py-3 px-3">Severity</th>
                  <th className="py-3 px-3">Retrieved Safety Policy</th>
                  <th className="py-3 px-3">Site Location</th>
                  <th className="py-3 px-3">Confidence</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Logged Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {violations.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                      #{v.id}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-slate-900 dark:text-white">
                      {v.worker_label}
                    </td>
                    <td className="py-3.5 px-3 capitalize text-slate-800 dark:text-slate-200">
                      <span className="font-semibold">{v.violation_type.replace(/_/g, ' ')}</span>
                      {v.review_notes && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-xs">{v.review_notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        v.severity === 'critical' ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900' :
                        v.severity === 'high' ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-900' :
                        v.severity === 'medium' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900' :
                        'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-900'
                      }`}>
                        {v.severity}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 max-w-[200px]">
                      {v.policy_metadata ? (
                        <div className="space-y-0.5">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 block truncate" title={v.policy_metadata.standard_code}>
                            {v.policy_metadata.standard_code}
                          </span>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={v.policy_metadata.policy_title}>
                            {v.policy_metadata.policy_title}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">OSHA Standard</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                      {v.site_name || 'Active Site'}
                    </td>
                    <td className="py-3.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-300">
                      {Math.round(v.confidence * 100)}%
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        v.status === 'Resolved'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : v.status === 'Under Review'
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}>
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(v.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedViolation(v)}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white font-semibold rounded text-xs transition-colors flex items-center gap-1.5 ml-auto cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Manage</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Detail & Edit Modal */}
      <ViolationDetailModal
        violation={selectedViolation}
        onClose={() => setSelectedViolation(null)}
        onUpdated={fetchViolations}
      />

    </div>
  );
};
