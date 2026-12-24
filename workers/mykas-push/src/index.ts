export interface Env {
  /** Isi utuh JSON Service Account dari Firebase Console (Project Settings -> Service Accounts) */
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  /** Kunci rahasia bebas untuk mengamankan endpoint /broadcast-update, /send-test, & /run-cron-now */
  PUSH_API_SECRET: string;
  /** Opsional: URL version.json produksi (default: https://mykas.pages.dev/version.json) */
  APP_VERSION_URL?: string;
}

interface ScheduledEvent {
  cron: string;
  scheduledTime: number;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

interface NotifPrefs {
  dailyReminderEnabled: boolean;
  budgetWalletEnabled: boolean;
  routineAlertEnabled: boolean;
  goalsReportEnabled: boolean;
  insightEnabled: boolean;
}

interface TokenDeviceRecord {
  docName: string;
  uid: string;
  token: string;
  platform: string;
  language: 'id' | 'en';
  enabled: boolean;
  prefs: NotifPrefs;
}

interface PushMessagePayload {
  title: string;
  body: string;
  channelId:
    | 'mykas_budget_v5'
    | 'mykas_reminder_v5'
    | 'mykas_goals_v5'
    | 'mykas_security_v5';
  category: string;
  dedupeKey: string;
  target: 'notifikasi' | 'update';
  version?: string;
  titleId?: string;
  titleEn?: string;
  bodyId?: string;
  bodyEn?: string;
}

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

type ForcedJobMode = 'auto' | 'daily' | 'monthly' | 'routine' | 'update';

interface SendFcmOutcome {
  status: 'sent' | 'stale' | 'failed';
  detail?: string;
}

const DEFAULT_APP_VERSION_URL = 'https://mykas.pages.dev/version.json';
const WORKER_STATE_DOC_PATH = 'mykasMeta/pushWorkerState';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/firebase.messaging',
  'https://www.googleapis.com/auth/datastore'
].join(' ');

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type'
};

// Random Window per 15 menit (WIB)
// Pagi: 08:00 - 10:45 WIB (12 slot: 0..11)
// Sore-Malam: 17:00 - 20:30 WIB (15 slot: 0..14)
const MORNING_START_HOUR_WIB = 8;
const MORNING_SLOTS = 12;
const EVENING_START_HOUR_WIB = 17;
const EVENING_SLOTS = 15;

const DAILY_REMINDER_COPIES: ReadonlyArray<{
  titleId: string;
  bodyId: string;
  titleEn: string;
  bodyEn: string;
}> = [
  {
    titleId: '10 detik buat rapikan hari ini ✨',
    bodyId:
      'Ada transaksi hari ini? Catat sebentar di MyKas biar pikiran lebih tenang.',
    titleEn: '10 seconds to tidy today ✨',
    bodyEn:
      'Any transactions today? Log them in MyKas for instant peace of mind.'
  },
  {
    titleId: 'Gimana pengeluaran hari ini?',
    bodyId:
      'Yuk simpan catatan hari ini mumpung nominalnya masih segar di ingatan.',
    titleEn: 'How did spending go today?',
    bodyEn:
      'Save today’s expenses while the numbers are still fresh in your mind.'
  },
  {
    titleId: 'Jaga ritme sehat keuanganmu',
    bodyId:
      'Catatan kecil setiap hari bikin kamu makin pegang kendali penuh.',
    titleEn: 'Keep your money rhythm steady',
    bodyEn:
      'A tiny daily log helps you stay effortlessly in control of your money.'
  },
  {
    titleId: 'Sore santai, catatan tetap rapi',
    bodyId:
      'Belum ada transaksi tercatat hari ini. Kalau lagi hemat, mantap banget!',
    titleEn: 'Calm evening, tidy records',
    bodyEn:
      'No entries logged today yet. If you had a no-spend day, great job!'
  }
];

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function toBase64Url(input: ArrayBuffer | Uint8Array | string): string {
  const bytes =
    typeof input === 'string'
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function parseServiceAccount(env: Env): ServiceAccount {
  const parsed = JSON.parse(
    env.FIREBASE_SERVICE_ACCOUNT_JSON
  ) as Partial<ServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON tidak valid atau belum lengkap.'
    );
  }
  return {
    project_id: parsed.project_id,
    client_email: parsed.client_email,
    private_key: parsed.private_key
  };
}

