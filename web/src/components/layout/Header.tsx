import React, { useState, useEffect, useRef } from 'react';
import { fetchHealth, getApiBaseUrl, setApiBaseUrl, getApiKey, setApiKey } from '../../api';
import { CentAccessSharpIcon } from '../common/CentAccessSharpIcon';
import {
  ExternalLink,
  Server,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  ChevronDown,
  X,
  Video,
  Sun,
  Moon
} from 'lucide-react';

interface HeaderProps {
  onGoHub: () => void;
  onOpenDocs?: () => void;
  onOpenLive?: () => void;
  isLiveActive?: boolean;
  isDark?: boolean;
  onToggleDark?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onGoHub,
  onOpenDocs,
  onOpenLive,
  isLiveActive,
  isDark = false,
  onToggleDark,
}) => {
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [tempUrl, setTempUrl] = useState(getApiBaseUrl());
  const [tempKey, setTempKey] = useState(getApiKey());
  const [hasApiKey, setHasApiKey] = useState(Boolean(getApiKey()));
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [showHostPopover, setShowHostPopover] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const data = await fetchHealth();
        setIsOnline(data.pipelines?.face?.ready ?? true);
      } catch {
        setIsOnline(false);
      }
    };
    check();
    const interval = setInterval(check, 6000);
    return () => clearInterval(interval);
  }, []);

  // Close popover when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowHostPopover(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSaveHost = (e: React.FormEvent) => {
    e.preventDefault();
    setServerUrl(tempUrl);
    setApiBaseUrl(tempUrl);
    setApiKey(tempKey);
    setHasApiKey(Boolean(tempKey.trim()));
    setShowHostPopover(false);
  };

  return (
    <header className="sticky top-0 z-40 shrink-0 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800 shadow-[0_2px_12px_rgba(0,80,255,0.03)] transition-colors w-full">
      <div className="w-full px-4 sm:px-8 lg:px-10 h-16 flex items-center justify-between gap-4">

        {/* Brand Group */}
        <div
          onClick={onGoHub}
          className="flex items-center gap-3 cursor-pointer select-none group"
        >
          {/* Cent Access Sharp Logo */}
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-slate-700/60 group-hover:scale-105 group-hover:border-[#0050FF]/40 group-hover:shadow-md group-hover:shadow-sky-500/15 transition-all duration-300">
            <CentAccessSharpIcon size={34} />
          </div>

          {/* Brand Lockup */}
          <div className="flex flex-col leading-none">
            <div className="flex items-center gap-1.5">
              <span className="text-[16px] font-black tracking-tight text-slate-900 dark:text-white group-hover:text-[#0050FF] dark:group-hover:text-sky-400 transition-colors">
                CENT <span className="bg-gradient-to-r from-[#0284C7] to-[#2563EB] dark:from-sky-400 dark:to-blue-400 bg-clip-text text-transparent">ACCESS</span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                AI Studio
              </span>
              <span className="px-1.5 py-[1px] rounded-md text-[9px] font-extrabold bg-[#0050FF]/10 dark:bg-sky-400/15 text-[#0050FF] dark:text-sky-300 border border-[#0050FF]/15 dark:border-sky-400/20">
                v1.0
              </span>
            </div>
          </div>
        </div>

        {/* Right Action & Status Group */}
        <div className="flex items-center gap-2.5 sm:gap-3">

          {/* Host Endpoint Chip with Dropdown */}
          <div className="relative" ref={popoverRef}>
            <button
              onClick={() => setShowHostPopover(!showHostPopover)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-slate-700 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
              title="ตั้งค่า API Endpoint"
            >
              <Server className="w-3.5 h-3.5 text-[#0050FF]" />
              <span className="font-mono text-[11px] font-medium text-slate-600 max-w-[120px] sm:max-w-[180px] truncate">
                {serverUrl.replace(/^https?:\/\//, '')}
              </span>
              {hasApiKey && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold">
                  KEY
                </span>
              )}
              <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${showHostPopover ? 'rotate-180' : ''}`} />
            </button>

            {/* Popover */}
            {showHostPopover && (
              <div className="absolute right-0 mt-2 w-72 p-4 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 animate-fade-in space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#0050FF]" />
                    <span>API Server Endpoint</span>
                  </h4>
                  <button
                    onClick={() => setShowHostPopover(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form onSubmit={handleSaveHost} className="space-y-2.5">
                  <input
                    type="text"
                    value={tempUrl}
                    onChange={(e) => setTempUrl(e.target.value)}
                    placeholder="http://localhost:8000"
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-[#0050FF] focus:bg-white transition"
                  />
                  <input
                    type="password"
                    value={tempKey}
                    onChange={(e) => setTempKey(e.target.value)}
                    placeholder="API Key (ถ้ามีตั้งไว้ใน .env)"
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-[#0050FF] focus:bg-white transition"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHostPopover(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-bold text-white bg-[#0050FF] hover:bg-[#0043D6] rounded-lg shadow-sm transition cursor-pointer"
                    >
                      บันทึก
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Engine Status Badge */}
          <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border shadow-2xs transition-all ${isOnline === true
            ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80 shadow-emerald-500/5'
            : isOnline === false
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}>
            {isOnline === true && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="font-bold">Engine Ready</span>
              </>
            )}
            {isOnline === false && (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                <span className="font-bold">Offline</span>
              </>
            )}
            {isOnline === null && (
              <>
                <span className="w-2 h-2 rounded-full bg-slate-400 animate-pulse"></span>
                <span>Connecting...</span>
              </>
            )}
          </div>

          {/* Live Stream Monitor Button */}
          <button
            onClick={onOpenLive || (() => { window.location.hash = '#/stream/live'; })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all shadow-2xs cursor-pointer ${isLiveActive
              ? 'bg-[#0050FF] text-white border-[#0050FF] shadow-blue-500/20'
              : 'text-slate-700 hover:text-[#0050FF] bg-slate-50 hover:bg-blue-50/70 border-slate-200/90 hover:border-blue-200'
              }`}
            title="เปิดหน้า Live RTSP Stream"
          >
            <span className={`w-2 h-2 rounded-full ${isLiveActive ? 'bg-white animate-pulse' : 'bg-rose-500 animate-pulse'}`} />
            <Video className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Live</span>
          </button>

          {/* Modern Docs Button */}
          <button
            onClick={onOpenDocs || (() => { window.location.hash = '#/docs/face'; })}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-[#0050FF] bg-slate-50 hover:bg-blue-50/70 border border-slate-200/90 hover:border-blue-200 rounded-xl transition-all shadow-2xs group cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0050FF] transition-colors" />
            <span className="hidden sm:inline">Docs</span>
          </button>

          {/* Dark / Light Theme Toggle */}
          {onToggleDark && (
            <button
              onClick={onToggleDark}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#0050FF] dark:hover:text-sky-400 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50/70 dark:hover:bg-slate-700 border border-slate-200/90 dark:border-slate-700 transition-all cursor-pointer"
              title={isDark ? 'สลับเป็นโหมดสว่าง (Light Mode)' : 'สลับเป็นโหมดมืด (Dark Mode)'}
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          )}

        </div>

      </div>
    </header>
  );
};
