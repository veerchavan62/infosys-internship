import React, { useState, useEffect } from 'react';
import {
  Layers,
  Search,
  ScanEye,
  CheckCircle2,
  AlertTriangle,
  HardHat,
  Users,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { api } from '../services/api';
import { DatasetImage, DatasetMeta, Site } from '../types';

interface DatasetExplorerProps {
  sites: Site[];
  selectedSiteId?: number;
  onSelectSite: (siteId: number) => void;
  onInspectImage: (image: DatasetImage) => void;
  isProcessing: boolean;
  processingImageFilename: string | null;
}

export const DatasetExplorer: React.FC<DatasetExplorerProps> = ({
  sites,
  selectedSiteId,
  onSelectSite,
  onInspectImage,
  isProcessing,
  processingImageFilename
}) => {
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  const [images, setImages] = useState<DatasetImage[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [previewImage, setPreviewImage] = useState<DatasetImage | null>(null);

  const PAGE_SIZE = 12;

  useEffect(() => {
    api.getDatasetMeta()
      .then((data) => setMeta(data))
      .catch((err) => console.error('Failed to load dataset metadata:', err));
  }, []);

  const fetchImages = async () => {
    setIsLoading(true);
    try {
      const offset = (page - 1) * PAGE_SIZE;
      const res = await api.listDatasetImages({
        category,
        split: 'all',
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset
      });
      setImages(res.items);
      setTotal(res.total);
    } catch (err) {
      console.error('Failed to load dataset images:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, [category, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchImages();
  };

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

  const categories = [
    { id: 'all', label: 'All Photos', count: meta?.total_images || 1416 },
    { id: 'compliant', label: 'Compliant (Full PPE)', count: meta?.category_counts?.compliant || 1119 },
    { id: 'failed_tests', label: 'Failed Tests', count: meta?.category_counts?.failed_tests ?? meta?.category_counts?.failed ?? 285 },
    { id: 'no_helmet', label: 'Missing Helmet', count: meta?.category_counts?.no_helmet || 283 },
    { id: 'no_boots', label: 'Missing Boots', count: meta?.category_counts?.no_boots || 36 },
    { id: 'multi_worker', label: 'Multiple Workers', count: meta?.category_counts?.multi_worker || 363 },
    { id: 'no_gloves', label: 'Missing Gloves', count: meta?.category_counts?.no_gloves || 236 },
  ];

  return (
    <div className="space-y-5">
      {/* Dataset Header Card */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 rounded-2xl p-6 text-white border border-slate-800 shadow-md">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-md text-[11px] font-bold tracking-wider uppercase flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                Ultralytics Construction PPE Dataset
              </span>
              <span className="text-xs text-slate-400 font-mono">1,416 Ground-Truth Worksites</span>
            </div>
            <h2 className="text-lg font-heading font-extrabold text-white">
              AI Inspection
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Curated from real industrial workzones with annotated worker bounding boxes, helmets, high-vis vests, boots, goggles, and violations. Select any sample to test YOLOv8 in real time.
            </p>
          </div>

          {/* Quick Target Site Selection */}
          <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/80 min-w-[260px] shrink-0">
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
              Target Inspection Site:
            </label>
            <select
              value={selectedSiteId || ''}
              onChange={(e) => onSelectSite(Number(e.target.value))}
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCategory(c.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                category === c.id
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-slate-800/80 hover:bg-slate-750 text-slate-300 border border-slate-700/60'
              }`}
            >
              <span>{c.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                category === c.id ? 'bg-slate-950/20 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'
              }`}>
                {c.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <form onSubmit={handleSearchSubmit} className="relative w-full">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dataset by image filename (e.g. image718) or tag..."
            className="w-full pl-9 pr-20 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1.5 px-3 py-1 bg-slate-900 text-white rounded-md text-[11px] font-bold hover:bg-slate-800 transition-all"
          >
            Search
          </button>
        </form>
      </div>

      {/* Grid of Images */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 space-y-3">
          <RefreshCw className="h-8 w-8 animate-spin text-amber-500" />
          <p className="text-xs font-bold font-mono">Loading Construction PPE samples...</p>
        </div>
      ) : images.length === 0 ? (
        <div className="py-16 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No matching images found</p>
          <p className="text-xs text-slate-500">Try adjusting your search query or category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {images.map((img) => {
            const isCurrentProcessing = isProcessing && processingImageFilename === img.file;
            const isPass = img.status_prediction === 'PASS';
            const isFail = img.status_prediction === 'FAIL';

            return (
              <div
                key={img.file}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between group"
              >
                {/* Image Preview Container */}
                <div className="relative aspect-video bg-slate-900 overflow-hidden cursor-pointer" onClick={() => setPreviewImage(img)}>
                  <img
                    src={img.url}
                    alt={img.file}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      // Fallback to proxy endpoint if direct CDN restricted
                      (e.target as HTMLImageElement).src = api.getDatasetImageUrl(img.file);
                    }}
                  />

                  {/* Status Overlay Badge */}
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider backdrop-blur-md shadow-xs ${
                      isPass
                        ? 'bg-emerald-500/90 text-white'
                        : isFail
                        ? 'bg-rose-500/90 text-white'
                        : 'bg-amber-500/90 text-slate-950'
                    }`}>
                      {img.status_prediction}
                    </span>
                  </div>

                  {/* Worker Count Badge */}
                  <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-950/80 text-white backdrop-blur-md flex items-center gap-1">
                    <Users className="h-3 w-3 text-amber-400" />
                    <span>{img.worker_count} {img.worker_count === 1 ? 'Worker' : 'Workers'}</span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">{img.file}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{img.width}x{img.height}</span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-700 mt-0.5 line-clamp-1">
                      {img.primary_label}
                    </p>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {img.tags.map((tag, i) => (
                        <span
                          key={i}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            tag.includes('Missing')
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => onInspectImage(img)}
                    className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                      isCurrentProcessing
                        ? 'bg-amber-400 text-slate-950 animate-pulse'
                        : 'bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white'
                    } disabled:opacity-50`}
                  >
                    {isCurrentProcessing ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Inspecting with YOLO...</span>
                      </>
                    ) : (
                      <>
                        <ScanEye className="h-3.5 w-3.5 text-amber-400 group-hover:text-slate-950 transition-colors" />
                        <span>Run AI Inspection</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-slate-200 text-xs">
          <span className="text-slate-500 font-medium">
            Showing <b className="text-slate-800">{(page - 1) * PAGE_SIZE + 1}</b> -{' '}
            <b className="text-slate-800">{Math.min(page * PAGE_SIZE, total)}</b> of{' '}
            <b className="text-slate-800">{total}</b> images
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={page === 1 || isLoading}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono font-bold text-slate-800 px-2">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
              disabled={page === totalPages || isLoading}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => setPreviewImage(null)}>
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200 space-y-4 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-heading font-extrabold text-slate-900">{previewImage.file}</h3>
                <p className="text-xs text-slate-500">Construction PPE Dataset Ground Truth Sample</p>
              </div>
              <button
                onClick={() => setPreviewImage(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold px-2 py-1"
              >
                ✕ Close
              </button>
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center max-h-[480px]">
              <img
                src={previewImage.url}
                alt={previewImage.file}
                className="max-h-[480px] w-auto object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = api.getDatasetImageUrl(previewImage.file);
                }}
              />
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap gap-1.5">
                {previewImage.tags.map((t, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                    {t}
                  </span>
                ))}
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  const target = previewImage;
                  setPreviewImage(null);
                  onInspectImage(target);
                }}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <ScanEye className="h-4 w-4" />
                <span>Run Inspection on this Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
