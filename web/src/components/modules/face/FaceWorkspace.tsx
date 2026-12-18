import React, { useState } from 'react';
import { FaceQualityTab } from './FaceQualityTab';
import { FaceCompareTab } from './FaceCompareTab';
import { Sidebar, SidebarNavGroup } from '../../layout/Sidebar';
import { ScanFace, Users } from 'lucide-react';

interface FaceWorkspaceProps {
  initialTab?: 'quality' | 'compare';
  onBackToHub: () => void;
}

const FACE_GROUPS: SidebarNavGroup[] = [
  {
    title: 'Face Operations',
    items: [
      {
        id: 'quality',
        label: 'ตรวจสอบ & ครอปใบหน้า',
        sublabel: 'Quality Gate & Cropping',
        icon: ScanFace,
      },
      {
        id: 'compare',
        label: 'เปรียบเทียบใบหน้า 1:1',
        sublabel: 'SFace 1:1 Verification',
        icon: Users,
      },
    ],
  },
];

export const FaceWorkspace: React.FC<FaceWorkspaceProps> = ({ 
  initialTab = 'quality', 
  onBackToHub 
}) => {
  const [activeTab, setActiveTab] = useState<'quality' | 'compare'>(initialTab);

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row w-full overflow-hidden animate-fade-in">
      
      {/* Reusable Collapsible Sidebar */}
      <Sidebar
        moduleTitle="Face AI Suite"
        moduleSubtitle="Commercial-Safe Engine"
        moduleIcon={ScanFace}
        groups={FACE_GROUPS}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as 'quality' | 'compare')}
        onBackToHub={onBackToHub}
        statusText="Models Ready (YuNet + SFace)"
        statusSubtext="ThreadPoolExecutor (Non-blocking)"
        isCollapsible={true}
      />

      {/* RIGHT MAIN WORKSPACE */}
      <main className="flex-1 min-w-0 w-full bg-slate-50/60 p-4 sm:p-6 lg:p-8 xl:p-10 overflow-y-auto">
        
        {/* Breadcrumb Bar */}
        <div className="flex items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <button onClick={onBackToHub} className="hover:text-[#0050FF] transition cursor-pointer">
              Modules
            </button>
            <span>/</span>
            <span className="text-slate-600 font-semibold">Face AI</span>
            <span>/</span>
            <span className="text-[#0050FF] font-bold">
              {activeTab === 'quality' ? 'ตรวจสอบและครอปใบหน้า' : 'เปรียบเทียบใบหน้า 1:1'}
            </span>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'quality' ? <FaceQualityTab /> : <FaceCompareTab />}

      </main>

    </div>
  );
};

