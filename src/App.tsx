import React, { useState, useEffect } from "react";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip as ChartTooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from "recharts";
import { 
  Cloud, Check, AlertCircle, FileText, Download, Upload, ArrowUp, ArrowDown, 
  Trash2, Edit3, Send, Cpu, Printer, Lock, Key, CheckCircle, RefreshCw, ChevronRight, HelpCircle,
  Eye, Save, ListTodo, GraduationCap, LayoutDashboard, Database, Info, MessageSquare, BookOpen
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import { BSKAP_SUBJECTS } from "./data/bskap046";
import { TEACHER_PROFILES } from "./data/teachers";
import { CPElement, TPItem, TeacherProfile, SyncLog, SaranKomentar } from "./types";

export default function App() {
  // Authentication & Profile States
  const [guruId, setGuruId] = useState<string>("");
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const [activeTeacher, setActiveTeacher] = useState<TeacherProfile | null>(null);
  
  // Curriculum database states
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedElemenId, setSelectedElemenId] = useState<string>("");
  const [activeElemen, setActiveElemen] = useState<CPElement | null>(null);

  // TP Form and Analysis data states
  const [tpList, setTpList] = useState<TPItem[]>([]);
  const [editingTpId, setEditingTpId] = useState<string | null>(null);
  const [formState, setFormState] = useState<Partial<TPItem>>({
    tpText: "",
    lingkupMateri: "",
    alokasiWaktu: 4,
    semester: "Ganjil",
    tingkatSOLO: "Unistructural",
    atpText: ""
  });

  // AI Assistant States
  const [aiInstructions, setAiInstructions] = useState<string>("");
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [aiGenerationStep, setAiGenerationStep] = useState<string>("");
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiGeneratedPreview, setAiGeneratedPreview] = useState<Partial<TPItem>[]>([]);

  // Cloud Synchronization States
  const [syncStatus, setSyncStatus] = useState<"connected" | "syncing" | "out-of-sync" | "error">("connected");
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Social & Comments States
  const [comments, setComments] = useState<SaranKomentar[]>([]);
  const [newCommentText, setNewCommentText] = useState<string>("");
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);

  // SOLO Taxonomy and Deep Learning Helpers active tab/help state
  const [showSoloGuide, setShowSoloGuide] = useState<boolean>(false);
  const [showDeepLearningGuide, setShowDeepLearningGuide] = useState<boolean>(false);

  // Initialize and check url parameters for GuruID
  useEffect(() => {
    // Check URL parameters
    const params = new URLSearchParams(window.location.search);
    const idFromUrl = params.get("guruId") || params.get("guruid") || params.get("guruID");
    
    if (idFromUrl) {
      handleLogin(idFromUrl.toUpperCase());
    }

    // Set up postMessage listener for Blogger Portal Hub integration
    const handlePostMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === "object") {
        if (event.data.type === "siModArO_Login" && event.data.guruId) {
          handleLogin(event.data.guruId.toUpperCase());
        }
      }
    };

    window.addEventListener("message", handlePostMessage);
    loadComments();

    return () => {
      window.removeEventListener("message", handlePostMessage);
    };
  }, []);

  // Sync state whenever tpList changes or is loaded
  useEffect(() => {
    if (activeTeacher) {
      // Set to out-of-sync when local changes occur, except during initial load
      setSyncStatus("out-of-sync");
    }
  }, [tpList]);

  // Handle Login and initialize data
  const handleLogin = async (id: string) => {
    const profile = TEACHER_PROFILES.find((t) => t.guruId === id);
    if (profile) {
      setGuruId(id);
      setActiveTeacher(profile);
      setIsLocked(false);
      setSelectedSubjectId(profile.mataPelajaranId);
      
      // Load elements for subject
      const subject = BSKAP_SUBJECTS.find((s) => s.id === profile.mataPelajaranId);
      if (subject && subject.elemenList.length > 0) {
        setSelectedElemenId(subject.elemenList[0].id);
        setActiveElemen(subject.elemenList[0]);
      }

      // Add log
      addLog(`Berhasil masuk sebagai ${profile.nama} (${profile.guruId})`, "success");

      // Log session on Express server
      try {
        await fetch("/api/log-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ guruId: profile.guruId, namaGuru: profile.nama, action: "LOGIN_SUCCESS" })
        });
      } catch (e) {
        console.warn("Server session logging error:", e);
      }

      // Load previous CP/TP analysis from Express database
      loadAnalysisData(id);
    } else {
      addLog(`ID Guru "${id}" tidak terdaftar di database SMAN 1 Amonggedo`, "error");
      alert(`GuruID "${id}" tidak terdaftar. Silakan gunakan bypass demo atau hubungi Admin.`);
    }
  };

  const handleManualUnlock = (id: string) => {
    handleLogin(id.trim().toUpperCase());
  };

  // Load Analysis data from server database
  const loadAnalysisData = async (teacherId: string) => {
    setSyncStatus("syncing");
    addLog("Memuat data hasil analisis CP dari server database...", "info");
    try {
      const response = await fetch(`/api/load-analisis/${teacherId}`);
      const result = await response.json();
      if (result.success && result.data) {
        setTpList(result.data);
        setSyncStatus("connected");
        addLog(`Berhasil sinkronisasi: Memuat ${result.data.length} Tujuan Pembelajaran dari Google Drive Cloud`, "success");
      } else {
        throw new Error(result.error || "Gagal memuat data");
      }
    } catch (e: any) {
      setSyncStatus("error");
      addLog(`Koneksi cloud bermasalah: ${e.message}. Menggunakan penyimpanan cadangan lokal (LocalStorage)`, "error");
      
      // Fallback to LocalStorage
      const localData = localStorage.getItem(`simodaro_tp_${teacherId}`);
      if (localData) {
        setTpList(JSON.parse(localData));
        setSyncStatus("connected");
      } else {
        setTpList([]);
      }
    }
  };

  // Save Analysis data to server and local storage
  const saveAnalysisData = async (customTpList = tpList) => {
    if (!activeTeacher) return;
    setIsSaving(true);
    setSyncStatus("syncing");
    addLog("Memulai sinkronisasi berkas 'analisis-cp.json' ke Google Drive SMAN 1 Amonggedo...", "info");
    
    // Always backup to LocalStorage
    localStorage.setItem(`simodaro_tp_${activeTeacher.guruId}`, JSON.stringify(customTpList));

    try {
      const response = await fetch(`/api/save-analisis/${activeTeacher.guruId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tpList: customTpList })
      });
      const result = await response.json();
      if (result.success) {
        setSyncStatus("connected");
        addLog(`Sinkronisasi Berhasil: Berkas tersimpan terstruktur di My Drive/siModArO-Database/${activeTeacher.guruId}/analisis-cp.json`, "success");
        setIsSaving(false);
      } else {
        throw new Error(result.error || "Gagal menyimpan ke cloud");
      }
    } catch (e: any) {
      setSyncStatus("error");
      addLog(`Gagal sinkronisasi ke Google Drive: ${e.message}. Perubahan disimpan aman secara lokal.`, "error");
      setIsSaving(false);
    }
  };

  // Helper to add log entries
  const addLog = (message: string, type: "info" | "success" | "error" = "info") => {
    const timestamp = new Date().toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setSyncLogs((prev) => [{ timestamp, message, type }, ...prev.slice(0, 49)]);
  };

  // Load Feedback Wall from server
  const loadComments = async () => {
    try {
      const res = await fetch("/api/saran");
      const result = await res.json();
      if (result.success && result.data) {
        setComments(result.data);
      }
    } catch (e) {
      console.warn("Gagal memuat saran dari server:", e);
    }
  };

  // Submit Feedback to server
  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || !activeTeacher) return;

    setIsSubmittingComment(true);
    try {
      const res = await fetch("/api/save-saran", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guruId: activeTeacher.guruId,
          namaGuru: activeTeacher.nama,
          text: newCommentText
        })
      });
      const result = await res.json();
      if (result.success) {
        setNewCommentText("");
        loadComments();
        addLog("Saran & Komentar Anda berhasil diterbitkan di Firebase Firestore", "success");
      }
    } catch (e) {
      addLog("Gagal memublikasikan komentar ke cloud server", "error");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Handle active subject and element selections
  const handleSubjectChange = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    const subject = BSKAP_SUBJECTS.find((s) => s.id === subjectId);
    if (subject && subject.elemenList.length > 0) {
      setSelectedElemenId(subject.elemenList[0].id);
      setActiveElemen(subject.elemenList[0]);
    }
  };

  const handleElemenChange = (elemenId: string) => {
    setSelectedElemenId(elemenId);
    const subject = BSKAP_SUBJECTS.find((s) => s.id === selectedSubjectId);
    if (subject) {
      const elemen = subject.elemenList.find((e) => e.id === elemenId);
      if (elemen) {
        setActiveElemen(elemen);
      }
    }
  };

  // Form actions
  const handleFormChange = (key: keyof TPItem, value: any) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const resetForm = () => {
    setFormState({
      tpText: "",
      lingkupMateri: "",
      alokasiWaktu: 4,
      semester: "Ganjil",
      tingkatSOLO: "Unistructural",
      atpText: ""
    });
    setEditingTpId(null);
  };

  // Add or Edit TP manually
  const handleSaveTp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.tpText?.trim() || !formState.lingkupMateri?.trim() || !selectedElemenId) {
      alert("Tujuan Pembelajaran dan Lingkup Materi harus diisi!");
      return;
    }

    let updatedList: TPItem[] = [];

    if (editingTpId) {
      // Edit mode
      updatedList = tpList.map((tp) => 
        tp.id === editingTpId 
          ? { 
              ...(tp as TPItem), 
              tpText: formState.tpText!, 
              lingkupMateri: formState.lingkupMateri!, 
              alokasiWaktu: Number(formState.alokasiWaktu) || 4, 
              semester: formState.semester as any, 
              tingkatSOLO: formState.tingkatSOLO as any,
              atpText: formState.atpText || "" 
            } 
          : tp
      );
      addLog(`Mengubah Tujuan Pembelajaran (${editingTpId}) secara manual`, "info");
    } else {
      // Add mode
      const newTp: TPItem = {
        id: `TP-${Date.now()}`,
        elemenId: selectedElemenId,
        tpText: formState.tpText!,
        lingkupMateri: formState.lingkupMateri!,
        alokasiWaktu: Number(formState.alokasiWaktu) || 4,
        semester: formState.semester as any,
        tingkatSOLO: formState.tingkatSOLO as any,
        atpText: formState.atpText || ""
      };
      updatedList = [...tpList, newTp];
      addLog(`Menambahkan Tujuan Pembelajaran baru secara manual`, "success");
    }

    setTpList(updatedList);
    saveAnalysisData(updatedList);
    resetForm();
  };

  const handleEditClick = (tp: TPItem) => {
    setEditingTpId(tp.id);
    setSelectedElemenId(tp.elemenId);
    setFormState({
      tpText: tp.tpText,
      lingkupMateri: tp.lingkupMateri,
      alokasiWaktu: tp.alokasiWaktu,
      semester: tp.semester,
      tingkatSOLO: tp.tingkatSOLO,
      atpText: tp.atpText || ""
    });
    // Scroll smoothly to form
    document.getElementById("dekonstruksi-form")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleDeleteTp = (id: string) => {
    if (confirm("Apakah Anda yakin ingin menghapus Tujuan Pembelajaran ini dari hasil analisis?")) {
      const updatedList = tpList.filter((tp) => tp.id !== id);
      setTpList(updatedList);
      saveAnalysisData(updatedList);
      addLog(`Menghapus Tujuan Pembelajaran (${id})`, "info");
    }
  };

  // Reorder TPs
  const moveTp = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === tpList.length - 1) return;

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const newList = [...tpList];
    const temp = newList[index];
    newList[index] = newList[targetIndex];
    newList[targetIndex] = temp;

    setTpList(newList);
    saveAnalysisData(newList);
    addLog(`Menggeser urutan Tujuan Pembelajaran`, "info");
  };

  // Generate TPs using Gemini AI on the backend
  const handleAiDeconstruct = async () => {
    if (!activeElemen) return;
    setIsAiGenerating(true);
    setAiError(null);
    setAiGeneratedPreview([]);

    const steps = [
      "Membaca & menganalisis deskripsi CP BSKAP 046/H/2025...",
      "Memecah elemen kognitif menjadi kompetensi esensial...",
      "Menerapkan SOLO Taxonomy tingkat kognitif...",
      "Merumuskan alokasi waktu JP & target ATP...",
      "Menyusun keluaran dokumen resmi sesuai kurikulum SMAN 1 Amonggedo..."
    ];

    let currentStepIndex = 0;
    setAiGenerationStep(steps[currentStepIndex]);

    const stepInterval = setInterval(() => {
      if (currentStepIndex < steps.length - 1) {
        currentStepIndex++;
        setAiGenerationStep(steps[currentStepIndex]);
      }
    }, 1800);

    const subject = BSKAP_SUBJECTS.find((s) => s.id === selectedSubjectId);

    try {
      const response = await fetch("/api/deconstruct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: subject?.nama || "Umum",
          elementName: activeElemen.namaElemen,
          fase: subject?.fase || "E",
          kelas: subject?.kelas || "X",
          deskripsiCP: activeElemen.deskripsiCP,
          customInstructions: aiInstructions
        })
      });

      const result = await response.json();
      clearInterval(stepInterval);

      if (response.ok && result.success && Array.isArray(result.data)) {
        setAiGeneratedPreview(result.data);
        addLog(`Asisten AI berhasil merumuskan ${result.data.length} usulan TP secara pedagogis`, "success");
      } else {
        throw new Error(result.error || "Gagal merumuskan TP menggunakan Gemini AI.");
      }
    } catch (e: any) {
      clearInterval(stepInterval);
      setAiError(e.message || "Terjadi kesalahan koneksi server ke Gemini API.");
      addLog(`Asisten AI gagal merumuskan TP: ${e.message}`, "error");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Apply AI Generated TPs
  const applyAiGenerated = (replaceExisting: boolean) => {
    if (aiGeneratedPreview.length === 0) return;

    const formattedTps: TPItem[] = aiGeneratedPreview.map((preview, idx) => ({
      id: `TP-AI-${Date.now()}-${idx}`,
      elemenId: selectedElemenId,
      tpText: preview.tpText || "Tujuan Pembelajaran Baru",
      lingkupMateri: preview.lingkupMateri || "Materi Pokok",
      alokasiWaktu: Number(preview.alokasiWaktu) || 4,
      semester: (preview.semester as any) || "Ganjil",
      tingkatSOLO: (preview.tingkatSOLO as any) || "Relational",
      atpText: preview.atpText || ""
    }));

    let updatedList: TPItem[] = [];
    if (replaceExisting) {
      updatedList = formattedTps;
      addLog(`Mengganti seluruh Tujuan Pembelajaran dengan hasil rumusan Gemini AI`, "success");
    } else {
      updatedList = [...tpList, ...formattedTps];
      addLog(`Menambahkan ${formattedTps.length} Tujuan Pembelajaran hasil rumusan Gemini AI`, "success");
    }

    setTpList(updatedList);
    saveAnalysisData(updatedList);
    setAiGeneratedPreview([]);
    setAiInstructions("");
  };

  // Clear AI Preview
  const discardAiPreview = () => {
    setAiGeneratedPreview([]);
    addLog("Usulan TP dari AI dibatalkan oleh guru", "info");
  };

  // Export JSON Backup
  const handleExportBackup = () => {
    if (!activeTeacher) return;
    const fileData = JSON.stringify(tpList, null, 2);
    const blob = new Blob([fileData], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `siModArO-analisis-cp-${activeTeacher.guruId}.json`;
    link.click();
    addLog("Ekspor berkas fisik lokal 'analisis-cp.json' berhasil diunduh", "success");
  };

  // Import JSON Backup
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          setTpList(parsed);
          saveAnalysisData(parsed);
          addLog("Impor berkas fisik eksternal 'analisis-cp.json' berhasil diterapkan ke database", "success");
        } else {
          throw new Error("Berkas JSON bukan berupa format daftar TP (Array) yang valid.");
        }
      } catch (err: any) {
        alert(`Gagal mengimpor berkas: ${err.message}`);
        addLog(`Gagal impor berkas: ${err.message}`, "error");
      }
    };
    reader.readAsText(file);
  };

  // Trigger browser print
  const handlePrint = () => {
    addLog("Menyiapkan dokumen analisis CP & Tujuan Pembelajaran untuk dicetak...", "info");
    window.print();
  };

  // Calculate stats for charts
  const getSoloStats = () => {
    const counts = {
      "Unistructural": 0,
      "Multistructural": 0,
      "Relational": 0,
      "Extended Abstract": 0
    };

    tpList.forEach((tp) => {
      if (counts[tp.tingkatSOLO] !== undefined) {
        counts[tp.tingkatSOLO]++;
      }
    });

    const total = tpList.length || 1;
    const colors = {
      "Unistructural": "#f59e0b", // Amber 500
      "Multistructural": "#fbbf24", // Amber 400
      "Relational": "#10b981", // Emerald 500
      "Extended Abstract": "#3b82f6" // Blue 500
    };

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      percentage: Math.round((value / total) * 100),
      color: colors[name as keyof typeof colors]
    })).filter(item => item.value > 0);
  };

  const getSemesterJPStats = () => {
    let ganjilJP = 0;
    let genapJP = 0;

    tpList.forEach((tp) => {
      if (tp.semester === "Ganjil") {
        ganjilJP += tp.alokasiWaktu;
      } else {
        genapJP += tp.alokasiWaktu;
      }
    });

    return [
      { name: "Semester Ganjil", JP: ganjilJP, fill: "#f59e0b" },
      { name: "Semester Genap", JP: genapJP, fill: "#10b981" }
    ];
  };

  const totalJP = tpList.reduce((acc, curr) => acc + curr.alokasiWaktu, 0);
  const hotsCount = tpList.filter(tp => tp.tingkatSOLO === "Relational" || tp.tingkatSOLO === "Extended Abstract").length;
  const hotsPercentage = tpList.length ? Math.round((hotsCount / tpList.length) * 100) : 0;

  const currentSubject = BSKAP_SUBJECTS.find((s) => s.id === selectedSubjectId);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-amber-500/30 selection:text-amber-200">
      
      {/* LOCK SCREEN MODE */}
      <AnimatePresence>
        {isLocked && (
          <motion.div 
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 p-6 overflow-y-auto"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.06),transparent_55%)] pointer-events-none" />
            
            <div className="w-full max-w-xl bg-slate-900/80 border border-slate-800/80 rounded-3xl p-8 backdrop-blur-xl shadow-2xl relative">
              <div className="absolute top-0 right-0 p-4 font-mono text-xs text-slate-500">
                siModArO v3.1
              </div>

              {/* Logo SMAN 1 Amonggedo Area */}
              <div className="flex justify-center mb-6">
                <div className="relative">
                  <div className="absolute inset-0 bg-amber-500/20 blur-xl rounded-full" />
                  <div className="w-20 h-20 bg-slate-950 border border-amber-500/40 rounded-full flex items-center justify-center text-amber-500 relative shadow-inner">
                    <GraduationCap className="w-10 h-10" />
                  </div>
                </div>
              </div>

              <h2 className="text-center text-2xl font-bold font-sans tracking-tight text-slate-100">
                siModArO <span className="text-amber-400">ANALISIS CP & DEKONSTRUKSI TP</span>
              </h2>
              <p className="text-center text-slate-400 mt-2 text-sm text-justify px-4">
                Sub-Modul 3 Kurikulum Merdeka Terintegrasi SOLO Taxonomy dan Metodologi Deep Learning untuk SMA Negeri 1 Amonggedo.
              </p>

              {/* Login Actions */}
              <div className="mt-8 space-y-6">
                <div>
                  <label className="block text-xs font-mono text-slate-400 uppercase tracking-wider mb-2">
                    Masukkan GuruID Anda
                  </label>
                  <div className="relative">
                    <input 
                      type="text" 
                      placeholder="Contoh: GURU-001" 
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl px-4 py-3 text-slate-100 font-mono tracking-widest placeholder-slate-600 transition"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleManualUnlock((e.target as HTMLInputElement).value);
                        }
                      }}
                    />
                    <Key className="absolute right-4 top-3.5 w-5 h-5 text-slate-600" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-mono">
                    *GuruID diberikan oleh Admin SMAN 1 Amonggedo, atau didapat otomatis dari Blogger Portal Hub.
                  </p>
                </div>

                <div className="relative flex py-2 items-center">
                  <div className="flex-grow border-t border-slate-800" />
                  <span className="flex-shrink mx-4 text-xs font-mono text-slate-500 uppercase">ATAU PILIH BYPASS GURU (DEMO MODE)</span>
                  <div className="flex-grow border-t border-slate-800" />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-mono text-slate-400 uppercase tracking-wider">
                    Daftar Guru SMAN 1 Amonggedo Terintegrasi
                  </label>
                  <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                    {TEACHER_PROFILES.map((t) => {
                      const subj = BSKAP_SUBJECTS.find(s => s.id === t.mataPelajaranId);
                      return (
                        <button
                          key={t.guruId}
                          onClick={() => handleLogin(t.guruId)}
                          className="w-full text-left bg-slate-950 hover:bg-slate-800 border border-slate-850 hover:border-amber-500/40 rounded-xl p-3 flex justify-between items-center transition group"
                        >
                          <div>
                            <div className="text-sm font-medium text-slate-200 group-hover:text-amber-400 transition">{t.nama}</div>
                            <div className="text-xs text-slate-400 mt-0.5">{subj?.nama} | Fase {t.fase} - Kelas {t.kelas}</div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="text-[10px] font-mono bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-amber-400 group-hover:bg-amber-500/10 transition">{t.guruId}</span>
                            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:translate-x-1 transition" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Lock screen footer */}
              <div className="mt-8 text-center border-t border-slate-800/60 pt-4 text-xs text-slate-500 font-mono">
                Sistem Penjaminan Mutu Internal (SPMI) © 2026 SMAN 1 Amonggedo
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CORE WEB APP LAYOUT */}
      {!isLocked && activeTeacher && (
        <div className="min-h-screen flex flex-col">
          
          {/* HEADER BAR (Visible only on screen, hidden on print) */}
          <header className="bg-slate-900/60 border-b border-slate-800/80 sticky top-0 z-40 backdrop-blur-md px-4 py-3 print:hidden">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
              
              <div className="flex items-center space-x-3">
                <div className="bg-amber-500/10 border border-amber-500/30 p-2 rounded-xl text-amber-500">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold font-sans tracking-tight text-slate-100">
                    siModArO <span className="text-amber-400">SMA Negeri 1 Amonggedo</span>
                  </h1>
                  <p className="text-xs text-slate-400 font-mono flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Modul 3: Analisis CP & Dekonstruksi TP
                  </p>
                </div>
              </div>

              {/* Status and Action controls */}
              <div className="flex items-center gap-3">
                <div className="hidden md:block bg-slate-950 border border-slate-800/80 px-3 py-1.5 rounded-xl text-right">
                  <div className="text-xs font-mono text-slate-400 font-bold">{activeTeacher.nama}</div>
                  <div className="text-[10px] text-slate-500 font-mono">GuruID: {activeTeacher.guruId}</div>
                </div>

                <div className={`flex items-center gap-2 bg-slate-950 border px-3 py-1.5 rounded-xl text-xs font-mono ${
                  syncStatus === "connected" ? "border-emerald-500/30 text-emerald-400 bg-emerald-950/10" :
                  syncStatus === "syncing" ? "border-amber-500/30 text-amber-400 animate-pulse" :
                  "border-rose-500/30 text-rose-400"
                }`}>
                  <Cloud className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {syncStatus === "connected" ? "Drive Terkoneksi" :
                     syncStatus === "syncing" ? "Menyinkronkan..." :
                     syncStatus === "out-of-sync" ? "Belum Disinkron" : "Gagal Sinkron"}
                  </span>
                </div>

                <button 
                  onClick={() => saveAnalysisData()} 
                  disabled={isSaving}
                  className="bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 disabled:from-slate-800 disabled:to-slate-800 text-slate-950 font-bold font-mono text-xs px-4 py-2 rounded-xl flex items-center space-x-2 transition cursor-pointer shadow-lg shadow-amber-500/10"
                >
                  {isSaving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>SINKRON DRIVE</span>
                </button>

                <button 
                  onClick={() => setIsLocked(true)} 
                  className="bg-slate-950 hover:bg-slate-800 border border-slate-800 p-2 rounded-xl text-slate-400 hover:text-rose-400 transition"
                  title="Kunci / Ganti Guru"
                >
                  <Lock className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* MAIN CONTAINER */}
          <main className="flex-grow p-4 md:p-6 max-w-7xl mx-auto w-full space-y-6 print:p-0 print:max-w-none">
            
            {/* PRISTINE PRINT ONLY HEADER (KOP SURAT RESMI SMAN 1 AMONGGEDO) */}
            <div className="hidden print:block mb-6 break-inside-avoid-page">
              <div className="flex justify-between items-center border-b-4 border-double border-slate-900 pb-2">
                {/* Simulated Sultra Logo Left */}
                <div className="w-16 h-16 border border-slate-400 flex items-center justify-center p-1 rounded">
                  <div className="text-[10px] text-center font-bold font-mono text-slate-800">LOGO SULTRA</div>
                </div>
                
                <div className="text-center flex-grow px-4">
                  <div className="text-xs tracking-wider font-sans font-medium text-slate-900">PEMERINTAH PROVINSI SULAWESI TENGGARA</div>
                  <div className="text-xs tracking-wider font-sans font-medium text-slate-900">DINAS PENDIDIKAN DAN KEBUDAYAAN</div>
                  <div className="text-lg font-bold font-sans text-slate-950 tracking-tight leading-tight">SMA NEGERI 1 AMONGGEDO</div>
                  <div className="text-[10px] text-slate-700 font-mono">Alamat: Jl. Poros Amonggedo, Kec. Amonggedo, Kab. Konawe, Kode Pos 93452</div>
                </div>

                {/* Simulated School Logo Right */}
                <div className="w-16 h-16 border border-slate-400 flex items-center justify-center p-1 rounded">
                  <div className="text-[10px] text-center font-bold font-mono text-slate-800">SMAN 1 AMG</div>
                </div>
              </div>
              <div className="text-center mt-4">
                <h2 className="text-sm font-bold font-sans text-slate-950 uppercase tracking-wider underline">DOKUMEN ANALISIS CP & DEKONSTRUKSI TUJUAN PEMBELAJARAN</h2>
                <div className="text-[11px] text-slate-800 font-mono mt-1">TAHUN AJARAN 2026/2027</div>
              </div>
            </div>

            {/* SCREEN ONLY PERSISTENT WARNING */}
            {process.env.GEMINI_API_KEY === "MY_GEMINI_API_KEY" && (
              <div className="print:hidden bg-amber-500/10 border border-amber-500/30 p-4 rounded-2xl flex items-start space-x-3 text-amber-300">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-400" />
                <div className="text-xs space-y-1">
                  <p className="font-bold">Kunci API Gemini Belum Dikonfigurasi di Server</p>
                  <p className="text-amber-400/80 text-justify">
                    Aplikasi saat ini berjalan dalam model input manual. Fitur perumusan TP otomatis berbasis AI tidak aktif sampai Anda memasukkan <span className="font-mono text-amber-200">GEMINI_API_KEY</span> di panel <strong>Settings &gt; Secrets</strong> dalam antarmuka AI Studio Anda.
                  </p>
                </div>
              </div>
            )}

            {/* BENTO GRID ROW 1: TEACHER IDENTITAS & DATA MATA PELAJARAN (Hidden on Print) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:hidden">
              
              {/* PANEL 1: IDENTITAS GURU SMAN 1 AMONGGEDO */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-3xl rounded-full" />
                <div>
                  <div className="flex items-center space-x-2 mb-4">
                    <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                      <Database className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Identitas Rapor Guru</h3>
                  </div>

                  <div className="space-y-3 font-mono text-xs">
                    <div className="flex justify-between border-b border-slate-800/60 pb-2">
                      <span className="text-slate-500">NAMA GURU</span>
                      <span className="text-slate-100 font-bold">{activeTeacher.nama}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/60 pb-2">
                      <span className="text-slate-500">NIP</span>
                      <span className="text-slate-100">{activeTeacher.nip || "19850315 201102 2 005"}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/60 pb-2">
                      <span className="text-slate-500">GURU ID</span>
                      <span className="text-amber-400 font-bold">{activeTeacher.guruId}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/60 pb-2">
                      <span className="text-slate-500">FASE / KELAS</span>
                      <span className="text-slate-100">Fase {activeTeacher.fase} / Kelas {activeTeacher.kelas}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">MATPEL AKTIF</span>
                      <span className="text-slate-100 font-bold">{currentSubject?.nama || "Tidak terpilih"}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800/60">
                  <label className="block text-[11px] font-mono text-slate-500 uppercase mb-2">Ganti Mata Pelajaran Demo</label>
                  <select 
                    value={selectedSubjectId}
                    onChange={(e) => handleSubjectChange(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono transition"
                  >
                    {BSKAP_SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>{s.nama} (Fase {s.fase} - Kelas {s.kelas})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* PANEL 2: ELEMEN CP BSKAP 046/H/2025 DROPDOWN */}
              <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-4">
                    <div className="flex items-center space-x-2">
                      <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Database BSKAP 046/H/2025</h3>
                    </div>
                    <div className="text-slate-500 text-[10px] font-mono bg-slate-950 px-2 py-1 rounded border border-slate-850">
                      BSKAP Keputusan No. 046/H/2025
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1.5">Pilih Elemen CP</label>
                      <select 
                        value={selectedElemenId}
                        onChange={(e) => handleElemenChange(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono transition"
                      >
                        {currentSubject?.elemenList.map((e) => (
                          <option key={e.id} value={e.id}>{e.namaElemen}</option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-8 bg-slate-950 border border-slate-850 rounded-xl p-4">
                      <div className="text-[10px] font-mono text-amber-500/80 mb-1 uppercase tracking-wider">Bunyi Capaian Pembelajaran Elemen</div>
                      <p className="text-xs text-slate-300 leading-relaxed text-justify">
                        {activeElemen?.deskripsiCP || "Pilih elemen untuk memuat capaian pembelajaran."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/60 flex flex-wrap gap-2 text-[11px] text-slate-500 justify-between items-center">
                  <span className="font-mono">Fase {currentSubject?.fase} • Kelas {currentSubject?.kelas} • SMAN 1 Amonggedo</span>
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setShowSoloGuide(true)} 
                      className="text-amber-500/80 hover:text-amber-400 flex items-center gap-1 font-mono cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" /> Panduan SOLO Taxonomy
                    </button>
                    <button 
                      onClick={() => setShowDeepLearningGuide(true)} 
                      className="text-amber-500/80 hover:text-amber-400 flex items-center gap-1 font-mono cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" /> Deep Learning (3 Stages)
                    </button>
                  </div>
                </div>
              </div>

            </div>

            {/* POPUPS / GUIDES MODALS */}
            {showSoloGuide && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-lg w-full">
                  <h3 className="text-lg font-bold text-amber-400 mb-3 font-sans">Pedoman Kognitif: SOLO Taxonomy</h3>
                  <p className="text-xs text-slate-300 text-justify mb-4 leading-relaxed">
                    <strong>Structure of the Observed Learning Outcome (SOLO)</strong> membantu guru memetakan perkembangan tingkat pemahaman siswa secara hierarkis:
                  </p>
                  <div className="space-y-3 font-mono text-xs">
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-850">
                      <span className="text-amber-500 font-bold block mb-1">1. Unistructural</span>
                      <p className="text-slate-400 text-justify">Siswa fokus pada satu aspek sederhana dan terisolasi. Kata kerja: Menyebutkan, Mengidentifikasi, Menemukan.</p>
                    </div>
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-850">
                      <span className="text-amber-400 font-bold block mb-1">2. Multistructural</span>
                      <p className="text-slate-400 text-justify">Siswa mengenali beberapa aspek terpisah tetapi belum mengaitkannya secara utuh. Kata kerja: Menjelaskan beberapa sifat, Mendata, Mendaftar.</p>
                    </div>
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-850">
                      <span className="text-emerald-400 font-bold block mb-1">3. Relational (Mulai HOTS)</span>
                      <p className="text-slate-400 text-justify">Siswa mampu menghubungkan beberapa aspek membentuk pemahaman yang fungsional. Kata kerja: Membandingkan, Menganalisis sebab-akibat, Memecahkan masalah kompleks.</p>
                    </div>
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-850">
                      <span className="text-blue-400 font-bold block mb-1">4. Extended Abstract (HOTS Maksimal)</span>
                      <p className="text-slate-400 text-justify">Siswa mampu melakukan generalisasi konsep ke situasi baru atau prinsip baru. Kata kerja: Membuat hipotesis baru, Menilai secara kritis, Merumuskan model.</p>
                    </div>
                  </div>
                  <button onClick={() => setShowSoloGuide(false)} className="mt-5 w-full bg-slate-950 hover:bg-slate-800 text-amber-400 font-bold py-2 px-4 rounded-xl text-xs border border-slate-800 transition">
                    Tutup Panduan
                  </button>
                </div>
              </div>
            )}

            {showDeepLearningGuide && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-lg w-full">
                  <h3 className="text-lg font-bold text-amber-400 mb-3 font-sans">Metodologi Deep Learning (3 Stages)</h3>
                  <p className="text-xs text-slate-300 text-justify mb-4 leading-relaxed">
                    Kurikulum SMAN 1 Amonggedo mewajibkan perancangan materi pembelajaran menembus 3 tahapan pemahaman mendalam:
                  </p>
                  <div className="space-y-4 font-mono text-xs">
                    <div className="flex items-start space-x-3">
                      <div className="bg-amber-500/10 text-amber-500 font-bold p-2 rounded-lg text-xs font-mono">1</div>
                      <div>
                        <span className="text-slate-200 font-bold block">Memahami (Understand)</span>
                        <p className="text-slate-400 text-justify mt-1">Membangun pemahaman konsep mendalam lewat diskusi kritis, pertanyaan pemantik, dan penelusuran secara mandiri.</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="bg-emerald-500/10 text-emerald-400 font-bold p-2 rounded-lg text-xs font-mono">2</div>
                      <div>
                        <span className="text-slate-200 font-bold block">Mengaplikasikan (Apply)</span>
                        <p className="text-slate-400 text-justify mt-1">Mendorong siswa menerapkan pengetahuan barunya ke masalah nyata secara kontekstual melalui studi kasus lokal atau proyek lapangan.</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="bg-blue-500/10 text-blue-400 font-bold p-2 rounded-lg text-xs font-mono">3</div>
                      <div>
                        <span className="text-slate-200 font-bold block">Merefleksikan (Reflect)</span>
                        <p className="text-slate-400 text-justify mt-1">Siswa mengulas kembali proses berpikir mereka secara objektif melalui jurnal refleksi individu dan evaluasi tim yang jujur.</p>
                      </div>
                    </div>
                  </div>
                  <button onClick={() => setShowDeepLearningGuide(false)} className="mt-5 w-full bg-slate-950 hover:bg-slate-800 text-amber-400 font-bold py-2 px-4 rounded-xl text-xs border border-slate-800 transition">
                    Tutup Panduan
                  </button>
                </div>
              </div>
            )}

            {/* ROW 2: AI ASSISTANT DECONSTRUCTION & MANUAL FORM (Hidden on Print) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
              
              {/* AI DECONSTRUCTION ASSISTANT PANEL */}
              <div className="lg:col-span-7 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/[0.02] blur-3xl rounded-full pointer-events-none" />
                
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-2">
                      <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                        <Cpu className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Rancangan Otomatis AI Gemini</h3>
                    </div>
                    <span className="bg-amber-500/10 text-amber-400 text-[9px] font-mono px-2 py-0.5 rounded border border-amber-500/20">
                      Server-Side Proxy
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 text-justify leading-relaxed mb-4">
                    Gunakan kecerdasan buatan Gemini 3.5 Flash untuk mendekonstruksi deskripsi CP elemen di atas menjadi beberapa Tujuan Pembelajaran terstruktur, lengkap dengan lingkup materi, saran JP, tingkat SOLO kognitif, dan target ATP.
                  </p>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1.5">Catatan Khusus Guru (Opsional)</label>
                      <textarea
                        value={aiInstructions}
                        onChange={(e) => setAiInstructions(e.target.value)}
                        placeholder="Contoh: 'Terapkan studi kasus lokal Sulawesi Tenggara, dan tekankan pada level Relational.'"
                        className="w-full h-20 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-700 transition resize-none"
                      />
                    </div>

                    {isAiGenerating && (
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 flex items-center space-x-4">
                        <RefreshCw className="w-6 h-6 text-amber-500 animate-spin flex-shrink-0" />
                        <div>
                          <div className="text-xs font-mono font-bold text-amber-400 animate-pulse">Menghasilkan dengan Gemini AI...</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">{aiGenerationStep}</div>
                        </div>
                      </div>
                    )}

                    {aiError && (
                      <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl flex items-start space-x-2 text-rose-300">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
                        <span className="text-xs font-mono">{aiError}</span>
                      </div>
                    )}

                    {/* AI Generated Preview Panel */}
                    {aiGeneratedPreview.length > 0 && (
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 space-y-3">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                          <span className="text-xs font-mono text-amber-400 font-bold">Preview Hasil Rumusan AI:</span>
                          <span className="text-[10px] text-slate-500 font-mono">{aiGeneratedPreview.length} TP Terbentuk</span>
                        </div>

                        <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                          {aiGeneratedPreview.map((tp, i) => (
                            <div key={i} className="bg-slate-900 p-2.5 rounded-lg border border-slate-850 text-xs">
                              <div className="flex justify-between font-mono text-[10px] text-slate-500 mb-1">
                                <span>TP-AI #{i+1} • {tp.tingkatSOLO}</span>
                                <span className="text-amber-400">{tp.alokasiWaktu} JP • {tp.semester}</span>
                              </div>
                              <p className="text-slate-200 text-justify"><strong>TP:</strong> {tp.tpText}</p>
                              <p className="text-slate-400 text-justify mt-1"><strong>Materi:</strong> {tp.lingkupMateri}</p>
                              <p className="text-slate-500 text-[10px] text-justify mt-1 italic"><strong>Alur ATP:</strong> {tp.atpText}</p>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2">
                          <button
                            onClick={discardAiPreview}
                            className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 py-2 rounded-xl text-xs font-mono transition cursor-pointer"
                          >
                            BATALKAN
                          </button>
                          <button
                            onClick={() => applyAiGenerated(false)}
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 py-2 rounded-xl text-xs font-mono font-bold transition cursor-pointer"
                          >
                            TERAPKAN TP AI
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {aiGeneratedPreview.length === 0 && (
                  <button
                    onClick={handleAiDeconstruct}
                    disabled={isAiGenerating || !activeElemen}
                    className="mt-6 w-full bg-slate-950 hover:bg-slate-900 border border-amber-500/40 text-amber-400 hover:text-amber-300 font-mono font-bold py-3 rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-pointer"
                  >
                    <Cpu className="w-4 h-4" />
                    <span>RANCANG TP DENGAN GEMINI AI</span>
                  </button>
                )}
              </div>

              {/* MANUAL TP CREATOR FORM */}
              <div id="dekonstruksi-form" className="lg:col-span-5 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                <form onSubmit={handleSaveTp} className="space-y-4">
                  <div className="flex items-center space-x-2 mb-2">
                    <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                      <ListTodo className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">
                      {editingTpId ? "Edit Rincian TP" : "Perumusan TP Manual"}
                    </h3>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Rumusan Kalimat Tujuan Pembelajaran (TP)</label>
                    <input
                      type="text"
                      value={formState.tpText || ""}
                      onChange={(e) => handleFormChange("tpText", e.target.value)}
                      placeholder="Mulai dengan Kata Kerja Operasional..."
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 transition"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Lingkup Materi / Konten Utama</label>
                    <input
                      type="text"
                      value={formState.lingkupMateri || ""}
                      onChange={(e) => handleFormChange("lingkupMateri", e.target.value)}
                      placeholder="Materi pokok pembelajaran..."
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 transition"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Alokasi JP</label>
                      <input
                        type="number"
                        value={formState.alokasiWaktu || 4}
                        onChange={(e) => handleFormChange("alokasiWaktu", parseInt(e.target.value) || 0)}
                        min={1}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono transition"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Semester</label>
                      <select
                        value={formState.semester || "Ganjil"}
                        onChange={(e) => handleFormChange("semester", e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono transition"
                      >
                        <option value="Ganjil">Ganjil</option>
                        <option value="Genap">Genap</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Tingkat SOLO Taxonomy</label>
                      <select
                        value={formState.tingkatSOLO || "Unistructural"}
                        onChange={(e) => handleFormChange("tingkatSOLO", e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono transition text-amber-400"
                      >
                        <option value="Unistructural">Unistructural (Pemahaman Dasar)</option>
                        <option value="Multistructural">Multistructural (Multi-aspek Terpisah)</option>
                        <option value="Relational">Relational (Pemahaman Konseptual Terstruktur)</option>
                        <option value="Extended Abstract">Extended Abstract (Generalisasi / HOTS)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1">Target Alur Tujuan Pembelajaran (ATP)</label>
                    <input
                      type="text"
                      value={formState.atpText || ""}
                      onChange={(e) => handleFormChange("atpText", e.target.value)}
                      placeholder="Jembatan penghubung alur materi berikutnya..."
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 transition"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    {editingTpId && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="w-1/3 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-400 py-2.5 rounded-xl text-xs font-mono transition cursor-pointer"
                      >
                        BATAL
                      </button>
                    )}
                    <button
                      type="submit"
                      className="flex-grow bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold font-mono py-2.5 rounded-xl text-xs transition cursor-pointer"
                    >
                      {editingTpId ? "TERAPKAN PERUBAHAN" : "SIMPAN TP BARU"}
                    </button>
                  </div>
                </form>
              </div>

            </div>

            {/* ROW 3: VISUAL ANALYSIS ANALYTICS DASHBOARD */}
            {tpList.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
                
                {/* RECHARTS PIE CHART: SOLO TAXONOMY PROPORTION */}
                <div className="lg:col-span-4 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400 mb-4 flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-amber-500" /> Proporsi SOLO Taxonomy
                    </h3>
                    
                    <div className="w-full h-48 flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={getSoloStats()}
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={70}
                            paddingAngle={4}
                            dataKey="value"
                          >
                            {getSoloStats().map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <ChartTooltip 
                            contentStyle={{ backgroundColor: "#020617", border: "1px solid #1e293b", borderRadius: "10px" }}
                            itemStyle={{ color: "#f1f5f9" }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="space-y-2 mt-4">
                    {getSoloStats().map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs font-mono">
                        <div className="flex items-center space-x-2">
                          <span className="w-3 h-3 rounded" style={{ backgroundColor: entry.color }} />
                          <span className="text-slate-300">{entry.name}</span>
                        </div>
                        <span className="text-slate-100 font-bold">{entry.value} TP ({entry.percentage}%)</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* RECHARTS BAR CHART: JP ALOKASI PER SEMESTER */}
                <div className="lg:col-span-5 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400 mb-4 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-500" /> Akumulasi JP per Semester
                    </h3>
                    
                    <div className="w-full h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={getSemesterJPStats()}>
                          <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                          <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                          <ChartTooltip 
                            contentStyle={{ backgroundColor: "#020617", border: "1px solid #1e293b", borderRadius: "10px" }}
                            itemStyle={{ color: "#f1f5f9" }}
                          />
                          <Bar dataKey="JP" radius={[8, 8, 0, 0]} barSize={40} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-4 text-center font-mono text-xs">
                    <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                      <span className="text-slate-500 block">SEM. GANJIL</span>
                      <span className="text-amber-400 font-bold text-base">{getSemesterJPStats()[0].JP} JP</span>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                      <span className="text-slate-500 block">SEM. GENAP</span>
                      <span className="text-emerald-400 font-bold text-base">{getSemesterJPStats()[1].JP} JP</span>
                    </div>
                  </div>
                </div>

                {/* BENTO STATISTICS PANEL CARDS */}
                <div className="lg:col-span-3 grid grid-cols-1 gap-4">
                  
                  <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 flex items-center space-x-4">
                    <div className="bg-amber-500/10 p-3 rounded-xl text-amber-400">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Total TP Dirumuskan</span>
                      <span className="text-2xl font-bold font-mono text-slate-100">{tpList.length} TP</span>
                    </div>
                  </div>

                  <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 flex items-center space-x-4">
                    <div className="bg-emerald-500/10 p-3 rounded-xl text-emerald-400">
                      <RefreshCw className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Akumulasi JP Rencana</span>
                      <span className="text-2xl font-bold font-mono text-emerald-400">{totalJP} JP</span>
                    </div>
                  </div>

                  <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 flex items-center space-x-4">
                    <div className="bg-blue-500/10 p-3 rounded-xl text-blue-400">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Rasio Kognitif HOTS</span>
                      <span className="text-2xl font-bold font-mono text-blue-400">{hotsPercentage}%</span>
                    </div>
                  </div>

                </div>

              </div>
            )}

            {/* ROW 4: INTERACTIVE SUMMARY TABLE (PRISTINE LAYOUT FOR PRINT & SCREEN) */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 print:bg-transparent print:border-none print:p-0">
              
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 print:hidden">
                <div className="flex items-center space-x-2">
                  <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                    <LayoutDashboard className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Tabel Ringkasan Analisis & ATP</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button 
                    onClick={handlePrint}
                    className="bg-slate-950 hover:bg-slate-800 border border-slate-850 hover:border-amber-500/30 text-slate-300 font-bold font-mono text-xs px-4 py-2 rounded-xl flex items-center space-x-2 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>CETAK DOKUMEN</span>
                  </button>
                  <button 
                    onClick={handleExportBackup}
                    className="bg-slate-950 hover:bg-slate-800 border border-slate-850 hover:border-amber-500/30 text-slate-300 font-bold font-mono text-xs px-4 py-2 rounded-xl flex items-center space-x-2 transition cursor-pointer"
                    title="Simpan cadangan berkas analisis-cp.json fisik"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>UNDUH BACKUP</span>
                  </button>
                  <label className="bg-slate-950 hover:bg-slate-800 border border-slate-850 hover:border-amber-500/30 text-slate-300 font-bold font-mono text-xs px-4 py-2 rounded-xl flex items-center space-x-2 transition cursor-pointer select-none">
                    <Upload className="w-3.5 h-3.5" />
                    <span>IMPOR BACKUP</span>
                    <input 
                      type="file" 
                      accept=".json" 
                      onChange={handleImportBackup} 
                      className="hidden" 
                    />
                  </label>
                </div>
              </div>

              {/* TABLE ELEMENT */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-800/80 text-left text-xs print:border-slate-900">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800/80 font-mono text-[10px] tracking-wider uppercase print:bg-transparent print:text-slate-950 print:border-b-2 print:border-slate-900">
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-12 text-center">No</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-32">Elemen CP</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900">Rumusan Kalimat TP</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-44">Lingkup Materi</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-32 text-center">SOLO Taxonomy</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-16 text-center">JP</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-16 text-center">SMT</th>
                      <th className="p-3 border-r border-slate-800/80 print:border-slate-900 w-36">Alur ATP</th>
                      <th className="p-3 text-center print:hidden w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tpList.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-500 font-mono italic print:text-slate-900">
                          Belum ada Tujuan Pembelajaran yang dirumuskan. Gunakan asisten AI Gemini di atas atau isi form manual untuk mendekonstruksi CP.
                        </td>
                      </tr>
                    ) : (
                      tpList.map((tp, idx) => {
                        const subject = BSKAP_SUBJECTS.find((s) => s.id === selectedSubjectId);
                        const elemen = subject?.elemenList.find((e) => e.id === tp.elemenId);
                        
                        return (
                          <tr 
                            key={tp.id} 
                            className="border-b border-slate-850 hover:bg-slate-900/40 transition print:hover:bg-transparent print:border-b print:border-slate-900 print:text-slate-950 break-inside-avoid-page"
                          >
                            <td className="p-3 border-r border-slate-850 text-center font-mono text-slate-400 print:border-slate-900 print:text-slate-950">
                              {idx + 1}
                            </td>
                            <td className="p-3 border-r border-slate-850 font-bold font-mono text-[10px] text-amber-500/95 print:border-slate-900 print:text-slate-950">
                              {elemen?.namaElemen || "Umum"}
                            </td>
                            <td className="p-3 border-r border-slate-850 font-sans leading-relaxed text-justify print:border-slate-900">
                              {tp.tpText}
                            </td>
                            <td className="p-3 border-r border-slate-850 font-medium font-mono text-[11px] text-slate-300 print:border-slate-900 print:text-slate-950">
                              {tp.lingkupMateri}
                            </td>
                            <td className="p-3 border-r border-slate-850 text-center print:border-slate-900">
                              <span className={`inline-block text-[9px] font-mono px-2 py-0.5 rounded border print:border-none print:p-0 ${
                                tp.tingkatSOLO === "Unistructural" ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
                                tp.tingkatSOLO === "Multistructural" ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" :
                                tp.tingkatSOLO === "Relational" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
                                "bg-blue-500/10 text-blue-400 border-blue-500/20"
                              }`}>
                                {tp.tingkatSOLO}
                              </span>
                            </td>
                            <td className="p-3 border-r border-slate-850 text-center font-mono font-bold text-slate-200 print:border-slate-900 print:text-slate-950">
                              {tp.alokasiWaktu}
                            </td>
                            <td className="p-3 border-r border-slate-850 text-center font-mono text-slate-300 print:border-slate-900 print:text-slate-950">
                              {tp.semester}
                            </td>
                            <td className="p-3 border-r border-slate-850 font-sans text-[11px] text-slate-400 leading-normal text-justify print:border-slate-900 print:text-slate-950">
                              {tp.atpText || "-"}
                            </td>
                            
                            {/* Actions Column (Hidden on print) */}
                            <td className="p-3 text-center print:hidden">
                              <div className="flex justify-center items-center space-x-1.5">
                                <button
                                  onClick={() => moveTp(idx, "up")}
                                  disabled={idx === 0}
                                  className="p-1 bg-slate-950 hover:bg-slate-850 disabled:opacity-30 rounded text-slate-400 transition"
                                  title="Geser Naik"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => moveTp(idx, "down")}
                                  disabled={idx === tpList.length - 1}
                                  className="p-1 bg-slate-950 hover:bg-slate-850 disabled:opacity-30 rounded text-slate-400 transition"
                                  title="Geser Turun"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleEditClick(tp)}
                                  className="p-1 bg-slate-950 hover:bg-amber-500/20 rounded text-amber-500 transition"
                                  title="Edit"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTp(tp.id)}
                                  className="p-1 bg-slate-950 hover:bg-rose-500/20 rounded text-rose-500 transition"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* PRISTINE PRINT-ONLY DEEP LEARNING (Understand, Apply, Reflect) SUMMARY & SIGNATURES */}
              <div className="hidden print:block mt-8 text-xs break-inside-avoid-page">
                <div className="border border-slate-900 p-4 rounded mb-6 text-justify">
                  <div className="font-sans font-bold text-slate-950 mb-2 uppercase tracking-wide">Penerapan Program Deep Learning SMAN 1 Amonggedo</div>
                  <p className="text-[11px] text-slate-800 leading-relaxed mb-3">
                    Setiap Tujuan Pembelajaran (TP) yang dirumuskan dalam dokumen resmi ini wajib divalidasi dan diimplementasikan melalui metodologi 3-Tahap Pembelajaran Mendalam (Deep Learning SMAN 1 Amonggedo):
                  </p>
                  <div className="grid grid-cols-3 gap-4 font-sans text-[10px] text-slate-800">
                    <div>
                      <strong>1. Memahami (Understand):</strong> Siswa didorong membangun pemahaman konsep esensial secara kritis dan bermakna lewat pertanyaan pemantik dan eksplorasi.
                    </div>
                    <div>
                      <strong>2. Mengaplikasikan (Apply):</strong> Siswa ditantang menerapkan konsep pengetahuan baru ke dalam studi kasus nyata lingkungan lokal Konawe secara kontekstual.
                    </div>
                    <div>
                      <strong>3. Merefleksikan (Reflect):</strong> Siswa melatih kesadaran kognitif mandiri melalui evaluasi proses pemecahan masalah dan jurnal refleksi diri yang jujur.
                    </div>
                  </div>
                </div>

                {/* SIGNATURE AREA (break safety applied) */}
                <div className="grid grid-cols-2 gap-12 mt-12 print:break-inside-avoid">
                  <div className="text-center">
                    <div className="text-slate-950 font-sans mb-1">Mengetahui,</div>
                    <div className="text-slate-950 font-sans font-bold">Kepala SMAN 1 Amonggedo</div>
                    <div className="h-20" />
                    <div className="text-slate-950 font-sans font-bold underline">Dra. Hj. Ratna, M.Pd.</div>
                    <div className="text-[10px] text-slate-700 font-mono">NIP. 19740512 200003 2 004</div>
                  </div>

                  <div className="text-center">
                    <div className="text-slate-950 font-sans mb-1">Amonggedo, {new Date().toLocaleDateString("id-ID", { year: 'numeric', month: 'long', day: 'numeric' })}</div>
                    <div className="text-slate-950 font-sans font-bold">Guru Mata Pelajaran</div>
                    <div className="h-20" />
                    <div className="text-slate-950 font-sans font-bold underline">{activeTeacher.nama}</div>
                    <div className="text-[10px] text-slate-700 font-mono">NIP/NUPTK: {activeTeacher.nip || "-"}</div>
                  </div>
                </div>
              </div>

            </div>

            {/* ROW 5: CLOUD GOOGLE DRIVE INTEGRATION LOGGER & RECENT SARAN (Hidden on Print) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:hidden">
              
              {/* GOOGLE DRIVE SYNC LOGGER PANEL */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center space-x-2 mb-4">
                    <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                      <Cloud className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Log Aktivitas Sinkronisasi Google Drive</h3>
                  </div>

                  <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 h-48 overflow-y-auto space-y-2 font-mono text-[10px]">
                    {syncLogs.length === 0 ? (
                      <div className="text-slate-600 text-center py-16 italic">Belum ada aktivitas sinkronisasi.</div>
                    ) : (
                      syncLogs.map((log, idx) => (
                        <div key={idx} className="flex items-start space-x-2">
                          <span className="text-slate-500 flex-shrink-0">[{log.timestamp}]</span>
                          <span className={
                            log.type === "success" ? "text-emerald-400" :
                            log.type === "error" ? "text-rose-400 font-bold" :
                            "text-slate-300"
                          }>
                            {log.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-4 text-[10px] text-slate-500 font-mono leading-relaxed text-justify bg-slate-950/40 p-3 rounded-lg border border-slate-850/60">
                  <strong>Pemberitahuan Sinkronisasi:</strong> Seluruh berkas analisis Anda disimpan dalam format JSON terstruktur di My Drive guru pada path <code className="text-amber-400/80 bg-slate-950 px-1 rounded">/siModArO-Database/{activeTeacher.guruId}/analisis-cp.json</code>. Status terkoneksi menjamin data Anda tidak hilang meskipun cache peramban dibersihkan.
                </div>
              </div>

              {/* COMMENTS AND SARAN FIREBASE SIMULATOR PANEL */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center space-x-2 mb-4">
                    <div className="bg-amber-500/10 p-1.5 rounded-lg text-amber-400">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-mono uppercase tracking-wider text-amber-400">Saran & Masukan Antar Guru</h3>
                  </div>

                  {/* Feedback inputs */}
                  <form onSubmit={handleCommentSubmit} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="Bagikan masukan, kritik, atau saran untuk RPP/ATP..."
                      className="flex-grow bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 transition"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingComment || !newCommentText.trim()}
                      className="bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 text-slate-950 px-4 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>KIRIM</span>
                    </button>
                  </form>

                  {/* Comments Wall list */}
                  <div className="bg-slate-950 border border-slate-850 rounded-xl p-3 h-32 overflow-y-auto space-y-2.5">
                    {comments.length === 0 ? (
                      <div className="text-slate-600 text-center py-10 text-xs font-mono italic">Belum ada saran terkirim. Jadilah yang pertama memberikan masukan!</div>
                    ) : (
                      comments.slice().reverse().map((c) => (
                        <div key={c.id} className="text-xs border-b border-slate-900 pb-2 last:border-0 last:pb-0">
                          <div className="flex justify-between font-mono text-[9px] text-slate-500 mb-0.5">
                            <span className="text-amber-500 font-bold">{c.namaGuru} ({c.guruId})</span>
                            <span>{new Date(c.timestamp).toLocaleDateString("id-ID")}</span>
                          </div>
                          <p className="text-slate-300 text-justify font-sans">{c.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-4 text-[10px] text-slate-500 font-mono text-center">
                  Log saran terhubung langsung ke Firebase Firestore <code className="text-emerald-500/85">saran_komentar</code>.
                </div>
              </div>

            </div>

          </main>

          {/* FOOTER BAR (Hidden on print) */}
          <footer className="bg-slate-900/30 border-t border-slate-900 mt-12 py-6 px-4 text-center text-xs text-slate-500 font-mono print:hidden">
            <div className="max-w-7xl mx-auto space-y-2">
              <p>© 2026 Kurikulum Merdeka Terintegrasi - SMA Negeri 1 Amonggedo.</p>
              <p className="text-[10px]">siModArO - Aplikasi Rencana Pelaksanaan Pembelajaran &amp; Kaldik Berbasis SOLO Taxonomy.</p>
            </div>
          </footer>

        </div>
      )}

    </div>
  );
}
