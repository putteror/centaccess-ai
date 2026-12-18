import React, { useState } from 'react';
import { 
  ArrowLeft, 
  ChevronLeft, 
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

export interface SidebarNavItem {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface SidebarNavGroup {
  id?: string;
  title?: string;
  items: SidebarNavItem[];
}

export interface SidebarProps {
  moduleTitle: string;
  moduleSubtitle?: string;
  moduleIcon: React.ComponentType<{ className?: string }>;
  groups: SidebarNavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  onBackToHub: () => void;
  statusText?: string;
  statusSubtext?: string;
  isCollapsible?: boolean;
  defaultCollapsed?: boolean;
  className?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  moduleTitle,
  moduleSubtitle,
  moduleIcon: ModuleIcon,
  groups,
  activeId,
  onSelect,
  onBackToHub,
  statusText = 'Models Ready',
  statusSubtext,
  isCollapsible = true,
  defaultCollapsed = false,
  className = '',
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);

  return (
    <aside
      className={`bg-white border-r border-slate-200/80 flex flex-col shrink-0 h-full shadow-2xs transition-all duration-300 ease-in-out z-20 ${
        collapsed ? 'w-full md:w-20' : 'w-full md:w-64 lg:w-72'
      } ${className}`}
    >
      {/* Top Header: Back to Hub + Collapse Toggle */}
      <div className={`border-b border-slate-100 transition-all ${collapsed ? 'p-3' : 'p-4'} space-y-3`}>
        <div className={`flex items-center ${collapsed ? 'justify-center flex-col gap-2' : 'justify-between'}`}>
          <button
            onClick={onBackToHub}
            title="กลับหน้าเลือกโมดูล"
            className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-[#0050FF] transition-colors py-1 cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0050FF] transition-transform group-hover:-translate-x-0.5" />
            {!collapsed && <span className="truncate">กลับหน้าเลือกโมดูล</span>}
          </button>

          {isCollapsible && (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'ขยายเมนู (Expand)' : 'ย่อเมนู (Collapse)'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0050FF] hover:bg-blue-50/60 transition-colors cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Module Identity Card */}
        <div
          className={`flex items-center rounded-2xl bg-blue-50/50 border border-blue-100/80 transition-all ${
            collapsed ? 'p-2 justify-center' : 'p-2.5 gap-3'
          }`}
          title={`${moduleTitle} ${moduleSubtitle ? `(${moduleSubtitle})` : ''}`}
        >
          <div className="w-8 h-8 rounded-xl bg-[#0050FF] text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/25">
            <ModuleIcon className="w-4 h-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <h2 className="text-xs font-extrabold text-slate-900 truncate">{moduleTitle}</h2>
              {moduleSubtitle && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-[10px] text-slate-500 font-medium truncate">{moduleSubtitle}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Navigation Groups & Items */}
      <nav className={`flex-1 overflow-y-auto space-y-4 ${collapsed ? 'p-2' : 'p-3'}`}>
        {groups.map((group, gIdx) => (
          <div key={group.id || gIdx} className="space-y-1">
            {group.title && !collapsed && (
              <div className="px-2 pt-1 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                {group.title}
              </div>
            )}

            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeId === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => onSelect(item.id)}
                    title={collapsed ? `${item.label} ${item.sublabel ? `(${item.sublabel})` : ''}` : undefined}
                    className={`w-full flex items-center rounded-xl text-xs font-semibold transition-all text-left cursor-pointer group relative ${
                      collapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-3'
                    } ${
                      isActive
                        ? 'bg-[#0050FF]/10 text-[#0050FF] font-bold shadow-2xs' + (!collapsed ? ' border-l-4 border-[#0050FF]' : '')
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`}
                  >
                    {collapsed && isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 bg-[#0050FF] rounded-r-full" />
                    )}

                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isActive
                          ? 'text-[#0050FF]'
                          : 'text-slate-400 group-hover:text-slate-700 group-hover:scale-105'
                      }`}
                    />

                    {!collapsed && (
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-bold">{item.label}</span>
                          {item.badge && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded font-mono font-medium bg-slate-100 text-slate-500">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {item.sublabel && (
                          <span className="block text-[10px] text-slate-400 font-normal truncate mt-0.5">
                            {item.sublabel}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer Status */}
      <div className={`border-t border-slate-100 bg-slate-50/70 transition-all ${collapsed ? 'p-2 text-center' : 'p-3.5 space-y-1.5'}`}>
        <div className={`flex items-center text-xs font-medium text-emerald-700 ${collapsed ? 'justify-center' : 'gap-2 text-[11px]'}`}>
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title={statusText}></span>
          {!collapsed && <span className="truncate">{statusText}</span>}
        </div>
        {!collapsed && statusSubtext && (
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono truncate">
            <span>{statusSubtext}</span>
          </div>
        )}
      </div>
    </aside>
  );
};

