/**
 * Reads the phone / computer a student is using from the browser.
 *
 * Android browsers expose the model code via User-Agent Client Hints
 * (`navigator.userAgentData.getHighEntropyValues(['model'])`) or in the UA string
 * (SM-A266B, 2312DRA50G, CPH2525, Infinix X6837, TECNO KJ5...).
 * The marketing name ("Samsung Galaxy A26 5G") lives in `data/device-names.json`,
 * which is lazy-loaded on demand so the main bundle stays small.
 * iPhone / iPad map to "iPhone" / "iPad" + iOS version; Desktop maps to browser + OS.
 */

export type DeviceKind = 'android' | 'ios' | 'tablet' | 'desktop' | 'other';

export interface StudentDeviceInfo {
  kind: DeviceKind;
  /** true when the site runs inside the EXAM COMMUNITY Android app (WebView) */
  isApp: boolean;
  /** Samsung, Xiaomi, Infinix, OPPO, Apple, ... */
  brand: string;
  /** raw model code from Client Hints or UA, e.g. SM-A266B (empty when unknown) */
  modelCode: string;
  /** what the admin panel shows, e.g. "Samsung Galaxy A26 5G" */
  label: string;
  os: string;
  browser: string;
  detectedAt: string;
}

interface NavigatorUAData {
  model?: string;
  platform?: string;
  mobile?: boolean;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
  }>;
}

const BRAND_BY_PREFIX: { re: RegExp; brand: string }[] = [
  { re: /^SM-/i, brand: 'Samsung' },
  { re: /^GT-/i, brand: 'Samsung' },
  { re: /^CPH/i, brand: 'OPPO' },
  { re: /^RMX/i, brand: 'realme' },
  { re: /^INFINIX\b/i, brand: 'Infinix' },
  { re: /^TECNO\b/i, brand: 'TECNO' },
  { re: /^ITEL\b/i, brand: 'itel' },
  { re: /^PIXEL\b/i, brand: 'Google' },
  { re: /^V\d{4}/i, brand: 'vivo' },
  { re: /^(ANY|ELP|ALI|FNE|CRT|RBN|BVL)-/i, brand: 'HONOR' },
  { re: /^(LE|NE|IN|KB|DN)\d{4}/i, brand: 'OnePlus' },
  { re: /^(M|2)\d{3,4}[A-Z]{2,}/i, brand: 'Xiaomi' },
  { re: /^REDMI\b/i, brand: 'Redmi' },
  { re: /^POCO\b/i, brand: 'POCO' },
  { re: /^MI\s/i, brand: 'Xiaomi' },
  { re: /^HUAWEI\b/i, brand: 'Huawei' },
  { re: /^NOKIA\b/i, brand: 'Nokia' },
  { re: /^MOTO\b/i, brand: 'Motorola' },
];

/** Model codes the browser reports that are not real models. */
const NOT_A_MODEL = /^(k|wv|mobile|tablet|linux|android|unknown|generic)$/i;

export function isAndroidAppUserAgent(ua: string): boolean {
  if (typeof window !== 'undefined') {
    const bridge = (window as unknown as { AndroidBridge?: unknown }).AndroidBridge;
    if (typeof bridge !== 'undefined') return true;
  }
  return /; wv\)/i.test(ua) && /Android/i.test(ua);
}

function readUserAgent(): string {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgent || '';
}

function isIpadDesktopMode(ua: string): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

function cleanModel(raw: string): string {
  let model = raw.trim();
  model = model.replace(/\s+Build[/:].*$/i, '');
  model = model.replace(/^(SAMSUNG|samsung|HUAWEI|Huawei)\s+/, '');
  model = model.replace(/\s*\((?:DS|Dual SIM)\)$/i, '');
  model = model.replace(/[/\s]+DS$/i, '');
  return model.replace(/\s+/g, ' ').trim();
}

/** Pulls the model code out of the Android platform token of the user agent. */
function androidModelCode(ua: string): string {
  const platform = (ua.match(/\(([^)]*Android[^)]*)\)/i) || [])[1] || '';
  const parts = platform
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (/^Android\b/i.test(part)) continue;
    if (/^Linux$/i.test(part)) continue;
    if (/^[a-z]{2}[-_][A-Za-z]{2}$/.test(part)) continue;
    if (NOT_A_MODEL.test(part)) continue;
    const model = cleanModel(part);
    if (model && !NOT_A_MODEL.test(model)) return model;
  }
  return '';
}

function detectOs(ua: string): string {
  const android = ua.match(/Android\s+([0-9.]+)/i);
  if (android) return `Android ${android[1]}`;
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    const ios = ua.match(/OS\s+([0-9_]+)/i);
    return ios ? `iOS ${ios[1].replace(/_/g, '.')}` : 'iOS';
  }
  if (isIpadDesktopMode(ua)) return 'iPadOS';
  if (/Windows NT 10\.0/i.test(ua)) return 'Windows 10/11';
  if (/Windows NT 6\.3/i.test(ua)) return 'Windows 8.1';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  const mac = ua.match(/Mac OS X\s+([0-9_]+)/i);
  if (mac) return `macOS ${mac[1].replace(/_/g, '.')}`;
  if (/Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'نظام غير معروف';
}