async function readGoogleErrorDetail(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  if (!raw) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(raw) as
      | { error?: { message?: string; status?: string } | string }
      | Array<{ error?: { message?: string; status?: string } }>;
    if (Array.isArray(parsed) && parsed[0]?.error?.message) {
      return `${parsed[0].error.status || res.status}: ${parsed[0].error.message}`;
    }
    if (!Array.isArray(parsed) && parsed.error) {
      if (typeof parsed.error === 'string') return parsed.error;
      if (parsed.error.message) {
        return `${parsed.error.status || res.status}: ${parsed.error.message}`;
      }
    }
  } catch {
    // Gunakan raw text
  }
  return raw.slice(0, 350);
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt > nowSec + 120) {
    return cachedAccessToken.token;
  }

  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = toBase64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: OAUTH_SCOPES,
      aud: GOOGLE_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600
    })
  );
  const signingInput = `${header}.${claim}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${toBase64Url(signature)}`;

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!res.ok) {
    const detail = await readGoogleErrorDetail(res);
    throw new Error(`Gagal mengambil OAuth token Google (${res.status}): ${detail}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: nowSec + (data.expires_in ?? 3500)
  };
  return data.access_token;
}

function readBool(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  fallback: boolean
): boolean {
  const v = fields?.[key]?.booleanValue;
  return typeof v === 'boolean' ? v : fallback;
}

function readStr(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  fallback = ''
): string {
  const v = fields?.[key]?.stringValue;
  return typeof v === 'string' ? v : fallback;
}

function getWibNow(): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateISO: string;
  periodKey: string;
  prevMonthLabelId: string;
  prevMonthLabelEn: string;
} {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();
  const dateISO = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const periodKey = `${year}-${String(month).padStart(2, '0')}`;

  const prevMonthDate = new Date(Date.UTC(year, month - 2, 1));
  const prevMonthLabelId = prevMonthDate.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
  const prevMonthLabelEn = prevMonthDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });

  return {
    year,
    month,
    day,
    hour,
    minute,
    dateISO,
    periodKey,
    prevMonthLabelId,
    prevMonthLabelEn
  };
}

function pickUserRandomSlot(
  uid: string,
  dateISO: string,
  jobKey: string,
  totalSlots: number
): number {
  return hashString(`${uid}:${dateISO}:${jobKey}`) % totalSlots;
}

async function fetchAllActiveDevices(
  sa: ServiceAccount,
  accessToken: string
): Promise<TokenDeviceRecord[]> {
  const url = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'fcmTokens', allDescendants: true }]
      }
    })
  });

  if (!res.ok) {
    const detail = await readGoogleErrorDetail(res);
    throw new Error(
      `Gagal membaca fcmTokens Firestore (${res.status}) [project=${sa.project_id}, account=${sa.client_email}]: ${detail}`
    );
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
  const devices: TokenDeviceRecord[] = [];

  for (const row of rows) {
    const doc = row.document;
    if (!doc?.name || !doc.fields) continue;

    const enabled = readBool(doc.fields, 'enabled', true);
    const token = readStr(doc.fields, 'token').trim();
    if (!enabled || !token) continue;

    const uidMatch = doc.name.match(/\/documents\/users\/([^/]+)\/fcmTokens\//);
    if (!uidMatch?.[1]) continue;

    const notifMap = doc.fields.notifPrefs?.mapValue?.fields;
    const langRaw = readStr(doc.fields, 'language', 'id');

    devices.push({
      docName: doc.name,
      uid: uidMatch[1],
      token,
      platform: readStr(doc.fields, 'platform', 'android'),
      language: langRaw === 'en' ? 'en' : 'id',
      enabled,
      prefs: {
        dailyReminderEnabled: readBool(notifMap, 'dailyReminderEnabled', true),
        budgetWalletEnabled: readBool(notifMap, 'budgetWalletEnabled', true),
        routineAlertEnabled: readBool(notifMap, 'routineAlertEnabled', true),
        goalsReportEnabled: readBool(notifMap, 'goalsReportEnabled', true),
        insightEnabled: readBool(notifMap, 'insightEnabled', true)
      }
    });
  }

  return devices;
}

async function hasUserLoggedTransactionOnDate(
  projectId: string,
  accessToken: string,
  uid: string,
  dateISO: string
): Promise<boolean> {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'transactions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'dateISO' },
            op: 'EQUAL',
            value: { stringValue: dateISO }
          }
        },
        limit: 1
      }
    })
  });

  if (!res.ok) return false;
  const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
  return rows.some((row) => Boolean(row.document));
}

async function findUnrecordedMonthlyRoutineName(
  projectId: string,
  accessToken: string,
  uid: string,
  periodKey: string
): Promise<string | null> {
  const routineUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}/routineItems?pageSize=50`;
  const routineRes = await fetch(routineUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!routineRes.ok) return null;

  const routineData = (await routineRes.json()) as {
    documents?: FirestoreDocument[];
  };
  const monthlyItems = (routineData.documents ?? [])
    .map((doc) => ({
      id: readStr(doc.fields, 'id') || doc.name.split('/').pop() || '',
      name: readStr(doc.fields, 'name').trim(),
      frequency: readStr(doc.fields, 'frequency')
    }))
    .filter((item) => item.frequency === 'monthly' && item.id && item.name);

  if (monthlyItems.length === 0) return null;

  const txUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}:runQuery`;
  const txRes = await fetch(txUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'transactions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'periodKey' },
            op: 'EQUAL',
            value: { stringValue: periodKey }
          }
        }
      }
    })
  });

  const recordedIds = new Set<string>();
  if (txRes.ok) {
    const txRows = (await txRes.json()) as Array<{
      document?: FirestoreDocument;
    }>;
    for (const row of txRows) {
      const rid = readStr(row.document?.fields, 'routineId');
      if (rid) recordedIds.add(rid);
    }
  }

  const missing = monthlyItems.find((item) => !recordedIds.has(item.id));
  return missing?.name ?? null;
}

async function deleteStaleTokenDoc(
  docName: string,
  accessToken: string
): Promise<void> {
  await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` }
  }).catch(() => {});
}

