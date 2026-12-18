import React, { useState, useEffect, useRef } from 'react';
import { marked } from 'marked';
import { 
  ScanFace, 
  FileText, 
  Crosshair,
  Layers, 
  Search, 
  ChevronRight, 
  Copy, 
  Check, 
  ArrowLeft, 
  ExternalLink,
  BookOpen,
  Sparkles,
  RefreshCw,
  Code2,
  PanelLeftClose,
  PanelLeftOpen,
  ParkingSquare,
  Video,
  Mic,
  MessageSquare,
  Volume2
} from 'lucide-react';
import { getApiBaseUrl } from '../../../api';

interface DocsViewProps {
  initialDoc?: string;
  initialAnchor?: string;
  onBackToHub: () => void;
}

interface DocNavItem {
  id: string;
  title: string;
  badge?: string;
  anchor?: string;
}

interface DocNavGroup {
  docId: string;
  title: string;
  icon: any;
  items: DocNavItem[];
}

const DOC_GROUPS: DocNavGroup[] = [
  {
    docId: 'face',
    title: 'Face AI Suite',
    icon: ScanFace,
    items: [
      { id: 'face-overview', title: 'ภาพรวมโมดูล Face AI', anchor: 'face-overview' },
      { id: 'face-verification', title: 'ตรวจสอบคุณภาพ & ครอปใบหน้า', anchor: 'face-verification' },
      { id: 'face-compare', title: 'เปรียบเทียบใบหน้า 1:1', anchor: 'face-compare' },
    ],
  },
  {
    docId: 'ocr',
    title: 'OCR & Document AI',
    icon: FileText,
    items: [
      { id: 'ocr-overview', title: 'ภาพรวมโมดูล OCR', anchor: 'ocr-overview' },
      { id: 'ocr-extract', title: 'สกัดข้อความจากภาพ (Text Extract)', anchor: 'ocr-extract' },
    ],
  },
  {
    docId: 'spatial',
    title: 'Spatial AI Suite',
    icon: Crosshair,
    items: [
      { id: 'spatial-overview', title: 'ภาพรวมโมดูล Spatial AI', anchor: 'spatial-overview' },
      { id: 'spatial-count', title: 'การตรวจนับคน (People Count & ROI)', anchor: 'spatial-count' },
      { id: 'spatial-response', title: 'สัญญาผลลัพธ์ (Response Schema)', anchor: 'spatial-response' },
    ],
  },
  {
    docId: 'parking',
    title: 'Parking Occupancy AI',
    icon: ParkingSquare,
    items: [
      { id: 'parking-overview', title: 'ภาพรวมโมดูล Parking', anchor: 'parking-overview' },
      { id: 'parking-occupancy', title: 'ตรวจสอบช่องจอดว่าง', anchor: 'parking-occupancy' },
      { id: 'parking-response', title: 'ผลลัพธ์ & ตัวอย่างโค้ด', anchor: 'parking-response' },
    ],
  },
  {
    docId: 'streams',
    title: 'Real-time RTSP & WebRTC',
    icon: Video,
    items: [
      { id: 'streams-overview', title: 'ภาพรวม Stream Manager', anchor: 'streams-overview' },
      { id: 'streams-endpoints', title: 'API Endpoints & WebSocket', anchor: 'streams-endpoints' },
      { id: 'streams-mqtt', title: 'MQTT & ทดสอบ MediaMTX', anchor: 'streams-mqtt' },
    ],
  },
  {
    docId: 'stt',
    title: 'Speech-to-Text AI',
    icon: Mic,
    items: [
      { id: 'stt-overview', title: 'ภาพรวมโมดูล STT', anchor: 'stt-overview' },
      { id: 'stt-transcribe', title: 'ถอดความเสียง (Transcribe)', anchor: 'stt-transcribe' },
      { id: 'stt-response', title: 'ผลลัพธ์ & ตัวอย่างโค้ด', anchor: 'stt-response' },
    ],
  },
  {
    docId: 'llm',
    title: 'LLM Chat Gateway',
    icon: MessageSquare,
    items: [
      { id: 'llm-overview', title: 'ภาพรวมโมดูล LLM', anchor: 'llm-overview' },
      { id: 'llm-chat', title: 'ส่งคำถามสนทนา (Chat)', anchor: 'llm-chat' },
      { id: 'llm-response', title: 'ผลลัพธ์ & ตัวอย่างโค้ด', anchor: 'llm-response' },
    ],
  },
  {
    docId: 'tts',
    title: 'Text-to-Speech AI',
    icon: Volume2,
    items: [
      { id: 'tts-overview', title: 'ภาพรวมโมดูล TTS', anchor: 'tts-overview' },
      { id: 'tts-speak', title: 'สังเคราะห์เสียงพูด', anchor: 'tts-speak' },
    ],
  },
  {
    docId: 'overview',
    title: 'สถาปัตยกรรม & ระบบทั่วไป',
    icon: Layers,
    items: [
      { id: 'architecture', title: 'สถาปัตยกรรม & ภาพรวมระบบ', anchor: 'architecture' },
      { id: 'schema', title: 'สัญญาข้อมูล (AIRequest / AIResponse)', anchor: 'schema' },
      { id: 'env', title: 'ตัวแปรสภาพแวดล้อม (.env)', anchor: 'env' },
    ],
  },
];

