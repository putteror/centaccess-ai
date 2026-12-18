import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Video,
  Play,
  Square,
  RefreshCw,
  Trash2,
  ClipboardPaste,
  Activity,
  Users,
  Car,
  ScanFace,
  ParkingSquare,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  appendAuthToken,
  getApiBaseUrl,
  listStreams,
  startStream,
  stopStreamById,
} from '../../../services';
import { StreamModule, StreamStatus } from '../../../types';
import { WebRtcOverlayPlayer } from './WebRtcOverlayPlayer';

interface StreamWorkspaceProps {
  onBackToHub: () => void;
}

type AlgorithmId = 'people' | 'vehicle' | 'face' | 'parking';
type InspectorTab = 'summary' | 'json';

const ALGORITHMS: {
  id: AlgorithmId;
  shortLabel: string;
  module: StreamModule;
  action: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'people', shortLabel: 'นับคน', module: 'spatial', action: 'count_people', icon: Users },
  { id: 'vehicle', shortLabel: 'นับรถ', module: 'spatial', action: 'count_vehicles', icon: Car },
  { id: 'face', shortLabel: 'ใบหน้า', module: 'face', action: 'check_quality', icon: ScanFace },
  { id: 'parking', shortLabel: 'ช่องจอด', module: 'parking', action: 'occupancy', icon: ParkingSquare },
];

function getQuickBadge(stream: StreamStatus): { text: string; tone: 'green' | 'red' | 'blue' | 'slate' } {
  const data = (stream.latestResult?.data ?? null) as Record<string, unknown> | null;
  if (!data) return { text: 'รอเฟรมแรก', tone: 'slate' };
  if (stream.module === 'parking') {
    const free = Number(data.free ?? 0);
    const total = Number(data.total ?? 0);
    return { text: `ว่าง ${free}/${total}`, tone: free > 0 ? 'green' : 'red' };
  }
  if (stream.module === 'spatial') {
    const count = Number(data.totalCount ?? 0);
    return { text: `${stream.action.includes('vehicle') ? 'รถ' : 'คน'}: ${count}`, tone: 'blue' };
  }
  if (stream.module === 'face') {
    const passed = Boolean(data.passed);
    return { text: passed ? 'Face OK' : String(data.reason || 'NO_FACE'), tone: passed ? 'green' : 'slate' };
  }
  return { text: `${stream.framesProcessed}f`, tone: 'blue' };
}

const TONE_CLASS: Record<'green' | 'red' | 'blue' | 'slate', string> = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-blue-50 text-[#0050FF] border-blue-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
};

