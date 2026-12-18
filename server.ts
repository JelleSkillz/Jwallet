import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '18mb'}));

  // Optional AI fallback route: only invoked when the user explicitly clicks "Slim inlezen met AI"
  app.post('/api/parse-ticket', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            'De AI-sleutel is niet ingesteld op deze omgeving. Vul de velden gerust handmatig in.',
        });
      }

      const {mimeType, base64Data, extractedText} = req.body as {
        mimeType?: string;
        base64Data?: string;
        extractedText?: string;
      };

      if (!base64Data && !extractedText) {
        return res.status(400).json({error: 'Geen ticketbestand of tekst ontvangen.'});
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });

      const inputBlocks: Array<
        | {type: 'text'; text: string}
        | {type: 'image'; mime_type: string; data: string}
        | {type: 'document'; mime_type: string; data: string}
      > = [];

      if (base64Data && mimeType) {
        if (mimeType === 'application/pdf') {
          inputBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: base64Data,
          });
        } else if (mimeType.startsWith('image/')) {
          inputBlocks.push({
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          });
        }
      }

      const textHint = extractedText
        ? `\n\nReeds lokaal uitgelezen tekst (ter ondersteuning):\n${extractedText.slice(0, 6000)}`
        : '';

      inputBlocks.push({
        type: 'text',
        text:
          'Lees dit ticket nauwkeurig uit en geef de gegevens terug in het gevraagde JSON-formaat. ' +
          'Gebruik geldige ISO 8601 lokale datum-tijdnotatie (YYYY-MM-DDTHH:mm) voor startdatum_tijd en einddatum_tijd. ' +
          'Laat onbekende velden leeg (""). Verzin geen gegevens die niet op het ticket staan.' +
          textHint,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-2.5-flash',
        input: inputBlocks,
        system_instruction:
          'Je bent een nauwkeurige Belgisch-Nederlandse ticketlezer. Extraheer enkel feitelijke ticketgegevens in exact het opgegeven JSON-schema.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              titel: {type: 'string', description: 'Naam van het evenement, rit of vlucht'},
              startdatum_tijd: {
                type: 'string',
                description: 'Startdatum en uur in ISO-formaat YYYY-MM-DDTHH:mm',
              },
              einddatum_tijd: {
                type: 'string',
                description: 'Einddatum en uur in ISO-formaat YYYY-MM-DDTHH:mm indien vermeld',
              },
              locatie: {type: 'string', description: 'Naam van zaal, museum, stadion of station'},
              adres: {type: 'string', description: 'Straat, stad of volledig adres'},
              zitplaats: {
                type: 'string',
                description: 'Rij, stoel, vak, rijtuig of staanplaats',
              },
              prijs: {type: 'string', description: 'Ticketprijs indien vermeld, bv. € 45,00'},
              boekingsnummer: {
                type: 'string',
                description: 'Ordernummer, reservatiecode of PNR',
              },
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
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        return res.status(502).json({
          error: 'Google AI gaf geen leesbaar resultaat terug. Vul het ticket handmatig aan.',
        });
      }

      const parsed = JSON.parse(rawJson);
      return res.json({data: parsed});
    } catch (err: unknown) {
      console.error('Gemini parse-ticket error:', err);
      const message =
        err instanceof Error && err.message.includes('429')
          ? 'Te veel AI-aanvragen op dit moment. Probeer straks opnieuw of vul handmatig aan.'
          : 'Slim inlezen met AI is niet gelukt. Controleer je verbinding of vul de velden handmatig aan.';
      return res.status(500).json({error: message});
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TicketKluis server actief op http://0.0.0.0:${PORT}`);
  });
}

startServer();
