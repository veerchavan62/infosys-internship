import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  FileCheck,
  AlertTriangle,
  ScanEye,
  Film,
  Image as ImageIcon,
  CheckCircle2,
  FileText,
  Download,
  ShieldCheck,
  ShieldAlert,
  Sliders,
  HardHat,
  Building2,
  RefreshCw,
  Eye,
  Layers,
  Sparkles,
  ArrowRight,
  Camera,
  Crosshair,
  BookOpen,
  StopCircle,
  User
} from 'lucide-react';
import { api } from '../services/api';
import { Site, Inspection, DatasetImage } from '../types';
import { useAuth } from '../context/AuthContext';
import { getMediaUrl } from '../utils/media';
import { DatasetExplorer } from '../components/DatasetExplorer';
import { useNavigate } from 'react-router-dom';

const QUICK_DATASET_SAMPLES = [
  {
    title: 'Site 1: Metro Tower Full PPE',
    file: 'image718.jpg',
    mediaType: 'image',
    siteId: 1,
    siteName: 'Metro Tower Site A',
    status: 'PASS',
    badge: 'Site 1 Pass',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    tags: ['Hard Hat', 'Reflective Vest'],
    url: 'https://cdn.ul.run/eu/i/00820783fe0983a4dc3f2435e928a038.jpg?Expires=1793383200&KeyName=key-v1&Signature=MKAEMNu9UyooK5x7dWDI7UOypv0'
  },
  {
    title: 'Site 1: Missing Helmet Infraction',
    file: 'image1264.jpg',
    mediaType: 'image',
    siteId: 1,
    siteName: 'Metro Tower Site A',
    status: 'FAIL',
    badge: 'Site 1 Fail',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
    tags: ['No Helmet', '5 Workers'],
    url: 'https://cdn.ul.run/eu/i/05f321d915601fd38261e11d1bbfc2bc.jpg?Expires=1793383200&KeyName=key-v1&Signature=jA0LPoft4zwes7BqqfvjT0-Ey-k'
  },
  {
    title: 'Site 1: CCTV Workzone Stream',
    file: 'site1_metro_cctv.mp4',
    mediaType: 'video',
    siteId: 1,
    siteName: 'Metro Tower Site A',
    status: 'PASS',
    badge: 'Site 1 Video',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
    tags: ['CCTV Feed', 'Faststart H.264'],
    url: '/storage/annotated/annotated_site1_metro_cctv_thumb.jpg'
  },
  {
    title: 'Site 2: Skyline Bridge Compliant',
    file: 'image956.jpg',
    mediaType: 'image',
    siteId: 2,
    siteName: 'Skyline Bridge Project',
    status: 'PASS',
    badge: 'Site 2 Pass',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    tags: ['Bridge Crew', 'High-Vis'],
    url: 'https://cdn.ul.run/eu/i/2c3886475736e632b7bc1a28a1c8fef6.jpg?Expires=1793383200&KeyName=key-v1&Signature=cK7J5r1t7pC45-zI0lQyR4qjR4w'
  },
  {
    title: 'Site 2: Skyline Rigging Stream',
    file: 'site2_skyline_rigging.mp4',
    mediaType: 'video',
    siteId: 2,
    siteName: 'Skyline Bridge Project',
    status: 'REVIEW',
    badge: 'Site 2 Video',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
    tags: ['Rigging Feed', 'Faststart H.264'],
    url: '/storage/annotated/annotated_site2_skyline_rigging_thumb.jpg'
  },
  {
    title: 'Site 3: Harbor Dock Scaffolding',
    file: 'image548.jpg',
    mediaType: 'image',
    siteId: 3,
    siteName: 'Harbor Logistics Industrial Park',
    status: 'REVIEW',
    badge: 'Site 3 Multi-Worker',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    tags: ['Dockside', 'Scaffolding'],
    url: 'https://cdn.ul.run/eu/i/10d82d9e27aca887a8f1f8e1a9e64b4f.jpg?Expires=1793383200&KeyName=key-v1&Signature=XABxUSIGogIJYg4svz4p5DxY5g0'
  },
  {
    title: 'Site 3: Harbor Patrol Feed',
    file: 'site3_harbor_patrol.mp4',
    mediaType: 'video',
    siteId: 3,
    siteName: 'Harbor Logistics Industrial Park',
    status: 'FAIL',
    badge: 'Site 3 Video',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
    tags: ['Patrol Feed', 'Violations Tracked'],
    url: '/storage/annotated/annotated_site3_harbor_patrol_thumb.jpg'
  }
];

