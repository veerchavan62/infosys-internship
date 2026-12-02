import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { InspectionUploadPage } from './pages/InspectionUploadPage';
import { VisionPolicyAnalysisPage } from './pages/VisionPolicyAnalysisPage';
import { InspectionHistoryPage } from './pages/InspectionHistoryPage';
import { ViolationsPage } from './pages/ViolationsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ReportsPage } from './pages/ReportsPage';
import { UserManagementPage } from './pages/UserManagementPage';
import { SafetyDocumentsPage } from './pages/SafetyDocumentsPage';
import { KnowledgeAssistantPage } from './pages/KnowledgeAssistantPage';

const ProtectedLayout: React.FC = () => {
  const { user, isLoading, isAdmin } = useAuth();
  const location = useLocation();
  const [selectedSiteId, setSelectedSiteId] = useState<number | undefined>(
    user?.assigned_site_id || undefined
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B192C] flex flex-col items-center justify-center text-white">
        <div className="h-10 w-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="font-heading font-extrabold text-sm tracking-wide">Initializing VisionDesk AI...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Get current page header title & subtitle
  const getHeaderMeta = () => {
    switch (location.pathname) {
      case '/':
        return { title: 'Dashboard', subtitle: 'Workplace safety intelligence, compliance metrics, and live insights' };
      case '/image-detection':
        return { title: 'Image Detection', subtitle: 'Upload site photos or live camera frames for instant YOLOv8 PPE detection' };
      case '/video-detection':
        return { title: 'Video Detection', subtitle: 'Analyze CCTV video streams frame-by-frame for workplace PPE compliance' };
      case '/inspect':
        return { title: 'AI Inspection Studio', subtitle: 'Upload photos or videos for instant YOLOv8 PPE detection' };
      case '/vision-policy-analysis':
        return { title: 'Vision Policy Analysis & RAG', subtitle: 'YOLOv8 vision detection + company safety policy retrieval + interactive AI assistant' };
      case '/history':
        return { title: 'Inspection Archive', subtitle: 'Filter and inspect past computer vision safety records' };
      case '/violations':
        return { title: 'Safety Violations Tracker', subtitle: 'Manage, review, and resolve detected worker safety infractions' };
      case '/analytics':
        return { title: 'Compliance Analytics', subtitle: 'Deep dive statistics, trend graphs, and OSHA benchmarks' };
      case '/reports':
        return { title: 'Compliance Reports', subtitle: 'Generate safety inspection, violation, and executive PDF compliance reports' };
      case '/knowledge-assistant':
        return { title: 'AI Safety Knowledge Assistant', subtitle: 'Interactive RAG policy search grounded in uploaded safety documentation' };
      case '/documents':
        return { title: 'Documents & AI Q&A', subtitle: 'Upload safety PDFs, inspect semantic chunks, and ask grounded compliance questions' };
      case '/users':
        return { title: 'User Management', subtitle: 'Administer safety supervisors, worker roles, and site boundaries' };
      default:
        return { title: 'VisionDesk AI', subtitle: 'Workplace Safety Monitoring & Compliance Platform' };
    }
  };

  const { title, subtitle } = getHeaderMeta();

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 font-sans transition-colors duration-200">
      <Sidebar
        isMobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <Navbar
          title={title}
          subtitle={subtitle}
          selectedSiteId={selectedSiteId}
          onSelectSite={setSelectedSiteId}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />
        <main className="flex-1 pb-12">
          <Routes>
            <Route path="/" element={<DashboardPage selectedSiteId={selectedSiteId} />} />
            <Route path="/image-detection" element={<InspectionUploadPage key="image" defaultMediaMode="image" />} />
            <Route path="/video-detection" element={<InspectionUploadPage key="video" defaultMediaMode="video" />} />
            <Route path="/inspect" element={<InspectionUploadPage key="all" />} />
            <Route path="/vision-policy-analysis" element={<VisionPolicyAnalysisPage />} />
            <Route path="/history" element={<InspectionHistoryPage />} />
            <Route path="/violations" element={<ViolationsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/knowledge-assistant" element={<KnowledgeAssistantPage />} />
            <Route path="/documents" element={<SafetyDocumentsPage />} />
            <Route path="/users" element={isAdmin ? <UserManagementPage /> : <Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<ProtectedLayout />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
