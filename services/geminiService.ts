import { Message } from "../types";

export interface StreamChunk {
  text: string;
  grounding?: {
    groundingChunks?: any[];
  };
  error?: string;
}

export class GeminiService {
  /**
   * Streams chat responses from the server-side Gemini endpoint with Search & Maps grounding.
   */
  static async *streamChat(
    history: Message[],
    userInput: string,
    userImage?: string,
    deepThink: boolean = false,
    location?: { latitude: number; longitude: number },
    preferredModel?: string,
    signal?: AbortSignal
  ): AsyncGenerator<StreamChunk, void, unknown> {
    const cleanHistory = history.map((msg) => ({
      role: msg.role,
      content: msg.content,
      image: msg.image,
    }));

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          history: cleanHistory,
          userInput,
          userImage,
          deepThink,
          location,
          preferredModel,
        }),
        signal,
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        yield {
          text:
            errData.error ||
            "I've encountered a disruption. Please check your connection.",
          error: errData.error,
        };
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (signal?.aborted) break;
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;

          try {
            const parsed = JSON.parse(payload);
            yield {
              text: parsed.text || "",
              grounding: parsed.grounding,
              error: parsed.error,
            };
          } catch {
            // Ignore malformed SSE fragments
          }
        }
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (signal?.aborted) {
        return;
      }
      console.error("Chat Stream Client Error:", error);
      yield {
        text: "I've encountered a disruption. Please check your connection.",
      };
    }
  }

  /**
   * Edits an existing image via the server-side Gemini endpoint.
   */
  static async editImage(image: string, prompt: string): Promise<string | null> {
    try {
      const response = await fetch("/api/image/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, prompt }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to edit image.");
      }
      return data.imageUrl || null;
    } catch (error) {
      console.error("Image Edit Error:", error);
      throw error;
    }
  }

  /**
   * Generates a video via the server-side Gemini endpoint.
   */
  static async generateVideo(
    image: string,
    prompt: string,
    aspectRatio: "16:9" | "9:16" = "16:9"
  ): Promise<string | null> {
    try {
      const response = await fetch("/api/video/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, prompt, aspectRatio }),
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to generate video.");
      }
      const blob = await response.blob();
      return URL.createObjectURL(blob);
    } catch (error) {
      console.error("Video Generation Error:", error);
      throw error;
    }
  }

  /**
   * Generates a new image via the server-side Gemini endpoint.
   */
  static async generateImage(prompt: string): Promise<string | null> {
    try {
      const response = await fetch("/api/image/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate image.");
      }
      return data.imageUrl || null;
    } catch (error) {
      console.error("Image Generation Error:", error);
      throw error;
    }
  }

  /**
   * Generates raw PCM audio from text via the server-side Gemini TTS endpoint.
   */
  static async generateAudio(text: string): Promise<Uint8Array | null> {
    try {
      const response = await fetch("/api/audio/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) {
        return null;
      }
      const buffer = await response.arrayBuffer();
      return new Uint8Array(buffer);
    } catch (error) {
      console.error("Audio Generation Error:", error);
      return null;
    }
  }

  /**
   * Decodes raw PCM audio bytes to an AudioBuffer.
   */
  static async decodeAudio(
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number = 24000,
    numChannels: number = 1
  ): Promise<AudioBuffer> {
    // Strip 44-byte RIFF/WAV header if returned as WAV
    const isWav =
      data.byteLength > 44 &&
      data[0] === 0x52 &&
      data[1] === 0x49 &&
      data[2] === 0x46 &&
      data[3] === 0x46;
    const pcmBytes = isWav ? data.subarray(44) : data;
    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    const dataInt16 = new Int16Array(
      pcmBytes.buffer,
      pcmBytes.byteOffset,
      sampleCount
    );
    const frameCount = Math.floor(dataInt16.length / numChannels);
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  }
}
