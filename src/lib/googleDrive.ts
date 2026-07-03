import { initializeApp } from "firebase/app";
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User, 
  browserSessionPersistence, 
  setPersistence 
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Provider with required Drive scopes
export const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/drive.readonly");
provider.addScope("https://www.googleapis.com/auth/drive.file");
provider.addScope("https://www.googleapis.com/auth/userinfo.profile");
provider.addScope("https://www.googleapis.com/auth/userinfo.email");

// Set session persistence so page refresh keeps user logged in
try {
  setPersistence(auth, browserSessionPersistence);
} catch (e) {
  console.warn("Failed to set persistence:", e);
}

let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Initialize auth state and cache token
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      // If we have a cached token, use it.
      // Otherwise, we might need a fresh sign in if token was lost (browser refreshed).
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        // Try to get token from session storage (safely)
        let savedToken: string | null = null;
        try {
          savedToken = sessionStorage.getItem("gdrive_access_token");
        } catch (e) {
          // Local storage / session storage blocked in iframe
        }
        
        if (savedToken) {
          cachedAccessToken = savedToken;
          if (onAuthSuccess) onAuthSuccess(user, savedToken);
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure();
        }
      }
    } else {
      cachedAccessToken = null;
      try {
        sessionStorage.removeItem("gdrive_access_token");
      } catch (e) {}
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Google sign in popup
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Gagal memperoleh token akses dari Google OAuth.");
    }

    cachedAccessToken = credential.accessToken;
    try {
      sessionStorage.setItem("gdrive_access_token", cachedAccessToken);
    } catch (e) {
      // ignored if session storage blocked
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error("Sign in error:", error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const googleSignOut = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  try {
    sessionStorage.removeItem("gdrive_access_token");
  } catch (e) {}
};

export const getCachedToken = (): string | null => {
  return cachedAccessToken;
};

// -------------------------------------------------------------
// Google Drive Helper Functions
// -------------------------------------------------------------

// Utility to search for files/folders in Google Drive
async function searchFile(
  accessToken: string,
  query: string,
  extraParams = ""
): Promise<any[]> {
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType)${extraParams}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Drive API error search: ${response.status} - ${errText}`);
  }
  const result = await response.json();
  return result.files || [];
}

// Find folder ID by name, optional parent ID
export async function findFolderId(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string | null> {
  let query = `name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    query += ` and '${parentId}' in parents`;
  }
  const files = await searchFile(accessToken, query);
  return files.length > 0 ? files[0].id : null;
}

// Create folder
export async function createFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const response = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: parentId ? [parentId] : undefined,
    }),
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Drive API error creating folder: ${response.status} - ${errText}`);
  }
  const result = await response.json();
  return result.id;
}

// Ensure complete directory structure: /siModArO-Database/{GuruID}/ and return {GuruID} folder ID
export async function getOrCreateGuruFolder(
  accessToken: string,
  guruId: string
): Promise<string> {
  // 1. Get or create siModArO-Database root folder
  let rootFolderId = await findFolderId(accessToken, "siModArO-Database");
  if (!rootFolderId) {
    rootFolderId = await createFolder(accessToken, "siModArO-Database");
  }

  // 2. Get or create {GuruID} folder inside siModArO-Database
  let guruFolderId = await findFolderId(accessToken, guruId, rootFolderId);
  if (!guruFolderId) {
    guruFolderId = await createFolder(accessToken, guruId, rootFolderId);
  }

  return guruFolderId;
}

// Find a file inside folder
export async function findFileInFolder(
  accessToken: string,
  fileName: string,
  folderId: string
): Promise<string | null> {
  const query = `name = '${fileName}' and '${folderId}' in parents and trashed = false`;
  const files = await searchFile(accessToken, query);
  return files.length > 0 ? files[0].id : null;
}

// Read file contents by fileId
export async function readFileContent(accessToken: string, fileId: string): Promise<any> {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Gagal membaca isi berkas Drive: ${response.statusText}`);
  }
  return await response.json();
}

// Write/Create/Overwrite file in folder
export async function saveFileToFolder(
  accessToken: string,
  folderId: string,
  fileName: string,
  content: any
): Promise<string> {
  // Check if file already exists
  const existingFileId = await findFileInFolder(accessToken, fileName, folderId);

  if (existingFileId) {
    // Overwrite existing file
    const response = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(content),
      }
    );
    if (!response.ok) {
      throw new Error(`Gagal memperbarui berkas '${fileName}' di Drive: ${response.statusText}`);
    }
    return existingFileId;
  } else {
    // Create new file metadata first
    const metaResponse = await fetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: fileName,
        parents: [folderId],
        mimeType: "application/json",
      }),
    });
    if (!metaResponse.ok) {
      throw new Error(`Gagal membuat metadata berkas '${fileName}' di Drive`);
    }
    const metaResult = await metaResponse.json();
    const newFileId = metaResult.id;

    // Upload content media
    const contentResponse = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${newFileId}?uploadType=media`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(content),
      }
    );
    if (!contentResponse.ok) {
      throw new Error(`Gagal menulis konten berkas '${fileName}' di Drive`);
    }
    return newFileId;
  }
}

// -------------------------------------------------------------
// 3. Admin Database Fetcher from Folder ID: 1Fxz65TWY9sURsNltBU_6xw39HmSqtoge
// -------------------------------------------------------------
export async function fetchAdminDatabaseCP(
  accessToken: string,
  mapel: string,
  fase: string,
  kelas: string
): Promise<any> {
  const adminFolderId = "1Fxz65TWY9sURsNltBU_6xw39HmSqtoge";
  
  // Format the filename, replacing spaces with underscores
  const cleanMapel = mapel.replace(/\s+/g, "_");
  const fileName = `cp_${cleanMapel}_${fase}_${kelas}.json`;

  const query = `name = '${fileName}' and '${adminFolderId}' in parents and trashed = false`;
  
  // We need to support shared drives/all drives parameters
  const files = await searchFile(
    accessToken, 
    query, 
    "&supportsAllDrives=true&includeItemsFromAllDrives=true"
  );

  if (files.length === 0) {
    throw new Error(`Berkas database CP '${fileName}' tidak ditemukan di folder bersama Admin.`);
  }

  const fileId = files[0].id;
  return await readFileContent(accessToken, fileId);
}
