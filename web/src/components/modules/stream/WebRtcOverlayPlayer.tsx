import React, { useEffect, useRef, useState } from 'react';
import { StreamModule } from '../../../types';

interface WebRtcOverlayPlayerProps {
  whepUrl: string;
  module: StreamModule;
  latestResult?: Record<string, unknown> | null;
  parkingSlots?: { id: string; name?: string; polygon: [number, number][] }[];
  parkingNormalized?: boolean;
}

export const WebRtcOverlayPlayer: React.FC<WebRtcOverlayPlayerProps> = ({
  whepUrl,
  module,
  latestResult,
  parkingSlots,
  parkingNormalized = true,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rtcState, setRtcState] = useState<'connecting' | 'live' | 'error'>('connecting');
  const [rtcError, setRtcError] = useState('');
  const [videoDims, setVideoDims] = useState<[number, number]>([1280, 720]);

  useEffect(() => {
    let closed = false;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.ontrack = (ev) => {
      if (videoRef.current && ev.streams[0]) {
        videoRef.current.srcObject = ev.streams[0];
        setRtcState('live');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setRtcState('error');
      }
    };

    const connect = async () => {
      setRtcState('connecting');
      setRtcError('');
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await new Promise<void>((resolve) => {
          if (pc.iceGatheringState === 'complete') return resolve();
          const timer = setTimeout(resolve, 1200);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') {
              clearTimeout(timer);
              resolve();
            }
          };
        });

        if (closed) return;
        const res = await fetch(whepUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/sdp' },
          body: pc.localDescription?.sdp || '',
        });
        if (!res.ok) throw new Error(`WHEP HTTP ${res.status}`);
        const answerSdp = await res.text();
        if (closed) return;
        await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      } catch (err) {
        if (!closed) {
          setRtcState('error');
          setRtcError(err instanceof Error ? err.message : String(err));
        }
      }
    };

    connect();
    return () => {
      closed = true;
      pc.close();
    };
  }, [whepUrl]);

  const frameSize = (latestResult?.frameSize as [number, number] | undefined) || videoDims;
  const [vw, vh] = frameSize;
  const data = (latestResult?.data ?? null) as Record<string, unknown> | null;

  const detections = (Array.isArray(data?.detections) ? data.detections : []) as {
    bbox: [number, number, number, number];
    confidence: number;
    className: string;
    inRoi?: boolean;
  }[];

  const faceMetrics = (data?.metrics ?? null) as { bbox?: [number, number, number, number] } | null;
  const facePassed = Boolean(data?.passed);
  const faceReason = String(data?.reason ?? '');

  const slotStatuses = new Map(
    ((Array.isArray(data?.slots) ? data.slots : []) as { id: string; occupied: boolean }[]).map((s) => [
      s.id,
      s.occupied,
    ])
  );

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-slate-950">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) {
            setVideoDims([v.videoWidth, v.videoHeight]);
          }
        }}
        className="max-w-full max-h-[70vh] w-full object-contain"
      />

      {/* Transparent SVG AI Bounding-Box Overlay */}
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {module === 'spatial' &&
          detections.map((d, i) => {
            const [x, y, w, h] = d.bbox;
            const color = d.inRoi === false ? '#94a3b8' : '#22c55e';
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill="none"
                  stroke={color}
                  strokeWidth={Math.max(2, vw / 400)}
                />
                <rect
                  x={x}
                  y={Math.max(0, y - 22)}
                  width={Math.max(70, d.className.length * 10 + 40)}
                  height={22}
                  fill={color}
                />
                <text
                  x={x + 5}
                  y={Math.max(15, y - 6)}
                  fill="#fff"
                  fontSize={13}
                  fontWeight={700}
                >
                  {d.className} {Math.round(d.confidence * 100)}%
                </text>
              </g>
            );
          })}

        {module === 'face' && faceMetrics?.bbox && (
          <g>
            {(() => {
              const [x, y, w, h] = faceMetrics.bbox;
              const color = facePassed ? '#22c55e' : '#f59e0b';
              return (
                <>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill="none"
                    stroke={color}
                    strokeWidth={Math.max(2, vw / 350)}
                  />
                  <text x={x} y={Math.max(16, y - 6)} fill={color} fontSize={14} fontWeight={700}>
                    {facePassed ? 'Face OK' : faceReason}
                  </text>
                </>
              );
            })()}
          </g>
        )}

        {module === 'parking' &&
          parkingSlots?.map((s, i) => {
            const occupied = slotStatuses.get(s.id) ?? false;
            const color = occupied ? '#ef4444' : '#22c55e';
            const pts = s.polygon
              .map(([px, py]) => `${parkingNormalized ? px * vw : px},${parkingNormalized ? py * vh : py}`)
              .join(' ');
            const cx =
              (s.polygon.reduce((a, p) => a + p[0], 0) / s.polygon.length) *
              (parkingNormalized ? vw : 1);
            const cy =
              (s.polygon.reduce((a, p) => a + p[1], 0) / s.polygon.length) *
              (parkingNormalized ? vh : 1);
            return (
              <g key={i}>
                <polygon
                  points={pts}
                  fill={color}
                  fillOpacity={0.28}
                  stroke={color}
                  strokeWidth={Math.max(2, vw / 400)}
                />
                <text
                  x={cx}
                  y={cy}
                  fill="#fff"
                  fontSize={14}
                  fontWeight={700}
                  textAnchor="middle"
                  stroke="#000"
                  strokeWidth={0.5}
                >
                  {s.name || s.id}
                </text>
              </g>
            );
          })}
      </svg>

      {/* Status pill */}
      <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/70 text-white flex items-center gap-1.5">
        <span
          className={`w-2 h-2 rounded-full ${
            rtcState === 'live'
              ? 'bg-emerald-400 animate-pulse'
              : rtcState === 'connecting'
              ? 'bg-amber-400'
              : 'bg-red-500'
          }`}
        />
        {rtcState === 'live'
          ? 'WebRTC Live + SVG Overlay'
          : rtcState === 'connecting'
          ? 'Connecting WebRTC...'
          : `WebRTC Error: ${rtcError}`}
      </div>
    </div>
  );
};
