import React, { useState, useRef, useEffect } from 'react';
import { 
  Users, 
  Car, 
  MapPin, 
  Upload, 
  Camera, 
  RotateCcw, 
  Sparkles, 
  Download, 
  Layers, 
  Crosshair, 
  Info,
  CheckCircle2,
  Sliders,
  ChevronRight,
  Eye,
  Maximize2
} from 'lucide-react';
import { Sidebar, SidebarNavGroup } from '../../layout/Sidebar';
import { WebcamModal } from '../../common/WebcamModal';
import { countPeople, countVehicles, countObjects } from '../../../services';
import { SpatialCountData } from '../../../types';

interface SpatialWorkspaceProps {
  onBackToHub: () => void;
}

type SpatialTabType = 'people-count' | 'vehicle-count' | 'object-count';

const CLASS_COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  person: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  car: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  motorcycle: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  bus: { bg: 'bg-yellow-50', text: 'text-yellow-800', border: 'border-yellow-200' },
  truck: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  bicycle: { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
};

const CLASS_THAI_MAP: Record<string, string> = {
  person: 'บุคคล (Person)',
  car: 'รถยนต์ (Car)',
  motorcycle: 'มอเตอร์ไซค์ (Motorcycle)',
  bus: 'รถบัส (Bus)',
  truck: 'รถบรรทุก (Truck)',
  bicycle: 'จักรยาน (Bicycle)',
};

