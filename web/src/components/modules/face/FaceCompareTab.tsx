import React, { useState } from 'react';
import { compareFaces } from '../../../api';
import { FaceCompareData } from '../../../types';
import { 
  Camera, 
  Upload, 
  CheckCircle2, 
  XCircle, 
  Users, 
  Code2, 
  Sparkles, 
  RefreshCw 
} from 'lucide-react';
import { WebcamModal } from '../../common/WebcamModal';

export const FaceCompareTab: React.FC = () => {
  const [img1, setImg1] = useState<string>('');
  const [img2, setImg2] = useState<string>('');
  const [url1, setUrl1] = useState<string>('');
  const [url2, setUrl2] = useState<string>('');
  
  const [threshold, setThreshold] = useState<number>(0.363);
  const [checkQualityFirst, setCheckQualityFirst] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<FaceCompareData | null>(null);
  const [rawJson, setRawJson] = useState<any>(null);

  const [webcamTarget, setWebcamTarget] = useState<'img1' | 'img2' | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'img1' | 'img2') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      if (target === 'img1') setImg1(base64);
      else setImg2(base64);
      setResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRun = async () => {
    if (!img1 || !img2) {
      alert('กรุณาเลือกรูปภาพให้ครบทั้ง Image 1 (ภาพอ้างอิง) และ Image 2 (ภาพเปรียบเทียบ) ครับ');
      return;
    }
    setLoading(true);
    try {
      const resp = await compareFaces(img1, img2, {
        threshold,
        checkQualityFirst,
      });
      setRawJson(resp);
      if (resp.data) {
        setResult(resp.data);
      }
    } catch (err: any) {
      alert('เกิดข้อผิดพลาดในการเปรียบเทียบใบหน้า: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const simPercent = result ? Math.min(100, Math.max(0, result.similarity * 100)).toFixed(1) : '0';

  return (
    <div className="space-y-6 w-full animate-fade-in">
      
      {/* Dual Upload Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Image 1 */}
        <div className="cent-card rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">Image 1 (ภาพอ้างอิง / รูปบัตร)</h3>
            <button
              onClick={() => setWebcamTarget('img1')}
              className="text-xs text-[#0050FF] hover:text-[#0043D6] font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50/80 border border-blue-200/80 transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>กล้อง</span>
            </button>
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-[#0050FF] rounded-2xl p-4 text-center cursor-pointer transition bg-slate-50/60 hover:bg-blue-50/30 min-h-[170px] flex items-center justify-center">
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileUpload(e, 'img1')} />
            {img1 ? (
              <img src={img1} alt="Preview 1" className="max-h-36 rounded-xl object-contain shadow-xs border border-slate-200" />
            ) : (
              <div className="space-y-1.5 py-2">
                <Upload className="w-6 h-6 mx-auto text-[#0050FF]" />
                <p className="text-xs font-bold text-slate-700">คลิกหรือลาก Image 1 มาวาง</p>
                <p className="text-[10px] text-slate-400">ภาพอ้างอิงต้นฉบับ</p>
              </div>
            )}
          </label>

          <input 
            type="text" 
            placeholder="หรือใส่ URL สำหรับ Image 1..." 
            value={url1}
            onChange={(e) => setUrl1(e.target.value)}
            onBlur={() => {
              if (url1.trim()) {
                setImg1(url1.trim());
                setResult(null);
              }
            }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0050FF] focus:bg-white transition"
          />
        </div>

        {/* Image 2 */}
        <div className="cent-card rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">Image 2 (ภาพเปรียบเทียบ / เซลฟี่)</h3>
            <button
              onClick={() => setWebcamTarget('img2')}
              className="text-xs text-[#0050FF] hover:text-[#0043D6] font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50/80 border border-blue-200/80 transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>กล้อง</span>
            </button>
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-[#0050FF] rounded-2xl p-4 text-center cursor-pointer transition bg-slate-50/60 hover:bg-blue-50/30 min-h-[170px] flex items-center justify-center">
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileUpload(e, 'img2')} />
            {img2 ? (
              <img src={img2} alt="Preview 2" className="max-h-36 rounded-xl object-contain shadow-xs border border-slate-200" />
            ) : (
              <div className="space-y-1.5 py-2">
                <Upload className="w-6 h-6 mx-auto text-[#0050FF]" />
                <p className="text-xs font-bold text-slate-700">คลิกหรือลาก Image 2 มาวาง</p>
                <p className="text-[10px] text-slate-400">ภาพเปรียบเทียบปัจจุบัน</p>
              </div>
            )}
          </label>

          <input 
            type="text" 
            placeholder="หรือใส่ URL สำหรับ Image 2..." 
            value={url2}
            onChange={(e) => setUrl2(e.target.value)}
            onBlur={() => {
              if (url2.trim()) {
                setImg2(url2.trim());
                setResult(null);
              }
            }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0050FF] focus:bg-white transition"
          />
        </div>

      </div>

      {/* Action & Options Box */}
      <div className="cent-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-bold select-none">
              <input 
                type="checkbox" 
                checked={checkQualityFirst} 
                onChange={(e) => setCheckQualityFirst(e.target.checked)}
                className="w-4 h-4 text-[#0050FF] rounded border-slate-300 focus:ring-0" 
              />
              <span>ตรวจคุณภาพใบหน้าทั้ง 2 รูปก่อนเปรียบเทียบ</span>
            </label>
            <div className="flex items-center gap-2 text-slate-700">
              <span className="font-semibold">Cosine Threshold:</span>
              <input 
                type="number" 
                value={threshold} 
                step="0.01" 
                min="0" 
                max="1" 
                onChange={(e) => setThreshold(parseFloat(e.target.value) || 0.363)}
                className="w-20 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-800 font-mono text-xs font-bold text-center" 
              />
            </div>
          </div>

          <button
            onClick={handleRun}
            disabled={loading || !img1 || !img2}
            className="w-full sm:w-auto py-3 px-6 bg-[#0050FF] hover:bg-[#0043D6] disabled:opacity-50 active:scale-[0.99] font-bold text-xs rounded-xl text-white shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>กำลังเปรียบเทียบใบหน้า...</span>
              </>
            ) : (
              <>
                <Users className="w-4 h-4" />
                <span>เปรียบเทียบใบหน้า 1:1 Match</span>
              </>
            )}
          </button>
        </div>

        {/* Verification Result Banner */}
        {result && (
          <div className={`p-6 rounded-2xl border text-center space-y-3 animate-fade-in ${
            result.verified 
              ? 'border-emerald-200 bg-emerald-50/80' 
              : 'border-rose-200 bg-rose-50/80'
          }`}>
            <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide text-white shadow-xs ${
              result.verified ? 'bg-emerald-600' : 'bg-rose-600'
            }`}>
              {result.verified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>MATCH (บุคคลเดียวกัน)</span>
                </>
              ) : (
                <>
                  <XCircle className="w-3.5 h-3.5" />
                  <span>MISMATCH (คนละบุคคลกัน)</span>
                </>
              )}
            </span>

            <div className={`text-4xl font-extrabold ${result.verified ? 'text-emerald-700' : 'text-rose-700'}`}>
              {simPercent}%
            </div>

            {/* Progress Bar */}
            <div className="w-full max-w-md mx-auto bg-slate-200 rounded-full h-2.5 overflow-hidden">
              <div 
                className={`h-2.5 rounded-full transition-all duration-700 ${result.verified ? 'bg-emerald-500' : 'bg-rose-500'}`}
                style={{ width: `${simPercent}%` }}
              />
            </div>

            <p className="text-xs text-slate-600 font-medium pt-1">
              Cosine Similarity Score: <span className="font-mono font-bold">{result.similarity}</span> (เกณฑ์ตัดสิน: {result.threshold})
            </p>
          </div>
        )}

        {/* Raw JSON */}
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

      <WebcamModal 
        isOpen={webcamTarget !== null}
        onClose={() => setWebcamTarget(null)}
        onCapture={(b64) => {
          if (webcamTarget === 'img1') setImg1(b64);
          else if (webcamTarget === 'img2') setImg2(b64);
          setResult(null);
        }}
      />

    </div>
  );
};

