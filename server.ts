import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim() || "";
  if (!key || key === "PLACEHOLDER_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please set it in Settings > Secrets."
    );
  }
  return key;
}

function createClients() {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  const audioAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  const mediaBetaAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      timeout: 300_000,
      headers: { "User-Agent": "aistudio-build" },
    },
  });
  return { ai, audioAi, mediaBetaAi, apiKey };
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } {
  if (!dataUrl || typeof dataUrl !== "string") {
    throw new Error("Invalid image payload.");
  }
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
  if (match) {
    return { mimeType: match[1] || "image/png", data: match[2] };
  }
  return { mimeType: "image/png", data: dataUrl };
}

function extractGroundingChunks(steps: any[] | undefined): any[] {
  const chunks: any[] = [];
  const seenUrls = new Set<string>();

  for (const step of steps ?? []) {
    if (step.type === "google_maps_result") {
      for (const res of step.result ?? []) {
        for (const place of res.places ?? []) {
          if (place.url && !seenUrls.has(place.url)) {
            seenUrls.add(place.url);
            chunks.push({
              maps: {
                uri: place.url,
                title: place.name || "View on Maps",
              },
            });
          }
        }
      }
    } else if (step.type === "google_search_result") {
      for (const res of step.result ?? []) {
        if (res.url && !seenUrls.has(res.url)) {
          seenUrls.add(res.url);
          chunks.push({
            web: {
              uri: res.url,
              title: res.title || "Search Source",
            },
          });
        }
      }
    } else if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann.type === "place_citation" && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              chunks.push({
                maps: {
                  uri: ann.url,
                  title: ann.name || "View on Maps",
                },
              });
            } else if (
              ann.type === "url_citation" &&
              ann.url &&
              !seenUrls.has(ann.url)
            ) {
              seenUrls.add(ann.url);
              chunks.push({
                web: {
                  uri: ann.url,
                  title: ann.title || "Search Source",
                },
              });
            }
          }
        }
      }
    }
  }

  return chunks;
}