declare global {
  interface Window {
    marked?: {
      parse: (markdown: string) => string;
    };
  }
}

export const DocsView: React.FC<DocsViewProps> = ({ 
  initialDoc = 'face', 
  initialAnchor = '',
  onBackToHub 
}) => {
  const [activeDoc, setActiveDoc] = useState<string>(initialDoc);
  const [activeItem, setActiveItem] = useState<string>(initialAnchor || '');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [docContent, setDocContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const contentRef = useRef<HTMLDivElement>(null);

  // Cache to avoid refetching
  const docCache = useRef<Record<string, string>>({});

  const fetchDoc = async (docId: string, targetAnchor?: string) => {
    setActiveDoc(docId);
    if (targetAnchor) {
      setActiveItem(targetAnchor);
    } else {
      const grp = DOC_GROUPS.find(g => g.docId === docId);
      if (grp && grp.items.length > 0) {
        setActiveItem(grp.items[0].id);
      }
    }

    if (docCache.current[docId]) {
      setDocContent(docCache.current[docId]);
      setLoading(false);
      if (targetAnchor) scrollToTarget(targetAnchor);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/docs/${docId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      docCache.current[docId] = text;
      setDocContent(text);
    } catch (err: any) {
      setDocContent(`# ไม่สามารถโหลดเอกสารได้\n\nเกิดข้อผิดพลาด: ${err.message}`);
    } finally {
      setLoading(false);
      if (targetAnchor) {
        setTimeout(() => scrollToTarget(targetAnchor), 100);
      }
    }
  };

  useEffect(() => {
    fetchDoc(initialDoc, initialAnchor);
  }, [initialDoc, initialAnchor]);

  const scrollToTarget = (targetId: string) => {
    if (!targetId || !contentRef.current) return;
    const el = document.getElementById(targetId) || contentRef.current.querySelector(`[id="${targetId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectMenu = (docId: string, item: DocNavItem) => {
    setActiveItem(item.id);
    window.location.hash = `#/docs/${docId}/${item.anchor || ''}`;
    if (docId !== activeDoc) {
      fetchDoc(docId, item.anchor);
    } else if (item.anchor) {
      scrollToTarget(item.anchor);
    }
  };

  const handleCopyMarkdown = () => {
    if (!docContent) return;
    navigator.clipboard.writeText(docContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderHtml = () => {
    try {
      return marked.parse(docContent, { gfm: true, breaks: true, async: false }) as string;
    } catch {
      return docContent;
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col md:flex-row bg-[#F8FAFD] overflow-hidden">
      
      {/* ================= LEFT SIDEBAR ================= */}
      <aside className={`shrink-0 bg-white border-r border-slate-200/80 flex flex-col h-full z-20 transition-all duration-300 ease-in-out ${
        sidebarCollapsed ? 'w-full md:w-20' : 'w-full md:w-80'
      }`}>
        
        {/* Top actions & Search */}
        <div className={`border-b border-slate-100 transition-all ${sidebarCollapsed ? 'p-3' : 'p-4'} space-y-3`}>
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center flex-col gap-2' : 'justify-between'}`}>
            <button
              onClick={onBackToHub}
              title="กลับหน้าเลือกโมดูล"
              className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-[#0050FF] transition-colors py-1 cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0050FF] transition-transform group-hover:-translate-x-0.5" />
              {!sidebarCollapsed && <span>กลับหน้าเลือกโมดูล</span>}
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              title={sidebarCollapsed ? 'ขยายเมนู (Expand)' : 'ย่อเมนู (Collapse)'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0050FF] hover:bg-blue-50/60 transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {!sidebarCollapsed && (
            <div className="relative animate-fade-in">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="ค้นหาหัวข้อ / เอกสาร..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200/90 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#0050FF] focus:bg-white transition"
              />
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <div className={`flex-1 overflow-y-auto space-y-4 ${sidebarCollapsed ? 'p-2' : 'p-3'}`}>
          {DOC_GROUPS.map((group) => {
            const Icon = group.icon;
            const isGroupActive = activeDoc === group.docId;
            const filteredItems = group.items.filter(item => 
              item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
              group.title.toLowerCase().includes(searchQuery.toLowerCase())
            );

            if (searchQuery && filteredItems.length === 0) return null;

            return (
              <div key={group.docId} className="space-y-1">
                {/* Group Header */}
                <button
                  onClick={() => fetchDoc(group.docId)}
                  title={sidebarCollapsed ? `${group.title} (${group.docId}.md)` : undefined}
                  className={`w-full flex items-center rounded-xl text-left transition cursor-pointer ${
                    sidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
                  } ${
                    isGroupActive && !searchQuery
                      ? 'bg-blue-50/70 text-[#0050FF] font-extrabold'
                      : 'text-slate-700 hover:bg-slate-50 font-bold'
                  }`}
                >
                  <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'} min-w-0`}>
                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                      isGroupActive ? 'bg-[#0050FF] text-white shadow-2xs' : 'bg-slate-100 text-slate-500'
                    }`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    {!sidebarCollapsed && <span className="text-xs truncate">{group.title}</span>}
                  </div>
                  {!sidebarCollapsed && (
                    <span className="text-[10px] font-mono font-medium text-slate-400 uppercase">
                      {group.docId}.md
                    </span>
                  )}
                </button>

                {/* Sub-items */}
                {!sidebarCollapsed && (
                  <div className="pl-3 pr-1 space-y-0.5 border-l-2 border-slate-100 ml-4.5 animate-fade-in">
                    {filteredItems.map((item) => {
                      const isItemActive = isGroupActive && activeItem === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleSelectMenu(group.docId, item)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition cursor-pointer ${
                            isItemActive
                              ? 'bg-[#0050FF]/10 text-[#0050FF] font-bold'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                          }`}
                        >
                          <span className="truncate">{item.title}</span>
                          {item.badge && (
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0 ml-1.5 ${
                              isItemActive 
                                ? 'bg-[#0050FF] text-white' 
                                : 'bg-slate-100 text-slate-500'
                            }`}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sidebar Footer info */}
        <div className={`border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 transition-all ${
          sidebarCollapsed ? 'p-2 text-center' : 'p-3.5 flex items-center justify-between'
        }`}>
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-1.5'}`}>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title="REST & MQTT v5 Ready"></span>
            {!sidebarCollapsed && <span>REST & MQTT v5 Ready</span>}
          </div>
          {!sidebarCollapsed && <span className="font-mono text-[10px] text-slate-400">Cent Access AI Studio</span>}
        </div>

      </aside>

      {/* ================= RIGHT MAIN CONTENT ================= */}
      <main className="flex-1 min-w-0 p-4 sm:p-8 lg:p-10 overflow-y-auto">
        
        {/* Content Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-200/80">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <button onClick={onBackToHub} className="hover:text-[#0050FF] transition">Modules</button>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-600 font-semibold">Docs</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#0050FF] font-bold uppercase tracking-wider">{activeDoc}.md</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyMarkdown}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>คัดลอก Markdown</span>
                </>
              )}
            </button>

            <a
              href={`${getApiBaseUrl()}/api/v1/docs/${activeDoc}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              <span>Raw</span>
            </a>
          </div>
        </div>

        {/* Markdown Document Content */}
        {loading ? (
          <div className="flex flex-col items-center justify-center p-20 text-slate-400 gap-3">
            <RefreshCw className="w-6 h-6 text-[#0050FF] animate-spin" />
            <span className="text-xs font-medium">กำลังโหลดเอกสาร {activeDoc}.md...</span>
          </div>
        ) : (
          <div 
            ref={contentRef}
            className="cent-card rounded-3xl p-6 sm:p-10 shadow-sm border border-slate-200/80 bg-white text-slate-800"
          >
            <div 
              className="markdown-body"
              dangerouslySetInnerHTML={{ __html: renderHtml() }}
            />
          </div>
        )}

      </main>

    </div>
  );
};