function detectBrowser(ua: string, isApp: boolean): string {
  if (isApp) return 'تطبيق الأندرويد';
  if (/EdgA?\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/SamsungBrowser/i.test(ua)) return 'Samsung Internet';
  if (/FxiOS|Firefox/i.test(ua)) return 'Firefox';
  if (/CriOS/i.test(ua)) return 'Chrome';
  if (/Chrome\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'متصفح غير معروف';
}

function brandFromCode(modelCode: string): string {
  if (!modelCode) return '';
  for (const entry of BRAND_BY_PREFIX) {
    if (entry.re.test(modelCode)) return entry.brand;
  }
  return '';
}

function formatBrandAndCode(brand: string, modelCode: string): string {
  if (!brand) return modelCode;
  if (!modelCode) return brand;
  const lowerBrand = brand.toLowerCase();
  const lowerCode = modelCode.toLowerCase();
  if (lowerCode === lowerBrand || lowerCode.startsWith(`${lowerBrand} `)) {
    return modelCode;
  }
  return `${brand} ${modelCode}`;
}

let nameTable: Record<string, string> | null = null;
let nameTablePromise: Promise<void> | null = null;

/** Loads the model-code -> marketing-name table once, on demand. */
export function loadDeviceNameTable(): Promise<void> {
  if (nameTable) return Promise.resolve();
  if (!nameTablePromise) {
    nameTablePromise = import('../data/device-names.json')
      .then((mod) => {
        const raw = (mod as unknown as { default?: Record<string, string> }).default ?? mod;
        nameTable = (raw && typeof raw === 'object' ? raw : {}) as Record<string, string>;
      })
      .catch(() => {
        nameTable = {};
      });
  }
  return nameTablePromise;
}

function lookupName(modelCode: string): string {
  if (!nameTable || !modelCode) return '';
  const direct = nameTable[modelCode];
  if (direct) return direct;
  const upper = modelCode.toUpperCase();
  if (nameTable[upper]) return nameTable[upper];
  const noSuffix = upper.replace(/[/-]?(DS|DUAL)$/, '');
  return nameTable[noSuffix] || '';
}

function buildLabel(
  kind: DeviceKind,
  brand: string,
  modelCode: string,
  os: string,
  browser: string,
  isIpad: boolean
): string {
  if (brand === 'Apple' && (kind === 'ios' || isIpad)) {
    return `${isIpad ? 'iPad' : 'iPhone'} · ${os}`;
  }
  if (kind === 'android' || kind === 'tablet') {
    const known = lookupName(modelCode);
    if (known) return known;
    const fallback = formatBrandAndCode(brand, modelCode);
    if (fallback) return fallback;
    return kind === 'tablet' ? 'تابلت أندرويد' : 'موبايل أندرويد';
  }
  if (kind === 'desktop') return `${browser} · ${os}`;
  return 'جهاز غير معروف';
}

function buildDevice(
  ua: string,
  withTable: boolean,
  overrideModelCode = ''
): StudentDeviceInfo {
  const isApp = isAndroidAppUserAgent(ua);
  const os = detectOs(ua);
  const browser = detectBrowser(ua, isApp);
  const ipadMatch = /iPad/i.test(ua) || isIpadDesktopMode(ua);

  let kind: DeviceKind = 'other';
  let modelCode = '';
  let brand = '';

  if (/Android/i.test(ua)) {
    kind = /Tablet/i.test(ua) && !/Mobile/i.test(ua) ? 'tablet' : 'android';
    modelCode = overrideModelCode || androidModelCode(ua);
    brand = brandFromCode(modelCode);
    if (!brand && /Samsung/i.test(ua)) brand = 'Samsung';
  } else if (ipadMatch) {
    kind = 'tablet';
    brand = 'Apple';
  } else if (/iPhone|iPod/i.test(ua)) {
    kind = 'ios';
    brand = 'Apple';
  } else if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) {
    kind = 'desktop';
    if (/Windows/i.test(ua)) brand = 'Windows';
    else if (/Macintosh|Mac OS X/i.test(ua)) brand = 'Apple';
    else if (/CrOS/i.test(ua)) brand = 'ChromeOS';
    else brand = 'Linux';
  }

  const label =
    withTable || kind !== 'android'
      ? buildLabel(kind, brand, modelCode, os, browser, ipadMatch)
      : formatBrandAndCode(brand, modelCode) ||
        (kind === 'android' ? 'موبايل أندرويد' : 'جهاز غير معروف');

  return {
    kind,
    isApp,
    brand,
    modelCode,
    label,
    os,
    browser,
    detectedAt: new Date().toISOString(),
  };
}

async function readHighEntropyAndroidModel(ua: string): Promise<string> {
  if (!/Android/i.test(ua) || typeof navigator === 'undefined') return '';
  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
  if (!uaData || typeof uaData.getHighEntropyValues !== 'function') return '';
  try {
    const hints = await uaData.getHighEntropyValues(['model']);
    if (typeof hints?.model === 'string') {
      const cleaned = cleanModel(hints.model);
      if (cleaned && !NOT_A_MODEL.test(cleaned)) {
        return cleaned;
      }
    }
  } catch {
    /* ignore and fall back to UA string parsing */
  }
  return '';
}

/** Quick label for places that cannot wait (falls back to brand + model code). */
export function detectDeviceSync(): StudentDeviceInfo {
  return buildDevice(readUserAgent(), false);
}

/** Full device info with Client Hints model + lazy-loaded marketing name on Android. */
export async function detectDevice(): Promise<StudentDeviceInfo> {
  const ua = readUserAgent();
  if (/Android/i.test(ua)) {
    const [hiModel] = await Promise.all([
      readHighEntropyAndroidModel(ua),
      loadDeviceNameTable(),
    ]);
    return buildDevice(ua, true, hiModel);
  }
  return buildDevice(ua, true);
}

/** One-line label stored on the student, e.g. "Samsung Galaxy A26 5G". */
export function detectDeviceLabelSync(): string {
  return detectDeviceSync().label;
}
