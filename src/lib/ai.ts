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
      'Laat onbekende velden leeg (""). Verzin geen gegevens die niet op het ticket staan.' +
      textHint,
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    params.apiKey.trim(),
  )}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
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
            titel: {type: 'STRING', description: 'Naam van het evenement, rit of vlucht'},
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
    }),
  });

  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(
        'Je Gemini API-sleutel is ongeldig of heeft geen toegang. Controleer hem in Instellingen → AI.',
      );
    }
    if (response.status === 429) {
      throw new Error('Te veel AI-aanvragen op dit moment. Probeer straks opnieuw.');
    }
    throw new Error('Slim inlezen met AI is niet gelukt. Controleer je verbinding.');
  }

  const json = (await response.json()) as {
    candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    throw new Error('Google AI gaf geen leesbaar resultaat terug.');
  }

  const cleanedJson = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleanedJson) as AiParsedTicketResult;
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
    mimeType = params.originalFile.mimeType;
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
