import React, { useState, useRef, useEffect } from 'react';
import { verifyFaceQuality } from '../../../api';
import { FaceVerificationData } from '../../../types';
import { 
  Camera, 
  Upload, 
  Scissors, 
  Download, 
  CheckCircle2, 
  XCircle, 
  Code2, 
  ChevronDown, 
  Sparkles, 
  RefreshCw,
  RotateCcw
} from 'lucide-react';
import { WebcamModal } from '../../common/WebcamModal';

const REASON_EXPLANATIONS: Record<string, string> = {
  OK: "ผ่านเกณฑ์มาตรฐานใบหน้าทั้งหมด",
  NO_FACE_DETECTED: "ไม่พบใบหน้าบุคคลในภาพ",
  MULTIPLE_FACES_DETECTED: "พบใบหน้ามากกว่า 1 คนในภาพ (ระบบต้องการ 1 คนเท่านั้น)",
  FACE_TOO_SMALL: "ขนาดใบหน้าเล็กเกินไป (ความละเอียดต่ำกว่าเกณฑ์มาตรฐาน)",
  TOO_FAR: "บุคคลอยู่ไกลเกินไป (สัดส่วนพื้นที่หน้าเล็กเกินไปสำหรับภาพติดบัตร)",
  TOO_CLOSE: "บุคคลอยู่ใกล้หน้ากล้องเกินไป (หน้ากินพื้นที่เกิน 85%)",
  FACE_CLIPPED_BORDER: "กรอบใบหน้าถูกตัดขาดขอบภาพ",
  FACE_NEAR_BORDER: "ใบหน้าอยู่ชิดขอบภาพเกินไป (น้อยกว่า 3%)",
  HEAD_TILTED_ROLL: "ศีรษะเอียงข้างเกินเกณฑ์มาตรฐาน (ต้องตั้งตรงเข้าหากล้อง)",
  NOT_FRONTAL_YAW: "ใบหน้าหันซ้ายหรือขวาเกินไป (ต้องหันหน้าตรงเข้าหากล้อง)",
  NOT_FRONTAL_PITCH: "มุมก้มหน้าหรือเงยหน้าเกินเกณฑ์มาตรฐาน (0.40 - 2.00)",
  IMAGE_TOO_BLURRY: "ภาพเบลอ ความคมชัดต่ำกว่าเกณฑ์มาตรฐาน (Laplacian < 18)",
};

