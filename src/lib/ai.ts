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

/**
 * Manual-only Gemini fallback via server proxy route (/api/parse-ticket).
 * Never invoked automatically; always requires an explicit user tap.
 */
export async function parseTicketWithAI(params: {
  originalFile?: StoredOriginalFile;
  extractedText?: string;
}): Promise<AiParsedTicketResult> {
  let base64Data: string | undefined;
  let mimeType: string | undefined;

  if (params.originalFile?.blob) {
    base64Data = await blobToBase64(params.originalFile.blob);
    mimeType = params.originalFile.mimeType;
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