export const SpatialWorkspace: React.FC<SpatialWorkspaceProps> = ({ onBackToHub }) => {
  const [activeTab, setActiveTab] = useState<SpatialTabType>('people-count');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  
  // Options
  const [targetClass, setTargetClass] = useState<string>('person');
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.40);
  const [roiMode, setRoiMode] = useState<'feet' | 'center'>('feet');
  const [roiPolygon, setRoiPolygon] = useState<[number, number][]>([]);
  const [isDrawingRoi, setIsDrawingRoi] = useState(false);

  // Results & Execution state
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpatialCountData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inferenceTime, setInferenceTime] = useState<number | null>(null);

  // Canvas & Image Refs for ROI drawing
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Sync targetClass when tab changes
  useEffect(() => {
    if (activeTab === 'people-count') {
      setTargetClass('person');
      setRoiMode('feet');
    } else if (activeTab === 'vehicle-count') {
      setTargetClass('vehicle');
      setRoiMode('center');
    } else {
      setTargetClass('all');
      setRoiMode('center');
    }
    setResult(null);
  }, [activeTab]);

  const sidebarGroups: SidebarNavGroup[] = [
    {
      id: 'spatial-ops',
      title: 'Spatial Operations',
      items: [
        {
          id: 'people-count',
          label: 'People Counting',
          sublabel: 'Snapshot Occupancy',
          badge: 'YOLOv10n',
          icon: Users,
        },
        {
          id: 'vehicle-count',
          label: 'Vehicle Counting',
          sublabel: 'Parking & Traffic',
          badge: 'YOLOv10n',
          icon: Car,
        },
        {
          id: 'object-count',
          label: 'Multi-Class Counting',
          sublabel: 'Universal Spatial',
          badge: 'YOLOv10n',
          icon: Layers,
        },
      ],
    },
  ];

  // Draw ROI polygon on canvas overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (roiPolygon.length === 0) return;

    const rect = img.getBoundingClientRect();
    const scaleX = rect.width / (img.naturalWidth || 1);
    const scaleY = rect.height / (img.naturalHeight || 1);

    ctx.beginPath();
    const [startX, startY] = roiPolygon[0];
    ctx.moveTo(startX * scaleX, startY * scaleY);

    for (let i = 1; i < roiPolygon.length; i++) {
      const [px, py] = roiPolygon[i];
      ctx.lineTo(px * scaleX, py * scaleY);
    }

    if (roiPolygon.length >= 3 && !isDrawingRoi) {
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 80, 255, 0.20)';
      ctx.fill();
    }

    ctx.strokeStyle = '#0050FF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Draw vertex handles
    roiPolygon.forEach(([px, py], idx) => {
      ctx.beginPath();
      ctx.arc(px * scaleX, py * scaleY, 5, 0, 2 * Math.PI);
      ctx.fillStyle = idx === 0 ? '#10B981' : '#0050FF';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, [roiPolygon, isDrawingRoi, imageUrl]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setImageUrl(reader.result as string);
      setResult(null);
      setError(null);
      setRoiPolygon([]);
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRoi) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const scaleX = (img.naturalWidth || 1) / rect.width;
    const scaleY = (img.naturalHeight || 1) / rect.height;

    const realX = Math.round(clickX * scaleX);
    const realY = Math.round(clickY * scaleY);

    setRoiPolygon((prev) => [...prev, [realX, realY]]);
  };

  const handleRunCount = async () => {
    if (!imageUrl) {
      setError('กรุณาอัปโหลดรูปภาพก่อนทำการวิเคราะห์');
      return;
    }

    setLoading(true);
    setError(null);
    const start = performance.now();

    try {
      const opts = {
        confidenceThreshold,
        targetClass,
        roiPolygon: roiPolygon.length >= 3 ? roiPolygon : undefined,
        roiMode,
        drawVisual: true,
      };

      let res;
      if (activeTab === 'people-count') {
        res = await countPeople(imageUrl, opts);
      } else if (activeTab === 'vehicle-count') {
        res = await countVehicles(imageUrl, opts);
      } else {
        res = await countObjects(imageUrl, opts);
      }

      if (res.success && res.data) {
        setResult(res.data);
      } else {
        throw new Error(res.error || 'การประมวลผลล้มเหลว');
      }
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setLoading(false);
      setInferenceTime(Math.round(performance.now() - start));
    }
  };

  const getTargetTitle = () => {
    if (activeTab === 'people-count') return 'People Counting & Occupancy';
    if (activeTab === 'vehicle-count') return 'Vehicle & Parking Analytics';
    return 'Multi-Class Spatial Detection';
  };

  const classCounts = result?.classCounts || result?.class_counts;

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row w-full overflow-hidden">
      {/* Reusable Sidebar */}
      <Sidebar
        groups={sidebarGroups}
        activeId={activeTab}
        onSelect={(id: string) => setActiveTab(id as any)}
        onBackToHub={onBackToHub}
        moduleTitle="Spatial AI"
        moduleSubtitle="People & Space Analytics"
        moduleIcon={Crosshair}
        statusText="YOLOv10n Ready"
        statusSubtext="Apache 2.0 (Non-blocking)"
      />

      {/* Main Workspace Area */}
      <main className="flex-1 min-w-0 bg-slate-50/70 p-4 sm:p-6 lg:p-8 xl:p-10 overflow-y-auto">
        
        {/* Breadcrumb Header */}
        <div className="flex items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <button onClick={onBackToHub} className="hover:text-[#0050FF] transition">Modules</button>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-600 font-semibold">Spatial AI</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#0050FF] font-bold">{getTargetTitle()}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-[#0050FF]/10 text-[#0050FF] border border-[#0050FF]/20 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>YOLOv10n Architecture</span>
            </span>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left / Center: Image & ROI Viewport (7 Cols) */}
          <div className="lg:col-span-7 space-y-4">
            
            <div className="cent-card rounded-2xl p-5 space-y-4 border border-slate-200/80 bg-white">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#0050FF]/10 text-[#0050FF] flex items-center justify-center font-bold">
                    {activeTab === 'people-count' && <Users className="w-4 h-4" />}
                    {activeTab === 'vehicle-count' && <Car className="w-4 h-4" />}
                    {activeTab === 'object-count' && <Layers className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">ภาพสำหรับการตรวจนับ (Snapshot Frame)</h3>
                    <p className="text-[11px] text-slate-400 font-normal">รองรับภาพจากกล้อง CCTV, กล้องมือถือ หรือภาพถ่ายพื้นที่</p>
                  </div>
                </div>

                {/* Upload & Camera Buttons */}
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0050FF] text-white hover:bg-blue-600 transition shadow-2xs">
                    <Upload className="w-3.5 h-3.5" />
                    <span>อัปโหลดภาพ</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>

                  <button
                    onClick={() => setIsWebcamOpen(true)}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Camera className="w-3.5 h-3.5 text-slate-500" />
                    <span>เปิดกล้อง</span>
                  </button>
                </div>
              </div>

              {/* Viewport Frame with Interactive ROI Canvas */}
              <div 
                ref={imageContainerRef}
                className="relative min-h-[320px] max-h-[520px] rounded-xl bg-slate-900 flex items-center justify-center overflow-hidden border border-slate-800"
              >
                {imageUrl ? (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <img
                      ref={imgRef}
                      src={result?.annotatedImage || imageUrl}
                      alt="Source frame"
                      className="max-h-[500px] w-auto object-contain select-none pointer-events-none"
                    />

                    {/* Canvas for ROI drawing */}
                    {!result?.annotatedImage && (
                      <canvas
                        ref={canvasRef}
                        onClick={handleCanvasClick}
                        className={`absolute inset-0 w-full h-full ${isDrawingRoi ? 'cursor-crosshair' : 'cursor-default'}`}
                        width={imgRef.current?.clientWidth || 640}
                        height={imgRef.current?.clientHeight || 480}
                      />
                    )}
                  </div>
                ) : (
                  <div className="text-center p-8 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-400">ยังไม่มีรูปภาพ กรุณาอัปโหลดภาพหรือเปิดกล้องเพื่อเริ่มต้น</p>
                  </div>
                )}
              </div>

              {/* ROI Polygon Drawing Tools */}
              {imageUrl && !result?.annotatedImage && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#0050FF]" />
                    <span className="font-bold text-slate-800">เครื่องมือกำหนดพื้นที่โซน (ROI Zone):</span>
                    <span className="text-[11px] text-slate-500">
                      {roiPolygon.length === 0 ? 'ยังไม่ได้กำหนด (นับทั้งภาพ)' : `${roiPolygon.length} จุดพิกัด`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsDrawingRoi(!isDrawingRoi)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        isDrawingRoi
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isDrawingRoi ? '✓ กำลังคลิกวาด (กดเพื่อจบ)' : '+ คลิกวาดกรอบโพลีกอน'}
                    </button>

                    {roiPolygon.length > 0 && (
                      <button
                        onClick={() => {
                          setRoiPolygon([]);
                          setIsDrawingRoi(false);
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        ล้างกรอบโซน
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Reset image button */}
              {result && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setResult(null);
                      setRoiPolygon([]);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>เคลียร์ผลลัพธ์เพื่อทดสอบใหม่</span>
                  </button>

                  {result.annotatedImage && (
                    <a
                      href={result.annotatedImage}
                      download="spatial_count.jpg"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0050FF] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>ดาวน์โหลดภาพผลลัพธ์</span>
                    </a>
                  )}
                </div>
              )}

            </div>
          </div>

          {/* Right: Controls & Analytics Result (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* Setting Card */}
            <div className="cent-card rounded-2xl p-5 space-y-4 border border-slate-200/80 bg-white">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Sliders className="w-4 h-4 text-[#0050FF]" />
                <h3 className="text-sm font-extrabold text-slate-900">ตั้งค่าการนับ (Counting Options)</h3>
              </div>

              {/* Target Class Filter */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">หมวดหมู่วัตถุเป้าหมาย (Target Category)</label>
                {activeTab === 'people-count' ? (
                  <div className="p-2.5 rounded-xl border border-blue-200 bg-blue-50/50 text-xs text-blue-900 font-semibold flex items-center justify-between">
                    <span>บุคคล (Person Only)</span>
                    <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-mono">COCO #0</span>
                  </div>
                ) : activeTab === 'vehicle-count' ? (
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#0050FF] transition cursor-pointer"
                  >
                    <option value="vehicle">ยานพาหนะทั้งหมด (Cars, Motor, Trucks, Buses)</option>
                    <option value="car">เฉพาะรถยนต์ (Cars Only)</option>
                    <option value="motorcycle">เฉพาะมอเตอร์ไซค์ (Motorcycles Only)</option>
                    <option value="truck">เฉพาะรถบรรทุก (Trucks Only)</option>
                    <option value="bus">เฉพาะรถบัส (Buses Only)</option>
                  </select>
                ) : (
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#0050FF] transition cursor-pointer"
                  >
                    <option value="all">วัตถุทั้งหมด (All Classes)</option>
                    <option value="person">เฉพาะคน (Person)</option>
                    <option value="vehicle">ยานพาหนะทั้งหมด (Vehicles)</option>
                    <option value="car">รถยนต์ (Cars)</option>
                    <option value="motorcycle">มอเตอร์ไซค์ (Motorcycles)</option>
                  </select>
                )}
              </div>

              {/* Confidence Threshold */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">เกณฑ์ความมั่นใจ (Confidence Threshold)</span>
                  <span className="font-mono font-bold text-[#0050FF]">{(confidenceThreshold * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.10"
                  max="0.90"
                  step="0.05"
                  value={confidenceThreshold}
                  onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                  className="w-full accent-[#0050FF] cursor-pointer"
                />
                <p className="text-[10px] text-slate-400">แนะนำ 40%–50% สำหรับกล้อง CCTV ทั่วไป</p>
              </div>

              {/* ROI Position Mode */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700">เกณฑ์ตำแหน่งจุดอ้างอิงในโซน (ROI Anchor)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoiMode('feet')}
                    className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                      roiMode === 'feet'
                        ? 'border-[#0050FF] bg-[#0050FF]/5 text-[#0050FF] font-bold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block font-bold">ตำแหน่งเท้า / ฐาน (Feet)</span>
                    <span className="text-[10px] text-slate-400 font-normal">เหมาะกับคนเดินหรือขอบล้อ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRoiMode('center')}
                    className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                      roiMode === 'center'
                        ? 'border-[#0050FF] bg-[#0050FF]/5 text-[#0050FF] font-bold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block font-bold">กึ่งกลางตัว (Centroid)</span>
                    <span className="text-[10px] text-slate-400 font-normal">เหมาะกับรถยนต์และมุมกว้าง</span>
                  </button>
                </div>
              </div>

              {/* Trigger Button */}
              <button
                onClick={handleRunCount}
                disabled={loading || !imageUrl}
                className={`w-full py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
                  loading || !imageUrl
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-[#0050FF] hover:bg-blue-600 text-white shadow-blue-500/25'
                }`}
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>กำลังตรวจนับวัตถุ...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>เริ่มตรวจนับ (Analyze Frame)</span>
                  </>
                )}
              </button>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {error}
                </div>
              )}
            </div>

            {/* Results Analytics Panel */}
            {result && (
              <div className="cent-card rounded-2xl p-5 space-y-4 border border-blue-200 bg-white animate-fade-in shadow-xs">
                
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-extrabold text-slate-900">ผลการวิเคราะห์ (Analytics Result)</h3>
                  </div>
                  {inferenceTime && (
                    <span className="text-[10px] font-mono text-slate-400">
                      Latency: {inferenceTime}ms
                    </span>
                  )}
                </div>

                {/* 2 Big Counter Cards */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      จำนวนทั้งหมด (Total)
                    </span>
                    <span className="text-3xl font-black text-slate-900 font-mono">
                      {result.totalCount}
                    </span>
                    <span className="text-[10px] text-slate-400 block">ในเฟรมภาพ</span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0050FF]/5 border border-[#0050FF]/20 text-center space-y-1">
                    <span className="text-[11px] font-bold text-[#0050FF] uppercase tracking-wider block">
                      ในพื้นที่กำหนด (In Zone)
                    </span>
                    <span className="text-3xl font-black text-[#0050FF] font-mono">
                      {result.inRoiCount}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {result.hasRoi ? 'ตรงตามเงื่อนไข ROI' : 'นับครอบคลุมทั้งภาพ'}
                    </span>
                  </div>
                </div>

                {/* Class Breakdown (if any) */}
                {classCounts && Object.keys(classCounts).length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 space-y-2">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                      จำแนกตามประเภท (Class Breakdown)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(classCounts).map(([className, count]) => {
                        const style = CLASS_COLOR_MAP[className.toLowerCase()] || {
                          bg: 'bg-slate-100',
                          text: 'text-slate-700',
                          border: 'border-slate-200'
                        };
                        return (
                          <div
                            key={className}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${style.bg} ${style.text} ${style.border}`}
                          >
                            <span className="capitalize">{className}:</span>
                            <span className="font-mono font-black">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Detections List Details */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">รายการที่ตรวจพบ ({result.detections.length})</span>
                    <span className="text-[10px] text-slate-400">โมเดล: {result.model || 'YOLOv10n'}</span>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {result.detections.map((det, idx) => {
                      const cName = det.className || det.class_name || 'person';
                      const labelThai = CLASS_THAI_MAP[cName.toLowerCase()] || cName;
                      const style = CLASS_COLOR_MAP[cName.toLowerCase()] || {
                        bg: 'bg-slate-100',
                        text: 'text-slate-700',
                        border: 'border-slate-200'
                      };

                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-600 font-mono text-[10px] flex items-center justify-center font-bold">
                              {idx + 1}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${style.bg} ${style.text} ${style.border}`}>
                              {labelThai}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              ({(det.confidence * 100).toFixed(1)}%)
                            </span>
                          </div>

                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              det.inRoi
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {det.inRoi ? 'อยู่ในโซน' : 'นอกโซน'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            )}

          </div>

        </div>

      </main>

      {/* Webcam Modal */}
      <WebcamModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={(base64: string) => {
          setImageUrl(base64);
          setIsWebcamOpen(false);
          setResult(null);
          setRoiPolygon([]);
        }}
      />
    </div>
  );
};