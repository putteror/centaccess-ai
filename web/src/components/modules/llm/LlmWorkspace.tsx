import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Trash2,
  RefreshCw,
  Bot,
  User,
  Sliders,
  Loader2,
  AlertCircle,
  Mic,
  Square,
  Volume2,
  VolumeX,
  Radio,
  FileText,
  X,
  Upload,
} from 'lucide-react';
import { Sidebar, SidebarNavGroup } from '../../layout/Sidebar';
import { LLMMessage } from '../../../types';
import { fetchLlmModels, streamLlmChat, sendVoiceChat, fetchTtsAudioBlob, getTtsStreamUrl } from '../../../services';

interface LlmWorkspaceProps {
  onBackToHub: () => void;
}

export const LlmWorkspace: React.FC<LlmWorkspaceProps> = ({ onBackToHub }) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'settings'>('chat');
  const [baseUrl, setBaseUrl] = useState<string>('');
  const [model, setModel] = useState<string>('qwen2.5:7b');
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    'คุณคือผู้ช่วย AI ของระบบ CentAccess ตอบเป็นภาษาไทยเท่านั้น ห้ามใช้ภาษาจีน ห้ามใช้อิโมจิ ห้ามใช้วงเล็บ () หรือ [] ห้ามใช้สัญลักษณ์ Markdown เช่น *, **, #, - ให้เขียนตัวเลขและเวลาเป็นคำอ่านภาษาไทยทั้งหมด (เช่น สิบโมงครึ่ง แทน 10.30 น.) เขียนทับศัพท์ภาษาอังกฤษเป็นภาษาไทย และตอบสั้นกระชับไม่เกิน 1-2 ประโยคเหมาะสำหรับอ่านออกเสียง'
  );
  const [temperature, setTemperature] = useState<number>(0.7);
  const [disableThink, setDisableThink] = useState<boolean>(true);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);
  const [ttsVoice, setTtsVoice] = useState<string>('th-TH-PremwadeeNeural');
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [contextMarkdown, setContextMarkdown] = useState<string>('');
  const [contextMode, setContextMode] = useState<'hybrid' | 'strict'>('hybrid');
  const [showContextPanel, setShowContextPanel] = useState<boolean>(false);
  const contextMarkdownRef = useRef<string>('');
  const contextModeRef = useRef<'hybrid' | 'strict'>('hybrid');

  const [handsFree, setHandsFree] = useState<boolean>(false);
  const [handsFreeStatus, setHandsFreeStatus] = useState<'idle' | 'listening' | 'speaking' | 'processing'>('idle');
  const handsFreeRef = useRef<boolean>(false);
  const loadingRef = useRef<boolean>(false);
  const speakingTtsRef = useRef<boolean>(false);
  const messagesRef = useRef<LLMMessage[]>([]);
  const hfStreamRef = useRef<MediaStream | null>(null);
  const hfAudioCtxRef = useRef<AudioContext | null>(null);
  const hfTimerRef = useRef<number | null>(null);
  const hfRecorderRef = useRef<MediaRecorder | null>(null);
  const hfChunksRef = useRef<Blob[]>([]);
  const speechStartAtRef = useRef<number>(0);
  const lastSoundAtRef = useRef<number>(0);

  const [messages, setMessages] = useState<LLMMessage[]>([]);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingModels, setLoadingModels] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const navGroups: SidebarNavGroup[] = [
    {
      title: 'โหมดใช้งาน',
      items: [
        {
          id: 'chat',
          label: 'แชตกับ LLM',
          sublabel: 'Streaming Chat (SSE)',
          icon: MessageSquare,
        },
        {
          id: 'settings',
          label: 'ตั้งค่าโมเดล & Endpoint',
          sublabel: 'Ollama / LM Studio',
          icon: Sliders,
        },
      ],
    },
  ];

  const loadModels = async (customUrl?: string) => {
    setLoadingModels(true);
    setError(null);
    try {
      const res = await fetchLlmModels(customUrl || undefined);
      if (res.defaultModel && !customUrl) {
        setModel(res.defaultModel);
      }
      if (res.baseUrl && !baseUrl) {
        setBaseUrl(res.baseUrl);
      }
      if (res.success && Array.isArray(res.models)) {
        const ids = res.models.map((m) => m.id).filter(Boolean);
        setAvailableModels(ids);
        if (ids.length > 0 && !ids.includes(model)) {
          setModel(ids[0]);
        }
      } else if (res.error) {
        setError(`เชื่อมต่อ LLM Server ไม่สำเร็จ: ${res.error}`);
      }
    } catch (err: any) {
      setError(err?.message || 'ไม่สามารถดึงรายการโมเดลได้');
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    loadModels();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    messagesRef.current = messages;
  }, [messages, loading]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  useEffect(() => {
    contextMarkdownRef.current = contextMarkdown;
  }, [contextMarkdown]);

  useEffect(() => {
    contextModeRef.current = contextMode;
  }, [contextMode]);

  const buildEffectiveSystemPrompt = (
    md: string = contextMarkdownRef.current,
    mode: 'hybrid' | 'strict' = contextModeRef.current
  ): string | undefined => {
    const base = systemPrompt.trim();
    const doc = md.trim();
    if (!doc) return base || undefined;
    const prefix = base ? `${base}\n\n` : '';
    const rule =
      mode === 'strict'
        ? 'จงใช้ข้อมูลจากเอกสารอ้างอิงต่อไปนี้ในการตอบคำถามเท่านั้น (หากคำถามไม่ได้อยู่ในเอกสารให้แจ้งว่าไม่พบข้อมูลในเอกสารที่แนบมา)'
        : 'จงใช้ข้อมูลจากเอกสารอ้างอิงต่อไปนี้ในการตอบคำถามเป็นอันดับแรก หากคำถามหรือรายละเอียดบางส่วนไม่ได้อยู่ในเอกสาร ให้ใช้ความรู้ทั่วไปช่วยตอบเสริมอย่างสุภาพได้โดยแจ้งให้ชัดเจนว่าส่วนนั้นเป็นคำแนะนำเพิ่มเติมทั่วไป';
    return `${prefix}${rule}:\n\n--- เอกสารอ้างอิง (Markdown) ---\n${doc}\n--- จบเอกสาร ---`;
  };

  const handleMarkdownFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setContextMarkdown(text);
    e.target.value = '';
  };

  useEffect(() => {
    return () => {
      stopHandsFree();
    };
  }, []);

  const speakText = async (text: string) => {
    if (!autoSpeak || !text) {
      return;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    speakingTtsRef.current = true;
    try {
      let audioUrl: string;
      let shouldRevoke = false;
      if (text.length <= 1200) {
        audioUrl = getTtsStreamUrl(text, ttsVoice);
      } else {
        const blob = await fetchTtsAudioBlob(text, ttsVoice);
        audioUrl = URL.createObjectURL(blob);
        shouldRevoke = true;
      }
      const audio = activeAudioRef.current || new Audio();
      activeAudioRef.current = audio;
      audio.src = audioUrl;
      audio.onended = () => {
        speakingTtsRef.current = false;
        if (shouldRevoke) URL.revokeObjectURL(audioUrl);
      };
      audio.onerror = () => {
        speakingTtsRef.current = false;
        if (shouldRevoke) URL.revokeObjectURL(audioUrl);
        setError('ไม่สามารถเล่นเสียง Neural TTS จากเซิร์ฟเวอร์ได้ (กำลังใช้เสียงเบราว์เซอร์แทน)');
      };
      await audio.play();
    } catch (err: any) {
      console.warn('Neural TTS failed, falling back to browser speechSynthesis:', err);
      // Fallback to browser speechSynthesis if edge-tts is unavailable/offline
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'th-TH';
        utter.onend = () => {
          speakingTtsRef.current = false;
        };
        utter.onerror = () => {
          speakingTtsRef.current = false;
        };
        window.speechSynthesis.speak(utter);
      } else {
        speakingTtsRef.current = false;
      }
    }
  };

  const handleVoiceSubmit = async (audioBlob: Blob) => {
    setLoading(true);
    loadingRef.current = true;
    if (handsFreeRef.current) setHandsFreeStatus('processing');
    setError(null);
    try {
      const currentMessages = messagesRef.current;
      const res = await sendVoiceChat(audioBlob, currentMessages, {
        model: model || undefined,
        systemPrompt: buildEffectiveSystemPrompt(),
        temperature,
        baseUrl: baseUrl.trim() || undefined,
        think: disableThink ? false : undefined,
        plainText: true,
        keepAlive: -1,
        language: 'th',
      });

      if (!res.success || !res.data) {
        if (res.error && !res.error.includes('EMPTY_SPEECH_TRANSCRIPT')) {
          setError(res.error);
        } else if (!handsFreeRef.current) {
          setError(res.error || 'ประมวลผลเสียงไม่สำเร็จ');
        }
        return;
      }

      const { transcript, reply } = res.data;
      setMessages((prev) => [
        ...prev,
        { role: 'user', content: transcript },
        { role: 'assistant', content: reply },
      ]);
      speakText(reply);
    } catch (err: any) {
      setError(err?.message || 'เกิดข้อผิดพลาดในการส่งเสียง');
    } finally {
      setLoading(false);
      loadingRef.current = false;
      if (handsFreeRef.current) setHandsFreeStatus('listening');
    }
  };

  const stopHandsFree = () => {
    handsFreeRef.current = false;
    setHandsFree(false);
    setHandsFreeStatus('idle');
    if (hfTimerRef.current !== null) {
      window.clearInterval(hfTimerRef.current);
      hfTimerRef.current = null;
    }
    if (hfRecorderRef.current && hfRecorderRef.current.state !== 'inactive') {
      hfRecorderRef.current.onstop = null;
      hfRecorderRef.current.stop();
    }
    hfRecorderRef.current = null;
    if (hfStreamRef.current) {
      hfStreamRef.current.getTracks().forEach((t) => t.stop());
      hfStreamRef.current = null;
    }
    if (hfAudioCtxRef.current) {
      hfAudioCtxRef.current.close().catch(() => {});
      hfAudioCtxRef.current = null;
    }
  };

  const toggleHandsFree = async () => {
    if (handsFreeRef.current) {
      stopHandsFree();
      return;
    }

    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('เบราว์เซอร์บล็อกไมโครโฟนบน HTTP (IP ภายนอก) กรุณาเปิดผ่าน HTTPS หรือ localhost');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      hfStreamRef.current = stream;
      hfAudioCtxRef.current = audioCtx;
      handsFreeRef.current = true;
      setHandsFree(true);
      setHandsFreeStatus('listening');

      const dataArray = new Uint8Array(analyser.fftSize);
      const RMS_THRESHOLD = 0.025;
      const SILENCE_MS = 1200;
      const MIN_SPEECH_MS = 450;

      hfTimerRef.current = window.setInterval(() => {
        if (!handsFreeRef.current) return;
        if (loadingRef.current || speakingTtsRef.current) return;

        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        const now = Date.now();

        if (rms > RMS_THRESHOLD) {
          lastSoundAtRef.current = now;
          if (!hfRecorderRef.current || hfRecorderRef.current.state === 'inactive') {
            const recorder = new MediaRecorder(stream);
            hfChunksRef.current = [];
            recorder.ondataavailable = (ev) => {
              if (ev.data.size > 0) hfChunksRef.current.push(ev.data);
            };
            recorder.onstop = () => {
              const duration = Date.now() - speechStartAtRef.current;
              const blob = new Blob(hfChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
              if (handsFreeRef.current && duration >= MIN_SPEECH_MS && blob.size > 0) {
                handleVoiceSubmit(blob);
              } else if (handsFreeRef.current) {
                setHandsFreeStatus('listening');
              }
            };
            hfRecorderRef.current = recorder;
            speechStartAtRef.current = now;
            recorder.start();
            setHandsFreeStatus('speaking');
          }
        } else if (hfRecorderRef.current && hfRecorderRef.current.state === 'recording') {
          if (now - lastSoundAtRef.current >= SILENCE_MS) {
            hfRecorderRef.current.stop();
          }
        }
      }, 50);
    } catch (err: any) {
      stopHandsFree();
      setError(err?.message || 'ไม่สามารถเปิดโหมด Hands-free ได้');
    }
  };

  const toggleRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('เบราว์เซอร์บล็อกไมโครโฟนบน HTTP (IP ภายนอก) กรุณาเปิดผ่าน HTTPS หรือ localhost');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach((t) => t.stop());
        handleVoiceSubmit(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err: any) {
      setError(err?.message || 'ไม่สามารถเข้าถึงไมโครโฟนได้');
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const nextMessages: LLMMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages([...nextMessages, { role: 'assistant', content: '' }]);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      await streamLlmChat(
        nextMessages,
        {
          model: model || undefined,
          systemPrompt: buildEffectiveSystemPrompt(contextMarkdown),
          temperature,
          baseUrl: baseUrl.trim() || undefined,
          think: disableThink ? false : undefined,
          keepAlive: -1,
        },
        (token) => {
          setMessages((prev) => {
            const copy = [...prev];
            const lastIdx = copy.length - 1;
            if (lastIdx >= 0 && copy[lastIdx].role === 'assistant') {
              copy[lastIdx] = {
                ...copy[lastIdx],
                content: copy[lastIdx].content + token,
              };
            }
            return copy;
          });
        }
      );
    } catch (err: any) {
      setError(err?.message || 'เกิดข้อผิดพลาดระหว่างส่งข้อความ');
      setMessages(nextMessages);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      <Sidebar
        moduleTitle="LLM Gateway"
        moduleSubtitle="Ollama / LM Studio"
        moduleIcon={MessageSquare}
        groups={navGroups}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as 'chat' | 'settings')}
        onBackToHub={onBackToHub}
        statusText={model || 'default'}
        statusSubtext="OpenAI-Compatible API"
      />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden p-4 sm:p-8 lg:p-10">
        {activeTab === 'settings' ? (
          <div className="w-full max-w-3xl space-y-6 overflow-y-auto">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                ตั้งค่าการเชื่อมต่อ LLM
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                เชื่อมต่อ Ollama, LM Studio หรือ OpenAI-Compatible API ภายนอก
              </p>
            </div>

            <div className="cent-card rounded-2xl p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  LLM Base URL (เว้นว่างเพื่อใช้ค่าเริ่มต้นจาก .env)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="http://host.docker.internal:11434/v1"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => loadModels(baseUrl)}
                    disabled={loadingModels}
                    className="px-4 py-2.5 rounded-xl bg-[#0050FF] hover:bg-[#0043D6] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
                    <span>ดึงรายการโมเดล</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Ollama: http://host.docker.internal:11434/v1 | LM Studio: http://host.docker.internal:1234/v1
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อโมเดล (Model)
                  </label>
                  {availableModels.length > 0 ? (
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {availableModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="qwen2.5:7b"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Temperature ({temperature})
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="1.5"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full accent-[#0050FF] mt-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  System Prompt
                </label>
                <textarea
                  rows={3}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={disableThink}
                  onChange={(e) => setDisableThink(e.target.checked)}
                  className="rounded border-slate-300 text-[#0050FF] focus:ring-[#0050FF]"
                />
                <span>ปิดโหมด Thinking (ส่ง think: false สำหรับ Qwen3 / Ollama เพื่อความเร็ว)</span>
              </label>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  เสียงอ่านตอบกลับ (Neural TTS Voice)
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
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 space-y-4">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 shrink-0">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  LLM Chat Studio
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Model: <span className="font-mono font-bold text-[#0050FF]">{model}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowContextPanel((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    contextMarkdown.trim()
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : showContextPanel
                      ? 'border-[#0050FF] bg-[#0050FF]/10 text-[#0050FF]'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#0050FF]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {contextMarkdown.trim()
                      ? `เอกสาร .md (${contextMarkdown.trim().length} ตัวอักษร)`
                      : 'แนบข้อมูล .md'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    if (next && !activeAudioRef.current) {
                      activeAudioRef.current = new Audio();
                    }
                    if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    autoSpeak
                      ? 'border-[#0050FF] bg-[#0050FF]/10 text-[#0050FF]'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#0050FF]'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{autoSpeak ? 'อ่านเสียง: เปิด' : 'อ่านเสียง: ปิด'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadModels(baseUrl)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:border-[#0050FF] transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
                  <span>รีเฟรชโมเดล</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setContextMarkdown('');
                    setError(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:text-rose-600 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างแชต</span>
                </button>
              </div>
            </div>

            {showContextPanel && (
              <div className="cent-card rounded-2xl p-4 space-y-3 shrink-0 border border-[#0050FF]/25">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#0050FF]" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      ข้อมูลอ้างอิงเฉพาะบทสนทนานี้ (Markdown)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={contextMode}
                      onChange={(e) => setContextMode(e.target.value as 'hybrid' | 'strict')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                    >
                      <option value="hybrid">Hybrid (เอกสาร + ความรู้ทั่วไป)</option>
                      <option value="strict">Strict (เฉพาะในเอกสารเท่านั้น)</option>
                    </select>
                    <label className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0050FF] text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>นำเข้าไฟล์ .md</span>
                      <input
                        type="file"
                        accept=".md,.txt,text/markdown,text/plain"
                        onChange={handleMarkdownFileUpload}
                        className="hidden"
                      />
                    </label>
                    {contextMarkdown && (
                      <button
                        type="button"
                        onClick={() => setContextMarkdown('')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        ล้างเอกสาร
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowContextPanel(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={contextMarkdown}
                  onChange={(e) => setContextMarkdown(e.target.value)}
                  placeholder="วางหรือพิมพ์เนื้อหา Markdown ที่ต้องการให้ AI ใช้ตอบคำถามในบทสนทนานี้... (ข้อมูลจะไม่ถูกบันทึกลงเซิร์ฟเวอร์ และจะหายเมื่อล้างแชต)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0050FF]"
                />
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Chat Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto cent-card rounded-2xl p-4 sm:p-6 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-2 py-12">
                  <Bot className="w-10 h-10 text-[#0050FF]/60" />
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    พร้อมสนทนากับ {model}
                  </p>
                  <p className="text-xs max-w-md">
                    พิมพ์ข้อความด้านล่างเพื่อทดสอบการคุยกับ Ollama / LM Studio ผ่าน API `/api/v1/llm/chat/stream`
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-3 ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {msg.role !== 'user' && (
                      <div className="w-8 h-8 rounded-xl bg-[#0050FF]/10 text-[#0050FF] flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#0050FF] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.content || (loading && idx === messages.length - 1 ? '...' : '')}
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input Box */}
            <form onSubmit={handleSend} className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleHandsFree}
                disabled={isRecording}
                title="เปิด/ปิดโหมดพูดแล้วหยุดส่งอัตโนมัติ (VAD)"
                className={`px-3.5 py-3 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  handsFree
                    ? handsFreeStatus === 'speaking'
                      ? 'bg-emerald-600 border-emerald-600 text-white animate-pulse'
                      : 'bg-[#0050FF] border-[#0050FF] text-white'
                    : 'border-slate-200 dark:border-slate-700 hover:border-[#0050FF] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Radio className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {!handsFree
                    ? 'Auto'
                    : handsFreeStatus === 'speaking'
                    ? 'กำลังฟัง...'
                    : handsFreeStatus === 'processing'
                    ? 'กำลังคิด...'
                    : 'รอฟังเสียง'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleRecording}
                disabled={loading || handsFree}
                title={isRecording ? 'หยุดอัดเสียงและส่ง' : 'กดพูดด้วยเสียง (STT + LLM)'}
                className={`px-3.5 py-3 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isRecording
                    ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                    : 'border-slate-200 dark:border-slate-700 hover:border-[#0050FF] text-slate-700 dark:text-slate-200'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-rose-500" />}
                <span className="hidden sm:inline">{isRecording ? 'หยุดส่ง' : 'พูด'}</span>
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="พิมพ์คำถาม หรือกดปุ่ม 'พูด' เพื่อคุยด้วยเสียง..."
                disabled={loading || isRecording}
                className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0050FF]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-5 py-3 rounded-2xl bg-[#0050FF] hover:bg-[#0043D6] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-500/25 transition cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>ส่ง</span>
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
