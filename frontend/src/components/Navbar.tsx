import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  ScanEye,
  Bell,
  Download,
  CheckCircle2,
  AlertTriangle,
  Menu,
  ShieldCheck,
  LogOut,
  ChevronDown
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Site, Violation } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface NavbarProps {
  title: string;
  subtitle?: string;
  selectedSiteId?: number;
  onSelectSite?: (siteId: number | undefined) => void;
  onOpenMobileSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  title,
  subtitle,
  selectedSiteId,
  onSelectSite,
  onOpenMobileSidebar
}) => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [openViolationsCount, setOpenViolationsCount] = useState<number>(0);
  const [recentAlerts, setRecentAlerts] = useState<Violation[]>([]);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.listSites().then(setSites).catch(() => {});
    api.getDashboardSummary(selectedSiteId).then((res) => {
      setOpenViolationsCount(res.open_violations_count);
    }).catch(() => {});
    api.listViolations({ site_id: selectedSiteId, status_filter: 'Open', limit: 5 })
      .then(setRecentAlerts)
      .catch(() => {});
  }, [selectedSiteId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200/90 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs text-slate-900 dark:text-white transition-colors duration-200">
      {/* Left: Mobile Toggle + Brand Badge + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B192C] text-white text-xs font-extrabold tracking-tight shrink-0">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
          <span>VisionDesk AI</span>
        </div>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-heading font-bold text-slate-900 dark:text-white leading-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate hidden sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right: Navigation Controls, Notifications & User Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <ThemeToggle />

        {/* Site Filter Dropdown */}
        <div className="hidden md:flex items-center gap-2 bg-slate-100/80 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 transition-colors px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
          <Building2 className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <select
            value={selectedSiteId || ''}
            onChange={(e) => onSelectSite && onSelectSite(e.target.value ? Number(e.target.value) : undefined)}
            className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            disabled={!isAdmin && !!user?.assigned_site_id}
          >
            {isAdmin && <option value="" className="dark:bg-slate-800 dark:text-white">All Sites</option>}
            {sites.map((s) => (
              <option key={s.id} value={s.id} className="dark:bg-slate-800 dark:text-white">
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Notification Bell Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen(prev => !prev)}
            className="relative p-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            aria-label="Safety notifications"
            title={`${openViolationsCount} open safety notifications`}
          >
            <Bell className="h-4 w-4" />
            {openViolationsCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {openViolationsCount > 99 ? '99+' : openViolationsCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Safety Notifications</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                  {openViolationsCount} Open
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {recentAlerts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <span>No open safety incidents!</span>
                  </div>
                ) : (
                  recentAlerts.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/violations');
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-start gap-2.5"
                    >
                      <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {v.worker_label}: {v.violation_type.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {v.site_name || `Site #${v.site_id}`} • {v.severity.toUpperCase()} Risk
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  navigate('/violations');
                }}
                className="w-full py-2.5 text-center text-xs font-bold text-blue-600 dark:text-blue-400 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border-t border-slate-100 dark:border-slate-800"
              >
                View All Violations
              </button>
            </div>
          )}
        </div>

        {/* Quick CSV Export */}
        <a
          href={api.getInspectionsCsvUrl(selectedSiteId)}
          target="_blank"
          rel="noreferrer"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Export CSV</span>
        </a>

        {/* Quick Image Detection CTA */}
        <button
          type="button"
          onClick={() => navigate('/image-detection')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0B192C] hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-heading font-bold rounded-xl text-xs transition-all shadow-xs cursor-pointer"
        >
          <ScanEye className="h-4 w-4" />
          <span className="hidden md:inline">New Detection</span>
        </button>

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen(prev => !prev)}
            className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
          >
            <div className="h-7 w-7 rounded-full bg-[#0B192C] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
              {user?.full_name ? user.full_name[0].toUpperCase() : 'U'}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-bold text-slate-800 dark:text-white max-w-[110px] truncate">
                {user?.full_name || 'User'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">{user?.role}</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.full_name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                  navigate('/login');
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
