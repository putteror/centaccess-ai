import React from 'react';
import { 
  ScanFace, 
  FileText, 
  Crosshair, 
  ArrowRight, 
  BookOpen, 
  Terminal, 
  ShieldCheck, 
  Zap, 
  Sparkles,
  ParkingSquare,
  Mic,
  MessageSquare
} from 'lucide-react';

interface HubViewProps {
  onSelectModule: (moduleId: string, subtab?: string) => void;
}

export const HubView: React.FC<HubViewProps> = ({ onSelectModule }) => {
  return (
    <div className="relative min-h-[calc(100vh-61px)] flex flex-col justify-between overflow-hidden">
      
      {/* CentAI Signature Ambient Glow & Grid */}
      <div className="absolute inset-0 pointer-events-none cent-bg-grid opacity-70 z-0"></div>
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-tr from-blue-400/20 via-[#0050FF]/15 to-transparent blur-3xl pointer-events-none rounded-full"></div>

      <div className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-10 sm:py-14 space-y-12">
        
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0050FF]/10 border border-[#0050FF]/20 text-[#0050FF] text-xs font-bold shadow-2xs">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Cent Access AI Studio</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            โมดูลประมวลผลปัญญาประดิษฐ์
          </h2>

          <p className="text-sm sm:text-base text-slate-500 leading-relaxed font-normal">
            ระบบ Vision AI Microservice มาตรฐาน Commercial-Safe สำหรับงานตรวจจับใบหน้า, ตรวจสอบคุณภาพภาพถ่ายติดบัตร, และเปรียบเทียบตัวตนบุคคล เชื่อมต่อผ่าน REST API และ MQTT v5
          </p>
        </div>

        {/* Modules Grid (Cards ใหญ่ สไตล์ CentAI) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">

          {/* Card 1: Face AI Suite (ACTIVE) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between border-2 border-[#0050FF]/30 hover:border-[#0050FF] transition-all duration-300 group relative">
            
            <div className="absolute top-6 right-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>พร้อมใช้งาน</span>
              </span>
            </div>

            <div className="space-y-5">
              {/* Icon */}
              <div className="w-14 h-14 rounded-2xl bg-[#0050FF] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10 group-hover:scale-105 transition-transform">
                <ScanFace className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#0050FF] transition-colors">
                  Face AI Suite
                </h3>
                <p className="text-xs text-[#0050FF] font-semibold mt-1">
                  Face Verification & 1:1 Matching
                </p>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                ระบบตรวจสอบคุณภาพใบหน้าติดบัตร (Quality Gate), ครอปและปรับระนาบหน้าตรง (Face Cropping), ตรวจสอบมุมก้ม-เงย/หัน/เอียง (Pose), ความคมชัด (Blur), และเปรียบเทียบใบหน้า 1:1 ด้วย SFace 128-D
              </p>

              {/* Chips */}
              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">YuNet 2023mar</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">Quality Gate</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">Auto Crop</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">SFace 128-D Match</span>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100">
              <button 
                onClick={() => onSelectModule('face', 'quality')}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>เข้าสู่โมดูล Face AI</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>

          {/* Card 2: OCR & Document AI (COMING SOON) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between opacity-85 hover:opacity-100 transition-all duration-300 group">
            
            <div className="absolute top-6 right-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                <span>เร็วๆ นี้ (Coming Soon)</span>
              </span>
            </div>

            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/80">
                <FileText className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  OCR & Document AI
                </h3>
                <p className="text-xs text-amber-600 font-semibold mt-1">
                  Thai ID Card & Passport Extraction
                </p>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                ระบบอ่านและสกัดข้อความจากบัตรประชาชนไทย (Thai National ID), หนังสือเดินทาง (Passport MRZ), ใบขับขี่ และเอกสารสำคัญ พร้อมระบบปรับระนาบแก้การบิดเบี้ยวอัตโนมัติ
              </p>

              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium">Thai ID Parsing</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium">Passport MRZ</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium">Perspective Warp</span>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100">
              <button disabled className="w-full py-3.5 px-5 rounded-2xl bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed">
                เตรียมเปิดให้บริการเร็วๆ นี้
              </button>
            </div>

          </div>

          {/* Card 3: Object & Spatial AI (ACTIVE) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between border-2 border-[#0050FF]/30 hover:border-[#0050FF] transition-all duration-300 group relative">
            
            <div className="absolute top-6 right-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>พร้อมใช้งาน</span>
              </span>
            </div>

            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#0050FF] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10 group-hover:scale-105 transition-transform">
                <Crosshair className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#0050FF] transition-colors">
                  Spatial AI Suite
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  People Counting & Zone Occupancy
                </p>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                ระบบตรวจจับและนับจำนวนคนจากภาพถ่าย Snapshot และกล้อง CCTV รองรับการตีกรอบพื้นที่เสมือน (ROI Zone) เพื่อวิเคราะห์ความหนาแน่น ด้วยโมเดล YOLOv10n
              </p>

              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#0050FF] text-[11px] font-bold border border-blue-200/60">People Counter</span>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#0050FF] text-[11px] font-bold border border-blue-200/60">ROI Zone</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium">YOLOv10n</span>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100">
              <button 
                onClick={() => onSelectModule('spatial', 'people-count')}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0050FF] hover:bg-blue-600 text-white text-xs font-bold transition flex items-center justify-center gap-2 group-hover:shadow-lg group-hover:shadow-blue-500/25 cursor-pointer"
              >
                <span>เข้าสู่ Spatial Studio</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>

          </div>

          {/* Card 4: Parking Occupancy (ACTIVE) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between border-2 border-[#0050FF]/30 hover:border-[#0050FF] transition-all duration-300 group relative">
            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#0050FF] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10 group-hover:scale-105 transition-transform">
                <ParkingSquare className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#0050FF] transition-colors">
                  Parking Occupancy
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  Slot-based Free Space Counter
                </p>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                ตีกรอบช่องจอดบนภาพกล้อง แล้วตรวจว่าแต่ละช่องมีรถหรือยัง สรุปจำนวนช่องว่างแบบเรียลไทม์ ต่อยอดจากโมเดลตรวจจับรถ YOLOv10n
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-slate-100">
              <button
                onClick={() => onSelectModule('parking', 'occupancy')}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0050FF] hover:bg-blue-600 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>เข้าสู่ Parking Studio</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          {/* Card 5: Speech-to-Text (ACTIVE) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between border-2 border-[#0050FF]/30 hover:border-[#0050FF] transition-all duration-300 group relative">
            <div className="absolute top-6 right-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>พร้อมใช้งาน</span>
              </span>
            </div>

            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#0050FF] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10 group-hover:scale-105 transition-transform">
                <Mic className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#0050FF] transition-colors">
                  Speech AI Studio (STT & TTS)
                </h3>
                <p className="text-xs text-[#0050FF] font-semibold mt-1">
                  Speech-to-Text & Neural Text-to-Speech
                </p>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                แปลงไฟล์เสียงและเสียงพูดเป็นข้อความ (faster-whisper) และสังเคราะห์ข้อความเป็นเสียงพูดธรรมชาติ (Neural TTS MP3) รองรับภาษาไทยและหลายภาษา
              </p>

              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">faster-whisper</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">Neural TTS (MP3)</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">VAD Filter</span>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100">
              <button
                onClick={() => onSelectModule('stt', 'upload')}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>เข้าสู่โมดูล Speech AI</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Card 6: LLM Gateway (ACTIVE) */}
          <div className="cent-card rounded-3xl p-7 flex flex-col justify-between border-2 border-[#0050FF]/30 hover:border-[#0050FF] transition-all duration-300 group relative">
            <div className="absolute top-6 right-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>พร้อมใช้งาน</span>
              </span>
            </div>

            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#0050FF] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10 group-hover:scale-105 transition-transform">
                <MessageSquare className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900 group-hover:text-[#0050FF] transition-colors">
                  LLM Chat Gateway
                </h3>
                <p className="text-xs text-[#0050FF] font-semibold mt-1">
                  Ollama / LM Studio / OpenAI-Compatible
                </p>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                เชื่อมต่อบริการ LLM ภายนอก (Ollama, LM Studio, vLLM) รองรับทั้งแชตแบบ Streaming (SSE), Tool Calling, Structured JSON และ MQTT
              </p>

              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">Ollama / LM Studio</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">SSE Streaming</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">Tool Calling</span>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100">
              <button
                onClick={() => onSelectModule('llm', 'chat')}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] active:scale-[0.99] text-white text-xs font-bold shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>เข้าสู่โมดูล LLM Chat</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </div>

        {/* Bottom Integration Info */}
        <div className="cent-card rounded-2xl p-6 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0050FF] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">Enterprise High-Throughput Architecture</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">Non-blocking ThreadPoolExecutor + MQTT v5 Shared Subscription</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a 
              href="/docs" 
              target="_blank" 
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0050FF] hover:text-[#0043D6] bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/80 transition flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>คู่มือระบบ (/docs)</span>
            </a>
            <a 
              href="/swagger" 
              target="_blank" 
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition flex items-center gap-1.5"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Swagger UI (/swagger)</span>
            </a>
          </div>
        </div>

      </div>
    </div>
  );
};