async function sendFcmHighPriority(
  projectId: string,
  accessToken: string,
  device: TokenDeviceRecord,
  payload: PushMessagePayload
): Promise<SendFcmOutcome> {
  const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

  // Tag statis 'mykas_app_update' membuat Android menimpa notifikasi update lama menjadi 1 saja
  const androidTag =
    payload.target === 'update' ? 'mykas_app_update' : payload.dedupeKey;

  const body = {
    message: {
      token: device.token,
      notification: {
        title: payload.title,
        body: payload.body
      },
      data: {
        target: payload.target,
        category: payload.category,
        dedupeKey: payload.dedupeKey,
        ...(payload.version ? { version: payload.version } : {}),
        titleId: payload.titleId ?? payload.title,
        titleEn: payload.titleEn ?? payload.title,
        bodyId: payload.bodyId ?? payload.body,
        bodyEn: payload.bodyEn ?? payload.body
      },
      android: {
        priority: 'HIGH',
        ttl: '86400s',
        notification: {
          channel_id: payload.channelId,
          sound: 'suara_notif_mykas',
          icon: 'ic_stat_mykas',
          color: '#730217',
          default_vibrate_timings: false,
          notification_priority: 'PRIORITY_HIGH',
          visibility: 'PUBLIC',
          tag: androidTag
        }
      },
      apns: {
        headers: {
          'apns-priority': '10',
          ...(payload.target === 'update'
            ? { 'apns-collapse-id': 'mykas_app_update' }
            : {})
        },
        payload: {
          aps: {
            sound: 'default',
            'content-available': 1
          }
        }
      }
    }
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.ok) return { status: 'sent' };

  const detail = await readGoogleErrorDetail(res);
  if (
    res.status === 404 ||
    detail.includes('UNREGISTERED') ||
    detail.includes('registration-token-not-registered')
  ) {
    await deleteStaleTokenDoc(device.docName, accessToken);
    return { status: 'stale', detail };
  }

  return { status: 'failed', detail };
}

