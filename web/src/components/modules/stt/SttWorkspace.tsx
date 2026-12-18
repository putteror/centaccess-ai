import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Upload,
  Link2,
  Play,
  Loader2,
  Copy,
  Check,
  Volume2,
  Languages,
  Clock,
  AlertCircle,
  Download,
} from 'lucide-react';
import { Sidebar, SidebarNavGroup } from '../../layout/Sidebar';
import { STTData } from '../../../types';
import { transcribeAudioUrl, uploadAndTranscribeAudio, fetchTtsAudioBlob, getTtsStreamUrl, fetchTtsReference, saveTtsReference } from '../../../services';

interface SttWorkspaceProps {
  onBackToHub: () => void;
}

export const SttWorkspace: React.FC<SttWorkspaceProps> = ({ onBackToHub }) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'url' | 'tts'>('upload');
  const [language, setLanguage] = useState<string>('th');
  const [task, setTask] = useState<'transcribe' | 'translate'>('transcribe');
  const [vadFilter, setVadFilter] = useState<boolean>(true);

  const [ttsText, setTtsText] = useState<string>('สวัสดีครับ ระบบ CentAccess AI Studio พร้อมให้บริการแล้ว');
  const [ttsVoice, setTtsVoice] = useState<string>('th-TH-PremwadeeNeural');
  const [ttsLoading, setTtsLoading] = useState<boolean>(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string>('');

  const [refTextInput, setRefTextInput] = useState<string>('');
  const [refCurrentText, setRefCurrentText] = useState<string>('');
  const [refExists, setRefExists] = useState<boolean>(false);
  const [refRecording, setRefRecording] = useState<boolean>(false);
  const [refBlob, setRefBlob] = useState<Blob | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refPreviewUrl, setRefPreviewUrl] = useState<string>('');
  const [refSaving, setRefSaving] = useState<boolean>(false);
  const [refMessage, setRefMessage] = useState<string | null>(null);
  const refRecorderRef = useRef<MediaRecorder | null>(null);
  const refChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (activeTab === 'tts') {
      fetchTtsReference()
        .then((res) => {
          if (res.success) {
            setRefExists(res.exists);
            setRefCurrentText(res.refText || '');
            if (!refTextInput && res.refText) {
              setRefTextInput(res.refText);
            }
          }
        })
        .catch(() => {});
    }
  }, [activeTab]);

  const [audioUrl, setAudioUrl] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<STTData | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const navGroups: SidebarNavGroup[] = [
    {
      title: 'Speech-to-Text (STT)',
      items: [
        {
          id: 'upload',
          label: 'อัปโหลด / อัดเสียง',
          sublabel: 'ไฟล์เสียงหรือไมโครโฟน',
          icon: Mic,
        },
        {
          id: 'url',
          label: 'Audio URL / Base64',
          sublabel: 'ดึงไฟล์จากลิงก์ภายนอก',
          icon: Link2,
        },
      ],
    },
    {
      title: 'Text-to-Speech (TTS)',
      items: [
        {
          id: 'tts',
          label: 'แปลงข้อความเป็นเสียง',
          sublabel: 'Neural Voices (MP3)',
          icon: Volume2,
        },
      ],
    },
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setRecordedBlob(null);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
  };

  const startRecording = async () => {
    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('เบราว์เซอร์บล็อกไมโครโฟนบน HTTP (IP ภายนอก) กรุณาเปิดผ่าน HTTPS หรือ localhost หรือใช้วิธีอัปโหลดไฟล์เสียงแทน');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setSelectedFile(null);
        setPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err: any) {
      setError(err?.message || 'ไม่สามารถเข้าถึงไมโครโฟนได้');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleTranscribe = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const opts = {
        language: language === 'auto' ? undefined : language,
        task,
        vadFilter,
      };
      const res =
        activeTab === 'url'
          ? await transcribeAudioUrl(audioUrl, opts)
          : selectedFile
          ? await uploadAndTranscribeAudio(selectedFile, selectedFile.name, opts)
          : recordedBlob
          ? await uploadAndTranscribeAudio(recordedBlob, 'recording.webm', opts)
          : null;

      if (!res) {
        setError('กรุณาเลือกไฟล์เสียง อัดเสียง หรือระบุ Audio URL');
        return;
      }
      if (!res.success || !res.data) {
        setError(res.error || 'การถอดความล้มเหลว');
        return;
      }
      setResult(res.data);
    } catch (err: any) {
      setError(err?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyText = () => {
    if (!result?.text) return;
    navigator.clipboard.writeText(result.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSynthesizeTts = async () => {
    if (!ttsText.trim()) {
      setTtsError('กรุณากรอกข้อความที่ต้องการแปลงเป็นเสียง');
      return;
    }
    setTtsLoading(true);
    setTtsError(null);
    try {
      if (ttsAudioUrl && ttsAudioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(ttsAudioUrl);
      }
      const blob = await fetchTtsAudioBlob(ttsText.trim(), ttsVoice);
      const url = URL.createObjectURL(blob);
      setTtsAudioUrl(url);
    } catch (err: any) {
      setTtsError(err?.message || 'ไม่สามารถสร้างเสียงจาก TTS Server ได้');
    } finally {
      setTtsLoading(false);
    }
  };

  const toggleRefRecording = async () => {
    if (refRecording && refRecorderRef.current) {
      refRecorderRef.current.stop();
      setRefRecording(false);
      return;
    }
    try {
      setRefMessage(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setTtsError('เบราว์เซอร์บล็อกไมโครโฟนบน HTTP (IP ภายนอก) กรุณาเปิดผ่าน HTTPS หรือ localhost หรือเลือกอัปโหลดไฟล์เสียงแทน');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      refChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) refChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(refChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRefBlob(blob);
        setRefFile(null);
        setRefPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      refRecorderRef.current = recorder;
      recorder.start();
      setRefRecording(true);
    } catch (err: any) {
      setTtsError(err?.message || 'ไม่สามารถเข้าถึงไมโครโฟนได้');
    }
  };

  const handleSaveReference = async () => {
    const target = refFile || refBlob;
    if (!target) {
      setTtsError('กรุณาอัดเสียงหรืออัปโหลดไฟล์เสียงต้นแบบก่อน');
      return;
    }
    setRefSaving(true);
    setTtsError(null);
    setRefMessage(null);
    try {
      const filename = refFile ? refFile.name : 'ref.webm';
      const res = await saveTtsReference(target, filename, refTextInput);
      if (!res.success) {
        setTtsError(res.detail || 'บันทึกเสียงต้นแบบไม่สำเร็จ');
        return;
      }
      setRefExists(true);
      setRefCurrentText(res.refText);
      setRefTextInput(res.refText);
      setRefMessage(`บันทึกเสียงต้นแบบสำเร็จ (${res.durationSec ?? ''}s) พร้อมใช้งานทันที!`);
    } catch (err: any) {
      setTtsError(err?.message || 'เกิดข้อผิดพลาดในการบันทึกเสียงต้นแบบ');
    } finally {
      setRefSaving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      <Sidebar
        moduleTitle="Speech AI Studio"
        moduleSubtitle="STT (Whisper) + TTS (Neural)"
        moduleIcon={Volume2}
        groups={navGroups}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as 'upload' | 'url' | 'tts')}
        onBackToHub={onBackToHub}
        statusText={activeTab === 'tts' ? 'Neural TTS (MP3)' : 'Batch Transcription'}
        statusSubtext="HTTP REST + MQTT Ready"
      />

      <main className="flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 space-y-6">
        <div className="w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {activeTab === 'tts' ? 'Text-to-Speech Studio' : 'Speech-to-Text Studio'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {activeTab === 'tts'
                  ? 'แปลงข้อความเป็นเสียงพูดธรรมชาติ (Neural Voices) พร้อมเล่นและดาวน์โหลด MP3'
                  : 'ถอดความไฟล์เสียงและเสียงพูดเป็นข้อความพร้อมช่วงเวลา (Timestamps) ด้วย Whisper'}
              </p>
            </div>
          </div>

          {activeTab === 'tts' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6">
                <div className="cent-card rounded-2xl p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      ข้อความที่ต้องการให้พูด
                    </label>
                    <textarea
                      rows={5}
                      value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      placeholder="พิมพ์ข้อความภาษาไทยหรือภาษาอังกฤษ..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0050FF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      เลือกเสียง (Neural Voice)
                    </label>
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="th-TH-PremwadeeNeural">Premwadee (ภาษาไทย - หญิง)</option>
                      <option value="th-TH-NiwatNeural">Niwat (ภาษาไทย - ชาย)</option>
                      <option value="en-US-JennyNeural">Jenny (English - Female)</option>
                      <option value="en-US-GuyNeural">Guy (English - Male)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleSynthesizeTts}
                    disabled={ttsLoading}
                    className="w-full py-3 px-5 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {ttsLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>กำลังสังเคราะห์เสียง...</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span>สร้างเสียงพูด (Synthesize)</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-6">
                <div className="cent-card rounded-2xl p-6 min-h-[260px] flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      ไฟล์เสียงผลลัพธ์ (MP3)
                    </h2>
                    {ttsAudioUrl && (
                      <a
                        href={ttsAudioUrl}
                        download="speech.mp3"
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>ดาวน์โหลด MP3</span>
                      </a>
                    )}
                  </div>

                  {ttsError && (
                    <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{ttsError}</span>
                    </div>
                  )}

                  {!ttsAudioUrl && !ttsError && !ttsLoading && (
                    <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
                      <span>พิมพ์ข้อความแล้วกด "สร้างเสียงพูด" เพื่อทดลองฟัง</span>
                      <span className="text-[11px] font-mono text-slate-400">
                        Stream URL: {getTtsStreamUrl(ttsText.slice(0, 20), ttsVoice).split('?')[0]}
                      </span>
                    </div>
                  )}

                  {ttsAudioUrl && (
                    <div className="space-y-3 flex-1 flex flex-col justify-center">
                      <audio controls autoPlay src={ttsAudioUrl} className="w-full" />
                      <p className="text-[11px] text-slate-500">
                        Voice: <span className="font-mono font-semibold text-[#0050FF]">{ttsVoice}</span>
                      </p>
                    </div>
                  )}
                </div>

                {/* Reference Voice Recorder Card */}
                <div className="cent-card rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        ตั้งค่าเสียงต้นแบบ (Local F5-TTS-Thai)
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        อัดเสียงพูดชัดๆ 3–6 วิ (ถ้าไม่กรอกข้อความ ระบบจะถอดความให้อัตโนมัติ)
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        refExists
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {refExists ? 'มีเสียงต้นแบบแล้ว' : 'ยังไม่มี ref.wav'}
                    </span>
                  </div>

                  {refCurrentText && (
                    <p className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl">
                      ข้อความต้นแบบปัจจุบัน: <span className="font-semibold text-slate-700 dark:text-slate-200">{refCurrentText}</span>
                    </p>
                  )}

                  <input
                    type="text"
                    value={refTextInput}
                    onChange={(e) => setRefTextInput(e.target.value)}
                    placeholder="คำพูดในเสียงต้นแบบ (เว้นว่างเพื่อให้ Whisper ถอดความอัตโนมัติ)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={toggleRefRecording}
                      className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        refRecording
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'border border-slate-200 dark:border-slate-700 hover:border-[#0050FF]'
                      }`}
                    >
                      {refRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-rose-500" />}
                      <span>{refRecording ? 'หยุดอัดเสียง' : 'อัดเสียงจากไมค์'}</span>
                    </button>

                    <label className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0050FF] text-xs font-bold flex items-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#0050FF]" />
                      <span>เลือกไฟล์เสียง</span>
                      <input
                        type="file"
                        accept="audio/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setRefFile(f);
                          setRefBlob(null);
                          setRefPreviewUrl(URL.createObjectURL(f));
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {refPreviewUrl && (
                    <audio controls src={refPreviewUrl} className="w-full h-10" />
                  )}

                  {refMessage && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs">
                      {refMessage}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveReference}
                    disabled={refSaving || (!refFile && !refBlob)}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-[#0050FF] hover:opacity-90 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {refSaving ? 'กำลังแปลงและบันทึก...' : 'บันทึกเสียงต้นแบบ'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Input & Options */}
            <div className="lg:col-span-5 space-y-5">
              <div className="cent-card rounded-2xl p-6 space-y-5">
                {activeTab === 'upload' ? (
                  <div className="space-y-4">
                    <label className="block">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        อัปโหลดไฟล์เสียง (.wav, .mp3, .m4a, .webm, .ogg)
                      </span>
                      <div className="mt-2 flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-6 hover:border-[#0050FF] transition cursor-pointer relative">
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={handleFileChange}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="text-center space-y-2">
                          <Upload className="w-7 h-7 mx-auto text-[#0050FF]" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {selectedFile ? selectedFile.name : 'คลิกหรือลากไฟล์เสียงมาวางที่นี่'}
                          </p>
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-3">
                      {!isRecording ? (
                        <button
                          type="button"
                          onClick={startRecording}
                          className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0050FF] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <Mic className="w-4 h-4 text-rose-500" />
                          <span>อัดเสียงจากไมโครโฟน</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer animate-pulse"
                        >
                          <Square className="w-4 h-4" />
                          <span>หยุดอัดเสียง</span>
                        </button>
                      )}
                    </div>

                    {previewUrl && (
                      <audio controls src={previewUrl} className="w-full h-10 rounded-lg" />
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Audio URL หรือ Base64 Data URI
                    </label>
                    <input
                      type="text"
                      value={audioUrl}
                      onChange={(e) => setAudioUrl(e.target.value)}
                      placeholder="https://example.com/sample.mp3"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0050FF]"
                    />
                  </div>
                )}

                {/* Options */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      ภาษา (Language)
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="th">ไทย (th)</option>
                      <option value="en">อังกฤษ (en)</option>
                      <option value="auto">ตรวจจับอัตโนมัติ (auto)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      โหมด (Task)
                    </label>
                    <select
                      value={task}
                      onChange={(e) => setTask(e.target.value as 'transcribe' | 'translate')}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="transcribe">ถอดความตามภาษาพูด</option>
                      <option value="translate">แปลเป็นภาษาอังกฤษ</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vadFilter}
                    onChange={(e) => setVadFilter(e.target.checked)}
                    className="rounded border-slate-300 text-[#0050FF] focus:ring-[#0050FF]"
                  />
                  <span>เปิดใช้ VAD Filter (ตัดช่วงเงียบอัตโนมัติ)</span>
                </label>

                <button
                  type="button"
                  onClick={handleTranscribe}
                  disabled={loading}
                  className="w-full py-3 px-5 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>กำลังถอดความ...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>เริ่มถอดความ (Transcribe)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right: Result */}
            <div className="lg:col-span-7 space-y-5">
              <div className="cent-card rounded-2xl p-6 min-h-[320px] flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    ผลลัพธ์การถอดความ
                  </h2>
                  {result?.text && (
                    <button
                      type="button"
                      onClick={handleCopyText}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>คัดลอกข้อความ</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {error && (
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {!result && !error && !loading && (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                    อัปโหลดไฟล์เสียง อัดเสียง หรือวาง URL แล้วกดปุ่ม "เริ่มถอดความ"
                  </div>
                )}

                {result && (
                  <div className="space-y-4 flex-1">
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#0050FF] text-[11px] font-bold">
                        <Languages className="w-3.5 h-3.5" />
                        <span>
                          {result.language} ({Math.round(result.languageProbability * 100)}%)
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>ความยาวเสียง {result.durationSec}s</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                        <span>ประมวลผล {result.inferenceTimeMs} ms</span>
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {result.text || '(ไม่พบข้อความเสียงพูด)'}
                    </div>

                    {result.segments.length > 0 && (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        <p className="text-[11px] font-bold text-slate-500">
                          ช่วงเวลา (Segments)
                        </p>
                        {result.segments.map((seg) => (
                          <div
                            key={seg.id}
                            className="flex items-start gap-3 text-xs p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/40"
                          >
                            <span className="font-mono text-[11px] text-[#0050FF] shrink-0">
                              [{seg.start.toFixed(2)}s - {seg.end.toFixed(2)}s]
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">{seg.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          )}
        </div>
      </main>
    </div>
  );
};
