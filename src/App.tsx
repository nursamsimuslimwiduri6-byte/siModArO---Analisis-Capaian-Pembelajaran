import React, { useState, useEffect } from "react";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip as ChartTooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from "recharts";
import { 
  Cloud, Check, AlertCircle, FileText, Download, Trash2, Edit3, Send, Cpu, Printer, Lock, Key, 
  CheckCircle, RefreshCw, ChevronRight, HelpCircle, Eye, Save, ListTodo, GraduationCap, 
  LayoutDashboard, Database, Info, MessageSquare, BookOpen, ExternalLink, Plus, X, Calendar
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import { CPElement, TPItem, TeacherProfile, SyncLog, SaranKomentar } from "./types";
import { 
  initAuth, 
  googleSignIn, 
  googleSignOut, 
  getOrCreateGuruFolder, 
  saveFileToFolder, 
  findFileInFolder, 
  readFileContent, 
  fetchAdminDatabaseCP 
} from "./lib/googleDrive";
import { User } from "firebase/auth";

// Fallback Memory Storage in case localStorage is blocked in sandbox iframe
const memoryStorage: Record<string, string> = {};
const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn("localStorage.getItem diblokir oleh sandbox iframe:", e);
      return memoryStorage[key] || null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn("localStorage.setItem diblokir oleh sandbox iframe:", e);
      memoryStorage[key] = value;
    }
  }
};

