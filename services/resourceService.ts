import { StudyResourceItem } from '../types';
import { loadAppState, saveAppState, supabase, supabaseEnabled } from './supabaseService';

const RESOURCES_STORAGE_KEY = 'study_resources_v1';
const BLOB_PREFIX = 'study_blob::';
const IDB_NAME = 'ExamCommunityFilesDB';
const IDB_STORE = 'files';

export const DEFAULT_STUDY_RESOURCES: StudyResourceItem[] = [
  {
    id: 'builtin_pdf_po',
    grade: '2',
    subjectId: 'PRODUCTION_OPERATIONS',
    kind: 'pdf',
    sourceType: 'drive',
    title: 'ملخص إدارة الإنتاج والعمليات',
    description: 'ملخص شامل لمعايير المنهج',
    url: 'https://drive.google.com/file/d/162dVa3_hQuJWiQ2Q2CUhK4qJLPzbsERA/view?usp=sharing',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_pdf_eng',
    grade: '2',
    subjectId: 'ENGLISH',
    kind: 'pdf',
    sourceType: 'drive',
    title: 'ملخص اللغة الانجليزية',
    description: 'ملخص شامل لمعايير المنهج',
    url: 'https://drive.google.com/file/d/1joM5U6kDrMBWeb3Tz-EgsQ6PXomBjZc1/view?usp=sharing',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_pdf_fa',
    grade: '2',
    subjectId: 'FINANCIAL_ACCOUNTING',
    kind: 'pdf',
    sourceType: 'drive',
    title: 'ملخص مبادئ المحاسبة الإدارية',
    description: 'ملخص شامل لمعايير المنهج',
    url: 'https://drive.google.com/file/d/1MZz299Hmhralk5Tqjz0yudD9Vgifux6w/view?usp=drive_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_pdf_ba',
    grade: '2',
    subjectId: 'BUSINESS_ANALYTICS',
    kind: 'pdf',
    sourceType: 'drive',
    title: 'ملخص تحليلات الأعمال',
    description: 'ملخص شامل لمعايير المنهج',
    url: 'https://drive.google.com/file/d/1eNvzPqHbOwQEPLqQppQcQ6tSLSMEJpOu/view?usp=drive_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_vid_fa_1',
    grade: '2',
    subjectId: 'FINANCIAL_ACCOUNTING',
    kind: 'video',
    sourceType: 'drive',
    title: 'شرح أول وثاني مسألة في المقالي',
    description: 'فيديو شرح تفصيلي لأول وثاني مسألة',
    url: 'https://drive.google.com/file/d/15-mpAjhgZOIMQxvBSOSFWSG1oZ_EU0vB/view?usp=sharing',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_vid_ba_1',
    grade: '2',
    subjectId: 'BUSINESS_ANALYTICS',
    kind: 'video',
    sourceType: 'drive',
    title: 'الدرس الأول: مصفوفة ماكنزي',
    description: 'شرح تفاعلي لأسئلة المقالي',
    url: 'https://drive.google.com/file/d/1SdZuG42VFxeiccmZ0RCMy9zUPiGQG0Ol/view?usp=drive_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin_vid_ba_2',
    grade: '2',
    subjectId: 'BUSINESS_ANALYTICS',
    kind: 'video',
    sourceType: 'drive',
    title: 'الدرس الثاني: مصفوفة هوفر',
    description: 'شرح تفاعلي لأسئلة المقالي',
    url: 'https://drive.google.com/file/d/1e_YwXlOM8r3uWZhSbl_Fu158lkG5ZXzw/view?usp=drive_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export function loadLocalStudyResources(): StudyResourceItem[] {
  try {
    const raw = localStorage.getItem(RESOURCES_STORAGE_KEY);
    if (!raw) return DEFAULT_STUDY_RESOURCES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_STUDY_RESOURCES;
  } catch {
    return DEFAULT_STUDY_RESOURCES;
  }
}

export function saveLocalStudyResources(items: StudyResourceItem[]): void {
  try {
    localStorage.setItem(RESOURCES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

export async function syncLoadStudyResources(): Promise<StudyResourceItem[] | null> {
  if (!supabaseEnabled) return null;
  const remote = await loadAppState<StudyResourceItem[]>(RESOURCES_STORAGE_KEY);
  if (Array.isArray(remote)) {
    saveLocalStudyResources(remote);
    return remote;
  }
  return null;
}

export async function syncSaveStudyResources(items: StudyResourceItem[]): Promise<void> {
  saveLocalStudyResources(items);
  if (supabaseEnabled) {
    await saveAppState(RESOURCES_STORAGE_KEY, items);
  }
}

// ---------- IndexedDB Local Cache ----------
function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key: string, dataUrl: string): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
    req.onerror = () => reject(req.error);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('فشل قراءة الملف'));
    reader.readAsDataURL(file);
  });
}

