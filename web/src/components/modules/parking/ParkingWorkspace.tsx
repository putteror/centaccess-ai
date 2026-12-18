import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Upload,
  Check,
  Trash2,
  Undo2,
  Play,
  Copy,
  ClipboardPaste,
  ParkingSquare,
  Loader2,
  Video,
  Square,
} from 'lucide-react';
import {
  appendAuthToken,
  checkParkingOccupancy,
  getApiBaseUrl,
  grabRtspSnapshot,
  startParkingStream,
  stopStream,
} from '../../../services';
import { ParkingOccupancyData, ParkingPoint, ParkingSlotDef } from '../../../types';

interface ParkingWorkspaceProps {
  onBackToHub: () => void;
}

export const ParkingWorkspace: React.FC<ParkingWorkspaceProps> = ({ onBackToHub }) => {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [slots, setSlots] = useState<ParkingSlotDef[]>([]);
  const [draft, setDraft] = useState<ParkingPoint[]>([]);
  const [overlap, setOverlap] = useState(0.3);
  const [confidence, setConfidence] = useState(0.4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<ParkingOccupancyData | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [rtspUrl, setRtspUrl] = useState<string>('');
  const [streamActive, setStreamActive] = useState(false);
  const streamId = 'parking-studio-cam';
  const svgRef = useRef<SVGSVGElement>(null);

  const loadDataUrl = (url: string) => {
    const img = new Image();
    img.onload = () => {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
      setImageUrl(url);
      setResult(null);
      setShowResult(false);
      setDraft([]);
    };
    img.src = url;
  };

  const onFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => loadDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const onGrabRtsp = async () => {
    if (!rtspUrl.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await grabRtspSnapshot(rtspUrl.trim());
      loadDataUrl(res.imageUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const toggleLiveStream = async () => {
    setError('');
    if (streamActive) {
      await stopStream(streamId);
      setStreamActive(false);
      return;
    }
    if (!rtspUrl.trim() || slots.length === 0) {
      setError('ต้องใส่ RTSP URL และตีกรอบช่องจอดก่อนเริ่ม Live Stream');
      return;
    }
    setLoading(true);
    try {
      await startParkingStream(streamId, rtspUrl.trim(), 2.0, {
        slots,
        normalized: true,
        confidenceThreshold: confidence,
        overlapThreshold: overlap,
      });
      setStreamActive(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const toPoint = (e: React.MouseEvent<SVGSVGElement>): ParkingPoint | null => {
    const svg = svgRef.current;
    if (!svg || !imgSize.w) return null;
    const rect = svg.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  };

  const addPoint = (e: React.MouseEvent<SVGSVGElement>) => {
    if (showResult) return;
    const p = toPoint(e);
    if (p) setDraft((d) => [...d, p]);
  };

  const finishSlot = () => {
    if (draft.length < 3) return;
    const n = slots.length + 1;
    setSlots((s) => [...s, { id: `A${n}`, name: `A${n}`, polygon: draft }]);
    setDraft([]);
    setResult(null);
  };

  const run = async () => {
    setError('');
    if (!imageUrl || slots.length === 0) {
      setError('ต้องใส่ภาพและตีกรอบช่องจอดอย่างน้อย 1 ช่อง');
      return;
    }
    setLoading(true);
    try {
      const res = await checkParkingOccupancy(imageUrl, {
        slots,
        normalized: true,
        confidenceThreshold: confidence,
        overlapThreshold: overlap,
      });
      if (!res.success || !res.data) throw new Error(res.error || 'FAILED');
      setResult(res.data);
      setShowResult(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const exportJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify({ normalized: true, slots }, null, 2));
  };

  const importJson = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      const parsed = JSON.parse(txt);
      const list: ParkingSlotDef[] = Array.isArray(parsed) ? parsed : parsed.slots;
      if (!Array.isArray(list)) throw new Error('invalid');
      setSlots(list);
      setResult(null);
    } catch {
      setError('วาง JSON ของช่องจอดไม่ถูกต้อง (ต้องมี slots และพิกัด normalized 0..1)');
    }
  };

  const pts = (poly: ParkingPoint[]) =>
    poly.map(([x, y]) => `${x * imgSize.w},${y * imgSize.h}`).join(' ');

  const statusById = new Map(result?.slots.map((s) => [s.id, s]) ?? []);

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      <aside className="w-full md:w-80 shrink-0 bg-white border-r border-slate-200/80 overflow-y-auto p-4 space-y-5">
        <button
          onClick={onBackToHub}
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-[#0050FF] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> กลับหน้าเลือกโมดูล
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0050FF] text-white flex items-center justify-center">
            <ParkingSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Parking Studio</h2>
            <p className="text-[11px] text-slate-500">ตีกรอบช่องจอด + นับช่องว่าง</p>
          </div>
        </div>

        <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-[#0050FF] hover:text-[#0050FF] cursor-pointer">
          <Upload className="w-4 h-4" /> เลือกภาพจากกล้อง
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>

        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              value={rtspUrl}
              onChange={(e) => setRtspUrl(e.target.value)}
              placeholder="rtsp://user:pass@ip:554/..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200"
            />
            <button
              onClick={onGrabRtsp}
              disabled={!rtspUrl.trim() || loading}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 disabled:opacity-40 cursor-pointer shrink-0"
              title="ดึงภาพจากกล้อง RTSP เพื่อตีกรอบ"
            >
              ดึงภาพ
            </button>
          </div>
          <button
            onClick={toggleLiveStream}
            disabled={loading || (!streamActive && (!rtspUrl.trim() || slots.length === 0))}
            className={`w-full py-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
              streamActive ? 'bg-red-600 text-white' : 'bg-slate-800 text-white'
            }`}
          >
            {streamActive ? <Square className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
            {streamActive ? 'หยุด Real-time RTSP' : 'เริ่ม Real-time RTSP (ทุก 2 วิ)'}
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold text-slate-700">
            1) คลิกบนภาพทีละมุมของช่องจอด (อย่างน้อย 3 จุด) แล้วกด "จบช่องนี้"
          </p>
          <div className="flex gap-2">
            <button
              onClick={finishSlot}
              disabled={draft.length < 3}
              className="flex-1 py-2 rounded-lg bg-[#0050FF] text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> จบช่องนี้ ({draft.length})
            </button>
            <button
              onClick={() => setDraft((d) => d.slice(0, -1))}
              disabled={draft.length === 0}
              className="px-3 rounded-lg bg-slate-100 text-slate-600 disabled:opacity-40 cursor-pointer"
              title="ย้อนจุดล่าสุด"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold text-slate-700">ช่องจอด ({slots.length})</p>
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {slots.map((s, i) => {
              const st = statusById.get(s.id);
              return (
                <div key={i} className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      st ? (st.occupied ? 'bg-red-500' : 'bg-emerald-500') : 'bg-slate-300'
                    }`}
                  />
                  <input
                    value={s.name ?? s.id}
                    onChange={(e) =>
                      setSlots((arr) =>
                        arr.map((x, j) => (j === i ? { ...x, name: e.target.value, id: e.target.value } : x))
                      )
                    }
                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-slate-200"
                  />
                  <button
                    onClick={() => setSlots((arr) => arr.filter((_, j) => j !== i))}
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button onClick={exportJson} className="flex-1 py-1.5 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600 flex items-center justify-center gap-1 cursor-pointer">
              <Copy className="w-3.5 h-3.5" /> Copy JSON
            </button>
            <button onClick={importJson} className="flex-1 py-1.5 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600 flex items-center justify-center gap-1 cursor-pointer">
              <ClipboardPaste className="w-3.5 h-3.5" /> วาง JSON
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-[11px] font-semibold text-slate-600">
            Overlap ขั้นต่ำ: {Math.round(overlap * 100)}%
            <input type="range" min={0.1} max={0.9} step={0.05} value={overlap} onChange={(e) => setOverlap(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block text-[11px] font-semibold text-slate-600">
            Confidence: {Math.round(confidence * 100)}%
            <input type="range" min={0.1} max={0.9} step={0.05} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="w-full" />
          </label>
        </div>

        <button
          onClick={run}
          disabled={loading}
          className="w-full py-3 rounded-xl bg-[#0050FF] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          ตรวจสอบช่องว่าง
        </button>
        {error && <p className="text-[11px] text-red-600 font-semibold">{error}</p>}
      </aside>

      <main className="flex-1 min-w-0 overflow-auto p-4 space-y-4">
        {result && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-extrabold">
              ว่าง {result.free} / {result.total}
            </div>
            <div className="px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-extrabold">
              มีรถ {result.occupied}
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-bold">
              ตรวจพบรถทั้งภาพ {result.vehiclesDetected ?? 0} คัน
            </div>
            {(result.vehiclesDetected ?? 0) === 0 && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
                โมเดลไม่เจอรถเลย — มุมกล้อง/ขนาดรถอาจไม่เหมาะ (ดูภาพจากมุมสูงตรงลงมาโมเดล COCO จะไม่รู้จักรถ)
              </div>
            )}
            <button
              onClick={() => setShowResult((v) => !v)}
              className="ml-auto text-xs font-semibold text-[#0050FF] cursor-pointer"
            >
              {showResult ? 'กลับไปแก้กรอบ' : 'ดูผลลัพธ์'}
            </button>
          </div>
        )}

        {streamActive ? (
          <img
            src={appendAuthToken(`${getApiBaseUrl()}/api/v1/streams/${streamId}/mjpeg`)}
            alt="live-stream"
            className="max-w-full rounded-xl border border-slate-200"
          />
        ) : !imageUrl ? (
          <div className="h-64 rounded-2xl border border-dashed border-slate-300 flex items-center justify-center text-sm text-slate-400">
            เลือกภาพจากกล้องลานจอดเพื่อเริ่มตีกรอบ
          </div>
        ) : showResult && result?.annotatedImage ? (
          <img src={result.annotatedImage} alt="result" className="max-w-full rounded-xl border border-slate-200" />
        ) : (
          <div className="relative inline-block max-w-full">
            <img src={imageUrl} alt="camera" className="max-w-full rounded-xl block select-none" draggable={false} />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
              className="absolute inset-0 w-full h-full cursor-crosshair"
              onClick={addPoint}
            >
              {slots.map((s, i) => {
                const st = statusById.get(s.id);
                const color = st ? (st.occupied ? '#ef4444' : '#22c55e') : '#0050FF';
                const cx = (s.polygon.reduce((a, p) => a + p[0], 0) / s.polygon.length) * imgSize.w;
                const cy = (s.polygon.reduce((a, p) => a + p[1], 0) / s.polygon.length) * imgSize.h;
                return (
                  <g key={i}>
                    <polygon points={pts(s.polygon)} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={Math.max(2, imgSize.w / 400)} />
                    <text x={cx} y={cy} fill="#fff" fontSize={Math.max(14, imgSize.w / 60)} textAnchor="middle" fontWeight={700} stroke="#000" strokeWidth={0.6}>
                      {s.name ?? s.id}
                    </text>
                  </g>
                );
              })}
              {draft.length > 0 && (
                <g>
                  <polyline points={pts(draft)} fill="none" stroke="#f59e0b" strokeWidth={Math.max(2, imgSize.w / 400)} />
                  {draft.map((p, i) => (
                    <circle key={i} cx={p[0] * imgSize.w} cy={p[1] * imgSize.h} r={Math.max(4, imgSize.w / 200)} fill="#f59e0b" />
                  ))}
                </g>
              )}
            </svg>
          </div>
        )}
      </main>
    </div>
  );
};