export default function App() {
  // Auth & Core Lock States
  const [guruId, setGuruId] = useState<string>("");
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const [activeTeacher, setActiveTeacher] = useState<TeacherProfile | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  
  // Google Drive Credentials
  const [gdriveUser, setGdriveUser] = useState<User | null>(null);
  const [gdriveToken, setGdriveToken] = useState<string | null>(null);
  const [isIframeBlocked, setIsIframeBlocked] = useState<boolean>(
    typeof window !== "undefined" && window.self !== window.top
  );

  // Profile Form State (used when creating a profile for the first time)
  const [showProfileSetup, setShowProfileSetup] = useState<boolean>(false);
  const [profileForm, setProfileForm] = useState({
    nama: "",
    nip: "",
    mataPelajaranId: "Kimia",
    fase: "E" as "E" | "F",
    kelas: "X"
  });

  // Curriculum Data States
  const [activeElemenList, setActiveElemenList] = useState<CPElement[]>([]);
  const [selectedElemenId, setSelectedElemenId] = useState<string>("");
  const [activeElemen, setActiveElemen] = useState<CPElement | null>(null);
  const [isManualInput, setIsManualInput] = useState<boolean>(false);

  // Manual CP Input Fields
  const [manualElemenName, setManualElemenName] = useState<string>("");
  const [manualCpText, setManualCpText] = useState<string>("");

  // TP Form and Analysis Data States
  const [tpList, setTpList] = useState<TPItem[]>([]);
  const [editingTpId, setEditingTpId] = useState<string | null>(null);
  const [formState, setFormState] = useState<Partial<TPItem>>({
    tpText: "",
    lingkupMateri: "",
    alokasiWaktu: 4,
    semester: "Ganjil",
    tingkatSOLO: "Unistructural",
    atpText: "",
    iktpList: [""]
  });

  // AI & Generation States
  const [customInstructions, setCustomInstructions] = useState<string>("");
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Cloud Synchronization & System Log States
  const [syncStatus, setSyncStatus] = useState<"connected" | "syncing" | "out-of-sync" | "error">("out-of-sync");
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Suggestions & feedback state
  const [comments, setComments] = useState<SaranKomentar[]>([]);
  const [newCommentText, setNewCommentText] = useState<string>("");
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);

  // Pedagogical Guidelines Expanders
  const [showSoloGuide, setShowSoloGuide] = useState<boolean>(false);
  const [showDeepLearningGuide, setShowDeepLearningGuide] = useState<boolean>(false);

  // Technical Logger
  const addLog = (message: string, type: "info" | "success" | "error" = "info") => {
    const timestamp = new Date().toLocaleTimeString();
    setSyncLogs((prev) => [{ timestamp, message, type }, ...prev.slice(0, 49)]);
  };

  // 1. Initial Access Control & GuruID Detection
  useEffect(() => {
    const checkAccess = () => {
      // Priority 1: Read GuruID from URL Query params
      const params = new URLSearchParams(window.location.search);
      let idParam = params.get("guruId") || params.get("guruid");

      // Priority 2: Safe fallback to LocalStorage/MemoryStorage
      if (!idParam) {
        idParam = safeLocalStorage.getItem("guru_id_session");
      }

      // Priority 3: Bypass using standard dev ID if in development or if specifically requested
      if (!idParam) {
        const hostname = window.location.hostname;
        if (hostname === "localhost" || hostname.includes("ais-dev") || hostname.includes("run.app")) {
          idParam = "GURU-AM-60DE2";
          addLog("Mendeteksi Lingkungan Pengembangan/Dev. Bypass otomatis dengan GURU-AM-60DE2.", "info");
        }
      }

      if (idParam) {
        setGuruId(idParam);
        setIsLocked(false);
        safeLocalStorage.setItem("guru_id_session", idParam);
        addLog(`Akses diizinkan. GuruID '${idParam}' aktif.`, "success");
      } else {
        setIsLocked(true);
        addLog("Akses diblokir. Tidak ada GuruID yang terdeteksi.", "error");
      }
    };

    checkAccess();

    // Listen to parent Portal Hub messages
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "SET_GURUID") {
        const receivedId = event.data.guruId;
        if (receivedId) {
          setGuruId(receivedId);
          setIsLocked(false);
          safeLocalStorage.setItem("guru_id_session", receivedId);
          addLog(`Akses diizinkan dari Portal Hub. GuruID '${receivedId}' aktif.`, "success");
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // 2. Google Drive Authentication Initializer
  useEffect(() => {
    if (isLocked || !guruId) return;

    const unsubscribe = initAuth(
      async (user, token) => {
        setGdriveUser(user);
        setGdriveToken(token);
        addLog(`Autentikasi Google berhasil: ${user.email}`, "success");
        await handleSync(token, guruId);
      },
      () => {
        setGdriveUser(null);
        setGdriveToken(null);
        setSyncStatus("out-of-sync");
        addLog("Silakan hubungkan Google Drive Anda untuk memulai sinkronisasi data kurikulum.", "info");
      }
    );

    return () => unsubscribe();
  }, [isLocked, guruId]);

  // Load CP data dynamically once active teacher profile is loaded
  useEffect(() => {
    if (gdriveToken && activeTeacher) {
      loadSubjectDatabase(gdriveToken, activeTeacher);
    }
  }, [gdriveToken, activeTeacher]);

  // Handle active elements selection changes
  useEffect(() => {
    if (activeElemenList.length > 0) {
      const selected = activeElemenList.find(e => e.id === selectedElemenId) || activeElemenList[0];
      setActiveElemen(selected);
      if (selected && !selectedElemenId) {
        setSelectedElemenId(selected.id);
      }
    } else {
      setActiveElemen(null);
    }
  }, [selectedElemenId, activeElemenList]);

  // 3. Sync Data logic (Profile & Analysis files specific to Mapel, Fase, Kelas)
  const handleSync = async (token: string, currentGuruId: string) => {
    setSyncStatus("syncing");
    addLog("Melakukan negosiasi konektivitas Google Drive...", "info");
    try {
      const folderId = await getOrCreateGuruFolder(token, currentGuruId);
      
      // Load or Create profile: identitas.json
      const identitasFileName = "identitas.json";
      const profileFileId = await findFileInFolder(token, identitasFileName, folderId);
      
      let profile: TeacherProfile | null = null;
      if (profileFileId) {
        addLog("Memuat profil guru dari berkas 'identitas.json'...", "info");
        const data = await readFileContent(token, profileFileId);
        if (data && data.guruId === currentGuruId) {
          profile = data;
          setActiveTeacher(data);
          addLog(`Profil Guru '${data.nama}' berhasil dimuat dari Google Drive SMAN 1 Amonggedo.`, "success");
        }
      }

      if (!profile) {
        addLog("Profil 'identitas.json' belum ada. Menampilkan form inisialisasi profil baru.", "info");
        setShowProfileSetup(true);
        setSyncStatus("connected");
        return;
      }

      // Load specific analysis file for this subject/phase/class
      const cleanMapel = profile.mataPelajaranId.replace(/\s+/g, "_");
      const filename = `analisis-cp_${cleanMapel}_${profile.fase}_${profile.kelas}.json`;
      const analysisFileId = await findFileInFolder(token, filename, folderId);

      if (analysisFileId) {
        addLog(`Memuat data analisis dari berkas '${filename}'...`, "info");
        const analysisData = await readFileContent(token, analysisFileId);
        if (Array.isArray(analysisData)) {
          setTpList(analysisData);
          addLog(`Berhasil memuat ${analysisData.length} entri analisis CP & Tujuan Pembelajaran dari Drive.`, "success");
        }
      } else {
        setTpList([]);
        addLog(`Berkas '${filename}' belum ada di Drive. Memulai dokumen analisis baru.`, "info");
      }

      // Load comments
      await loadSaran();
      
      setSyncStatus("connected");
      // Log login session
      await logSessionOnServer(currentGuruId, profile.nama, "LOGIN_DRIVE");
    } catch (err: any) {
      console.error("Gagal sinkronisasi Drive:", err);
      setSyncStatus("error");
      addLog(`Sinkronisasi Google Drive gagal: ${err.message}`, "error");
    }
  };

  // Google Sign-In Trigger
  const handleConnectDrive = async () => {
    try {
      addLog("Membuka jendela popup Google Sign-In...", "info");
      const result = await googleSignIn();
      if (result) {
        setGdriveUser(result.user);
        setGdriveToken(result.accessToken);
        addLog(`Berhasil terhubung ke akun Google: ${result.user.email}`, "success");
        await handleSync(result.accessToken, guruId);
      }
    } catch (e: any) {
      console.error(e);
      addLog(`Koneksi Google Drive dibatalkan atau diblokir sandbox: ${e.message}`, "error");
      setIsIframeBlocked(true);
    }
  };

  // Profile Setup Submit
  const handleSaveProfileSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gdriveToken || !guruId) return;

    setIsSaving(true);
    addLog("Sedang menyimpan profil baru 'identitas.json' ke Google Drive...", "info");
    try {
      const folderId = await getOrCreateGuruFolder(gdriveToken, guruId);
      const newProfile: TeacherProfile = {
        guruId,
        nama: profileForm.nama,
        nip: profileForm.nip || undefined,
        mataPelajaranId: profileForm.mataPelajaranId,
        fase: profileForm.fase,
        kelas: profileForm.kelas
      };

      await saveFileToFolder(gdriveToken, folderId, "identitas.json", newProfile);
      setActiveTeacher(newProfile);
      setShowProfileSetup(false);
      addLog(`Profil guru '${newProfile.nama}' berhasil disimpan di Drive!`, "success");

      // Now load the dynamic CP for this newly set profile
      await loadSubjectDatabase(gdriveToken, newProfile);
      setSyncStatus("connected");
    } catch (err: any) {
      addLog(`Gagal menyimpan profil: ${err.message}`, "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Load subject dynamic CP database from shared folder or manual fallback
  const loadSubjectDatabase = async (token: string, profile: TeacherProfile) => {
    try {
      addLog(`Mencoba memuat berkas CP untuk Mapel: '${profile.mataPelajaranId}' Fase ${profile.fase} Kelas ${profile.kelas}...`, "info");
      setIsManualInput(false);
      const data = await fetchAdminDatabaseCP(token, profile.mataPelajaranId, profile.fase, profile.kelas);
      
      if (data && data.elemenList) {
        setActiveElemenList(data.elemenList);
        addLog(`Database CP resmi dari Admin Folder berhasil dimuat! Terdeteksi ${data.elemenList.length} elemen CP.`, "success");
      } else {
        throw new Error("Format berkas database CP tidak valid.");
      }
    } catch (err: any) {
      console.warn("Gagal memuat database CP resmi:", err);
      setIsManualInput(true);
      setActiveElemenList([]);
      addLog(`Database CP belum diunggah oleh Admin. Mengaktifkan formulir input manual & AI generator fallback.`, "info");
    }
  };

  // Add Manual Elemen to dynamic list
  const handleAddManualElemen = () => {
    if (!manualElemenName.trim() || !manualCpText.trim()) {
      alert("Nama Elemen dan Kalimat CP wajib diisi!");
      return;
    }

    const newElemen: CPElement = {
      id: `manual-el-${Date.now()}`,
      namaElemen: manualElemenName.trim(),
      deskripsiCP: manualCpText.trim()
    };

    setActiveElemenList((prev) => [...prev, newElemen]);
    setSelectedElemenId(newElemen.id);
    setManualElemenName("");
    setManualCpText("");
    addLog(`Menambahkan elemen manual: ${newElemen.namaElemen}`, "success");
  };

  // Remove manual elemen
  const handleRemoveManualElemen = (id: string) => {
    setActiveElemenList((prev) => prev.filter(e => e.id !== id));
    setTpList((prev) => prev.filter(tp => tp.elemenId !== id));
    addLog("Menghapus elemen CP manual dan seluruh Tujuan Pembelajaran yang terikat dengannya.", "info");
  };

  // Save analysis to user's specific Drive file
  const handleSaveToDrive = async () => {
    if (!gdriveToken || !guruId || !activeTeacher) {
      addLog("Koneksi Google Drive belum aktif atau profil tidak ditemukan. Data disimpan di LocalStorage.", "error");
      // Fallback local save
      try {
        localStorage.setItem(`analisis_local_${guruId}`, JSON.stringify(tpList));
        addLog("Data disimpan secara lokal di browser Anda.", "success");
      } catch (e) {}
      return;
    }

    setIsSaving(true);
    setSyncStatus("syncing");
    addLog("Menyinkronkan data dekonstruksi CP & TP ke Google Drive...", "info");
    try {
      const folderId = await getOrCreateGuruFolder(gdriveToken, guruId);
      const cleanMapel = activeTeacher.mataPelajaranId.replace(/\s+/g, "_");
      const filename = `analisis-cp_${cleanMapel}_${activeTeacher.fase}_${activeTeacher.kelas}.json`;

      await saveFileToFolder(gdriveToken, folderId, filename, tpList);
      
      // Save manual elements too if they are using manual fallback
      if (isManualInput) {
        const cpFilename = `cp-manual_${cleanMapel}_${activeTeacher.fase}_${activeTeacher.kelas}.json`;
        await saveFileToFolder(gdriveToken, folderId, cpFilename, { elemenList: activeElemenList });
        addLog(`Berkas CP manual berhasil disimpan ke Drive guru: ${cpFilename}`, "success");
      }

      setSyncStatus("connected");
      addLog(`Sinkronisasi Berhasil! Berkas '${filename}' disimpan di Drive Anda.`, "success");
      
      // Save a copy on the server for persistence
      await fetch(`/api/save-analisis/${guruId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tpList })
      });
    } catch (err: any) {
      console.error(err);
      setSyncStatus("error");
      addLog(`Sinkronisasi Gagal: ${err.message}`, "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Server Log Helper
  const logSessionOnServer = async (id: string, name: string, action: string) => {
    try {
      await fetch("/api/log-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guruId: id, namaGuru: name, action })
      });
    } catch (e) {}
  };

  // Feedback & suggestions handlers
  const loadSaran = async () => {
    try {
      const res = await fetch("/api/saran");
      const resJson = await res.json();
      if (resJson.success && Array.isArray(resJson.data)) {
        setComments(resJson.data);
      }
    } catch (e) {}
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || !guruId) return;

    setIsSubmittingComment(true);
    try {
      const response = await fetch("/api/save-saran", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guruId,
          namaGuru: activeTeacher?.nama || "Guru SMAN 1 Amonggedo",
          text: newCommentText.trim()
        })
      });
      const result = await response.json();
      if (result.success) {
        setNewCommentText("");
        await loadSaran();
        addLog("Saran & Komentar Anda berhasil dikirim ke Administrator.", "success");
      }
    } catch (err: any) {
      addLog(`Gagal mengirim komentar: ${err.message}`, "error");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // 4. AI Deconstruction Engine (Gemini 2.5/3.5 Flash Proxy)
  const handleAiDeconstruct = async () => {
    if (!activeElemen || !activeTeacher) {
      alert("Harap pilih Elemen CP terlebih dahulu.");
      return;
    }

    setIsAiGenerating(true);
    setAiError(null);
    addLog(`Menghubungi Asisten AI Kurikulum untuk dekonstruksi elemen '${activeElemen.namaElemen}'...`, "info");
    
    try {
      const response = await fetch("/api/deconstruct", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          subjectName: activeTeacher.mataPelajaranId,
          elementName: activeElemen.namaElemen,
          fase: activeTeacher.fase,
          kelas: activeTeacher.kelas,
          deskripsiCP: activeElemen.deskripsiCP,
          customInstructions: customInstructions.trim()
        })
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Gagal melakukan pemrosesan AI.");
      }

      if (result.success && Array.isArray(result.data)) {
        const generatedItems: TPItem[] = result.data.map((item: any, idx: number) => ({
          id: `tp-${Date.now()}-${idx}`,
          elemenId: activeElemen.id,
          tpText: item.tpText,
          lingkupMateri: item.lingkupMateri,
          alokasiWaktu: item.alokasiWaktu || 4,
          semester: item.semester === "Genap" ? "Genap" : "Ganjil",
          tingkatSOLO: item.tingkatSOLO || "Relational",
          atpText: item.atpText || "",
          iktpList: Array.isArray(item.iktpList) ? item.iktpList : [""]
        }));

        // Insert into current list
        setTpList((prev) => [...prev, ...generatedItems]);
        setCustomInstructions("");
        addLog(`Berhasil merumuskan ${generatedItems.length} Tujuan Pembelajaran pedagogis secara otomatis!`, "success");
      } else {
        throw new Error("Format respons AI tidak dikenali.");
      }
    } catch (err: any) {
      console.error(err);
      setAiError(err.message);
      addLog(`Gagal memproses AI: ${err.message}`, "error");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Manual Form Submission & Editing
  const handleSaveTp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeElemen) {
      alert("Harap pilih atau tambahkan Elemen CP terlebih dahulu.");
      return;
    }
    if (!formState.tpText?.trim() || !formState.lingkupMateri?.trim()) {
      alert("Kalimat Tujuan Pembelajaran (TP) dan Lingkup Materi wajib diisi!");
      return;
    }

    // Filter out empty IKTP lines
    const cleanIktps = (formState.iktpList || []).filter(item => item.trim() !== "");

    if (editingTpId) {
      // Edit
      setTpList((prev) => prev.map((item) => {
        if (item.id === editingTpId) {
          return {
            ...item,
            tpText: formState.tpText!,
            lingkupMateri: formState.lingkupMateri!,
            alokasiWaktu: Number(formState.alokasiWaktu || 4),
            semester: formState.semester as "Ganjil" | "Genap",
            tingkatSOLO: formState.tingkatSOLO as any,
            atpText: formState.atpText || "",
            iktpList: cleanIktps.length > 0 ? cleanIktps : [""]
          };
        }
        return item;
      }));
      addLog("Tujuan Pembelajaran berhasil diperbarui.", "success");
      setEditingTpId(null);
    } else {
      // Create new
      const newItem: TPItem = {
        id: `tp-manual-${Date.now()}`,
        elemenId: activeElemen.id,
        tpText: formState.tpText!,
        lingkupMateri: formState.lingkupMateri!,
        alokasiWaktu: Number(formState.alokasiWaktu || 4),
        semester: formState.semester as "Ganjil" | "Genap",
        tingkatSOLO: formState.tingkatSOLO as any,
        atpText: formState.atpText || "",
        iktpList: cleanIktps.length > 0 ? cleanIktps : [""]
      };
      setTpList((prev) => [...prev, newItem]);
      addLog("Tujuan Pembelajaran manual baru berhasil dirumuskan.", "success");
    }

    // Reset Form
    setFormState({
      tpText: "",
      lingkupMateri: "",
      alokasiWaktu: 4,
      semester: "Ganjil",
      tingkatSOLO: "Unistructural",
      atpText: "",
      iktpList: [""]
    });
  };

  const handleEditTp = (tp: TPItem) => {
    setEditingTpId(tp.id);
    setSelectedElemenId(tp.elemenId);
    setFormState({
      tpText: tp.tpText,
      lingkupMateri: tp.lingkupMateri,
      alokasiWaktu: tp.alokasiWaktu,
      semester: tp.semester,
      tingkatSOLO: tp.tingkatSOLO,
      atpText: tp.atpText || "",
      iktpList: tp.iktpList && tp.iktpList.length > 0 ? [...tp.iktpList] : [""]
    });
    // Scroll to form nicely
    document.getElementById("tp-form-container")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleDeleteTp = (id: string) => {
    if (confirm("Apakah Anda yakin ingin menghapus Tujuan Pembelajaran (TP) ini?")) {
      setTpList((prev) => prev.filter(item => item.id !== id));
      addLog("Tujuan Pembelajaran berhasil dihapus.", "info");
    }
  };

  // Dynamic IKTP input line controls
  const handleIktpChange = (index: number, val: string) => {
    const list = [...(formState.iktpList || [""])];
    list[index] = val;
    setFormState(prev => ({ ...prev, iktpList: list }));
  };

  const handleAddIktpLine = () => {
    const list = [...(formState.iktpList || [""])];
    list.push("");
    setFormState(prev => ({ ...prev, iktpList: list }));
  };

  const handleRemoveIktpLine = (index: number) => {
    const list = [...(formState.iktpList || [""])];
    if (list.length > 1) {
      list.splice(index, 1);
      setFormState(prev => ({ ...prev, iktpList: list }));
    }
  };

  // Analytical Visualizations calculations
  const totalJP = tpList.reduce((acc, curr) => acc + Number(curr.alokasiWaktu || 0), 0);
  const totalTP = tpList.length;

  const getSoloCounts = () => {
    const counts = {
      Unistructural: 0,
      Multistructural: 0,
      Relational: 0,
      "Extended Abstract": 0
    };
    tpList.forEach((item) => {
      if (counts[item.tingkatSOLO] !== undefined) {
        counts[item.tingkatSOLO]++;
      }
    });

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      percentage: totalTP > 0 ? Math.round((value / totalTP) * 100) : 0
    }));
  };

  const soloChartData = getSoloCounts();
  const COLORS = {
    Unistructural: "#38bdf8",       // sky-400
    Multistructural: "#60a5fa",     // blue-400
    Relational: "#fbbf24",          // amber-400
    "Extended Abstract": "#10b981"  // emerald-500
  };

  // Clear All Data callback for rebuild test
  const handleClearAllAndRebuild = () => {
    if (confirm("⚠️ PERINGATAN! Anda akan mengosongkan semua data draf analisis yang ada di memori saat ini. Tindakan ini tidak dapat dibatalkan. Apakah Anda yakin?")) {
      setTpList([]);
      setActiveElemenList([]);
      setFormState({
        tpText: "",
        lingkupMateri: "",
        alokasiWaktu: 4,
        semester: "Ganjil",
        tingkatSOLO: "Unistructural",
        atpText: "",
        iktpList: [""]
      });
      addLog("Semua data berhasil dikosongkan. Siap memulai perumusan analisis baru.", "info");
    }
  };

  // Google sign out / disconnect
  const handleDisconnectDrive = async () => {
    if (confirm("Apakah Anda yakin ingin memutuskan koneksi Google Drive?")) {
      await googleSignOut();
      setGdriveUser(null);
      setGdriveToken(null);
      setActiveTeacher(null);
      setTpList([]);
      setActiveElemenList([]);
      setSyncStatus("out-of-sync");
      addLog("Koneksi Google Drive diputuskan.", "info");
    }
  };

  // TRIGGER PRINTER / SAVE PDF
  const handlePrint = () => {
    window.print();
  };

  // SCREEN RENDER - IF LOCKED SHOW ALERT LOCKSCREEN
  if (isLocked) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-100 font-sans relative overflow-hidden">
        {/* Amber space dust atmospheric background */}
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.05),transparent_60%)] pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="max-w-md w-full bg-slate-900/80 border-2 border-amber-500/30 p-8 rounded-3xl shadow-2xl shadow-amber-500/5 text-center space-y-6 relative backdrop-blur-md"
        >
          <div className="w-20 h-20 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto text-amber-500 animate-pulse">
            <Lock className="w-10 h-10" />
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-black font-mono tracking-wider text-amber-500 uppercase">⛔ APLIKASI TERKUNCI</h1>
            <p className="text-slate-300 text-sm leading-relaxed text-justify px-2">
              Modul analisis Kurikulum ini memerlukan verifikasi otorisasi dari Portal Hub SMAN 1 Amonggedo. Hubungi Administrator untuk mendaftarkan GuruID Anda sebelum dapat mengakses modul ini secara penuh.
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-slate-400 font-mono text-xs justify-center">
              <Key className="w-4 h-4 text-amber-500" />
              <span>Simulasi Verifikasi Pengembang (Dev Mode):</span>
            </div>
            
            <button
              onClick={() => {
                setGuruId("GURU-AM-60DE2");
                setIsLocked(false);
                safeLocalStorage.setItem("guru_id_session", "GURU-AM-60DE2");
                addLog("Bypass manual dengan GURU-AM-60DE2.", "success");
              }}
              className="w-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black font-mono text-xs py-3 px-4 rounded-xl transition shadow-lg shadow-amber-500/15"
            >
              🔐 MASUK SEBAGAI GURU-AM-60DE2 (BYPASS)
            </button>
          </div>
          
          <div className="text-slate-500 font-mono text-[10px]">
            SMAN 1 AMONGGEDO • siModArO v3.0
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col print:bg-white print:text-slate-900">
      {/* 1. TOP HEADER NAVIGATION - HIDDEN IN PRINT */}
      <header className="bg-slate-900/80 border-b border-slate-800/80 px-6 py-4 sticky top-0 z-40 backdrop-blur-md print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          
          {/* Brand Logo & Title */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center text-amber-500">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight font-mono text-amber-400">
                siModArO <span className="text-xs text-slate-400 font-normal">Modul 3</span>
              </h1>
              <p className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">
                Analisis CP & Dekonstruksi TP SMAN 1 Amonggedo
              </p>
            </div>
          </div>

          {/* Drive & Sync Status Controls */}
          <div className="flex flex-wrap items-center gap-3">
            
            {/* Show active GuruID in JetBrains Mono */}
            <div className="bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl flex items-center gap-2">
              <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs font-mono text-slate-300">{guruId}</span>
            </div>

            {/* Google Drive Status Button */}
            {gdriveUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveToDrive}
                  disabled={isSaving}
                  className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 px-4 py-1.5 rounded-xl text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                  <span>SIMPAN KE DRIVE</span>
                </button>
                <button
                  onClick={handleDisconnectDrive}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-3 py-1.5 rounded-xl text-xs font-mono transition"
                  title="Disconnect account"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleConnectDrive}
                className="bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black font-mono text-xs px-4 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg shadow-amber-500/10 hover:shadow-amber-500/20 active:scale-95"
              >
                <Cloud className="w-4 h-4" />
                <span>HUBUNGKAN GOOGLE DRIVE</span>
              </button>
            )}

            {/* Print Trigger */}
            <button
              onClick={handlePrint}
              disabled={tpList.length === 0}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded-xl text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>CETAK</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN LAYOUT CONTAINER */}
      <main className="flex-grow p-4 md:p-6 max-w-7xl mx-auto w-full space-y-6 print:p-0 print:max-w-none print:space-y-0">
        
        {/* Iframe Warning Sandbox Amber Link */}
        {isIframeBlocked && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="print:hidden bg-gradient-to-r from-amber-950/40 to-slate-900/60 border border-amber-500/30 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg shadow-amber-500/5"
          >
            <div className="flex items-start space-x-3 text-amber-300">
              <Cloud className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-400 animate-pulse" />
              <div className="text-xs space-y-1">
                <p className="font-bold font-mono tracking-tight text-amber-400 uppercase">⚠️ PEMBATASAN SANDBOX IFRAME DETECTED</p>
                <p className="text-slate-300 text-justify leading-relaxed">
                  Sistem mendeteksi modul berjalan di dalam <strong>Iframe Blogger</strong>. Peramban modern sering memblokir jendela popup Google Sign-In demi keamanan. Jika Anda mengeklik tombol <span className="font-semibold text-amber-400 font-mono">Hubungkan Google Drive</span> namun tidak terjadi apa-apa, silakan klik tombol di samping untuk membuka aplikasi secara mandiri di tab baru agar sinkronisasi Google Drive berjalan lancar.
                </p>
              </div>
            </div>
            <button
              onClick={() => window.open(window.location.href, "_blank")}
              className="w-full md:w-auto bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold font-mono text-xs px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30 active:scale-95 flex-shrink-0"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Buka di Tab Baru untuk Sinkronisasi Google Drive</span>
            </button>
          </motion.div>
        )}

        {/* 3. PROFILE INITIAL SETUP PANEL (Shown if identitas.json is missing on user Drive) */}
        {showProfileSetup && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="print:hidden bg-slate-900 border-2 border-amber-500/20 p-6 rounded-2xl space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <GraduationCap className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-bold text-amber-400 font-mono">INISIALISASI PROFIL GURU BARU SMAN 1 AMONGGEDO</h2>
            </div>
            <p className="text-xs text-slate-300 text-justify">
              Profil Anda belum terdaftar di folder pribadi `/siModArO-Database/{guruId}/identitas.json` pada Google Drive. Silakan lengkapi formulir di bawah ini untuk mengonfigurasi profil kurikulum Anda secara permanen.
            </p>
            <form onSubmit={handleSaveProfileSetup} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono uppercase">Nama Lengkap Guru</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Nursamsi Muslim Widuri, S.Pd."
                  value={profileForm.nama}
                  onChange={(e) => setProfileForm({ ...profileForm, nama: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono uppercase">NIP (Opsional)</label>
                <input
                  type="text"
                  placeholder="Contoh: 198205122009031002"
                  value={profileForm.nip}
                  onChange={(e) => setProfileForm({ ...profileForm, nip: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 md:col-span-2">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-mono uppercase">Mata Pelajaran</label>
                  <select
                    value={profileForm.mataPelajaranId}
                    onChange={(e) => setProfileForm({ ...profileForm, mataPelajaranId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="Kimia">Kimia</option>
                    <option value="Fisika">Fisika</option>
                    <option value="Matematika">Matematika</option>
                    <option value="Biologi">Biologi</option>
                    <option value="Informatika">Informatika</option>
                    <option value="Bahasa Inggris">Bahasa Inggris</option>
                    <option value="Pendidikan Pancasila">Pendidikan Pancasila</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-mono uppercase">Fase Kurikulum</label>
                  <select
                    value={profileForm.fase}
                    onChange={(e) => setProfileForm({ ...profileForm, fase: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="E">Fase E</option>
                    <option value="F">Fase F</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-mono uppercase">Kelas Pelaksanaan</label>
                  <select
                    value={profileForm.kelas}
                    onChange={(e) => setProfileForm({ ...profileForm, kelas: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    {profileForm.fase === "E" ? (
                      <option value="X">Kelas X</option>
                    ) : (
                      <>
                        <option value="XI">Kelas XI</option>
                        <option value="XII">Kelas XII</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
              <div className="md:col-span-2 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black font-mono text-xs py-2.5 rounded-xl transition shadow-lg shadow-amber-500/10"
                >
                  {isSaving ? "SEDANG MENYIMPAN..." : "✓ INISIALISASI DAN BUAT PROFIL"}
                </button>
              </div>
            </form>
          </motion.div>
        )}

        {/* 4. ACTIVE TEACHER INFO CARD & STATS BENTO GRID */}
        {activeTeacher && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 print:hidden">
            
            {/* Bento Box 1: Profile Summary */}
            <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-amber-500">
                  <GraduationCap className="w-4 h-4" />
                  <span className="text-[10px] font-mono uppercase tracking-wider">PROFIL GURU AKTIF</span>
                </div>
                <h3 className="text-sm font-black text-slate-100 font-mono mt-1 break-words">{activeTeacher.nama}</h3>
                <p className="text-xs text-slate-400 font-mono">NIP: {activeTeacher.nip || "-"}</p>
              </div>
              <div className="border-t border-slate-800/60 pt-2 flex justify-between items-center text-[10px] font-mono text-slate-400">
                <span>Mapel: <strong className="text-amber-400">{activeTeacher.mataPelajaranId}</strong></span>
                <span>Fase {activeTeacher.fase} / Kelas {activeTeacher.kelas}</span>
              </div>
            </div>

            {/* Bento Box 2: Total JP Stats */}
            <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-sky-400">
                  <BookOpen className="w-4 h-4" />
                  <span className="text-[10px] font-mono uppercase tracking-wider">TOTAL ALOKASI WAKTU</span>
                </div>
                <h3 className="text-3xl font-black text-sky-400 font-mono mt-2">{totalJP} <span className="text-xs text-slate-400 font-normal">JP</span></h3>
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed text-justify">
                Akumulasi seluruh Jam Pelajaran dari dekonstruksi Tujuan Pembelajaran.
              </p>
            </div>

            {/* Bento Box 3: Total TP Formulated */}
            <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <ListTodo className="w-4 h-4" />
                  <span className="text-[10px] font-mono uppercase tracking-wider">TUJUAN PEMBELAJARAN (TP)</span>
                </div>
                <h3 className="text-3xl font-black text-emerald-400 font-mono mt-2">{totalTP} <span className="text-xs text-slate-400 font-normal">Rumusan</span></h3>
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed text-justify">
                Jumlah rumusan kompetensi kognitif yang berhasil didekonstruksi.
              </p>
            </div>

            {/* Bento Box 4: Technical System Controls */}
            <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-amber-500">
                  <Cpu className="w-4 h-4" />
                  <span className="text-[10px] font-mono uppercase tracking-wider">RESET & REBUILD SYSTEM</span>
                </div>
                <p className="text-[10px] text-slate-400 text-justify mt-2 leading-relaxed">
                  Gunakan tombol di bawah untuk mengosongkan semua data analisis di memori saat ini dan membangun ulang.
                </p>
              </div>
              <button
                onClick={handleClearAllAndRebuild}
                className="w-full bg-slate-950 hover:bg-red-950/20 text-red-400 border border-red-950/30 font-bold font-mono text-[10px] py-1.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>KOSONGKAN DATA & REBUILD</span>
              </button>
            </div>

          </div>
        )}

        {/* 5. DATABASE CP STATUS & MANUAL INPUT / AI GENERATOR FALLBACK */}
        {activeTeacher && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:hidden">
            
            {/* Panel Kiri: Kurikulum & Elemen CP Selection */}
            <div className="lg:col-span-1 bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-800/60 pb-3 text-amber-500">
                  <Database className="w-4 h-4" />
                  <h3 className="text-xs font-bold font-mono uppercase tracking-wider">DATABASE CAPAIAN PEMBELAJARAN</h3>
                </div>

                {isManualInput ? (
                  <div className="space-y-4">
                    <div className="bg-amber-500/5 border border-amber-500/20 p-3 rounded-xl space-y-1.5">
                      <div className="flex items-center gap-2 text-amber-400">
                        <Info className="w-3.5 h-3.5" />
                        <span className="text-[10px] font-mono uppercase">MODUL INPUT MANDIRI AKTIF</span>
                      </div>
                      <p className="text-[10px] text-slate-400 text-justify leading-relaxed">
                        Silakan input Elemen CP secara mandiri menggunakan formulir di bawah ini karena database belum diunggah Admin.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 font-mono uppercase">Nama Elemen</label>
                        <input
                          type="text"
                          placeholder="Contoh: Pemahaman Konsep"
                          value={manualElemenName}
                          onChange={(e) => setManualElemenName(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 font-mono uppercase">Kalimat Capaian Pembelajaran (CP) Elemen</label>
                        <textarea
                          placeholder="Contoh: Peserta didik mampu menjelaskan prinsip-prinsip dasar kimia serta menghubungkannya..."
                          value={manualCpText}
                          onChange={(e) => setManualCpText(e.target.value)}
                          rows={4}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500 text-justify"
                        />
                      </div>
                      <button
                        onClick={handleAddManualElemen}
                        className="w-full bg-slate-850 hover:bg-slate-800 text-amber-400 border border-slate-800 font-bold font-mono text-[10px] py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>TAMBAHKAN ELEMEN CP MANUAL</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-400 font-mono uppercase">Pilih Elemen CP yang Akan Dianalisis:</label>
                      <select
                        value={selectedElemenId}
                        onChange={(e) => setSelectedElemenId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 font-mono"
                      >
                        {activeElemenList.map((e) => (
                          <option key={e.id} value={e.id}>{e.namaElemen}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Display active elements custom list to remove them if in manual mode */}
                {isManualInput && activeElemenList.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-800/60">
                    <label className="text-[9px] text-slate-400 font-mono uppercase block">Daftar Elemen CP Terdaftar:</label>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {activeElemenList.map((el) => (
                        <div key={el.id} className="flex justify-between items-center bg-slate-950 border border-slate-800 p-2 rounded-lg text-[10px]">
                          <span className="font-mono text-slate-300 font-bold truncate pr-2">{el.namaElemen}</span>
                          <button
                            onClick={() => handleRemoveManualElemen(el.id)}
                            className="text-red-400 hover:text-red-300 font-bold px-1 transition cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="text-[10px] text-slate-400 leading-relaxed text-justify bg-slate-950 border border-slate-800/80 p-3.5 rounded-xl space-y-1 mt-4">
                <span className="font-bold text-amber-400 font-mono flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  BSKAP Nomor 046/H/2025:
                </span>
                <span>
                  Seluruh analisis mengacu pada Capaian Pembelajaran Kurikulum Nasional yang direvisi secara resmi demi keandalan pendidikan.
                </span>
              </div>
            </div>

            {/* Panel Kanan (Kolom 2 & 3): AI Deconstruction & Manual TP Input Form */}
            <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl space-y-5 flex flex-col justify-between">
              
              {/* Active CP Text Panel */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center border-b border-slate-800/60 pb-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-bold font-mono text-slate-200">RUMUSAN CAPAIAN PEMBELAJARAN ELEMEN:</span>
                  </div>
                  {activeElemen && (
                    <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[9px] px-2 py-0.5 rounded-md font-bold uppercase">
                      {activeElemen.namaElemen}
                    </span>
                  )}
                </div>

                {activeElemen ? (
                  <p className="text-xs text-slate-300 leading-relaxed text-justify bg-slate-950 p-4 rounded-xl border border-slate-800/80">
                    {activeElemen.deskripsiCP}
                  </p>
                ) : (
                  <div className="text-xs text-slate-500 leading-relaxed text-center py-6 bg-slate-950 p-4 rounded-xl border border-slate-800/80 font-mono">
                    Belum ada elemen CP aktif yang terdeteksi. Silakan input Elemen CP secara manual di sebelah kiri.
                  </div>
                )}
              </div>

              {/* AI generator controller */}
              {activeElemen && (
                <div className="bg-slate-950 border border-slate-800/80 p-4 rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold font-mono text-slate-200">
                    <Cpu className="w-4 h-4 text-amber-500" />
                    <span>ASISTEN AI DEKONSTRUKSI PEDAGOGIS (GEMINI API)</span>
                  </div>
                  <div className="flex flex-col md:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="Petunjuk Tambahan AI (Opsional, misal: 'Terapkan fokus pada Kimia Organik')"
                      value={customInstructions}
                      onChange={(e) => setCustomInstructions(e.target.value)}
                      className="flex-grow bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      onClick={handleAiDeconstruct}
                      disabled={isAiGenerating}
                      className="bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black font-mono text-xs px-5 py-2.5 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/10 hover:shadow-amber-500/20 active:scale-95 disabled:opacity-50 flex-shrink-0"
                    >
                      {isAiGenerating ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>SEDANG MERUMUSKAN...</span>
                        </>
                      ) : (
                        <>
                          <Cpu className="w-4 h-4" />
                          <span>DEKONSTRUKSI TP DENGAN AI</span>
                        </>
                      )}
                    </button>
                  </div>
                  {aiError && (
                    <p className="text-[10px] text-red-400 font-mono uppercase bg-red-950/20 border border-red-950/30 p-2 rounded-lg">
                      ⚠️ ERROR: {aiError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 6. TP FORM & SOLO TAXONOMY GUIDES */}
        {activeTeacher && activeElemen && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:hidden">
            
            {/* Form Input / Edit TP Manual */}
            <div id="tp-form-container" className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/60 pb-3 text-amber-500">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-4 h-4" />
                  <h3 className="text-xs font-bold font-mono uppercase tracking-wider">
                    {editingTpId ? "EDIT FORMULIR TUJUAN PEMBELAJARAN" : "FORMULIR PERUMUSAN TUJUAN PEMBELAJARAN (TP)"}
                  </h3>
                </div>
                {editingTpId && (
                  <button
                    onClick={() => {
                      setEditingTpId(null);
                      setFormState({
                        tpText: "",
                        lingkupMateri: "",
                        alokasiWaktu: 4,
                        semester: "Ganjil",
                        tingkatSOLO: "Unistructural",
                        atpText: "",
                        iktpList: [""]
                      });
                    }}
                    className="text-xs text-red-400 hover:text-red-300 font-bold font-mono transition cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveTp} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-mono uppercase">Rumusan Kalimat Tujuan Pembelajaran (TP)</label>
                  <textarea
                    required
                    placeholder="Contoh: Menjelaskan hukum dasar kimia dan menggunakannya untuk menyelesaikan perhitungan stoikiometri..."
                    value={formState.tpText}
                    onChange={(e) => setFormState({ ...formState, tpText: e.target.value })}
                    rows={2}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 text-justify"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-slate-400 font-mono uppercase">Lingkup Materi (Materi Esensial)</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Hukum Dasar Kimia & Stoikiometri"
                      value={formState.lingkupMateri}
                      onChange={(e) => setFormState({ ...formState, lingkupMateri: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 font-mono uppercase">Alokasi Waktu (JP)</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formState.alokasiWaktu}
                        onChange={(e) => setFormState({ ...formState, alokasiWaktu: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 font-mono uppercase">Semester</label>
                      <select
                        value={formState.semester}
                        onChange={(e) => setFormState({ ...formState, semester: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 font-mono"
                      >
                        <option value="Ganjil">Ganjil</option>
                        <option value="Genap">Genap</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 font-mono uppercase">Tingkat SOLO</label>
                      <select
                        value={formState.tingkatSOLO}
                        onChange={(e) => setFormState({ ...formState, tingkatSOLO: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-[10px] text-slate-100 focus:outline-none focus:border-amber-500 font-mono"
                      >
                        <option value="Unistructural">Unistructural</option>
                        <option value="Multistructural">Multistructural</option>
                        <option value="Relational">Relational</option>
                        <option value="Extended Abstract">Extended Abstract</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-mono uppercase">Alur Tujuan Pembelajaran (ATP) - Deskripsi Alur</label>
                  <input
                    type="text"
                    placeholder="Contoh: Diajarkan di awal Semester Ganjil sebagai jembatan stoikiometri lanjutan..."
                    value={formState.atpText}
                    onChange={(e) => setFormState({ ...formState, atpText: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Dinamik IKTP Lines */}
                <div className="space-y-2 border-t border-slate-800/60 pt-3">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] text-slate-400 font-mono uppercase block">
                      Indikator Ketercapaian Tujuan Pembelajaran (IKTP):
                    </label>
                    <button
                      type="button"
                      onClick={handleAddIktpLine}
                      className="bg-slate-950 hover:bg-slate-800 text-amber-400 border border-slate-800 font-bold font-mono text-[9px] px-2 py-1 rounded-lg transition cursor-pointer"
                    >
                      + Tambah Baris IKTP
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {(formState.iktpList || [""]).map((iktp, idx) => (
                      <div key={idx} className="flex gap-2">
                        <span className="font-mono text-xs text-slate-500 mt-2.5 w-6 text-right">#{idx + 1}</span>
                        <input
                          type="text"
                          required
                          placeholder="Contoh: Siswa mampu mendemonstrasikan penyelesaian stoikiometri dengan benar..."
                          value={iktp}
                          onChange={(e) => handleIktpChange(idx, e.target.value)}
                          className="flex-grow bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveIktpLine(idx)}
                          disabled={(formState.iktpList || [""]).length <= 1}
                          className="text-red-400 hover:text-red-300 disabled:opacity-30 disabled:cursor-not-allowed font-bold px-2 transition cursor-pointer text-xs"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black font-mono text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/10 hover:shadow-amber-500/20 active:scale-95"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>{editingTpId ? "SIMPAN PERUBAHAN" : "✓ RUMUSKAN TUJUAN PEMBELAJARAN (TP)"}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Guides and Taxonomies accordion */}
            <div className="lg:col-span-1 space-y-4">
              
              {/* SOLO TAXONOMY BOX */}
              <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl space-y-3">
                <button
                  onClick={() => setShowSoloGuide(!showSoloGuide)}
                  className="w-full flex justify-between items-center text-amber-400 font-bold font-mono text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4" />
                    PANDUAN SOLO TAXONOMY
                  </span>
                  <span>{showSoloGuide ? "[-]" : "[+]"}</span>
                </button>
                <AnimatePresence>
                  {showSoloGuide && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-[10px] text-slate-300 space-y-2 border-t border-slate-800/60 pt-3 text-justify leading-relaxed"
                    >
                      <p>
                        <strong>Structure of Observed Learning Outcomes (SOLO)</strong> adalah taksonomi kognitif yang membagi kedalaman pemahaman siswa ke dalam 4 tingkatan fungsional:
                      </p>
                      <ul className="space-y-1.5 list-disc pl-3">
                        <li>
                          <span className="text-sky-400 font-bold font-mono">Unistructural:</span> Mengingat atau memahami satu aspek terisolasi (Level kognitif dasar, faktual).
                        </li>
                        <li>
                          <span className="text-blue-400 font-bold font-mono">Multistructural:</span> Memahami beberapa aspek terpisah tetapi belum terintegrasi secara fungsional.
                        </li>
                        <li>
                          <span className="text-amber-400 font-bold font-mono">Relational:</span> Menghubungkan konsep-konsep secara terstruktur membentuk pemahaman mendalam.
                        </li>
                        <li>
                          <span className="text-emerald-400 font-bold font-mono">Extended Abstract:</span> Menganalisis hubungan yang lebih luas, mengevaluasi secara kritis, merumuskan hipotesis baru (HOTS).
                        </li>
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* DEEP LEARNING SMAN 1 AMONGGEDO BOX */}
              <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl space-y-3">
                <button
                  onClick={() => setShowDeepLearningGuide(!showDeepLearningGuide)}
                  className="w-full flex justify-between items-center text-emerald-400 font-bold font-mono text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4" />
                    DEEP LEARNING METHODOLOGY
                  </span>
                  <span>{showDeepLearningGuide ? "[-]" : "[+]"}</span>
                </button>
                <AnimatePresence>
                  {showDeepLearningGuide && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-[10px] text-slate-300 space-y-2.5 border-t border-slate-800/60 pt-3 text-justify leading-relaxed"
                    >
                      <p>
                        Metodologi <strong>Deep Learning SMAN 1 Amonggedo</strong> melatih kompetensi berkelanjutan melalui 3 fase integral:
                      </p>
                      <div className="space-y-2">
                        <p>
                          <strong>1. Memahami (Understand):</strong> Membangun fondasi konsep yang kuat melalui diskusi kritis, pertanyaan pemantik, dan eksplorasi mandiri.
                        </p>
                        <p>
                          <strong>2. Mengaplikasikan (Apply):</strong> Menerapkan konsep baru ke dalam pemecahan masalah kontekstual yang dihadapi masyarakat atau industri.
                        </p>
                        <p>
                          <strong>3. Merefleksikan (Reflect):</strong> Mengulas kembali proses belajar melalui jurnal harian dan evaluasi sejawat untuk perbaikan berkelanjutan.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

            </div>
          </div>
        )}

        {/* 7. VISUALIZATION AND CHARTS DASHBOARD */}
        {activeTeacher && tpList.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:hidden">
            
            {/* Chart: SOLO Taxonomy distribution */}
            <div className="bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 border-b border-slate-800/60 pb-3 text-amber-500">
                  <LayoutDashboard className="w-4 h-4" />
                  <h3 className="text-xs font-bold font-mono uppercase tracking-wider">PROPORSI SOLO TAXONOMY</h3>
                </div>
                <div className="h-44 w-full flex items-center justify-center mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={soloChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={70}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {soloChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[entry.name as keyof typeof COLORS]} />
                        ))}
                      </Pie>
                      <ChartTooltip
                        contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", fontSize: "10px" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono border-t border-slate-800/60 pt-3">
                {soloChartData.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[item.name as keyof typeof COLORS] }} />
                    <span className="text-slate-300 truncate">{item.name}: <strong className="text-white">{item.percentage}%</strong></span>
                  </div>
                ))}
              </div>
            </div>

            {/* Table / Summary of formulated TPs */}
            <div className="md:col-span-2 bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-800/60 pb-3">
                <div className="flex items-center gap-2 text-amber-500">
                  <ListTodo className="w-4 h-4" />
                  <h3 className="text-xs font-bold font-mono uppercase tracking-wider">RINGKASAN TUJUAN PEMBELAJARAN</h3>
                </div>
                <span className="bg-slate-950 border border-slate-800 font-mono text-[9px] px-2.5 py-1 rounded-lg text-slate-300">
                  Total JP: <strong className="text-amber-400">{totalJP} JP</strong>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 font-mono text-slate-400 uppercase">
                      <th className="py-2.5">Kode</th>
                      <th className="py-2.5 px-3">Tujuan Pembelajaran (TP)</th>
                      <th className="py-2.5">Materi</th>
                      <th className="py-2.5 text-center">SOLO</th>
                      <th className="py-2.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tpList.map((tp, idx) => (
                      <tr key={tp.id} className="border-b border-slate-800/60 hover:bg-slate-950/40 transition">
                        <td className="py-3 font-bold font-mono text-amber-500">TP-{(idx+1)}</td>
                        <td className="py-3 px-3 text-slate-200 text-justify max-w-xs">{tp.tpText}</td>
                        <td className="py-3 font-mono text-slate-400">{tp.lingkupMateri}</td>
                        <td className="py-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase`} style={{ backgroundColor: `${COLORS[tp.tingkatSOLO as keyof typeof COLORS]}20`, color: COLORS[tp.tingkatSOLO as keyof typeof COLORS] }}>
                            {tp.tingkatSOLO.split(" ")[0]}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          <div className="flex justify-center gap-2">
                            <button
                              onClick={() => handleEditTp(tp)}
                              className="text-amber-400 hover:text-amber-300 transition"
                              title="Edit TP"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTp(tp.id)}
                              className="text-red-400 hover:text-red-300 transition"
                              title="Hapus TP"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* 8. ADVISORY AND COMMENTS - CONNECTED TO SERVERPERSISTENT */}
        {activeTeacher && (
          <div className="bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl space-y-4 print:hidden">
            <div className="flex items-center gap-2 border-b border-slate-800/60 pb-3 text-amber-500">
              <MessageSquare className="w-4 h-4" />
              <h3 className="text-xs font-bold font-mono uppercase tracking-wider">LOG DISKUSI, SARAN & SARAN AKADEMIK</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Form Input comment */}
              <div className="md:col-span-1 space-y-3">
                <p className="text-[10px] text-slate-400 leading-relaxed text-justify">
                  Sampaikan masukan, catatan kritis kurikulum, atau saran peningkatan perumusan Tujuan Pembelajaran SMAN 1 Amonggedo untuk ditinjau oleh tim validator sekolah.
                </p>
                <form onSubmit={handlePostComment} className="space-y-2.5">
                  <textarea
                    required
                    rows={3}
                    placeholder="Tulis masukan atau saran akademik Anda di sini..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingComment}
                    className="w-full bg-slate-850 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold font-mono text-[10px] py-2 px-4 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmittingComment ? "MENGIRIM..." : "KIRIM MASUKAN"}</span>
                  </button>
                </form>
              </div>

              {/* List comments */}
              <div className="md:col-span-2 space-y-3">
                <label className="text-[9px] text-slate-400 font-mono uppercase block">Log Masukan Akademik Terkini:</label>
                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-2">
                  {comments.length > 0 ? (
                    comments.map((comm) => (
                      <div key={comm.id} className="bg-slate-950 border border-slate-850 p-3.5 rounded-xl space-y-1.5">
                        <div className="flex justify-between items-center text-[9px] font-mono">
                          <span className="text-amber-400 font-bold">{comm.namaGuru} ({comm.guruId})</span>
                          <span className="text-slate-500">{new Date(comm.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-slate-300 text-justify leading-relaxed">{comm.text}</p>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500 font-mono text-center py-6 border border-slate-850 rounded-xl bg-slate-950/40">
                      Belum ada saran atau masukan akademik yang terdaftar.
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* 9. SYSTEM LOGS INTERFACE - HIDDEN IN PRINT */}
        {activeTeacher && (
          <div className="bg-slate-900/60 border border-slate-800/80 p-5 rounded-2xl space-y-3 print:hidden">
            <div className="flex justify-between items-center border-b border-slate-800/60 pb-2">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-amber-500" />
                LOG VALIDASI KONEKTIVITAS CLOUD
              </span>
              <div className="flex items-center gap-1.5 text-[9px] font-mono">
                <div className={`w-2 h-2 rounded-full ${syncStatus === "connected" ? "bg-emerald-500 animate-pulse" : "bg-amber-500 animate-pulse"}`} />
                <span className="text-slate-300 uppercase">{syncStatus}</span>
              </div>
            </div>
            
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 max-h-32 overflow-y-auto space-y-2 scrollbar-thin scrollbar-thumb-slate-800">
              {syncLogs.length > 0 ? (
                syncLogs.map((log, index) => (
                  <div key={index} className="flex gap-2 text-[10px] font-mono leading-normal">
                    <span className="text-slate-600 flex-shrink-0">[{log.timestamp}]</span>
                    <span className={`flex-grow text-justify ${log.type === "success" ? "text-emerald-400" : log.type === "error" ? "text-red-400" : "text-slate-300"}`}>
                      {log.message}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-[10px] text-slate-600 font-mono text-center">Menunggu aktivitas sistem...</div>
              )}
            </div>
          </div>
        )}

        {/* ==================================================================================== */}
        {/* 10. PRISTINE PRINT LAYOUT - SHOWN ONLY IN PRINT (STANDAR SMAN 1 AMONGGEDO) */}
        {/* ==================================================================================== */}
        <div className="hidden print:block font-serif text-slate-950 max-w-none p-0 mx-auto leading-relaxed">
          
          {/* LOGO KOP SURAT SMAN 1 AMONGGEDO */}
          <div className="flex justify-between items-center border-b-4 border-double border-slate-950 pb-3 mb-6">
            <div className="w-16 h-16 flex-shrink-0 flex items-center justify-center">
              {/* Left Logo placeholder placeholder vector */}
              <div className="border border-slate-950 w-full h-full flex items-center justify-center text-[10px] font-mono font-bold text-center leading-none p-1">LOGO SULTRA</div>
            </div>
            
            <div className="flex-grow text-center font-serif leading-tight">
              <p className="text-xs font-bold font-sans">PEMERINTAH PROVINSI SULAWESI TENGGARA</p>
              <p className="text-xs font-bold font-sans">DINAS PENDIDIKAN DAN KEBUDAYAAN</p>
              <p className="text-lg font-black font-sans uppercase tracking-tight text-slate-900 mt-0.5">SMA NEGERI 1 AMONGGEDO</p>
              <p className="text-[9px] italic font-sans">Alamat: Jl. Poros Amonggedo, Kec. Amonggedo, Kab. Konawe, Kode Pos 93452</p>
            </div>

            <div className="w-16 h-16 flex-shrink-0 flex items-center justify-center">
              {/* Right Logo placeholder */}
              <div className="border border-slate-950 w-full h-full flex items-center justify-center text-[10px] font-mono font-bold text-center leading-none p-1">LOGO SMA</div>
            </div>
          </div>

          {/* DOKUMEN 1: CAPAIAN PEMBELAJARAN (CP) */}
          <div className="space-y-4 break-after-page">
            <div className="text-center space-y-1">
              <h2 className="text-sm font-bold uppercase tracking-wide">DOKUMEN 1: CAPAIAN PEMBELAJARAN (CP) RESMI</h2>
              <p className="text-[11px] font-mono">Berdasarkan Keputusan BSKAP No. 046/H/2025</p>
            </div>

            {activeTeacher && (
              <div className="bg-slate-50 border border-slate-300 p-4 rounded-xl text-xs space-y-2 grid grid-cols-2 gap-4 font-sans leading-relaxed">
                <div>
                  <p><strong>Nama Guru:</strong> {activeTeacher.nama}</p>
                  <p><strong>NIP:</strong> {activeTeacher.nip || "-"}</p>
                </div>
                <div>
                  <p><strong>Mata Pelajaran:</strong> {activeTeacher.mataPelajaranId}</p>
                  <p><strong>Fase / Kelas:</strong> Fase {activeTeacher.fase} / Kelas {activeTeacher.kelas}</p>
                </div>
              </div>
            )}

            <div className="space-y-4 pt-4">
              {activeElemenList.map((el) => (
                <div key={el.id} className="space-y-2 border-b border-slate-200 pb-4">
                  <h4 className="text-xs font-bold uppercase font-sans text-slate-900">Elemen: {el.namaElemen}</h4>
                  <p className="text-xs text-justify leading-relaxed first-letter:pl-6">{el.deskripsiCP}</p>
                </div>
              ))}
            </div>
          </div>

          {/* DOKUMEN 2: ANALISIS & DEKONSTRUKSI CAPAIAN PEMBELAJARAN */}
          <div className="space-y-6 pt-6">
            <div className="text-center space-y-1">
              <h2 className="text-sm font-bold uppercase tracking-wide">DOKUMEN 2: ANALISIS & DEKONSTRUKSI CAPAIAN PEMBELAJARAN</h2>
              <p className="text-[11px] font-mono">Perumusan Tujuan Pembelajaran (TP) Berbasis SOLO Taxonomy</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[10px] text-left border-collapse border border-slate-950">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-950 text-slate-900 uppercase font-sans font-bold text-center">
                    <th className="py-2 px-1 border border-slate-950 w-12">Kode</th>
                    <th className="py-2 px-3 border border-slate-950 w-1/3">Tujuan Pembelajaran (TP) & Indikator (IKTP)</th>
                    <th className="py-2 px-2 border border-slate-950">Lingkup Materi</th>
                    <th className="py-2 px-2 border border-slate-950">Alur (ATP)</th>
                    <th className="py-2 px-1 border border-slate-950 w-16">JP</th>
                    <th className="py-2 px-1 border border-slate-950 w-16">Sem.</th>
                    <th className="py-2 px-1 border border-slate-950 w-20">SOLO</th>
                  </tr>
                </thead>
                <tbody>
                  {tpList.map((tp, idx) => (
                    <tr key={tp.id} className="border-b border-slate-950">
                      <td className="py-2 px-1 border border-slate-950 font-bold text-center font-sans">TP-{(idx+1)}</td>
                      <td className="py-2 px-3 border border-slate-950 text-justify">
                        <div className="font-semibold">{tp.tpText}</div>
                        {tp.iktpList && tp.iktpList.length > 0 && (
                          <div className="mt-1.5 space-y-1 text-[9px] text-slate-800">
                            <div className="font-bold underline uppercase">Indikator Ketercapaian (IKTP):</div>
                            <ol className="list-decimal pl-4">
                              {tp.iktpList.map((iktp, i_idx) => (
                                <li key={i_idx}>{iktp}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 border border-slate-950 font-sans">{tp.lingkupMateri}</td>
                      <td className="py-2 px-2 border border-slate-950 text-justify">{tp.atpText || "-"}</td>
                      <td className="py-2 px-1 border border-slate-950 text-center font-sans font-bold">{tp.alokasiWaktu} JP</td>
                      <td className="py-2 px-1 border border-slate-950 text-center font-sans">{tp.semester}</td>
                      <td className="py-2 px-1 border border-slate-950 text-center font-sans font-bold uppercase">{tp.tingkatSOLO}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* VALIDATOR AND SIGNATURE BLOCK */}
            <div className="pt-12 grid grid-cols-2 gap-4 break-inside-avoid text-xs text-center leading-relaxed font-serif">
              <div className="space-y-16">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-bold">Kepala SMAN 1 Amonggedo</p>
                </div>
                <div>
                  <p className="font-bold underline">H. ALIMUDDIN, S.Pd., M.Si.</p>
                  <p>NIP. 196812311995121021</p>
                </div>
              </div>

              <div className="space-y-16">
                <div>
                  <p>Amonggedo, {new Date().toLocaleDateString("id-ID", { year: 'numeric', month: 'long', day: 'numeric' })}</p>
                  <p className="font-bold">Guru Mata Pelajaran</p>
                </div>
                <div>
                  <p className="font-bold underline">{activeTeacher?.nama || "_________________________"}</p>
                  <p>NIP. {activeTeacher?.nip || "_________________________"}</p>
                </div>
              </div>
            </div>

          </div>
        </div>

      </main>
    </div>
  );
}