function getHttpErrorInfo(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; statusCode?: number; message?: string };
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === "string"
        ? errObj.message
        : "An unexpected server error occurred.";
  const statusMatch = /\b(400|401|403|404|429|500|503)\b/.exec(rawMessage);
  const status =
    typeof errObj?.status === "number"
      ? errObj.status
      : typeof errObj?.statusCode === "number"
        ? errObj.statusCode
        : statusMatch
          ? Number(statusMatch[1])
          : 500;

  if (status === 429) {
    return {
      status,
      message:
        "Rate limit or quota reached for this model/feature. Try switching to Gemini 3.5 Flash Lite in Settings or check your API key tier in Settings > Secrets.",
    };
  }
  if (status === 401 || status === 403) {
    return {
      status,
      message:
        "API key permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  return { status, message: rawMessage };
}

const ALLOWED_CHAT_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
  "gemini-4-carbon",
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "50mb" }));

  // Streaming chat endpoint (with Search & Maps grounding + Deep Think)
  app.post("/api/chat/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const sendEvent = (payload: unknown) => {
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const { history, userInput, userImage, deepThink, location, preferredModel } =
        req.body ?? {};
      const safeInput = typeof userInput === "string" ? userInput : "";
      const safeHistory = Array.isArray(history) ? history : [];

      if (!safeInput.trim() && !userImage) {
        sendEvent({ error: "Message input or image is required." });
        return;
      }

      const { ai } = createClients();
      const isLocationQuery =
        /\b(near|nearby|location|restaurant|cafe|coffee|hotel|place|where is|map|address|directions)\b/i.test(
          safeInput
        );
      const needsWebSearch =
        !isLocationQuery &&
        /\b(latest|news|today|current|weather|price|stock|score|who won|recent|search|202\d)\b/i.test(
          safeInput
        );

      const steps: any[] = [];
      for (const msg of safeHistory) {
        if (!msg || typeof msg !== "object") continue;
        const stepType = msg.role === "assistant" ? "model_output" : "user_input";
        const contentBlocks: any[] = [];
        if (typeof msg.content === "string" && msg.content.trim()) {
          contentBlocks.push({ type: "text", text: msg.content });
        }
        if (typeof msg.image === "string" && msg.image && stepType === "user_input") {
          const parsed = parseDataUrl(msg.image);
          contentBlocks.push({
            type: "image",
            mime_type: parsed.mimeType,
            data: parsed.data,
          });
        }
        if (contentBlocks.length === 0) {
          contentBlocks.push({ type: "text", text: " " });
        }
        steps.push({ type: stepType, content: contentBlocks });
      }

      const currentBlocks: any[] = [];
      if (safeInput.trim()) {
        currentBlocks.push({ type: "text", text: safeInput.trim() });
      }
      if (typeof userImage === "string" && userImage) {
        const parsed = parseDataUrl(userImage);
        currentBlocks.push({
          type: "image",
          mime_type: parsed.mimeType,
          data: parsed.data,
        });
      }
      steps.push({ type: "user_input", content: currentBlocks });

      const interactionInput = steps.length === 1 ? currentBlocks : steps;

      const tools: any[] | undefined = isLocationQuery
        ? [
            {
              type: "google_maps",
              ...(location &&
              typeof location.latitude === "number" &&
              typeof location.longitude === "number"
                ? {
                    latitude: location.latitude,
                    longitude: location.longitude,
                  }
                : {}),
            },
          ]
        : needsWebSearch
          ? [{ type: "google_search" }]
          : undefined;

      const modelToUse =
        typeof preferredModel === "string" && ALLOWED_CHAT_MODELS.has(preferredModel)
          ? preferredModel
          : "gemini-4-hydrogen";

      const generationConfig =
        !isLocationQuery && modelToUse.startsWith("gemini-4-")
          ? { thinking_level: (deepThink ? "high" : "low") as "high" | "low" }
          : undefined;

      const runStream = async (withTools: any[] | undefined) =>
        ai.interactions.create({
          model: modelToUse,
          input: interactionInput,
          system_instruction:
            "You are Lumina, a helpful and concise AI assistant. Use markdown where appropriate.",
          ...(withTools ? { tools: withTools } : {}),
          ...(generationConfig ? { generation_config: generationConfig } : {}),
          stream: true,
          store: false,
        });

      let stream: any;
      try {
        stream = await runStream(tools);
      } catch (toolErr) {
        const info = getHttpErrorInfo(toolErr);
        if (tools && (info.status === 429 || info.status === 400)) {
          stream = await runStream(undefined);
        } else {
          throw toolErr;
        }
      }

      const collectedGrounding: any[] = [];
      const seenUrls = new Set<string>();

      for await (const event of stream as AsyncIterable<any>) {
        if (closed) break;

        if (event.event_type === "step.delta" && event.delta?.type === "text") {
          if (event.delta.text) {
            sendEvent({ text: event.delta.text });
          }
          if (Array.isArray(event.delta.annotations)) {
            for (const ann of event.delta.annotations) {
              if (
                ann.type === "place_citation" &&
                ann.url &&
                !seenUrls.has(ann.url)
              ) {
                seenUrls.add(ann.url);
                collectedGrounding.push({
                  maps: { uri: ann.url, title: ann.name || "View on Maps" },
                });
              } else if (
                ann.type === "url_citation" &&
                ann.url &&
                !seenUrls.has(ann.url)
              ) {
                seenUrls.add(ann.url);
                collectedGrounding.push({
                  web: { uri: ann.url, title: ann.title || "Search Source" },
                });
              }
            }
          }
        } else if (
          event.event_type === "interaction.completed" &&
          event.interaction?.steps
        ) {
          const stepChunks = extractGroundingChunks(event.interaction.steps);
          for (const chunk of stepChunks) {
            const url = chunk.maps?.uri || chunk.web?.uri;
            if (url && !seenUrls.has(url)) {
              seenUrls.add(url);
              collectedGrounding.push(chunk);
            }
          }
        }
      }

      if (collectedGrounding.length > 0) {
        sendEvent({ grounding: { groundingChunks: collectedGrounding } });
      }
    } catch (err) {
      const { status, message } = getHttpErrorInfo(err);
      console.error(`Gemini Chat Stream Error (${status}): ${message}`);
      sendEvent({
        text: message,
        error: message,
      });
    } finally {
      if (!res.writableEnded) {
        res.write("data: [DONE]\n\n");
        res.end();
      }
    }
  });

  // Image Generation endpoint (/draw)
  app.post("/api/image/generate", async (req, res) => {
    try {
      const { prompt } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A prompt string is required." });
        return;
      }

      const { ai } = createClients();
      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: prompt.trim(),
        response_format: {
          type: "image",
          aspect_ratio: "1:1",
        },
        store: false,
      });

      const img = interaction.output_image;
      if (img?.data) {
        const mimeType = img.mime_type || "image/png";
        res.json({ imageUrl: `data:${mimeType};base64,${img.data}` });
        return;
      }

      res.status(502).json({ error: "No image was generated." });
    } catch (err) {
      const { status, message } = getHttpErrorInfo(err);
      console.error(`Image Generation Error (${status}): ${message}`);
      res.status(status).json({ error: message });
    }
  });

  // Image Editing endpoint (/edit)
  app.post("/api/image/edit", async (req, res) => {
    try {
      const { image, prompt } = req.body ?? {};
      if (typeof image !== "string" || !image) {
        res.status(400).json({ error: "An image is required." });
        return;
      }
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "An edit prompt is required." });
        return;
      }

      const { ai } = createClients();
      const parsed = parseDataUrl(image);

      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: [
          {
            type: "image",
            data: parsed.data,
            mime_type: parsed.mimeType,
          },
          {
            type: "text",
            text: prompt.trim(),
          },
        ],
        response_format: {
          type: "image",
        },
        store: false,
      });

      const edited = interaction.output_image;
      if (edited?.data) {
        const mimeType = edited.mime_type || "image/png";
        res.json({ imageUrl: `data:${mimeType};base64,${edited.data}` });
        return;
      }

      res.status(502).json({ error: "No edited image was returned." });
    } catch (err) {
      const { status, message } = getHttpErrorInfo(err);
      console.error(`Image Edit Error (${status}): ${message}`);
      res.status(status).json({ error: message });
    }
  });

  // Video Generation endpoint (/animate)
  app.post("/api/video/generate", async (req, res) => {
    try {
      const { image, prompt, aspectRatio } = req.body ?? {};
      if (typeof image !== "string" || !image) {
        res.status(400).json({ error: "A source image is required." });
        return;
      }
      const safePrompt =
        typeof prompt === "string" && prompt.trim()
          ? prompt.trim()
          : "Animate this photo beautifully";
      const safeAspect = aspectRatio === "9:16" ? "9:16" : "16:9";

      const { mediaBetaAi, apiKey } = createClients();
      const parsed = parseDataUrl(image);

      const interaction = await mediaBetaAi.interactions.create(
        {
          model: "gemini-omni-1.2-flash",
          input: [
            {
              type: "image",
              mime_type: parsed.mimeType,
              data: parsed.data,
            },
            {
              type: "text",
              text: safePrompt,
            },
          ],
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: "video",
            aspect_ratio: safeAspect,
            duration: "8s",
            resolution: "720p",
          },
        },
        { timeout: 300_000 }
      );

      const videoPart = interaction.output_video;
      let videoBuffer: Buffer;
      let contentType = videoPart?.mime_type || "video/mp4";

      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, "base64");
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (
          parsedUri.protocol !== "https:" ||
          parsedUri.hostname !== "generativelanguage.googleapis.com"
        ) {
          throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
        }
        const upstream = await fetch(parsedUri, {
          headers: { "x-goog-api-key": apiKey },
        });
        if (!upstream.ok) {
          throw new Error(`Video download failed: HTTP ${upstream.status}`);
        }
        contentType = upstream.headers.get("content-type") || contentType;
        videoBuffer = Buffer.from(await upstream.arrayBuffer());
      } else {
        throw new Error(
          `No video output returned (status: ${interaction.status ?? "unknown"})`
        );
      }

      res.setHeader("Content-Type", contentType);
      res.send(videoBuffer);
    } catch (err) {
      const { status, message } = getHttpErrorInfo(err);
      console.error(`Video Generation Error (${status}): ${message}`);
      res.status(status).json({ error: message });
    }
  });

  // Text-to-Speech endpoint
  app.post("/api/audio/tts", async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }

      const { audioAi } = createClients();
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: text.trim(),
        response_format: {
          type: "audio",
          mime_type: "audio/l16",
          sample_rate: 24000,
        },
        generation_config: {
          speech_config: [
            {
              language: "en-US",
              voice: "Kore",
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (audio?.data) {
        const audioBuffer = Buffer.from(audio.data, "base64");
        res.setHeader("Content-Type", audio.mime_type || "audio/l16");
        res.send(audioBuffer);
        return;
      }

      res.status(502).json({ error: "No audio output returned." });
    } catch (err) {
      const { status, message } = getHttpErrorInfo(err);
      console.error(`TTS Error (${status}): ${message}`);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
