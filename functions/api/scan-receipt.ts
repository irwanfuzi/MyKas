interface Env {
  GEMINI_API_KEY?: string;
}

interface ScanReceiptRequestBody {
  imageBase64?: string;
  mimeType?: string;
}

interface ParsedReceiptPayload {
  amount: number;
  dateISO: string;
  merchantName: string;
  categoryKey: 'food_drink' | 'transport' | 'shopping' | 'bills' | 'health';
  note: string;
  confidence: number;
}

const VALID_CATEGORIES = new Set<ParsedReceiptPayload['categoryKey']>([
  'food_drink',
  'transport',
  'shopping',
  'bills',
  'health'
]);

const GEMINI_VISION_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite'
] as const;

function getTodayWIB(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeDateISO(raw: unknown): string {
  if (typeof raw !== 'string') return getTodayWIB();
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return getTodayWIB();
}

function sanitizeAmount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/,[0]{2}\b/g, '').replace(/\.[0]{2}\b/g, '');
    const digits = cleaned.replace(/\D/g, '');
    return digits ? Math.max(0, Number(digits)) : 0;
  }
  return 0;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

async function callGeminiModel(params: {
  model: string;
  apiKey: string;
  prompt: string;
  mimeType: string;
  base64Data: string;
}): Promise<Partial<ParsedReceiptPayload> | null> {
  const { model, apiKey, prompt, mimeType, base64Data } = params;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingBudget: 0
        }
      }
    })
  });

  if (!res.ok) {
    return null;
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const parts = payload.candidates?.[0]?.content?.parts || [];
  const rawText = parts
    .map((p) => p.text || '')
    .join('')
    .trim();

  if (!rawText) {
    return null;
  }

  const cleanedJsonText = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const jsonStart = cleanedJsonText.indexOf('{');
  const jsonEnd = cleanedJsonText.lastIndexOf('}');
  const slice =
    jsonStart !== -1 && jsonEnd > jsonStart
      ? cleanedJsonText.slice(jsonStart, jsonEnd + 1)
      : cleanedJsonText;

  return JSON.parse(slice) as Partial<ParsedReceiptPayload>;
}

export const onRequestPost = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const apiKey = context.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      { ok: false, fallbackRequired: true, reason: 'missing_api_key' },
      503
    );
  }

  let body: ScanReceiptRequestBody;
  try {
    body = (await context.request.json()) as ScanReceiptRequestBody;
  } catch {
    return jsonResponse({ ok: false, reason: 'invalid_json' }, 400);
  }

  const base64Data = (body.imageBase64 || '')
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    .trim();
  const mimeType =
    body.mimeType && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg';

  if (!base64Data || base64Data.length < 100) {
    return jsonResponse({ ok: false, reason: 'empty_image' }, 400);
  }

  const todayISO = getTodayWIB();
  const prompt = [
    'Kamu adalah sistem ekstraksi struk belanja Indonesia untuk aplikasi keuangan MyKas.',
    'Analisis gambar struk ini dan kembalikan HANYA objek JSON valid tanpa markdown dengan struktur persis berikut:',
    '{',
    '  "amount": number, // Total akhir yang dibayarkan (angka bulat Rupiah tanpa titik/koma, abaikan kembalian/subtotal jika ada total akhir; isi 0 jika bagian total terpotong/tidak terlihat)',
    `  "dateISO": "YYYY-MM-DD", // Tanggal transaksi pada struk; jika tidak terbaca gunakan "${todayISO}"`,
    '  "merchantName": string, // Nama toko/merchant singkat (contoh: "Solaria", "Alfamart", "Indomaret", "Pertamina")',
    '  "categoryKey": "food_drink" | "transport" | "shopping" | "bills" | "health",',
    '  "note": string, // Ringkasan singkat transaksi (maks 45 karakter, misal: "Solaria - Makanan & Minuman")',
    '  "confidence": number // Tingkat keyakinan 0.0 sampai 1.0',
    '}',
    'Aturan pemilihan categoryKey:',
    '- "food_drink": restoran, warung makan, kafe, kopi, bakery, makanan/minuman.',
    '- "transport": SPBU, bensin, Pertalite/Pertamax, parkir, tol, ojek/taksi online, tiket kereta/bus.',
    '- "bills": listrik PLN, PDAM, internet/WiFi, pulsa/paket data, BPJS, tagihan rutin.',
    '- "health": apotek, klinik, rumah sakit, obat-obatan, vitamin.',
    '- "shopping": minimarket (Alfamart/Indomaret), supermarket, kebutuhan harian, pakaian, elektronik, atau lainnya.'
  ].join('\n');

  let parsed: Partial<ParsedReceiptPayload> | null = null;

  for (const model of GEMINI_VISION_MODELS) {
    try {
      parsed = await callGeminiModel({
        model,
        apiKey,
        prompt,
        mimeType,
        base64Data
      });
      if (parsed) break;
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    return jsonResponse(
      { ok: false, fallbackRequired: true, reason: 'gemini_unavailable' },
      502
    );
  }

  const amount = sanitizeAmount(parsed.amount);
  const dateISO = sanitizeDateISO(parsed.dateISO);
  const merchantName =
    typeof parsed.merchantName === 'string' && parsed.merchantName.trim()
      ? parsed.merchantName.trim().slice(0, 40)
      : 'Struk Belanja';
  const categoryKey =
    typeof parsed.categoryKey === 'string' &&
    VALID_CATEGORIES.has(parsed.categoryKey as ParsedReceiptPayload['categoryKey'])
      ? (parsed.categoryKey as ParsedReceiptPayload['categoryKey'])
      : 'shopping';
  const note =
    typeof parsed.note === 'string' && parsed.note.trim()
      ? parsed.note.trim().slice(0, 60)
      : merchantName;
  const confidence =
    typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
      ? Math.max(0, Math.min(1, parsed.confidence))
      : amount > 0
        ? 0.92
        : 0.7;

  return jsonResponse({
    ok: true,
    engine: 'gemini',
    result: {
      amount,
      dateISO,
      merchantName,
      categoryKey,
      note,
      confidence
    }
  });
};
