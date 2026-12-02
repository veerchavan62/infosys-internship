import React, { useState } from 'react';
import {
  X,
  Download,
  FileText,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  HardHat,
  Eye,
  CheckCircle2,
  Clock,
  User,
  Building2,
  Film,
  Image as ImageIcon,
  BookOpen,
  Sparkles,
  Layers,
  Crosshair,
  ExternalLink,
  ArrowRight
} from 'lucide-react';
import { Inspection, Violation } from '../types';
import { api } from '../services/api';
import { getMediaUrl } from '../utils/media';
import { useNavigate } from 'react-router-dom';

interface InspectionDetailModalProps {
  inspection: Inspection | null;
  onClose: () => void;
  onUpdated?: (updated: Inspection) => void;
}

export const InspectionDetailModal: React.FC<InspectionDetailModalProps> = ({
  inspection,
  onClose,
  onUpdated
}) => {
  if (!inspection) return null;

  const navigate = useNavigate();
  const [activeMediaTab, setActiveMediaTab] = useState<'annotated' | 'original'>('annotated');
  const [activeRightTab, setActiveRightTab] = useState<'policies' | 'compliance' | 'detections'>('policies');
  const [verifyStatus, setVerifyStatus] = useState<string>(inspection.status);
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);

  const isVideo = inspection.media_type === 'video';
  const isPass = inspection.status === 'PASS';
  const isFail = inspection.status === 'FAIL';

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await api.downloadInspectionPdf(inspection.id);
    } catch (err: any) {
      console.error('PDF download error:', err);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleVerify = async () => {
    setIsSubmitting(true);
    setSaveSuccess(false);
    try {
      const res = await api.verifyInspection(inspection.id, {
        status: verifyStatus,
        notes: reviewNotes || undefined
      });
      setSaveSuccess(true);
      if (onUpdated) onUpdated(res);
    } catch (err: any) {
      alert(err.message || 'Verification update failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDocSearch = (query: string) => {
    onClose();
    navigate('/documents', { state: { initialQuery: query } });
  };

  const rawSrc = activeMediaTab === 'annotated'
    ? (inspection.annotated_file_path || inspection.original_file_path)
    : inspection.original_file_path;
  const mediaSrc = getMediaUrl(rawSrc);

  const detections = inspection.detections || [];
  const violations = inspection.violations || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-850">
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shadow-xs ${
              isPass ? 'bg-emerald-500 text-white' : isFail ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white'
            }`}>
              {isPass ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
              {inspection.status} ({inspection.safety_score.toFixed(1)}%)
            </span>
            <div>
              <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white leading-tight">
                Inspection #{inspection.id.toString().padStart(6, '0')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                {inspection.original_filename} • {new Date(inspection.upload_timestamp).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Download PDF Button */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              <FileText className={`h-3.5 w-3.5 text-amber-400 ${isDownloadingPdf ? 'animate-pulse' : ''}`} />
              <span>{isDownloadingPdf ? 'Downloading...' : 'Download PDF Audit'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Media Preview (6 cols) */}
          <div className="lg:col-span-6 space-y-4">
            {/* Tab switch */}
            <div className="flex items-center justify-between">
              <div className="flex p-1 bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200">
                <button
                  onClick={() => setActiveMediaTab('annotated')}
                  className={`px-3 py-1 rounded-md transition-all ${
                    activeMediaTab === 'annotated'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  AI Bounding Box Overlay
                </button>
                <button
                  onClick={() => setActiveMediaTab('original')}
                  className={`px-3 py-1 rounded-md transition-all ${
                    activeMediaTab === 'original'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Raw Source Media
                </button>
              </div>

              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                {isVideo ? <Film className="h-3.5 w-3.5 text-amber-500" /> : <ImageIcon className="h-3.5 w-3.5 text-blue-500" />}
                {isVideo ? 'Processed Video Feed' : 'Still Camera Frame'}
              </span>
            </div>

            {/* Media Player / Viewer */}
            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center min-h-[340px] max-h-[460px]">
              {isVideo ? (
                <video
                  key={`${inspection.id}-${activeMediaTab}-${mediaSrc}`}
                  src={mediaSrc}
                  controls
                  playsInline
                  className="w-full h-full object-contain max-h-[440px]"
                >
                  Your browser does not support HTML5 video streaming.
                </video>
              ) : (
                <img
                  src={mediaSrc}
                  alt="Inspection media preview"
                  className="w-full h-full object-contain max-h-[440px]"
                />
              )}
            </div>

            {/* Media Info & Download */}
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {inspection.site_name || 'Standard Site'} • Inspector: {inspection.uploader_name || 'System'}
              </span>

              <a
                href={mediaSrc}
                download
                className="text-amber-600 hover:text-amber-700 font-semibold flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5" />
                Download Visual Asset
              </a>
            </div>

            {/* Supervisor Human Verification Box */}
            <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-amber-600" />
                  Supervisor Human Verification
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-800">
                  {inspection.human_verified ? 'Verified' : 'Pending Review'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setVerifyStatus('PASS')}
                  className={`py-1.5 rounded-lg font-bold border transition-colors ${
                    verifyStatus === 'PASS'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Verify PASS
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyStatus('FAIL')}
                  className={`py-1.5 rounded-lg font-bold border transition-colors ${
                    verifyStatus === 'FAIL'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Force FAIL
                </button>
              </div>

              <input
                type="text"
                placeholder="Add supervisor verification remarks..."
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="w-full text-xs px-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
              />

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleVerify}
                className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : saveSuccess ? 'Verified & Saved!' : 'Confirm Verification'}
              </button>
            </div>
          </div>

          {/* Right Column: Policies, Detections & Compliance (6 cols) */}
          <div className="lg:col-span-6 space-y-4">
            
            {/* KPI Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-400">Total Workers</p>
                <p className="text-xl font-heading font-extrabold text-slate-800 mt-0.5">{inspection.workers_detected}</p>
              </div>
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-center">
                <p className="text-[10px] font-bold uppercase text-emerald-600">Compliant</p>
                <p className="text-xl font-heading font-extrabold text-emerald-700 mt-0.5">{inspection.compliant_workers}</p>
              </div>
              <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-200 text-center">
                <p className="text-[10px] font-bold uppercase text-rose-600">Violations</p>
                <p className="text-xl font-heading font-extrabold text-rose-700 mt-0.5">{inspection.violators_count}</p>
              </div>
            </div>

            {/* Right Panel Navigation Tabs */}
            <div className="flex border-b border-slate-200 text-xs font-bold">
              <button
                onClick={() => setActiveRightTab('policies')}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
                  activeRightTab === 'policies'
                    ? 'border-amber-500 text-slate-950 font-extrabold'
                    : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-500" />
                Retrieved Safety Policies & Actions ({violations.length})
              </button>
              <button
                onClick={() => setActiveRightTab('compliance')}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
                  activeRightTab === 'compliance'
                    ? 'border-amber-500 text-slate-950 font-extrabold'
                    : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                PPE Compliance Index
              </button>
              <button
                onClick={() => setActiveRightTab('detections')}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
                  activeRightTab === 'detections'
                    ? 'border-amber-500 text-slate-950 font-extrabold'
                    : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5 text-blue-500" />
                YOLO Detections ({detections.length})
              </button>
            </div>

            {/* TAB 1: RETRIEVED SAFETY POLICIES & CORRECTIVE ACTIONS */}
            {activeRightTab === 'policies' && (
              <div className="space-y-3">
                {violations.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-center space-y-1.5">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                    <h4 className="text-xs font-bold text-emerald-900">Zero Violations Detected</h4>
                    <p className="text-[11px] text-emerald-700">
                      All active workers are fully equipped with mandatory hard hats, high-vis vests, and safety footwear.
                    </p>
                  </div>
                ) : (
                  violations.map((v) => {
                    const policy = v.policy_metadata;
                    return (
                      <div
                        key={v.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs hover:border-amber-300 transition-colors"
                      >
                        {/* Violation Header */}
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-xs text-slate-900">{v.worker_label}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                              {v.violation_type.replace('_', ' ')}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              ({Math.round(v.confidence * 100)}% conf)
                            </span>
                          </div>

                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            v.severity === 'critical' ? 'bg-rose-100 text-rose-700 border border-rose-200' :
                            v.severity === 'high' ? 'bg-orange-100 text-orange-700 border border-orange-200' :
                            'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}>
                            {v.severity}
                          </span>
                        </div>

                        {/* Retrieved Safety Policy Card */}
                        {policy ? (
                          <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-50/60 via-slate-50 to-white border border-amber-200/90 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200">
                                {policy.standard_code}
                              </span>
                              {policy.confidence_score && (
                                <span className="text-[10px] font-bold text-slate-500">
                                  {Math.round(policy.confidence_score * 100)}% Match
                                </span>
                              )}
                            </div>

                            <div>
                              <h5 className="text-xs font-bold text-slate-900">{policy.policy_title}</h5>
                              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                                <b>Mandated Rule:</b> {policy.matched_rule}
                              </p>
                            </div>

                            {/* Source Citation */}
                            <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-amber-200/40">
                              <span className="truncate max-w-[280px]">
                                📄 {policy.source_document_title || 'OSHA 1926 Manual'} • Page {policy.page_number || 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenDocSearch(`What does ${policy.standard_code} state regarding ${v.violation_type.replace('_', ' ')}?`)}
                                className="text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1 shrink-0"
                              >
                                View in KB <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">{v.review_notes}</p>
                        )}

                        {/* Recommended Corrective Action Directive */}
                        {policy?.recommended_corrective_action && (
                          <div className="p-3 rounded-xl bg-amber-100/50 border-l-4 border-amber-500 text-xs space-y-0.5">
                            <span className="text-[10px] font-bold uppercase text-amber-900 block">
                              Recommended Corrective Action:
                            </span>
                            <p className="text-[11px] text-amber-950 font-medium leading-relaxed">
                              {policy.recommended_corrective_action}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 2: PPE CATEGORY COMPLIANCE BREAKDOWN */}
            {activeRightTab === 'compliance' && (
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-4 shadow-xs">
                <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                  Compliance Metrics by PPE Class
                </h3>

                {/* Helmet */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-amber-400"></span>
                      Safety Helmet / Hard Hat (40% Weight)
                    </span>
                    <span className={`font-mono font-bold ${inspection.helmet_compliance >= 90 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {inspection.helmet_compliance.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${inspection.helmet_compliance >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${Math.min(100, inspection.helmet_compliance)}%` }}
                    />
                  </div>
                </div>

                {/* Vest */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
                      Reflective Safety Vest (35% Weight)
                    </span>
                    <span className={`font-mono font-bold ${inspection.vest_compliance >= 90 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {inspection.vest_compliance.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${inspection.vest_compliance >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${Math.min(100, inspection.vest_compliance)}%` }}
                    />
                  </div>
                </div>

                {/* Boots */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-sky-400"></span>
                      Certified Safety Boots (25% Weight)
                    </span>
                    <span className={`font-mono font-bold ${inspection.boots_compliance >= 85 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {inspection.boots_compliance.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${inspection.boots_compliance >= 85 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${Math.min(100, inspection.boots_compliance)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: YOLO DETECTIONS & BOUNDING BOX COORDINATES */}
            {activeRightTab === 'detections' && (
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                    Extracted Detections ({detections.length})
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">BBox Coordinates: [x1, y1, x2, y2]</span>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {detections.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No raw detections recorded for this frame.</p>
                  ) : (
                    detections.map((d) => (
                      <div
                        key={d.id}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            d.class_name.includes('no_') ? 'bg-rose-100 text-rose-800' :
                            d.class_name === 'person' ? 'bg-slate-200 text-slate-800' :
                            'bg-emerald-100 text-emerald-800'
                          }`}>
                            {d.class_name.replace('_', ' ')}
                          </span>
                          {d.worker_id && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              Worker #{d.worker_id}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                          <span className="font-bold text-slate-700">{Math.round(d.confidence * 100)}%</span>
                          <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            [{Math.round(d.bbox_x1)}, {Math.round(d.bbox_y1)}, {Math.round(d.bbox_x2)}, {Math.round(d.bbox_y2)}]
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

          </div>
        </div>

      </div>
    </div>
  );
};
