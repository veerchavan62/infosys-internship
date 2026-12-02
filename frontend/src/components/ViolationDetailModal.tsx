import React, { useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Clock, ShieldAlert, BookOpen, ArrowRight, Sparkles } from 'lucide-react';
import { Violation } from '../types';
import { api } from '../services/api';
import { useNavigate } from 'react-router-dom';

interface ViolationDetailModalProps {
  violation: Violation | null;
  onClose: () => void;
  onUpdated?: (updated: Violation) => void;
}

export const ViolationDetailModal: React.FC<ViolationDetailModalProps> = ({
  violation,
  onClose,
  onUpdated
}) => {
  if (!violation) return null;

  const navigate = useNavigate();
  const [status, setStatus] = useState<string>(violation.status);
  const [severity, setSeverity] = useState<string>(violation.severity);
  const [notes, setNotes] = useState<string>(violation.review_notes || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isRefreshingPolicy, setIsRefreshingPolicy] = useState<boolean>(false);
  const [policyMeta, setPolicyMeta] = useState(violation.policy_metadata);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const updated = await api.updateViolation(violation.id, {
        status,
        severity,
        review_notes: notes
      });
      if (onUpdated) onUpdated(updated);
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to update violation');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshPolicy = async () => {
    setIsRefreshingPolicy(true);
    try {
      const refreshed = await api.retrieveViolationPolicy(violation.id);
      setPolicyMeta(refreshed);
    } catch (err) {
      console.error('Failed to re-query knowledge base:', err);
    } finally {
      setIsRefreshingPolicy(false);
    }
  };

  const handleOpenDocSearch = () => {
    onClose();
    const query = policyMeta
      ? `What does ${policyMeta.standard_code} state regarding ${violation.violation_type.replace('_', ' ')}?`
      : `What are the OSHA regulations regarding ${violation.violation_type.replace('_', ' ')}?`;
    navigate('/documents', { state: { initialQuery: query } });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white leading-tight">
                Safety Incident #{violation.id}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {violation.site_name || 'Active Site'} • {new Date(violation.created_at).toLocaleDateString()}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          
          {/* Incident Meta */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[10px] uppercase">Subject</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">{violation.worker_label}</span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[10px] uppercase">Violation Type</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 capitalize">{violation.violation_type.replace('_', ' ')}</span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[10px] uppercase">AI Confidence</span>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{Math.round(violation.confidence * 100)}%</span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[10px] uppercase">Logged At</span>
              <span className="text-slate-700 dark:text-slate-300">{new Date(violation.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>

          {/* Retrieved Safety Policy Card from Document Knowledge Base */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-amber-50/70 via-slate-50 to-white dark:from-slate-850 dark:via-slate-850 dark:to-slate-800 border border-amber-200 dark:border-amber-800/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Retrieved Policy & Regulatory Standard
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefreshPolicy}
                disabled={isRefreshingPolicy}
                className="text-[10px] text-amber-700 dark:text-amber-400 hover:underline font-bold cursor-pointer"
              >
                {isRefreshingPolicy ? 'Querying KB...' : 'Refresh from KB'}
              </button>
            </div>

            {policyMeta ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    {policyMeta.standard_code}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{policyMeta.policy_title}</span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white/90 dark:bg-slate-900/90 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <b>Mandated Rule:</b> {policyMeta.matched_rule}
                </p>

                {/* Source Citation */}
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="truncate max-w-[260px]">
                    📄 {policyMeta.source_document_title || 'OSHA 1926 Manual'} • Page {policyMeta.page_number || 1}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenDocSearch}
                    className="text-amber-700 dark:text-amber-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    View in Knowledge Base <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {/* Recommended Corrective Action */}
                {policyMeta.recommended_corrective_action && (
                  <div className="p-3 rounded-lg bg-amber-100/70 dark:bg-amber-950/60 border-l-4 border-amber-500 text-xs space-y-0.5">
                    <span className="text-[10px] font-bold uppercase text-amber-900 dark:text-amber-300 block">
                      Recommended Corrective Action:
                    </span>
                    <p className="text-[11px] text-amber-950 dark:text-amber-200 font-medium leading-relaxed">
                      {policyMeta.recommended_corrective_action}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No policy metadata loaded.</p>
            )}
          </div>

          {/* Status selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Resolution Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['Open', 'Under Review', 'Resolved'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                    status === s
                      ? s === 'Resolved'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : s === 'Under Review'
                        ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                        : 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Severity selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Incident Severity
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              <option value="low">Low (Minor Advisory)</option>
              <option value="medium">Medium (Equipment Non-Conformity)</option>
              <option value="high">High (High-Risk Absence)</option>
              <option value="critical">Critical (Immediate Stop Work Hazard)</option>
            </select>
          </div>

          {/* Review notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Supervisor Action & Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detail corrective actions taken, worker warnings, or PPE reassignment..."
              className="w-full text-xs p-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Update Incident'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
};
export default ViolationDetailModal;
