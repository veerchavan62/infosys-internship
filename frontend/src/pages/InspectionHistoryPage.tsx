import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  FileText,
  Download,
  Film,
  Image as ImageIcon,
  ScanEye,
  Building2,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  ArrowUpDown
} from 'lucide-react';
import { api } from '../services/api';
import { Inspection, Site } from '../types';
import { InspectionDetailModal } from '../components/InspectionDetailModal';
import { getMediaUrl } from '../utils/media';

export const InspectionHistoryPage: React.FC = () => {
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState<boolean>(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<number | null>(null);

  const fetchInspections = async () => {
    setIsLoading(true);
    try {
      const data = await api.listInspections({
        site_id: selectedSiteId ? Number(selectedSiteId) : undefined,
        status_filter: statusFilter || undefined,
        media_type: mediaTypeFilter || undefined,
        search: search || undefined
      });
      setInspections(data);
    } catch (err) {
      console.error('Error fetching history:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    try {
      await api.downloadInspectionsCsv(selectedSiteId ? Number(selectedSiteId) : undefined);
    } catch (err: any) {
      console.error('CSV export error:', err);
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleDownloadPdf = async (e: React.MouseEvent, inspectionId: number) => {
    e.stopPropagation();
    setDownloadingPdfId(inspectionId);
    try {
      await api.downloadInspectionPdf(inspectionId);
    } catch (err: any) {
      console.error('PDF download error:', err);
    } finally {
      setDownloadingPdfId(null);
    }
  };

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    fetchInspections();
  }, [selectedSiteId, statusFilter, mediaTypeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchInspections();
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      
      {/* Page Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-heading font-extrabold text-slate-900">
            Inspection History & Media Archive
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cryptographically logged audit history of all camera captures and automated neural assessments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExportingCsv}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-emerald-400" />
            <span>{isExportingCsv ? 'Exporting...' : 'Export CSV Archive'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[240px]">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search filename or inspection ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </form>

        {/* Filter Selectors */}
        <div className="flex items-center flex-wrap gap-2 text-xs">
          {/* Site */}
          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none"
          >
            <option value="">All Construction Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {/* Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="PASS">PASS Only</option>
            <option value="FAIL">FAIL Only</option>
            <option value="REVIEW">REVIEW Flagged</option>
          </select>

          {/* Media Type */}
          <select
            value={mediaTypeFilter}
            onChange={(e) => setMediaTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none"
          >
            <option value="">All Media Types</option>
            <option value="image">Still Images</option>
            <option value="video">Video Streams</option>
          </select>
        </div>
      </div>

      {/* Inspections Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400 font-mono">
              Loading inspection archive...
            </div>
          ) : inspections.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 italic">
              No inspection records found matching your filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-400 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Inspection ID</th>
                  <th className="py-3 px-4">Media Asset</th>
                  <th className="py-3 px-3">Site Location</th>
                  <th className="py-3 px-3">Captured</th>
                  <th className="py-3 px-3">Workers</th>
                  <th className="py-3 px-3">Safety Score</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Violations</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {inspections.map((ins) => (
                  <tr key={ins.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                      #{ins.id.toString().padStart(6, '0')}
                    </td>
                    <td className="py-3.5 px-4">
                      {(() => {
                        const thumbUrl = getMediaUrl(ins.thumbnail_path || ins.annotated_file_path || ins.original_file_path);
                        return (
                          <div className="flex items-center gap-3">
                            <div
                              onClick={() => setSelectedInspection(ins)}
                              className="relative w-16 h-12 rounded-lg bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center border border-slate-300 shadow-xs cursor-pointer group hover:ring-2 hover:ring-amber-500 transition-all"
                              title="Click to view full inspection"
                            >
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt={ins.original_filename}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : null}
                              {ins.media_type === 'video' ? (
                                <div className="absolute bottom-1 right-1 bg-black/70 text-amber-400 p-0.5 rounded text-[8px] flex items-center gap-0.5">
                                  <Film className="h-3 w-3" />
                                </div>
                              ) : (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 bg-black/40 text-white transition-opacity">
                                  <ScanEye className="h-4 w-4 text-amber-400" />
                                </div>
                              )}
                            </div>
                            <div>
                              <p
                                onClick={() => setSelectedInspection(ins)}
                                className="font-bold text-slate-900 truncate max-w-[180px] hover:text-amber-600 cursor-pointer transition-colors"
                              >
                                {ins.original_filename}
                              </p>
                              <span className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                                {ins.media_type === 'video' ? <Film className="h-3 w-3 text-amber-500" /> : <ImageIcon className="h-3 w-3 text-blue-500" />}
                                {ins.media_type}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 truncate max-w-[140px]">{ins.site_name || 'Standard Site'}</td>
                    <td className="py-3.5 px-3 text-slate-500">
                      {new Date(ins.upload_timestamp).toLocaleDateString()}<br/>
                      <span className="text-[10px] text-slate-400">{new Date(ins.upload_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="font-bold text-slate-800">{ins.workers_detected}</span>
                      <span className="text-[10px] text-slate-400 block">({ins.compliant_workers} OK)</span>
                    </td>
                    <td className="py-3.5 px-3 font-mono font-extrabold text-slate-900">
                      {ins.safety_score.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                        ins.status === 'PASS' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                        ins.status === 'FAIL' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                        'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}>
                        {ins.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`font-bold ${ins.violations_count ? 'text-rose-600' : 'text-slate-400'}`}>
                        {ins.violations_count || 0}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedInspection(ins)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded text-xs transition-colors"
                      >
                        Inspect
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDownloadPdf(e, ins.id)}
                        disabled={downloadingPdfId === ins.id}
                        title="Download PDF Audit"
                        className="inline-flex p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <FileText className={`h-4 w-4 ${downloadingPdfId === ins.id ? 'animate-pulse text-amber-500' : ''}`} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <InspectionDetailModal
        inspection={selectedInspection}
        onClose={() => setSelectedInspection(null)}
        onUpdated={fetchInspections}
      />

    </div>
  );
};
