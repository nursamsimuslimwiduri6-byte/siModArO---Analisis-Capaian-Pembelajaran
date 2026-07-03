import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

// Server-side persistent storage directories
const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// -------------------------------------------------------------
// 1. Core API: Gemini CP-to-TP Pedagogical Deconstruction Proxy
// -------------------------------------------------------------
app.post("/api/deconstruct", async (req, res) => {
  try {
    const { subjectName, elementName, fase, kelas, deskripsiCP, customInstructions } = req.body;

    if (!subjectName || !elementName || !fase || !kelas || !deskripsiCP) {
      return res.status(400).json({
        error: "Missing required parameters: subjectName, elementName, fase, kelas, deskripsiCP are all required."
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured on the server. Please add your Gemini API Key in the Settings > Secrets menu."
      });
    }

    // Initialize the official Google GenAI SDK
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });

    // Highly structured pedagogical prompt for SMAN 1 Amonggedo standards
    const systemPrompt = `Anda adalah ahli kurikulum SMAN 1 Amonggedo, Sulawesi Tenggara. Tugas Anda adalah melakukan dekonstruksi Capaian Pembelajaran (CP) berdasarkan Keputusan Kepala BSKAP Nomor 046/H/2025 menjadi Tujuan Pembelajaran (TP) yang terstruktur, lengkap, dan siap cetak.

Mata Pelajaran: ${subjectName}
Fase: ${fase} | Kelas: ${kelas}
Elemen CP: ${elementName}
Kalimat CP Elemen: "${deskripsiCP}"

Aturan Khusus perumusan TP & ATP untuk SMAN 1 Amonggedo:
1. Setiap CP harus didekonstruksi menjadi 2 hingga 4 Tujuan Pembelajaran (TP) yang logis dan runtut.
2. Setiap TP harus mencantumkan:
   - "tpText": Kalimat Tujuan Pembelajaran operasional yang dapat diukur (mulai dengan kata kerja operasional).
   - "lingkupMateri": Konten atau materi utama pembelajaran yang jelas.
   - "alokasiWaktu": Jumlah JP (Jam Pelajaran) yang dialokasikan (misalnya: 4, 6, 8, atau 12 JP). Harus angka integer genap.
   - "semester": Semester pelaksanaan ("Ganjil" atau "Genap").
   - "tingkatSOLO": Klasifikasi tingkat kognitif SOLO Taxonomy yang sesuai untuk TP tersebut. Pilih salah satu:
     * "Unistructural" (Mengingat/memahami 1 aspek terpisah / tingkat dasar)
     * "Multistructural" (Memahami beberapa aspek terpisah secara mekanik)
     * "Relational" (Menghubungkan antar konsep secara utuh/fungsional)
     * "Extended Abstract" (Mengembangkan prinsip baru/HOTS/evaluasi kritis)
   - "atpText": Target Alur Tujuan Pembelajaran (ATP) - deskripsi singkat bagaimana TP ini mengalir ke TP selanjutnya secara berkesinambungan.
   - "iktpList": Daftar 2 sampai 4 Indikator Ketercapaian Tujuan Pembelajaran (IKTP) yang spesifik dan operasional untuk mengukur pencapaian TP tersebut.

Pastikan setidaknya ada satu TP yang mencapai level "Relational" atau "Extended Abstract" (HOTS) demi mematuhi program Deep Learning sekolah SMAN 1 Amonggedo.
${customInstructions ? `Petunjuk Tambahan Guru: "${customInstructions}"` : ""}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: systemPrompt,
      config: {
        systemInstruction: "Anda adalah asisten AI kurikulum profesional yang merumuskan TP kurikulum nasional dengan presisi akademik tinggi.",
        temperature: 0.7,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          description: "Daftar Tujuan Pembelajaran (TP) hasil dekonstruksi CP",
          items: {
            type: Type.OBJECT,
            properties: {
              tpText: {
                type: Type.STRING,
                description: "Rumusan kalimat Tujuan Pembelajaran operasional"
              },
              lingkupMateri: {
                type: Type.STRING,
                description: "Lingkup materi atau konten utama"
              },
              alokasiWaktu: {
                type: Type.INTEGER,
                description: "Alokasi Jam Pelajaran (JP), harus angka genap seperti 4, 6, 8"
              },
              semester: {
                type: Type.STRING,
                description: "Semester pelaksanaan, wajib bernilai 'Ganjil' atau 'Genap'"
              },
              tingkatSOLO: {
                type: Type.STRING,
                description: "Tingkat SOLO Taxonomy: 'Unistructural', 'Multistructural', 'Relational', atau 'Extended Abstract'"
              },
              atpText: {
                type: Type.STRING,
                description: "Deskripsi alur / jembatan menuju materi berikutnya"
              },
              iktpList: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING
                },
                description: "Daftar indikator ketercapaian tujuan pembelajaran (IKTP)"
              }
            },
            required: ["tpText", "lingkupMateri", "alokasiWaktu", "semester", "tingkatSOLO", "atpText", "iktpList"]
          }
        }
      }
    });

    const jsonText = response.text;
    if (!jsonText) {
      throw new Error("No response text from Gemini API.");
    }

    const tps = JSON.parse(jsonText.trim());
    res.json({ success: true, data: tps });

  } catch (error: any) {
    console.error("Error during deconstruction:", error);
    res.status(500).json({ error: error.message || "An error occurred during Gemini API processing." });
  }
});

// -------------------------------------------------------------
// 2. Storage Endpoints (Server Filesystem as local cloud database)
// -------------------------------------------------------------

// Load analysis results for a given GuruID
app.get("/api/load-analisis/:guruId", (req, res) => {
  try {
    const { guruId } = req.params;
    const filePath = path.join(DATA_DIR, `${guruId}_analisis.json`);
    
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return res.json({ success: true, data: JSON.parse(data) });
    } else {
      // Default empty array if no analysis exists yet
      return res.json({ success: true, data: [] });
    }
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Save analysis results for a given GuruID
app.post("/api/save-analisis/:guruId", (req, res) => {
  try {
    const { guruId } = req.params;
    const { tpList } = req.body;
    
    if (!Array.isArray(tpList)) {
      return res.status(400).json({ success: false, error: "tpList must be an array" });
    }

    const filePath = path.join(DATA_DIR, `${guruId}_analisis.json`);
    fs.writeFileSync(filePath, JSON.stringify(tpList, null, 2), "utf-8");
    
    res.json({ success: true, message: `Successfully saved ${tpList.length} items to database for ${guruId}` });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Save user suggestions / feedback (saran_komentar)
app.post("/api/save-saran", (req, res) => {
  try {
    const { guruId, namaGuru, text } = req.body;
    if (!guruId || !text) {
      return res.status(400).json({ success: false, error: "guruId and text are required" });
    }

    const saranPath = path.join(DATA_DIR, `saran.json`);
    let saranList = [];
    if (fs.existsSync(saranPath)) {
      try {
        saranList = JSON.parse(fs.readFileSync(saranPath, "utf-8"));
      } catch (e) {
        saranList = [];
      }
    }

    const newSaran = {
      id: `saran-${Date.now()}`,
      guruId,
      namaGuru: namaGuru || "Guru SMAN 1 Amonggedo",
      text,
      timestamp: new Date().toISOString()
    };

    saranList.push(newSaran);
    fs.writeFileSync(saranPath, JSON.stringify(saranList, null, 2), "utf-8");

    res.json({ success: true, data: newSaran });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all suggestions (for display)
app.get("/api/saran", (req, res) => {
  try {
    const saranPath = path.join(DATA_DIR, `saran.json`);
    if (fs.existsSync(saranPath)) {
      const data = fs.readFileSync(saranPath, "utf-8");
      return res.json({ success: true, data: JSON.parse(data) });
    }
    res.json({ success: true, data: [] });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Log teacher login sessions (teacher_sessions)
app.post("/api/log-session", (req, res) => {
  try {
    const { guruId, namaGuru, action } = req.body;
    if (!guruId) {
      return res.status(400).json({ success: false, error: "guruId is required" });
    }

    const sessionsPath = path.join(DATA_DIR, `sessions.json`);
    let sessions = [];
    if (fs.existsSync(sessionsPath)) {
      try {
        sessions = JSON.parse(fs.readFileSync(sessionsPath, "utf-8"));
      } catch (e) {
        sessions = [];
      }
    }

    const newSessionLog = {
      id: `session-${Date.now()}`,
      guruId,
      namaGuru: namaGuru || "Unknown Guru",
      action: action || "LOGIN",
      timestamp: new Date().toISOString()
    };

    sessions.push(newSessionLog);
    fs.writeFileSync(sessionsPath, JSON.stringify(sessions, null, 2), "utf-8");

    res.json({ success: true, log: newSessionLog });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// -------------------------------------------------------------
// 3. Vite Server / Production Asset Serving Setup
// -------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // In development mode, use Vite middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    // In production mode, serve built static assets
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`siModArO Server running at http://localhost:${PORT}`);
  });
}

startServer();