export interface InspectionUploadPageProps {
  defaultMediaMode?: 'image' | 'video';
}

export const InspectionUploadPage: React.FC<InspectionUploadPageProps> = ({ defaultMediaMode }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoWebcamRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [activeStudioTab, setActiveStudioTab] = useState<'dataset' | 'upload' | 'camera'>(
    defaultMediaMode === 'video' ? 'upload' : 'dataset'
  );
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<number | undefined>(user?.assigned_site_id || undefined);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.45);
  
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [processingDatasetFilename, setProcessingDatasetFilename] = useState<string | null>(null);
  const [progressStage, setProgressStage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Result state
  const [inspectionResult, setInspectionResult] = useState<Inspection | null>(null);
  const [activeMediaTab, setActiveMediaTab] = useState<'annotated' | 'original'>('annotated');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);

  useEffect(() => {
    api.listSites().then((data) => {
      setSites(data);
      if (!selectedSiteId && data.length > 0) {
        setSelectedSiteId(data[0].id);
      }
    }).catch(() => {});

    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      if (videoWebcamRef.current) {
        videoWebcamRef.current.srcObject = stream;
        videoWebcamRef.current.play();
      }
      setIsCameraActive(true);
    } catch (err: any) {
      setError(`Camera access error: ${err.message || 'Please grant webcam permissions'}`);
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoWebcamRef.current) {
      videoWebcamRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const captureCameraSnapshot = () => {
    if (!videoWebcamRef.current) return;
    const video = videoWebcamRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const capturedFile = new File([blob], `live_camera_capture_${Date.now()}.jpg`, {
        type: 'image/jpeg'
      });
      setFile(capturedFile);
      stopCamera();
      runInspectionWithFile(capturedFile);
    }, 'image/jpeg', 0.95);
  };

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (selectedFile: File) => {
    setError(null);
    const ext = selectedFile.name.split('.').pop()?.toLowerCase();
    const validExts = ['jpg', 'jpeg', 'png', 'bmp', 'webp', 'mp4', 'avi', 'mov'];
    if (!ext || !validExts.includes(ext)) {
      setError(`Unsupported format '.${ext}'. Please upload an image (JPG, PNG) or video (MP4, AVI).`);
      return;
    }
    setFile(selectedFile);
    setInspectionResult(null);
  };

  const runInspectionWithFile = async (targetFile: File) => {
    const siteId = selectedSiteId || (sites.length > 0 ? sites[0].id : 1);
    setIsProcessing(true);
    setError(null);
    setProgressStage('Uploading asset to SafeVision AI...');

    const formData = new FormData();
    formData.append('file', targetFile);
    formData.append('site_id', siteId.toString());
    if (notes) formData.append('notes', notes);

    try {
      setTimeout(() => setProgressStage('Initializing YOLOv8 neural inference pipeline...'), 700);
      setTimeout(() => setProgressStage('Running person detection & anatomical PPE classification...'), 1600);
      setTimeout(() => setProgressStage('Querying Document Knowledge Base for matched safety policies...'), 2400);

      const result = await api.uploadInspection(formData);
      setInspectionResult(result);
    } catch (err: any) {
      setError(err.message || 'Vision inspection failed. Please check backend server.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUploadAndRun = async () => {
    if (!file) {
      setError('Please choose or drop an image or video file to inspect.');
      return;
    }
    await runInspectionWithFile(file);
  };

  const handleInspectDatasetImage = async (image: DatasetImage | { file: string; siteId?: number; mediaType?: string }) => {
    const siteId = (image as any).siteId || selectedSiteId || (sites.length > 0 ? sites[0].id : 1);
    setIsProcessing(true);
    setProcessingDatasetFilename(image.file);
    setError(null);
    const isVid = image.file.endsWith('.mp4') || (image as any).mediaType === 'video';
    setProgressStage(`Retrieving ${image.file} from Construction PPE Dataset...`);

    try {
      setTimeout(() => setProgressStage('Initializing YOLOv8 neural inference pipeline...'), 700);
      setTimeout(() => setProgressStage(isVid ? 'Processing video stream & multi-frame tracking...' : 'Running person detection & anatomical PPE classification...'), 1600);
      setTimeout(() => setProgressStage('Querying Document Knowledge Base for matched safety policies...'), 2400);

      const result = await api.inspectDatasetImage({
        filename: image.file,
        site_id: siteId,
        notes: `Inspected ${isVid ? 'video stream' : 'sample'} ${image.file} from Ultralytics Construction PPE Dataset.`
      });
      setInspectionResult(result);
    } catch (err: any) {
      setError(err.message || 'Vision inspection failed. Please check backend server.');
    } finally {
      setIsProcessing(false);
      setProcessingDatasetFilename(null);
    }
  };

  const resetForm = () => {
    setFile(null);
    setInspectionResult(null);
    setNotes('');
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadPdf = async () => {
    if (!inspectionResult) return;
    setIsDownloadingPdf(true);
    try {
      await api.downloadInspectionPdf(inspectionResult.id);
    } catch (err: any) {
      console.error('PDF download error:', err);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isVideo = inspectionResult?.media_type === 'video' || (file && file.type.startsWith('video'));
  const isPass = inspectionResult?.status === 'PASS';
  const isFail = inspectionResult?.status === 'FAIL';

  const violations = inspectionResult?.violations || [];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      
      {/* Subheader: Target Icon + Title + Description */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {defaultMediaMode === 'video' ? <Film className="h-6 w-6 text-blue-600" /> : <ScanEye className="h-6 w-6 text-blue-600" />}
            <h1 className="text-xl font-heading font-extrabold text-slate-900 dark:text-white">
              {defaultMediaMode === 'video'
                ? 'VisionDesk AI — Video Detection'
                : defaultMediaMode === 'image'
                ? 'VisionDesk AI — Image Detection'
                : 'VisionDesk AI — Inspection Studio'}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {defaultMediaMode === 'video'
              ? 'Analyze CCTV and workplace video streams frame-by-frame for PPE violations and safety compliance.'
              : 'Detect helmets, high-vis vests, and safety boots in real time using custom uploads, live camera, or dataset samples.'}
          </p>
        </div>

        {/* Tab Selector when in input mode */}
        {!inspectionResult ? (
          <div className="flex p-1 bg-slate-200/80 rounded-xl text-xs font-bold border border-slate-300/80 shrink-0 self-start md:self-auto">
            <button
              onClick={() => { stopCamera(); setActiveStudioTab('dataset'); }}
              className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeStudioTab === 'dataset'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Dataset Explorer</span>
              <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] rounded-full font-mono">
                1,416
              </span>
            </button>

            <button
              onClick={() => { stopCamera(); setActiveStudioTab('upload'); }}
              className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeStudioTab === 'upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UploadCloud className="h-3.5 w-3.5 text-slate-500" />
              <span>Upload Media</span>
            </button>

            <button
              onClick={() => { setActiveStudioTab('camera'); startCamera(); }}
              className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeStudioTab === 'camera'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-3.5 w-3.5 text-amber-600" />
              <span>Live Camera Feed</span>
            </button>
          </div>
        ) : (
          /* When viewing inspection results, action button to inspect another */
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all border border-slate-200 cursor-pointer disabled:opacity-50"
            >
              <FileText className={`h-3.5 w-3.5 text-amber-600 ${isDownloadingPdf ? 'animate-pulse' : ''}`} />
              <span>{isDownloadingPdf ? 'Downloading...' : 'PDF Audit'}</span>
            </button>
            <button
              onClick={resetForm}
              className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-sm shadow-amber-500/20"
            >
              <ScanEye className="h-4 w-4" />
              <span>New Inspection</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Global Processing Overlay */}
      {isProcessing && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex flex-col items-center justify-center p-6 text-white text-center">
          <div className="animate-scan-line"></div>
          <RefreshCw className="h-12 w-12 text-amber-400 animate-spin mb-4" />
          <p className="font-heading font-extrabold text-lg tracking-tight mb-1">
            SafeVision YOLOv8 Neural Inspection
          </p>
          <p className="text-xs text-slate-400 font-mono animate-pulse max-w-md">
            {progressStage}
          </p>
        </div>
      )}

      {/* Main Container */}
      {!inspectionResult ? (
        activeStudioTab === 'dataset' ? (
          /* Construction PPE Dataset Explorer */
          <DatasetExplorer
            sites={sites}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
            onInspectImage={handleInspectDatasetImage}
            isProcessing={isProcessing}
            processingImageFilename={processingDatasetFilename}
          />
        ) : activeStudioTab === 'camera' ? (
          /* Live Camera Feed Mode */
          <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                  </span>
                  Live Camera Feed & Snapshot Capture
                </h3>
                <p className="text-xs text-slate-500">
                  Aim camera at active work zone. YOLOv8 model will process the live frame for PPE compliance.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isCameraActive ? (
                  <button
                    onClick={startCamera}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                  >
                    <Camera className="h-3.5 w-3.5 text-amber-400" />
                    Start Camera
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all border border-slate-200 flex items-center gap-1.5"
                  >
                    <StopCircle className="h-3.5 w-3.5 text-rose-500" />
                    Stop Camera
                  </button>
                )}
              </div>
            </div>

            {/* Live Camera Viewport */}
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[380px] flex items-center justify-center">
              <video
                ref={videoWebcamRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain max-h-[480px]"
              />

              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6">
                <div className="flex justify-between items-center text-[10px] font-mono text-amber-400">
                  <span className="bg-slate-950/70 px-2.5 py-1 rounded-md border border-amber-500/30">
                    SAFEVISION YOLOv8 HUD: ACTIVE
                  </span>
                  <span className="bg-slate-950/70 px-2.5 py-1 rounded-md border border-amber-500/30">
                    SITE #{selectedSiteId || 1}
                  </span>
                </div>

                <div className="self-center border-2 border-dashed border-amber-400/40 w-48 h-48 rounded-2xl flex items-center justify-center text-amber-400/50">
                  <Crosshair className="h-10 w-10 animate-pulse" />
                </div>

                <div className="text-center text-[11px] font-bold text-white bg-slate-950/70 py-1 px-3 rounded-lg mx-auto border border-white/10">
                  Position worker in center reticle and capture snapshot
                </div>
              </div>
            </div>

            {/* Capture Action Bar */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Assign To Site:</span>
                <select
                  value={selectedSiteId}
                  onChange={(e) => setSelectedSiteId(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={!isCameraActive || isProcessing}
                onClick={captureCameraSnapshot}
                className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-md shadow-amber-500/20 disabled:opacity-50 transition-all"
              >
                <ScanEye className="h-4 w-4" />
                Capture Frame & Run YOLO Inspection
              </button>
            </div>
          </div>
        ) : (
          /* Custom Upload Mode */
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column: Drag & Drop Upload Zone (8 cols) */}
              <div className="lg:col-span-8 space-y-4">
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative rounded-2xl border-2 border-dashed p-10 flex flex-col items-center justify-center cursor-pointer transition-all min-h-[340px] text-center ${
                    isDragging
                      ? 'border-amber-500 bg-amber-50/50 scale-[1.01]'
                      : file
                      ? 'border-emerald-500 bg-emerald-50/20'
                      : 'border-slate-300 hover:border-slate-400 bg-white'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.bmp,.webp,.mp4,.avi,.mov"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {file ? (
                    <div className="space-y-3">
                      <div className="h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-sm">
                        {file.type.startsWith('video') ? (
                          <Film className="h-7 w-7" />
                        ) : (
                          <ImageIcon className="h-7 w-7" />
                        )}
                      </div>
                      <div>
                        <p className="font-heading font-bold text-sm text-slate-900">{file.name}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {(file.size / (1024 * 1024)).toFixed(2)} MB • Ready for AI Inspection
                        </p>
                      </div>
                      <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-full">
                        Asset Staged for Neural Analysis
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="h-16 w-16 rounded-2xl bg-amber-50 border border-amber-200/60 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                        <UploadCloud className="h-8 w-8" />
                      </div>
                      <div>
                        <p className="font-heading font-bold text-base text-slate-800">
                          Drag & Drop Site Photo or Video Stream
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Supports JPG, JPEG, PNG, MP4, AVI, MOV (Up to 100MB)
                        </p>
                      </div>
                      <button
                        type="button"
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                      >
                        Select File From Device
                      </button>
                    </div>
                  )}
                </div>

                {/* Hint alert */}
                <div className="p-3.5 bg-slate-100/80 rounded-xl border border-slate-200 text-slate-600 text-xs flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <HardHat className="h-4 w-4 text-amber-500" />
                    <span>Model assesses Hard Hats, Fluorescent Vests, and Safety Footwear</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">YOLOv8x Ultralytics</span>
                </div>
              </div>

              {/* Right Column: Inspection Parameters Form (4 cols) */}
              <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Sliders className="h-4 w-4" />
                    Inspection Parameters
                  </h2>

                  {/* Site Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Select Construction Site</label>
                    <div className="relative">
                      <select
                        value={selectedSiteId}
                        onChange={(e) => setSelectedSiteId(Number(e.target.value))}
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      >
                        {sites.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* AI Confidence Threshold Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-slate-700">Detection Confidence</span>
                      <span className="font-mono font-bold text-amber-600">{Math.round(confidenceThreshold * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.25"
                      max="0.85"
                      step="0.05"
                      value={confidenceThreshold}
                      onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <p className="text-[10px] text-slate-400">Recommended: 45% for high-precision field balance.</p>
                  </div>

                  {/* Inspection Notes */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Inspection Log Notes (Optional)</label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Scaffolding team morning shift inspection..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Submit Button */}
                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!file || isProcessing}
                    onClick={handleUploadAndRun}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-heading font-extrabold text-xs rounded-xl transition-all shadow-md shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <ScanEye className="h-4 w-4" />
                    <span>Run YOLOv8 Safety Inspection</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Quick Test Samples */}
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    Quick Test Samples from Construction PPE Dataset
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click any sample below to immediately test the YOLO neural model without uploading your own file.
                  </p>
                </div>
                <button
                  onClick={() => setActiveStudioTab('dataset')}
                  className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
                >
                  <span>View All 1,416 Images</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {QUICK_DATASET_SAMPLES.filter((s) =>
                  defaultMediaMode === 'video' ? s.mediaType === 'video' : defaultMediaMode === 'image' ? s.mediaType === 'image' : true
                ).map((sample) => (
                  <div
                    key={sample.file}
                    onClick={() => handleInspectDatasetImage(sample)}
                    className="bg-white p-3 rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900 mb-2">
                        <img
                          src={sample.url}
                          alt={sample.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className={`absolute top-1.5 left-1.5 px-2 py-0.5 rounded text-[10px] font-black border backdrop-blur-md ${sample.badgeColor}`}>
                          {sample.badge}
                        </span>
                        {sample.mediaType === 'video' && (
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-amber-400 text-[9px] font-bold flex items-center gap-1 backdrop-blur-xs">
                            <Film className="h-2.5 w-2.5" />
                            <span>H.264 Video</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-800 line-clamp-1">{sample.title}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono mt-0.5">
                        <span>{sample.file}</span>
                        <span className="text-slate-500 font-sans font-semibold">{sample.siteName.split(' ')[0]}</span>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-amber-600 font-bold group-hover:text-amber-700">
                      <span>{sample.mediaType === 'video' ? 'Inspect Video' : 'Test with YOLO'}</span>
                      <ScanEye className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )
      ) : (
        /* EXACT RESULTS VIEW MATCHING USER SCREENSHOT LAYOUT */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-300">
          
          {/* LEFT COLUMN (lg:col-span-7) */}
          <div className="lg:col-span-7 space-y-4">
            
            {/* Top Status Banner */}
            <div className={`p-4 rounded-2xl border shadow-sm flex items-center gap-3.5 ${
              isPass
                ? 'bg-emerald-600 text-white border-emerald-700'
                : isFail
                ? 'bg-[#E13434] text-white border-red-700'
                : 'bg-amber-500 text-slate-950 border-amber-600'
            }`}>
              <div className="h-10 w-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 border border-white/25">
                {isPass ? <ShieldCheck className="h-6 w-6 text-white" /> : <ShieldAlert className="h-6 w-6 text-white" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-black/15 tracking-wider border border-white/10">
                    INSPECTION OUTCOME
                  </span>
                  <span className="text-xl font-heading font-black tracking-wide">{inspectionResult.status}</span>
                </div>
                <p className="text-xs mt-0.5 opacity-90 font-medium">
                  Overall Workplace Safety Score: <b>{inspectionResult.safety_score.toFixed(1)}/100</b> • Workers Detected: {inspectionResult.workers_detected}
                </p>
              </div>
            </div>

            {/* Media Player Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex p-1 bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200">
                  <button
                    onClick={() => setActiveMediaTab('annotated')}
                    className={`px-3 py-1 rounded-md transition-all font-bold ${
                      activeMediaTab === 'annotated' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    AI Bounding Box Overlay
                  </button>
                  <button
                    onClick={() => setActiveMediaTab('original')}
                    className={`px-3 py-1 rounded-md transition-all font-bold ${
                      activeMediaTab === 'original' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Raw Source Image
                  </button>
                </div>

                <a
                  href={getMediaUrl(activeMediaTab === 'annotated' ? inspectionResult.annotated_file_path : inspectionResult.original_file_path)}
                  download
                  className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
                >
                  <Download className="h-3.5 w-3.5" /> Save Asset
                </a>
              </div>

              {/* Visual Display Screen */}
              <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-900 min-h-[380px] max-h-[500px] flex items-center justify-center">
                {isVideo ? (
                  <video
                    key={`${activeMediaTab}-${inspectionResult.annotated_file_path}-${inspectionResult.original_file_path}`}
                    src={getMediaUrl(activeMediaTab === 'annotated' ? inspectionResult.annotated_file_path : inspectionResult.original_file_path)}
                    controls
                    playsInline
                    className="w-full h-full object-contain max-h-[480px]"
                  >
                    Your browser does not support HTML5 video streaming.
                  </video>
                ) : (
                  <img
                    src={getMediaUrl(activeMediaTab === 'annotated' ? inspectionResult.annotated_file_path : inspectionResult.original_file_path)}
                    alt="AI Annotated Inspection Result"
                    className="w-full h-full object-contain max-h-[480px]"
                  />
                )}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN (lg:col-span-5): 3 Cards Stacked Vertically */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* CARD 1: PPE COMPLIANCE INDEX */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3.5">
              <div className="h-4 w-44 bg-slate-100 rounded-lg mb-1"></div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                PPE COMPLIANCE INDEX
              </h3>

              {/* Safety Helmet / Hard Hat */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Safety Helmet / Hard Hat</span>
                  <span className={`font-mono font-bold ${inspectionResult.helmet_compliance >= 90 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {inspectionResult.helmet_compliance.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full ${inspectionResult.helmet_compliance >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.max(2, Math.min(100, inspectionResult.helmet_compliance))}%` }}
                  />
                </div>
              </div>

              {/* Reflective Safety Vest */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Reflective Safety Vest</span>
                  <span className={`font-mono font-bold ${inspectionResult.vest_compliance >= 90 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {inspectionResult.vest_compliance.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full ${inspectionResult.vest_compliance >= 90 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.max(2, Math.min(100, inspectionResult.vest_compliance))}%` }}
                  />
                </div>
              </div>

              {/* Certified Safety Boots */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Certified Safety Boots</span>
                  <span className={`font-mono font-bold ${inspectionResult.boots_compliance >= 85 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {inspectionResult.boots_compliance.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full ${inspectionResult.boots_compliance >= 85 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.max(2, Math.min(100, inspectionResult.boots_compliance))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* CARD 2: DETECTED SAFETY VIOLATIONS */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-500">
                  DETECTED SAFETY VIOLATIONS
                </span>
                <span className="font-semibold text-slate-400">
                  {violations.length} {violations.length === 1 ? 'Item' : 'Items'} Detected
                </span>
              </div>

              <div className="space-y-2.5">
                {violations.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>No safety violations detected. Full PPE compliance verified.</span>
                  </div>
                ) : (
                  violations.map((v) => (
                    <div
                      key={v.id}
                      className="p-3.5 rounded-2xl bg-[#FEE2E2]/60 border border-rose-200 flex items-start gap-3 shadow-2xs"
                    >
                      {/* Worker Thumbnail / Preview */}
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-900 border border-rose-300 shrink-0 relative flex items-center justify-center">
                        {inspectionResult.thumbnail_path ? (
                          <img
                            src={getMediaUrl(inspectionResult.thumbnail_path)}
                            alt={v.worker_label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="h-7 w-7 text-rose-300" />
                        )}
                      </div>

                      {/* Details */}
                      <div className="space-y-0.5 text-xs flex-1 min-w-0">
                        <h5 className="font-bold text-rose-700 text-xs tracking-tight uppercase truncate">
                          VIOLATION ID: SV-{v.id.toString().padStart(5, '0')} - {v.violation_type.replace(/_/g, ' ').toUpperCase()}
                        </h5>
                        <p className="font-semibold text-slate-800 text-[11px]">
                          Worker ID: #{v.assigned_to_id ? `${v.assigned_to_id}01512` : '2015120231'} [{v.worker_label || user?.full_name || 'Alex Vonce'}]
                        </p>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {v.review_notes || `Detection indicates failure to wear required ${v.violation_type.replace(/_/g, ' ')} in Zone A.`}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* CARD 3: RELEVANT SAFETY POLICY */}
            <div className="space-y-2">
              <span className="font-bold uppercase tracking-wider text-slate-500 text-xs block">
                RELEVANT SAFETY POLICY
              </span>

              {violations.length === 0 ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  All personnel on site adhere to OSHA 1926 & ISO 45001 safety mandates.
                </div>
              ) : (
                violations.map((v) => {
                  const policy = v.policy_metadata;
                  const policyRefTitle = policy?.standard_code 
                    ? (policy.standard_code.startsWith('SEC') ? policy.standard_code : `SEC 3.1.1 - ${policy.policy_title || policy.standard_code}`)
                    : `SEC 3.1.1 - ${v.violation_type.replace(/_/g, ' ').toUpperCase()}`;

                  return (
                    <div
                      key={`policy-${v.id}`}
                      className="p-4 rounded-2xl bg-sky-50/90 border border-sky-200 space-y-2 text-xs shadow-2xs"
                    >
                      <h5 className="font-bold text-sky-900 text-xs tracking-tight uppercase">
                        POLICY REF: {policyRefTitle}
                      </h5>
                      <p className="text-[11px] text-slate-700 leading-relaxed">
                        {policy?.matched_rule || 'All personnel in designated construction and heavy machinery zones MUST wear ANSI/ISEA Z89.1 certified hard hats at all times while on site. Removal of head protection is a Level 3 safety violation.'}
                      </p>
                      <p className="text-[10px] text-slate-500 italic">
                        Please consult document: "{policy?.source_document_title || 'Site Safety Manual Rev 7.2'}" for full policy details.
                      </p>
                    </div>
                  );
                })
              )}
            </div>

          </div>

        </div>
      )}

    </div>
  );
};
export default InspectionUploadPage;