export interface UploadFileResult {
  url: string;
  storageKind: 'supabase-storage' | 'cloud-db' | 'local-only';
  note?: string;
}

export async function uploadStudyFile(file: File): Promise<UploadFileResult> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const blobId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}`;

  // 1) Try Supabase Storage bucket "exam-files" if configured
  if (supabaseEnabled && supabase) {
    try {
      const path = `uploads/${blobId}`;
      const { error } = await supabase.storage
        .from('exam-files')
        .upload(path, file, { upsert: true, contentType: file.type || undefined });
      if (!error) {
        const { data } = supabase.storage.from('exam-files').getPublicUrl(path);
        if (data?.publicUrl) {
          return { url: data.publicUrl, storageKind: 'supabase-storage' };
        }
      }
    } catch {
      // Fallback cleanly below if bucket isn't configured
    }
  }

  // 2) Convert to Data URL and persist cleanly
  const dataUrl = await fileToDataUrl(file);
  try {
    await idbPut(blobId, dataUrl);
  } catch {
    // ignore IDB errors
  }

  if (file.size <= 3.5 * 1024 * 1024) {
    if (supabaseEnabled) {
      await saveAppState(`${BLOB_PREFIX}${blobId}`, dataUrl);
    }
    return { url: `cloudblob://${blobId}`, storageKind: 'cloud-db' };
  }

  return {
    url: `idb://${blobId}`,
    storageKind: 'local-only',
    note: 'الملف أكبر من 3.5MB وتم حفظه على هذا الجهاز فقط؛ لكي يعمل عند جميع الطلاب يُفضّل رفعه على Google Drive ووضع الرابط.',
  };
}

export async function resolveStudyResourceUrl(rawUrl: string): Promise<{
  playableUrl: string;
  externalUrl: string;
  isIframe: boolean;
}> {
  if (rawUrl.startsWith('cloudblob://')) {
    const id = rawUrl.slice('cloudblob://'.length);
    let dataUrl = await idbGet(id).catch(() => null);
    if (!dataUrl && supabaseEnabled) {
      dataUrl = await loadAppState<string>(`${BLOB_PREFIX}${id}`);
      if (dataUrl) void idbPut(id, dataUrl).catch(() => {});
    }
    const finalUrl = dataUrl || '';
    return { playableUrl: finalUrl, externalUrl: finalUrl, isIframe: false };
  }

  if (rawUrl.startsWith('idb://')) {
    const id = rawUrl.slice('idb://'.length);
    const dataUrl = (await idbGet(id).catch(() => null)) || '';
    return { playableUrl: dataUrl, externalUrl: dataUrl, isIframe: false };
  }

  // Google Drive parser
  const driveFileMatch =
    rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    rawUrl.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (driveFileMatch && rawUrl.includes('drive.google.com')) {
    const fileId = driveFileMatch[1];
    return {
      playableUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      externalUrl: `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
      isIframe: true,
    };
  }

  // YouTube parser
  const ytMatch =
    rawUrl.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]+)/) ||
    rawUrl.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (ytMatch) {
    return {
      playableUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      externalUrl: rawUrl,
      isIframe: true,
    };
  }

  // Direct uploaded URL (e.g. Supabase Storage or direct .mp4 / .pdf)
  return {
    playableUrl: rawUrl,
    externalUrl: rawUrl,
    isIframe: rawUrl.toLowerCase().includes('.pdf'),
  };
}