async function broadcastAppUpdateToDevices(
  projectId: string,
  accessToken: string,
  devices: TokenDeviceRecord[],
  versionTag: string
): Promise<{ sent: number; stale: number; errors: string[] }> {
  let sent = 0;
  let stale = 0;
  const errors: string[] = [];

  const titleId = 'Ada yang baru di MyKas ✨';
  const bodyId =
    'Perbaikan & peningkatan siap dipakai. Buka MyKas dan ketuk Perbarui ya.';
  const titleEn = 'Something new in MyKas ✨';
  const bodyEn =
    'Fresh improvements are ready. Open MyKas and tap Update.';

  for (const device of devices) {
    const res = await sendFcmHighPriority(projectId, accessToken, device, {
      title: device.language === 'en' ? titleEn : titleId,
      body: device.language === 'en' ? bodyEn : bodyId,
      channelId: 'mykas_reminder_v5',
      category: 'reminder',
      dedupeKey: `mykas_update:${versionTag}`,
      target: 'update',
      version: versionTag,
      titleId,
      titleEn,
      bodyId,
      bodyEn
    });
    if (res.status === 'sent') sent++;
    else if (res.status === 'stale') stale++;
    else if (res.detail) errors.push(res.detail);
  }

  return { sent, stale, errors };
}

async function readLastBroadcastBuildId(
  projectId: string,
  accessToken: string
): Promise<{ exists: boolean; buildId: string | null }> {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${WORKER_STATE_DOC_PATH}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (res.status === 404) {
    return { exists: false, buildId: null };
  }
  if (!res.ok) {
    throw new Error(`Gagal membaca state versi Worker (${res.status})`);
  }
  const doc = (await res.json()) as FirestoreDocument;
  const saved = readStr(doc.fields, 'lastBroadcastBuildId').trim();
  return { exists: true, buildId: saved || null };
}