const SummaryPanel: React.FC<{ stream: StreamStatus }> = ({ stream }) => {
  const data = (stream.latestResult?.data ?? null) as Record<string, unknown> | null;
  if (!data) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        กำลังรอผลวิเคราะห์เฟรมแรกจากกล้อง...
      </div>
    );
  }

  if (stream.module === 'parking') {
    const free = Number(data.free ?? 0);
    const occupied = Number(data.occupied ?? 0);
    const total = Number(data.total ?? 0);
    const slots = (Array.isArray(data.slots) ? data.slots : []) as {
      id: string;
      name?: string;
      occupied: boolean;
    }[];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
            <div className="text-[10px] font-semibold text-emerald-700">ว่าง</div>
            <div className="text-xl font-extrabold text-emerald-700">{free}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-center">
            <div className="text-[10px] font-semibold text-red-700">มีรถ</div>
            <div className="text-xl font-extrabold text-red-700">{occupied}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[10px] font-semibold text-slate-600">ทั้งหมด</div>
            <div className="text-xl font-extrabold text-slate-800">{total}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {slots.map((s) => (
            <span
              key={s.id}
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                s.occupied
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {s.name || s.id}: {s.occupied ? 'ไม่ว่าง' : 'ว่าง'}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (stream.module === 'spatial') {
    const totalCount = Number(data.totalCount ?? 0);
    const inRoiCount = Number(data.inRoiCount ?? totalCount);
    const classCounts = (data.classCounts ?? {}) as Record<string, number>;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
            <div className="text-[10px] font-semibold text-[#0050FF]">ตรวจพบทั้งหมด</div>
            <div className="text-xl font-extrabold text-[#0050FF]">{totalCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[10px] font-semibold text-slate-600">ในพื้นที่ (ROI)</div>
            <div className="text-xl font-extrabold text-slate-800">{inRoiCount}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(classCounts).map(([cls, cnt]) => (
            <span key={cls} className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold capitalize">
              {cls}: {cnt}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (stream.module === 'face') {
    const passed = Boolean(data.passed);
    const reason = String(data.reason ?? 'UNKNOWN');
    const metrics = (data.metrics ?? {}) as Record<string, unknown>;
    return (
      <div className="space-y-3">
        <div
          className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${
            passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {passed ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{passed ? 'คุณภาพใบหน้าผ่านเกณฑ์ (OK)' : `ไม่ผ่าน: ${reason}`}</span>
        </div>
        {Object.keys(metrics).length > 0 && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {metrics.blurScore !== undefined && (
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500">Blur Score</div>
                <div className="font-bold text-slate-800">{String(metrics.blurScore)}</div>
              </div>
            )}
            {metrics.rollDeg !== undefined && (
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500">Roll Angle</div>
                <div className="font-bold text-slate-800">{String(metrics.rollDeg)}°</div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return null;
};

export const StreamWorkspace: React.FC<StreamWorkspaceProps> = ({ onBackToHub }) => {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('summary');
  const [streamId, setStreamId] = useState('cam-01');
  const [rtspUrl, setRtspUrl] = useState('rtsp://host.docker.internal:8554/webcam');
  const [webrtcUrl, setWebrtcUrl] = useState('http://localhost:8889/webcam/whep');
  const [algo, setAlgo] = useState<AlgorithmId>('people');
  const [intervalSec, setIntervalSec] = useState(1.0);
  const [confidence, setConfidence] = useState(0.4);
  const [configJson, setConfigJson] = useState('');

  const [streams, setStreams] = useState<StreamStatus[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wsResult, setWsResult] = useState<Record<string, unknown> | null>(null);
  const [mjpegNonce, setMjpegNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = async () => {
    try {
      const list = await listStreams();
      setStreams(list);
    } catch {
      // ignore transient poll errors
    }
  };

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1500);
    return () => clearInterval(timer);
  }, []);

  const nextCamId = useMemo(() => {
    let n = streams.length + 1;
    const existing = new Set(streams.map((s) => s.streamId));
    while (existing.has(`cam-${String(n).padStart(2, '0')}`)) n++;
    return `cam-${String(n).padStart(2, '0')}`;
  }, [streams]);

  const handleStart = async () => {
    setError('');
    const sid = streamId.trim();
    const url = rtspUrl.trim();
    if (!sid || !url) {
      setError('กรุณาระบุ Stream ID และ RTSP URL');
      return;
    }

    const spec = ALGORITHMS.find((a) => a.id === algo) || ALGORITHMS[0];
    const options: Record<string, unknown> = {
      confidenceThreshold: confidence,
      drawVisual: true,
    };

    if (algo === 'parking') {
      try {
        const parsed = JSON.parse(configJson || '{}');
        const slots = Array.isArray(parsed) ? parsed : parsed.slots;
        if (!Array.isArray(slots) || slots.length === 0) {
          setError('โหมดช่องจอดต้องวาง JSON ของช่องจอดก่อนเริ่ม');
          return;
        }
        options.slots = slots;
        options.normalized = parsed.normalized ?? true;
      } catch {
        setError('รูปแบบ JSON ของช่องจอดไม่ถูกต้อง');
        return;
      }
    } else if ((algo === 'people' || algo === 'vehicle') && configJson.trim()) {
      try {
        const parsed = JSON.parse(configJson);
        const poly = Array.isArray(parsed) ? parsed : parsed.roiPolygon;
        if (Array.isArray(poly) && poly.length >= 3) {
          options.roiPolygon = poly;
        }
      } catch {
        setError('รูปแบบ JSON ของ ROI Polygon ไม่ถูกต้อง');
        return;
      }
    }

    setLoading(true);
    try {
      await startStream({
        streamId: sid,
        rtspUrl: url,
        webrtcUrl: webrtcUrl.trim() || undefined,
        module: spec.module,
        action: spec.action,
        intervalSec,
        options,
      });
      setSelectedId(sid);
      setMjpegNonce((n) => n + 1);
      setStreamId(`cam-${String(streams.length + 2).padStart(2, '0')}`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async (id: string) => {
    setError('');
    try {
      await stopStreamById(id);
      if (selectedId === id) setSelectedId(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleStopAll = async () => {
    await Promise.all(streams.map((s) => stopStreamById(s.streamId).catch(() => {})));
    setSelectedId(null);
    await refresh();
  };

  const pasteConfig = async () => {
    try {
      setConfigJson(await navigator.clipboard.readText());
    } catch {
      setError('ไม่สามารถอ่าน Clipboard ได้');
    }
  };

  const activeStream =
    streams.find((s) => s.streamId === selectedId) || streams[0] || null;

  // Real-time WebSocket subscription for instant SVG overlay & summary updates
  useEffect(() => {
    setWsResult(null);
    if (!activeStream) return;
    const base = getApiBaseUrl() || window.location.origin;
    const wsBase = base.replace(/^http/, 'ws');
    const ws = new WebSocket(
      appendAuthToken(`${wsBase}/api/v1/streams/${encodeURIComponent(activeStream.streamId)}/ws`)
    );
    ws.onmessage = (ev) => {
      try {
        setWsResult(JSON.parse(ev.data));
      } catch {
        // ignore malformed message
      }
    };
    return () => ws.close();
  }, [activeStream?.streamId]);

  const liveStreamView: StreamStatus | null = activeStream
    ? { ...activeStream, latestResult: wsResult ?? activeStream.latestResult }
    : null;

  const parsedParkingSlots = useMemo(() => {
    if (algo !== 'parking' || !configJson.trim()) return undefined;
    try {
      const p = JSON.parse(configJson);
      return Array.isArray(p) ? p : p.slots;
    } catch {
      return undefined;
    }
  }, [algo, configJson]);

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-[#F8FAFD]">
      {/* Left Sidebar (Always Visible - Single Page) */}
      <aside className="w-full lg:w-80 shrink-0 bg-white border-r border-slate-200/80 overflow-y-auto p-4 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0050FF] text-white flex items-center justify-center">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Stream Studio</h2>
              <p className="text-[11px] text-slate-500">RTSP Live + AI</p>
            </div>
          </div>
          <button
            onClick={onBackToHub}
            className="text-xs font-semibold text-slate-500 hover:text-[#0050FF] flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Hub
          </button>
        </div>

        {/* Add Camera Form */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-slate-700">Stream ID</label>
            <button
              type="button"
              onClick={() => setStreamId(nextCamId)}
              className="text-[10px] font-semibold text-[#0050FF] cursor-pointer"
            >
              ถัดไป ({nextCamId})
            </button>
          </div>
          <input
            value={streamId}
            onChange={(e) => setStreamId(e.target.value)}
            placeholder="cam-01"
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0050FF]"
          />

          <label className="block text-[11px] font-bold text-slate-700">RTSP URL</label>
          <input
            value={rtspUrl}
            onChange={(e) => setRtspUrl(e.target.value)}
            placeholder="rtsp://host.docker.internal:8554/webcam"
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0050FF]"
          />

          <label className="block text-[11px] font-bold text-slate-700">
            WebRTC WHEP URL <span className="font-normal text-slate-400">(ภาพลื่น 30fps)</span>
          </label>
          <input
            value={webrtcUrl}
            onChange={(e) => setWebrtcUrl(e.target.value)}
            placeholder="http://localhost:8889/webcam/whep (ว่าง=MJPEG)"
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#0050FF]"
          />

          <label className="block text-[11px] font-bold text-slate-700">Algorithm</label>
          <div className="grid grid-cols-2 gap-1.5">
            {ALGORITHMS.map((a) => {
              const Icon = a.icon;
              const active = algo === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAlgo(a.id)}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#0050FF] bg-blue-50/80 text-[#0050FF]'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[11px] font-bold truncate">{a.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {(algo === 'parking' || algo === 'people' || algo === 'vehicle') && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">
                  {algo === 'parking' ? 'Slots JSON' : 'ROI JSON (ไม่บังคับ)'}
                </span>
                <button
                  type="button"
                  onClick={pasteConfig}
                  className="text-[10px] font-semibold text-[#0050FF] flex items-center gap-1 cursor-pointer"
                >
                  <ClipboardPaste className="w-3 h-3" /> วาง
                </button>
              </div>
              <textarea
                rows={2}
                value={configJson}
                onChange={(e) => setConfigJson(e.target.value)}
                placeholder={algo === 'parking' ? '{"normalized":true,"slots":[...]}' : '[[x,y],...]'}
                className="w-full px-2.5 py-1 text-[11px] font-mono rounded-xl border border-slate-200"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[10px] font-semibold text-slate-600">
              ทุกๆ: <span className="text-slate-900 font-bold">{intervalSec.toFixed(1)}s</span>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.5}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                className="w-full accent-[#0050FF]"
              />
            </label>
            {algo !== 'face' && (
              <label className="block text-[10px] font-semibold text-slate-600">
                Conf: <span className="text-slate-900 font-bold">{Math.round(confidence * 100)}%</span>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                  className="w-full accent-[#0050FF]"
                />
              </label>
            )}
          </div>

          <button
            onClick={handleStart}
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#0050FF] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            เริ่ม Stream กล้องนี้
          </button>

          {error && (
            <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-semibold">
              {error}
            </div>
          )}
        </div>

        {/* Active Cameras List */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700">
              กล้องที่ทำงานอยู่ ({streams.length})
            </span>
            {streams.length > 0 && (
              <button
                onClick={handleStopAll}
                className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
              >
                หยุดทั้งหมด
              </button>
            )}
          </div>

          {streams.length === 0 ? (
            <p className="text-[11px] text-slate-400">ยังไม่มีกล้อง</p>
          ) : (
            <div className="space-y-1.5">
              {streams.map((s) => {
                const badge = getQuickBadge(s);
                const selected = activeStream?.streamId === s.streamId;
                return (
                  <div
                    key={s.streamId}
                    onClick={() => {
                      setSelectedId(s.streamId);
                      setMjpegNonce((n) => n + 1);
                    }}
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer ${
                      selected
                        ? 'border-[#0050FF] bg-blue-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        s.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{s.streamId}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {s.module}.{s.action} • {s.framesProcessed}f
                      </div>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${TONE_CLASS[badge.tone]}`}>
                      {badge.text}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStop(s.streamId);
                      }}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      title="หยุดกล้องนี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Single-Page Live View */}
      <main className="flex-1 min-w-0 overflow-y-auto p-4 cent-bg-grid space-y-4">
        {!activeStream ? (
          <div className="h-full min-h-72 cent-card rounded-3xl flex flex-col items-center justify-center text-center p-8 space-y-2">
            <Video className="w-10 h-10 text-slate-300" />
            <h3 className="text-sm font-extrabold text-slate-700">
              ใส่ RTSP URL แล้วกด "เริ่ม Stream กล้องนี้" ด้านซ้าย
            </h3>
            <p className="text-xs text-slate-500">
              หน้าจอจะแสดงวิดีโอสด พร้อมผลวิเคราะห์และส่งเข้า MQTT ในหน้านี้ทันที
            </p>
          </div>
        ) : (
          <>
            {/* Status Header */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                  activeStream.connected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                {activeStream.connected ? 'Connected' : 'Reconnecting...'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-800">
                {activeStream.streamId} ({activeStream.module}.{activeStream.action})
              </span>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#0050FF] text-xs font-mono">
                MQTT: {activeStream.mqttTopic}
              </span>
              <button
                onClick={() => setMjpegNonce((n) => n + 1)}
                className="ml-auto px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:text-[#0050FF] flex items-center gap-1 cursor-pointer"
                title="เชื่อมต่อภาพใหม่"
              >
                <RefreshCw className="w-3.5 h-3.5" /> รีเฟรชภาพ
              </button>
              <button
                onClick={() => handleStop(activeStream.streamId)}
                className="px-3 py-1 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" /> หยุด
              </button>
            </div>

            {activeStream.lastError && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                {activeStream.lastError}
              </div>
            )}

            {/* Video + Results Side-by-Side */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2 bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 flex items-center justify-center min-h-72 shadow-sm">
                {activeStream.webrtcUrl ? (
                  <WebRtcOverlayPlayer
                    whepUrl={activeStream.webrtcUrl}
                    module={activeStream.module}
                    latestResult={liveStreamView?.latestResult}
                    parkingSlots={parsedParkingSlots}
                  />
                ) : (
                  <img
                    key={`${activeStream.streamId}-${mjpegNonce}`}
                    src={appendAuthToken(`${getApiBaseUrl()}/api/v1/streams/${encodeURIComponent(activeStream.streamId)}/mjpeg?v=${mjpegNonce}`)}
                    alt={activeStream.streamId}
                    onError={() => {
                      setTimeout(() => setMjpegNonce((n) => n + 1), 1500);
                    }}
                    className="max-w-full max-h-[70vh] object-contain"
                  />
                )}
              </div>

              <div className="cent-card rounded-2xl p-4 flex flex-col">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                  <span className="text-xs font-extrabold text-slate-800">
                    ผลวิเคราะห์ Real-time
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                    <button
                      onClick={() => setInspectorTab('summary')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        inspectorTab === 'summary' ? 'bg-white text-[#0050FF]' : 'text-slate-500'
                      }`}
                    >
                      สรุป
                    </button>
                    <button
                      onClick={() => setInspectorTab('json')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        inspectorTab === 'json' ? 'bg-white text-[#0050FF]' : 'text-slate-500'
                      }`}
                    >
                      JSON
                    </button>
                  </div>
                </div>

                {inspectorTab === 'summary' && liveStreamView ? (
                  <SummaryPanel stream={liveStreamView} />
                ) : (
                  <pre className="flex-1 text-[11px] font-mono bg-slate-50 rounded-xl p-3 overflow-auto max-h-[60vh] text-slate-700">
                    {JSON.stringify(
                      liveStreamView?.latestResult ?? { status: 'waiting_for_frame' },
                      null,
                      2
                    )}
                  </pre>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
