import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Camera,
  Film,
  FileText,
  BarChart3,
  History,
  AlertTriangle,
  Users,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  Bot,
  TrendingUp,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isMobileOpen,
  onCloseMobile,
  isCollapsed,
  onToggleCollapse
}) => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Core navigation items specified in Module 1
  const primaryNavItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Image Detection', path: '/image-detection', icon: Camera },
    { name: 'Video Detection', path: '/video-detection', icon: Film },
    { name: 'Documents', path: '/documents', icon: FileText },
    { name: 'Reports', path: '/reports', icon: BarChart3 },
  ];

  // Operational & Compliance workflows integrated cleanly
  const secondaryNavItems = [
    { name: 'Safety Violations', path: '/violations', icon: AlertTriangle },
    { name: 'AI Safety Assistant', path: '/knowledge-assistant', icon: Bot },
    { name: 'Vision Policy RAG', path: '/vision-policy-analysis', icon: ShieldAlert },
    { name: 'Inspection History', path: '/history', icon: History },
    { name: 'Compliance Analytics', path: '/analytics', icon: TrendingUp },
    ...(isAdmin ? [{ name: 'User Management', path: '/users', icon: Users }] : []),
  ];

  const renderNavLink = (item: { name: string; path: string; icon: React.ComponentType<{ className?: string }> }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.path === '/'}
        onClick={() => onCloseMobile()}
        title={isCollapsed ? item.name : undefined}
        className={({ isActive }) =>
          `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 group ${
            isActive
              ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-900/40'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <div className={`flex items-center gap-3 ${isCollapsed ? 'mx-auto' : ''}`}>
              <Icon className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-110 ${isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'}`} />
              {!isCollapsed && <span className="truncate">{item.name}</span>}
            </div>
            {!isCollapsed && isActive && <ChevronRight className="h-3.5 w-3.5 text-white shrink-0" />}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0B192C] text-slate-100 border-r border-slate-800/90 flex flex-col shrink-0 select-none transition-all duration-200 ${
          isCollapsed ? 'w-20' : 'w-64'
        } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className={`flex items-center gap-3 overflow-hidden ${isCollapsed ? 'mx-auto' : ''}`}>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/25 text-white shrink-0">
              <ShieldCheck className="h-6 w-6 stroke-[2.2]" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-heading font-extrabold text-base tracking-tight text-white truncate">VisionDesk</span>
                  <span className="bg-blue-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded tracking-wider">AI</span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium truncate">Safety Intelligence</p>
              </div>
            )}
          </div>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Desktop collapse button */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* User Profile Pill */}
        {!isCollapsed && (
          <div className="px-3.5 py-2.5 mx-3 my-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <div className="h-8 w-8 rounded-full bg-blue-600/30 border border-blue-400/40 flex items-center justify-center font-bold text-xs text-blue-200 shrink-0">
                {user?.full_name ? user.full_name[0].toUpperCase() : 'U'}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
                <p className="text-[10px] text-slate-400 capitalize">{user?.role} Portal</p>
              </div>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                isAdmin ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
              }`}
            >
              {user?.role}
            </span>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-2 space-y-5 overflow-y-auto">
          <div className="space-y-1">
            {!isCollapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Platform Modules
              </p>
            )}
            {primaryNavItems.map(renderNavLink)}
          </div>

          <div className="space-y-1 pt-2 border-t border-white/10">
            {!isCollapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Operations &amp; Governance
              </p>
            )}
            {secondaryNavItems.map(renderNavLink)}
          </div>
        </nav>

        {/* Logout */}
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed ? 'Sign Out' : undefined}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors ${
              isCollapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