async function writeLastBroadcastBuildId(
  projectId: string,
  accessToken: string,
  buildId: string
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${WORKER_STATE_DOC_PATH}?updateMask.fieldPaths=lastBroadcastBuildId&updateMask.fieldPaths=updatedAt`;
  await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      fields: {
        lastBroadcastBuildId: { stringValue: buildId },
        updatedAt: { stringValue: new Date().toISOString() }
      }
    })
  });
}

async function checkAndBroadcastAppUpdate(env: Env): Promise<{
  checked: boolean;
  broadcasted: boolean;
  buildId?: string;
  sent?: number;
  stale?: number;
}> {
  try {
    const versionUrl = (env.APP_VERSION_URL || DEFAULT_APP_VERSION_URL).trim();
    const versionRes = await fetch(`${versionUrl}?t=${Date.now()}`, {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache'
      }
    });
    if (!versionRes.ok) {
      return { checked: false, broadcasted: false };
    }

    const versionJson = (await versionRes.json()) as { buildId?: string };
    const remoteBuildId =
      typeof versionJson?.buildId === 'string'
        ? versionJson.buildId.trim()
        : '';

    if (!remoteBuildId || remoteBuildId === 'dev') {
      return { checked: false, broadcasted: false };
    }

    const sa = parseServiceAccount(env);
    const accessToken = await getGoogleAccessToken(sa);
    const state = await readLastBroadcastBuildId(sa.project_id, accessToken);

    if (!state.exists) {
      await writeLastBroadcastBuildId(
        sa.project_id,
        accessToken,
        remoteBuildId
      );
      return { checked: true, broadcasted: false, buildId: remoteBuildId };
    }

    if (state.buildId === remoteBuildId) {
      return { checked: true, broadcasted: false, buildId: remoteBuildId };
    }

    const devices = await fetchAllActiveDevices(sa, accessToken);
    const result = await broadcastAppUpdateToDevices(
      sa.project_id,
      accessToken,
      devices,
      remoteBuildId
    );
    await writeLastBroadcastBuildId(sa.project_id, accessToken, remoteBuildId);

    return {
      checked: true,
      broadcasted: true,
      buildId: remoteBuildId,
      sent: result.sent,
      stale: result.stale
    };
  } catch {
    return { checked: false, broadcasted: false };
  }
}

async function runScheduledPushJobs(
  env: Env,
  forceAll = false,
  mode: ForcedJobMode = 'auto'
): Promise<{
  job: string;
  wibTime: string;
  sent: number;
  skipped: number;
  stale: number;
}> {
  if (mode === 'update') {
    const upd = await checkAndBroadcastAppUpdate(env);
    const wib = getWibNow();
    return {
      job: upd.broadcasted ? 'app_update_broadcasted' : 'app_update_up_to_date',
      wibTime: `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')} WIB`,
      sent: upd.sent ?? 0,
      skipped: 0,
      stale: upd.stale ?? 0
    };
  }

  const wib = getWibNow();
  const wibTime = `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')} WIB`;

  const morningSlot =
    (wib.hour - MORNING_START_HOUR_WIB) * 4 + Math.floor(wib.minute / 15);
  const eveningSlot =
    (wib.hour - EVENING_START_HOUR_WIB) * 4 + Math.floor(wib.minute / 15);

  const isMorningWindow = morningSlot >= 0 && morningSlot < MORNING_SLOTS;
  const isEveningWindow = eveningSlot >= 0 && eveningSlot < EVENING_SLOTS;

  if (!forceAll) {
    if (!isMorningWindow && !isEveningWindow) {
      return { job: 'outside_window', wibTime, sent: 0, skipped: 0, stale: 0 };
    }
    if (isMorningWindow && wib.day !== 1 && wib.day !== 20) {
      return { job: 'morning_idle', wibTime, sent: 0, skipped: 0, stale: 0 };
    }
  }

  const sa = parseServiceAccount(env);
  const accessToken = await getGoogleAccessToken(sa);
  const devices = await fetchAllActiveDevices(sa, accessToken);

  let sent = 0;
  let skipped = 0;
  let stale = 0;

  const runMonthly =
    mode === 'monthly' || (mode === 'auto' && isMorningWindow && wib.day === 1);
  const runRoutine =
    mode === 'routine' || (mode === 'auto' && isMorningWindow && wib.day === 20);
  const runDaily =
    mode === 'daily' ||
    (mode === 'auto' &&
      (isEveningWindow || (forceAll && !runMonthly && !runRoutine)));

  // 1. Jendela Sore-Malam (17:00 - 20:30 WIB, acak per user & tanggal): Pengingat Catat Harian
  if (runDaily) {
    const userLoggedTodayCache = new Map<string, boolean>();

    for (const device of devices) {
      if (!device.prefs.dailyReminderEnabled) {
        skipped++;
        continue;
      }

      const targetSlot = pickUserRandomSlot(
        device.uid,
        wib.dateISO,
        'daily_reminder',
        EVENING_SLOTS
      );
      if (!forceAll && targetSlot !== eveningSlot) {
        skipped++;
        continue;
      }

      let hasLogged = userLoggedTodayCache.get(device.uid);
      if (hasLogged === undefined) {
        hasLogged = await hasUserLoggedTransactionOnDate(
          sa.project_id,
          accessToken,
          device.uid,
          wib.dateISO
        );
        userLoggedTodayCache.set(device.uid, hasLogged);
      }

      if (hasLogged) {
        skipped++;
        continue;
      }

      const copyIndex =
        hashString(`${device.uid}:${wib.dateISO}:copy`) %
        DAILY_REMINDER_COPIES.length;
      const copy = DAILY_REMINDER_COPIES[copyIndex];

      const res = await sendFcmHighPriority(
        sa.project_id,
        accessToken,
        device,
        {
          title: device.language === 'en' ? copy.titleEn : copy.titleId,
          body: device.language === 'en' ? copy.bodyEn : copy.bodyId,
          channelId: 'mykas_reminder_v5',
          category: 'reminder',
          dedupeKey: `daily_expense_reminder:${wib.dateISO}`,
          target: 'notifikasi',
          titleId: copy.titleId,
          titleEn: copy.titleEn,
          bodyId: copy.bodyId,
          bodyEn: copy.bodyEn
        }
      );

      if (res.status === 'sent') sent++;
      else if (res.status === 'stale') stale++;
    }

    return {
      job: forceAll
        ? 'daily_reminder_forced'
        : `daily_reminder_slot_${eveningSlot}`,
      wibTime,
      sent,
      skipped,
      stale
    };
  }

  // 2. Jendela Pagi Tgl 1 (08:00 - 10:45 WIB, acak per user): Laporan Bulanan
  if (runMonthly) {
    for (const device of devices) {
      if (!device.prefs.goalsReportEnabled) {
        skipped++;
        continue;
      }

      const targetSlot = pickUserRandomSlot(
        device.uid,
        wib.dateISO,
        'monthly_report',
        MORNING_SLOTS
      );
      if (!forceAll && targetSlot !== morningSlot) {
        skipped++;
        continue;
      }

      const titleId = `Kilas balik ${wib.prevMonthLabelId} siap ✨`;
      const bodyId = `Intip pola keuanganmu bulan lalu di Analisis biar langkah bulan ini makin terarah.`;
      const titleEn = `Your ${wib.prevMonthLabelEn} recap is ready ✨`;
      const bodyEn = `See last month’s money patterns in Analytics to plan this month with clarity.`;

      const res = await sendFcmHighPriority(
        sa.project_id,
        accessToken,
        device,
        {
          title: device.language === 'en' ? titleEn : titleId,
          body: device.language === 'en' ? bodyEn : bodyId,
          channelId: 'mykas_goals_v5',
          category: 'monthly_report',
          dedupeKey: `monthly_report_available:${wib.periodKey}`,
          target: 'notifikasi',
          titleId,
          titleEn,
          bodyId,
          bodyEn
        }
      );

      if (res.status === 'sent') sent++;
      else if (res.status === 'stale') stale++;
    }

    return {
      job: forceAll
        ? 'monthly_report_forced'
        : `monthly_report_slot_${morningSlot}`,
      wibTime,
      sent,
      skipped,
      stale
    };
  }

  // 3. Jendela Pagi Tgl 20 (08:00 - 10:45 WIB, acak per user): Pos Rutin Bulanan
  if (runRoutine) {
    const userRoutineMissingCache = new Map<string, string | null>();

    for (const device of devices) {
      if (!device.prefs.routineAlertEnabled) {
        skipped++;
        continue;
      }

      const targetSlot = pickUserRandomSlot(
        device.uid,
        wib.dateISO,
        'routine_reminder',
        MORNING_SLOTS
      );
      if (!forceAll && targetSlot !== morningSlot) {
        skipped++;
        continue;
      }

      let missingName = userRoutineMissingCache.get(device.uid);
      if (missingName === undefined) {
        missingName = await findUnrecordedMonthlyRoutineName(
          sa.project_id,
          accessToken,
          device.uid,
          wib.periodKey
        );
        userRoutineMissingCache.set(device.uid, missingName);
      }

      if (!missingName) {
        skipped++;
        continue;
      }

      const titleId = `Waktunya cek pos ${missingName}`;
      const bodyId = `Pos rutin ${missingName} belum tercatat bulan ini. Yuk lengkapi biar anggaran tetap pas.`;
      const titleEn = `Time to check ${missingName}`;
      const bodyEn = `Routine ${missingName} isn’t logged yet this month. Add it to keep your budget aligned.`;

      const res = await sendFcmHighPriority(
        sa.project_id,
        accessToken,
        device,
        {
          title: device.language === 'en' ? titleEn : titleId,
          body: device.language === 'en' ? bodyEn : bodyId,
          channelId: 'mykas_reminder_v5',
          category: 'recurring_bills',
          dedupeKey: `routine_unrecorded:${wib.periodKey}:${missingName}`,
          target: 'notifikasi',
          titleId,
          titleEn,
          bodyId,
          bodyEn
        }
      );

      if (res.status === 'sent') sent++;
      else if (res.status === 'stale') stale++;
    }

    return {
      job: forceAll
        ? 'routine_reminder_forced'
        : `routine_reminder_slot_${morningSlot}`,
      wibTime,
      sent,
      skipped,
      stale
    };
  }

  return { job: 'morning_idle', wibTime, sent: 0, skipped: 0, stale: 0 };
}

