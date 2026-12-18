import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header';
import { HubView } from './components/modules/hub/HubView';
import { FaceWorkspace } from './components/modules/face/FaceWorkspace';
import { SpatialWorkspace } from './components/modules/spatial/SpatialWorkspace';
import { ParkingWorkspace } from './components/modules/parking/ParkingWorkspace';
import { StreamWorkspace } from './components/modules/stream/StreamWorkspace';
import { SttWorkspace } from './components/modules/stt/SttWorkspace';
import { LlmWorkspace } from './components/modules/llm/LlmWorkspace';
import { DocsView } from './components/modules/docs/DocsView';

export const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<'hub' | 'face' | 'spatial' | 'parking' | 'stream' | 'stt' | 'llm' | 'docs'>('hub');
  const [faceSubtab, setFaceSubtab] = useState<'quality' | 'compare'>('quality');
  const [docModule, setDocModule] = useState<string>('face');
  const [docAnchor, setDocAnchor] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('centaccess-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('centaccess-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Handle URL hash changes
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace(/^#\/?/, '');
      const parts = hash.split('/').filter(Boolean);

      if (parts.length === 0 || parts[0] === 'hub') {
        setCurrentView('hub');
      } else if (parts[0] === 'face') {
        setCurrentView('face');
        if (parts[1] === 'compare') {
          setFaceSubtab('compare');
        } else {
          setFaceSubtab('quality');
        }
      } else if (parts[0] === 'spatial') {
        setCurrentView('spatial');
      } else if (parts[0] === 'parking') {
        setCurrentView('parking');
      } else if (parts[0] === 'stream') {
        setCurrentView('stream');
      } else if (parts[0] === 'stt') {
        setCurrentView('stt');
      } else if (parts[0] === 'llm') {
        setCurrentView('llm');
      } else if (parts[0] === 'docs') {
        setCurrentView('docs');
        setDocModule(parts[1] || 'face');
        setDocAnchor(parts[2] || '');
      } else {
        setCurrentView('hub');
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const handleSelectModule = (moduleId: string, subtab: string = 'quality') => {
    window.location.hash = `#/${moduleId}/${subtab}`;
  };

  const handleGoHub = () => {
    window.location.hash = '#/';
  };

  const handleOpenDocs = (docId: string = 'face', anchor: string = '') => {
    window.location.hash = `#/docs/${docId}/${anchor}`;
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[#F8FAFD] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 selection:bg-[#0050FF]/15 selection:text-[#0050FF] overflow-hidden transition-colors">
      <Header
        onGoHub={handleGoHub}
        onOpenDocs={() => handleOpenDocs('face')}
        onOpenLive={() => handleSelectModule('stream', 'live')}
        isLiveActive={currentView === 'stream'}
        isDark={isDark}
        onToggleDark={() => setIsDark((d) => !d)}
      />
      
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {currentView === 'hub' ? (
          <div className="flex-1 overflow-y-auto">
            <HubView onSelectModule={handleSelectModule} />
          </div>
        ) : currentView === 'face' ? (
          <FaceWorkspace 
            initialTab={faceSubtab} 
            onBackToHub={handleGoHub} 
          />
        ) : currentView === 'spatial' ? (
          <SpatialWorkspace onBackToHub={handleGoHub} />
        ) : currentView === 'parking' ? (
          <ParkingWorkspace onBackToHub={handleGoHub} />
        ) : currentView === 'stream' ? (
          <StreamWorkspace onBackToHub={handleGoHub} />
        ) : currentView === 'stt' ? (
          <SttWorkspace onBackToHub={handleGoHub} />
        ) : currentView === 'llm' ? (
          <LlmWorkspace onBackToHub={handleGoHub} />
        ) : (
          <DocsView            initialDoc={docModule}
            initialAnchor={docAnchor}
            onBackToHub={handleGoHub}
          />
        )}
      </div>
    </div>
  );
};
export default App;