export const FaceQualityTab: React.FC = () => {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('');
  const [cropFace, setCropFace] = useState<boolean>(true);
  const [autoAlign, setAutoAlign] = useState<boolean>(true);
  const [maxRoll, setMaxRoll] = useState<number>(15.0);
  const [cropMargin, setCropMargin] = useState<number>(0.20);
  const [minFaceSize, setMinFaceSize] = useState<number>(112);
  const [minCropSize, setMinCropSize] = useState<number>(400);
  const [blurThreshold, setBlurThreshold] = useState<number>(18);
  const [minYaw, setMinYaw] = useState<number>(0.50);
  const [extractEmbedding, setExtractEmbedding] = useState<boolean>(true);

  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<FaceVerificationData | null>(null);
  const [rawJson, setRawJson] = useState<any>(null);
  const [webcamOpen, setWebcamOpen] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Redraw canvas with image and bounding box
  const redrawCanvas = (imgUrl: string, bbox?: [number, number, number, number]) => {
    const canvas = canvasRef.current;
    if (!canvas || !imgUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      if (bbox) {
        const [fx, fy, fw, fh] = bbox;

        // Draw Crop Margin Region
        if (cropFace && cropMargin > 0) {
          const padW = fw * cropMargin;
          const padH = fh * cropMargin;
          const cx1 = Math.max(0, fx - padW);
          const cy1 = Math.max(0, fy - padH);
          const cx2 = Math.min(canvas.width, fx + fw + padW);
          const cy2 = Math.min(canvas.height, fy + fh + padH);
          ctx.strokeStyle = '#0050FF';
          ctx.lineWidth = Math.max(2, Math.round(canvas.width / 340));
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(cx1, cy1, cx2 - cx1, cy2 - cy1);
          ctx.setLineDash([]);

          const tagSize = Math.max(11, Math.round(canvas.width / 50));
          ctx.font = `bold ${tagSize}px 'Plus Jakarta Sans', sans-serif`;
          ctx.fillStyle = '#0050FF';
          ctx.fillText(`CROP MARGIN (+${Math.round(cropMargin * 100)}%)`, cx1 + 4, Math.max(tagSize + 2, cy1 - 4));
        }

        // Draw Detected Face Box
        ctx.strokeStyle = '#10B981'; // Emerald
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 260));
        ctx.strokeRect(fx, fy, fw, fh);

        const fontSize = Math.max(13, Math.round(canvas.width / 40));
        ctx.font = `bold ${fontSize}px 'Plus Jakarta Sans', sans-serif`;
        const text = 'FACE DETECTED';
        const textWidth = ctx.measureText(text).width;
        
        ctx.fillStyle = '#10B981';
        ctx.fillRect(fx, Math.max(0, fy - fontSize - 6), textWidth + 12, fontSize + 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(text, fx + 6, Math.max(fontSize, fy - 4));
      }
    };
    img.src = imgUrl;
  };

  useEffect(() => {
    if (imageSrc) {
      redrawCanvas(imageSrc, result?.metrics?.bbox);
    }
  }, [imageSrc, result, cropMargin, cropFace]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      setImageSrc(base64);
      setResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRun = async () => {
    if (!imageSrc) {
      alert('กรุณาเลือกหรืออัปโหลดรูปภาพใบหน้าก่อนครับ');
      return;
    }
    setLoading(true);
    try {
      const resp = await verifyFaceQuality(imageSrc, {
        cropFace,
        autoAlign,
        cropMargin,
        minFaceSize,
        minCropSize,
        extractEmbedding,
        blurThreshold,
        maxRoll,
        minYaw,
      });
      setRawJson(resp);
      if (resp.data) {
        setResult(resp.data);
      }
    } catch (err: any) {
      alert('เกิดข้อผิดพลาดในการตรวจสอบ: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full animate-fade-in">
      
      {/* Left Column: Input Image & Options */}
      <div className="lg:col-span-5 space-y-5">
        
        {/* Upload Card */}
        <div className="cent-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#0050FF]"></span>
              <span>1. เลือกภาพถ่ายใบหน้า</span>
            </h3>
            <button
              onClick={() => setWebcamOpen(true)}
              className="text-xs text-[#0050FF] hover:text-[#0043D6] font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50/80 border border-blue-200/80 transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>เปิดกล้อง</span>
            </button>
          </div>

          {/* Dropzone */}
          <label className="block border-2 border-dashed border-slate-300 hover:border-[#0050FF] rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/60 hover:bg-blue-50/30">
            <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
            
            {imageSrc ? (
              <div className="space-y-2">
                <img src={imageSrc} alt="Preview" className="max-h-48 mx-auto rounded-xl object-contain shadow-xs border border-slate-200" />
                <p className="text-[11px] text-[#0050FF] font-semibold">คลิกเพื่อเปลี่ยนรูปภาพใหม่</p>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 text-[#0050FF] flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-slate-800">คลิกเพื่อเลือกไฟล์ หรือลากรูปมาวางที่นี่</p>
                <p className="text-[11px] text-slate-400">รองรับไฟล์ JPG, PNG, WebP (รูปบัตร หรือ รูปถ่าย)</p>
              </div>
            )}
          </label>

          {/* URL Input */}
          <div className="flex items-center gap-2">
            <input 
              type="text" 
              placeholder="หรือวาง Image URL (https://...)" 
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0050FF] focus:bg-white transition"
            />
            <button
              onClick={() => {
                if (urlInput.trim()) {
                  setImageSrc(urlInput.trim());
                  setResult(null);
                }
              }}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-xs font-bold rounded-xl text-slate-700 transition cursor-pointer"
            >
              โหลด
            </button>
          </div>
        </div>

        {/* Options Card */}
        <div className="cent-card rounded-2xl p-5 space-y-4">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#0050FF]"></span>
            <span>2. ตัวเลือกการประมวลผล</span>
          </h3>

          <div className="space-y-3.5 divide-y divide-slate-100 text-xs">
            
            {/* Crop Toggle */}
            <div className="pt-1">
              <label className="flex items-center justify-between cursor-pointer py-1">
                <div>
                  <p className="font-bold text-slate-800">✂️ ครอปใบหน้าอัตโนมัติ (Face Cropping)</p>
                  <p className="text-[11px] text-slate-400">ตัดเฉพาะใบหน้าที่ได้มาตรฐานเพื่อส่งต่อหรือเก็บประวัติ</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={cropFace} 
                  onChange={(e) => setCropFace(e.target.checked)} 
                  className="w-4 h-4 text-[#0050FF] rounded border-slate-300 focus:ring-0" 
                />
              </label>

              {cropFace && (
                <div className="mt-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200/90 space-y-3 text-slate-600 animate-fade-in">
                  
                  {/* Auto-Align Switch */}
                  <div className="p-3 bg-white border border-slate-200/90 rounded-xl shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${autoAlign ? 'bg-blue-50 text-[#0050FF]' : 'bg-slate-100 text-slate-400'}`}>
                          <RotateCcw className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">หมุนปรับระนาบหน้าตรง (Auto-Align)</p>
                          <p className="text-[10px] text-slate-500">
                            {autoAlign 
                              ? 'ดัดระนาบดวงตาให้ตั้งตรง 0° อัตโนมัติ (ยอมรับเอียงได้ถึง 45°)' 
                              : `ไม่หมุนดัดภาพ — หากเอียงเกิน ${maxRoll}° จะ Reject ทันที`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAutoAlign(!autoAlign)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none ${
                          autoAlign ? 'bg-[#0050FF]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out mt-0.75 ${
                            autoAlign ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Strict Roll Input when Auto-Align is OFF */}
                  {!autoAlign && (
                    <div className="flex items-center justify-between p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl animate-fade-in text-slate-700">
                      <div>
                        <span className="font-semibold text-xs text-amber-900">เกณฑ์มุมเอียงสูงสุด (Max Roll):</span>
                        <p className="text-[10px] text-amber-700">หากศีรษะเอียงเกินนี้ จะปฏิเสธภาพ (HEAD_TILTED_ROLL)</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <input 
                          type="number" 
                          value={maxRoll} 
                          step="1" 
                          min="3" 
                          max="30" 
                          onChange={(e) => setMaxRoll(parseFloat(e.target.value) || 15)}
                          className="w-16 bg-white border border-amber-300 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                        />
                        <span className="text-xs font-bold text-slate-500">°</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="font-medium">ระยะขอบเผื่อ (Margin):</span>
                    <input 
                      type="number" 
                      value={cropMargin} 
                      step="0.05" 
                      min="0" 
                      max="1.0" 
                      onChange={(e) => setCropMargin(parseFloat(e.target.value) || 0.2)}
                      className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                      title="สัดส่วนขอบเผื่อรอบใบหน้า (0.0 = แนบชิด, 0.5 = เผื่อ 50%, 1.0 = เผื่อ 100%)"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">ขนาดหน้าต่ำสุด (Min Face px):</span>
                    <input 
                      type="number" 
                      value={minFaceSize} 
                      step="8" 
                      min="48" 
                      max="512" 
                      onChange={(e) => setMinFaceSize(parseInt(e.target.value) || 112)}
                      className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium">ความละเอียดขยายขั้นต่ำ (Min Upscale px):</span>
                      <p className="text-[10px] text-slate-400">ถ้าภาพครอปต่ำกว่านี้ จะขยายเป็น {minCropSize}x{minCropSize} px</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <input 
                        type="number" 
                        value={minCropSize} 
                        step="50" 
                        min="0" 
                        max="1024" 
                        onChange={(e) => setMinCropSize(parseInt(e.target.value) || 0)}
                        className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                      />
                      <span className="text-xs text-slate-400 font-medium">px</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">ความคมชัดขั้นต่ำ (Min Blur):</span>
                    <input 
                      type="number" 
                      value={blurThreshold} 
                      step="1" 
                      min="5" 
                      max="100" 
                      onChange={(e) => setBlurThreshold(parseFloat(e.target.value) || 18)}
                      className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                      title="ค่า Laplacian Variance ขั้นต่ำ (แนะนำ 15-25 สำหรับภาพติดบัตรทั่วไป)"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">หันซ้าย-ขวาขั้นต่ำ (Min Yaw):</span>
                    <input 
                      type="number" 
                      value={minYaw} 
                      step="0.05" 
                      min="0.2" 
                      max="0.9" 
                      onChange={(e) => setMinYaw(parseFloat(e.target.value) || 0.50)}
                      className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 text-xs font-mono text-center font-bold" 
                      title="อัตราส่วนสมมาตรซ้าย-ขวา (0.60 = หน้าตรงเข้มงวด, 0.45-0.50 = ผ่อนปรนสำหรับภาพเซลฟี่/ถ่ายเอียง)"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Embedding Toggle */}
            <div className="pt-3">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <p className="font-bold text-slate-800">🧬 สกัดเวกเตอร์ใบหน้า (128-D SFace Embedding)</p>
                  <p className="text-[11px] text-slate-400">เวกเตอร์ Normalized สำหรับใช้ค้นหาหรือเปรียบเทียบ</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={extractEmbedding} 
                  onChange={(e) => setExtractEmbedding(e.target.checked)} 
                  className="w-4 h-4 text-[#0050FF] rounded border-slate-300 focus:ring-0" 
                />
              </label>
            </div>

          </div>

          <button
            onClick={handleRun}
            disabled={loading || !imageSrc}
            className="w-full py-3.5 px-4 bg-[#0050FF] hover:bg-[#0043D6] disabled:opacity-50 active:scale-[0.99] font-bold text-xs rounded-xl text-white shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>กำลังวิเคราะห์คุณภาพใบหน้า...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>ตรวจสอบคุณภาพและครอปรูปภาพ</span>
              </>
            )}
          </button>
        </div>

      </div>

      {/* Right Column: Visual Result & Metrics */}
      <div className="lg:col-span-7 space-y-5">
        
        <div className="cent-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>ผลลัพธ์การตรวจจับและวิเคราะห์</span>
            </h3>

            {result && (
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border shadow-2xs ${
                result.passed 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}>
                {result.passed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>ผ่านเกณฑ์มาตรฐาน (PASSED)</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>ไม่ผ่านเกณฑ์ ({result.reason})</span>
                  </>
                )}
              </span>
            )}
          </div>

          {/* Canvas Display */}
          <div className="relative bg-slate-950/5 rounded-2xl overflow-hidden border border-slate-200 flex items-center justify-center min-h-[300px]">
            <canvas ref={canvasRef} className="max-w-full max-h-[420px] object-contain" />
            {!imageSrc && (
              <p className="text-slate-400 text-xs font-medium">รอการอัปโหลดรูปภาพเพื่อเริ่มการประมวลผล...</p>
            )}
          </div>

          {/* Metrics Breakdown */}
          {result && (
            <div className="space-y-3 pt-1 animate-fade-in">
              <div className="p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">ผลการประเมิน:</span>
                <span className="text-xs font-extrabold text-slate-900">
                  {REASON_EXPLANATIONS[result.reason] || result.reason}
                </span>
              </div>

              {/* 5 Metric Boxes */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="bg-white border border-slate-200/90 p-3 rounded-xl shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">ความคมชัด (Blur)</p>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    {result.metrics?.blurScore ?? result.metrics?.blur_score ?? '-'}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">เกณฑ์ &ge; 18</p>
                </div>
                <div className="bg-white border border-slate-200/90 p-3 rounded-xl shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">มุมเอียง (Roll)</p>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    {result.metrics?.rollDeg !== undefined 
                      ? `${result.metrics.rollDeg}°` 
                      : (result.metrics?.roll_deg !== undefined ? `${result.metrics.roll_deg}°` : '-')}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">
                    {autoAlign ? 'เกณฑ์ ≤ 45° (หมุนตรง)' : `เกณฑ์ ≤ ${maxRoll}° (ห้ามเอียง)`}
                  </p>
                </div>
                <div className="bg-white border border-slate-200/90 p-3 rounded-xl shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">มุมก้ม-เงย (Pitch)</p>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    {result.metrics?.pitchRatio ?? result.metrics?.pitch_ratio ?? '-'}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">เกณฑ์ 0.40 - 2.00</p>
                </div>
                <div className="bg-white border border-slate-200/90 p-3 rounded-xl shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">หันซ้าย-ขวา (Yaw)</p>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    {result.metrics?.yawRatio ?? result.metrics?.yaw_ratio ?? '-'}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">เกณฑ์ &ge; {minYaw}</p>
                </div>
                <div className="bg-white border border-slate-200/90 p-3 rounded-xl shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">สัดส่วนพื้นที่ (Area)</p>
                  <p className="text-xs font-extrabold text-slate-800 mt-1">
                    {result.metrics?.areaRatio !== undefined 
                      ? `${(result.metrics.areaRatio * 100).toFixed(1)}%` 
                      : (result.metrics?.area_ratio !== undefined ? `${(result.metrics.area_ratio * 100).toFixed(1)}%` : '-')}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">ของภาพรวม</p>
                </div>
              </div>
            </div>
          )}

          {/* Cropped Face Card */}
          {(result?.croppedFace || result?.cropped_face) && (
            <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/60 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-[#0050FF]" />
                  <span>ภาพครอปใบหน้าที่ได้มาตรฐาน (Cropped Face)</span>
                </h4>
                <a 
                  href={result.croppedFace || result.cropped_face} 
                  download="cropped_face.jpg"
                  className="text-xs font-bold text-[#0050FF] hover:underline flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด JPEG</span>
                </a>
              </div>

              <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-blue-100 shadow-2xs">
                <img 
                  src={result.croppedFace || result.cropped_face} 
                  alt="Cropped face" 
                  className="w-24 h-24 object-contain rounded-xl border border-slate-200 bg-slate-50 shadow-xs" 
                />
                <div className="text-xs text-slate-600 space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-emerald-600">✓ ครอปสำเร็จและใบหน้าได้มาตรฐานเรียบร้อย</p>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-[#0050FF]/10 text-[#0050FF] font-mono border border-[#0050FF]/20">
                      {result.cropSize ? `${result.cropSize[0]} × ${result.cropSize[1]} px` : (result.metrics?.cropSize ? `${result.metrics.cropSize[0]} × ${result.metrics.cropSize[1]} px` : `${minCropSize} × ${minCropSize} px`)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">ปรับความละเอียดขั้นต่ำ (Bicubic Upscale) พร้อมสำหรับเก็บประวัติหรือส่งต่อ Face ID ทันที</p>
                </div>
              </div>
            </div>
          )}

          {/* Raw JSON Disclosure */}
          {rawJson && (
            <details className="text-xs pt-2">
              <summary className="cursor-pointer text-slate-500 hover:text-slate-800 select-none py-1 font-semibold flex items-center gap-1">
                <Code2 className="w-3.5 h-3.5" />
                <span>ดูข้อมูล JSON ดิบ (Raw API Response)</span>
              </summary>
              <pre className="mt-2 p-3.5 bg-slate-950 text-emerald-400 rounded-xl overflow-x-auto text-[11px] max-h-48 font-mono border border-slate-800 shadow-inner">
                {JSON.stringify(rawJson, null, 2)}
              </pre>
            </details>
          )}

        </div>

      </div>

      <WebcamModal 
        isOpen={webcamOpen} 
        onClose={() => setWebcamOpen(false)} 
        onCapture={(b64) => {
          setImageSrc(b64);
          setResult(null);
        }} 
      />

    </div>
  );
};

