import type {StoredOriginalFile} from '../types';

export interface AiParsedTicketResult {
  titel: string;
  startdatum_tijd: string;
  einddatum_tijd: string;
  locatie: string;
  adres: string;
  zitplaats: string;
  prijs: string;
  boekingsnummer: string;
}

const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-2.5-flash'];
const cachedModelsByKey = new Map<string, string[]>();

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function resolveMimeType(file?: StoredOriginalFile): string | undefined {
  if (!file) return undefined;
  if (file.mimeType && file.mimeType !== 'application/octet-stream') {
    return file.mimeType;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return file.mimeType || undefined;
}

/**
 * Dynamically discovers available Gemini models for the user's API key so the app
 * never breaks when Google deprecates older model versions.
 */
async function discoverGeminiModels(apiKey: string): Promise<string[]> {
  const cached = cachedModelsByKey.get(apiKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
    );
    if (!res.ok) return FALLBACK_MODELS;

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };

    const candidates = (data.models || [])
      .filter((m) => {
        const name = (m.name || '').toLowerCase();
        const methods = m.supportedGenerationMethods || [];
        return (
          methods.includes('generateContent') &&
          name.includes('gemini') &&
          !name.includes('embedding') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('image') &&
          !name.includes('live') &&
          !name.includes('robotics') &&
          !name.includes('computer-use') &&
          !name.includes('aqa')
        );
      })
      .map((m) => (m.name || '').replace(/^models\//, ''))
      .filter(Boolean);

    const score = (name: string): number => {
      let s = 0;
      if (name.includes('flash')) s += 1000;
      if (name === 'gemini-flash-latest') s += 450;
      const verMatch = name.match(/gemini-(\d+)(?:\.(\d+))?/);
      if (verMatch) {
        const major = parseInt(verMatch[1], 10) || 0;
        const minor = parseInt(verMatch[2] || '0', 10) || 0;
        s += major * 100 + minor * 10;
      }
      if (!name.includes('lite')) s += 5;
      if (!name.includes('preview') && !name.includes('exp')) s += 2;
      return s;
    };

    const sorted = Array.from(new Set(candidates)).sort((a, b) => score(b) - score(a));
    if (sorted.length > 0) {
      const top = sorted.slice(0, 6);
      cachedModelsByKey.set(apiKey, top);
      return top;
    }
  } catch {
    // Fall back to default candidates if /models listing fails
  }

  return FALLBACK_MODELS;
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  body: object,
): Promise<{ok: true; data: AiParsedTicketResult} | {ok: false; status: number; detail: string}> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as {error?: {message?: string}};
      detail = errJson.error?.message || '';
    } catch {
      detail = await response.text().catch(() => '');
    }
    return {ok: false, status: response.status, detail: detail.slice(0, 220)};
  }

  const json = (await response.json()) as {
    candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    return {ok: false, status: 502, detail: 'Leeg antwoord van Gemini.'};
  }

  const cleanedJson = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return {ok: true, data: JSON.parse(cleanedJson) as AiParsedTicketResult};
}