function isAuthorized(request: Request, env: Env): boolean {
  const expected = env.PUSH_API_SECRET?.trim();
  if (!expected) return false;
  const authHeader = request.headers.get('Authorization') || '';
  return authHeader === `Bearer ${expected}`;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'mykas-push-worker' });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    try {
      const sa = parseServiceAccount(env);
      const accessToken = await getGoogleAccessToken(sa);
      const devices = await fetchAllActiveDevices(sa, accessToken);

      if (url.pathname === '/broadcast-update') {
        const body = (await request.json().catch(() => ({}))) as {
          version?: string;
        };
        const versionTag = body.version?.trim() || `${Date.now()}`;
        const result = await broadcastAppUpdateToDevices(
          sa.project_id,
          accessToken,
          devices,
          versionTag
        );
        await writeLastBroadcastBuildId(
          sa.project_id,
          accessToken,
          versionTag
        ).catch(() => {});

        return jsonResponse({
          ok: true,
          totalDevices: devices.length,
          sent: result.sent,
          stale: result.stale,
          ...(result.errors.length > 0 ? { errors: result.errors } : {})
        });
      }

      if (url.pathname === '/send-test') {
        const body = (await request.json().catch(() => ({}))) as {
          uid?: string;
          title?: string;
          message?: string;
        };
        const targets = body.uid
          ? devices.filter((d) => d.uid === body.uid)
          : devices;

        let sent = 0;
        let stale = 0;
        const errors: string[] = [];
        const title = body.title?.trim() || 'Halo dari MyKas ✨';
        const message =
          body.message?.trim() ||
          'Notifikasi berhasil terhubung! Semua pengingat keuangan siap menemani harimu.';

        for (const device of targets) {
          const res = await sendFcmHighPriority(
            sa.project_id,
            accessToken,
            device,
            {
              title,
              body: message,
              channelId: 'mykas_reminder_v5',
              category: 'reminder',
              dedupeKey: `mykas_test:${Date.now()}`,
              target: 'notifikasi'
            }
          );
          if (res.status === 'sent') sent++;
          else if (res.status === 'stale') stale++;
          else if (res.detail) errors.push(res.detail);
        }

        return jsonResponse({
          ok: true,
          matchedDevices: targets.length,
          sent,
          stale,
          ...(errors.length > 0 ? { errors } : {})
        });
      }

      if (url.pathname === '/run-cron-now') {
        const body = (await request.json().catch(() => ({}))) as {
          forceAll?: boolean;
          mode?: ForcedJobMode;
        };
        const mode: ForcedJobMode =
          body.mode === 'daily' ||
          body.mode === 'monthly' ||
          body.mode === 'routine' ||
          body.mode === 'update'
            ? body.mode
            : 'auto';
        const summary = await runScheduledPushJobs(
          env,
          Boolean(body.forceAll),
          mode
        );
        const updateCheck =
          mode === 'auto' ? await checkAndBroadcastAppUpdate(env) : undefined;
        return jsonResponse({
          ok: true,
          ...summary,
          ...(updateCheck ? { updateCheck } : {})
        });
      }

      return jsonResponse({ error: 'Not found' }, 404);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Internal error' },
        500
      );
    }
  },

  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      Promise.allSettled([
        runScheduledPushJobs(env, false, 'auto'),
        checkAndBroadcastAppUpdate(env)
      ])
    );
  }
};