async function parseDirectlyWithGemini(params: {
  apiKey: string;
  mimeType?: string;
  base64Data?: string;
  extractedText?: string;
}): Promise<AiParsedTicketResult> {
  const parts: Array<{text: string} | {inlineData: {mimeType: string; data: string}}> = [];

  if (
    params.base64Data &&
    params.mimeType &&
    (params.mimeType === 'application/pdf' || params.mimeType.startsWith('image/'))
  ) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.base64Data,
      },
    });
  }

  const textHint = params.extractedText
    ? `\n\nReeds lokaal uitgelezen tekst (ter ondersteuning):\n${params.extractedText.slice(0, 6000)}`
    : '';

  parts.push({
    text:
      'Lees dit ticket nauwkeurig uit en geef de gegevens terug in het gevraagde JSON-formaat. ' +
      'Gebruik geldige ISO 8601 lokale datum-tijdnotatie (YYYY-MM-DDTHH:mm) voor startdatum_tijd en einddatum_tijd. ' +
      'Zet bij titel de echte naam van het evenement, artiest, film of voorstelling (niet een barcode- of bestelnummer). ' +
      'Laat onbekende velden leeg (""). Verzin geen gegevens die niet op het ticket staan.' +
      textHint,
  });

  const body = {
    systemInstruction: {
      parts: [
        {
          text: 'Je bent een nauwkeurige Belgisch-Nederlandse ticketlezer. Extraheer enkel feitelijke ticketgegevens in exact het opgegeven JSON-schema.',
        },
      ],
    },
    contents: [{role: 'user', parts}],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          titel: {type: 'STRING', description: 'Naam van het evenement, artiest, rit of vlucht'},
          startdatum_tijd: {
            type: 'STRING',
            description: 'Startdatum en uur in ISO-formaat YYYY-MM-DDTHH:mm',
          },
          einddatum_tijd: {
            type: 'STRING',
            description: 'Einddatum en uur in ISO-formaat YYYY-MM-DDTHH:mm indien vermeld',
          },
          locatie: {type: 'STRING', description: 'Naam van zaal, museum, stadion of station'},
          adres: {type: 'STRING', description: 'Straat, stad of volledig adres'},
          zitplaats: {type: 'STRING', description: 'Rij, stoel, vak, rijtuig of staanplaats'},
          prijs: {type: 'STRING', description: 'Ticketprijs indien vermeld, bv. € 45,00'},
          boekingsnummer: {type: 'STRING', description: 'Ordernummer, reservatiecode of PNR'},
        },
        required: [
          'titel',
          'startdatum_tijd',
          'einddatum_tijd',
          'locatie',
          'adres',
          'zitplaats',
          'prijs',
          'boekingsnummer',
        ],
      },
    },
  };

  const apiKey = params.apiKey.trim();
  const models = await discoverGeminiModels(apiKey);

  let lastStatus = 0;
  let lastDetail = '';

  for (const model of models) {
    const res = await callGeminiModel(model, apiKey, body);
    if (res.ok) return res.data;

    lastStatus = res.status;
    lastDetail = res.detail;

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Gemini API-sleutel geweigerd (HTTP ${res.status})${res.detail ? `: ${res.detail}` : ''}`,
      );
    }
    if (res.status === 404 || res.status === 429 || res.status >= 500) {
      continue;
    }
    break;
  }

  // Clear cache if all attempted models failed so next try re-discovers
  cachedModelsByKey.delete(apiKey);

  if (lastStatus === 429) {
    throw new Error('AI-limiet bereikt (HTTP 429). Probeer straks opnieuw.');
  }
  throw new Error(
    `AI-fout (HTTP ${lastStatus || 'netwerk'})${lastDetail ? `: ${lastDetail}` : ''}`,
  );
}

/**
 * Manual-only Gemini fallback.
 * Uses the user's local Gemini API key directly when configured (required for standalone APK),
 * otherwise falls back to the server proxy route (/api/parse-ticket) when running as a hosted web app.
 */
export async function parseTicketWithAI(params: {
  originalFile?: StoredOriginalFile;
  extractedText?: string;
  apiKey?: string;
}): Promise<AiParsedTicketResult> {
  let base64Data: string | undefined;
  let mimeType: string | undefined;

  if (params.originalFile?.blob) {
    base64Data = await blobToBase64(params.originalFile.blob);
    mimeType = resolveMimeType(params.originalFile);
  }

  if (params.apiKey?.trim()) {
    return parseDirectlyWithGemini({
      apiKey: params.apiKey.trim(),
      mimeType,
      base64Data,
      extractedText: params.extractedText,
    });
  }

  const response = await fetch('/api/parse-ticket', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      mimeType,
      base64Data,
      extractedText: params.extractedText,
    }),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Stel eerst je eigen Gemini API-sleutel in onder Instellingen → AI.',
    );
  }

  const payload = (await response.json()) as {
    data?: AiParsedTicketResult;
    error?: string;
  };

  if (!response.ok || !payload.data) {
    throw new Error(
      payload.error ||
        'Slim inlezen met AI is niet gelukt. Controleer je internetverbinding of vul het ticket handmatig aan.',
    );
  }

  return payload.data;
}
