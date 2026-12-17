import React, { useState, useRef, useEffect } from 'react';
import { UserProfile, Message, Role } from '../types';
import { GeminiService } from '../services/geminiService';
import MessageBubble from './MessageBubble';
import SettingsModal from './SettingsModal';

interface Props {
  profile: UserProfile;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  toggleTheme: () => void;
  clearChat: () => void;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  onResetSession: () => void;
}

const MODEL_LABELS: Record<string, string> = {
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-4-carbon': 'Gemini 4 Carbon',
};

const QUICK_PROMPTS = [
  { label: 'Summarize recent AI news', prompt: 'What are the most notable AI developments this week?' },
  { label: 'Generate an image', prompt: '/draw A minimalist architectural studio bathed in morning sunlight' },
  { label: 'Find places nearby', prompt: 'What are the best coffee shops near me?' },
];

const ChatInterface: React.FC<Props> = ({
  profile,
  messages,
  setMessages,
  toggleTheme,
  clearChat,
  onUpdateProfile,
  onResetSession,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [deepThink, setDeepThink] = useState(false);
  const [isGenerating, setIsGenerating] = useState<null | 'image' | 'video' | 'edit'>(null);
  const [streamingContent, setStreamingContent] = useState<string>('');
  const [currentGrounding, setCurrentGrounding] = useState<any[]>([]);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | undefined>(undefined);
  const [showSettings, setShowSettings] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => {}
      );
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, isGenerating]);

  const handleSendMessage = async (e?: React.FormEvent, overrideInput?: string) => {
    e?.preventDefault();
    const trimmedInput = (overrideInput ?? inputValue).trim();
    if ((!trimmedInput && !selectedImage) || isTyping) return;

    if (trimmedInput.startsWith('/draw ')) {
      handleImageGeneration(trimmedInput.slice(6));
      setInputValue('');
      return;
    }
    if (trimmedInput.startsWith('/animate') && selectedImage) {
      handleVideoGeneration(trimmedInput.slice(8).trim() || 'Animate this photo beautifully');
      setInputValue('');
      return;
    }
    if (trimmedInput.startsWith('/edit') && selectedImage) {
      handleImageEdit(selectedImage, trimmedInput.slice(5).trim() || 'Improve this image');
      setInputValue('');
      return;
    }

    const currentInput = trimmedInput;
    const currentImage = selectedImage;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: Role.USER,
      content: currentInput,
      timestamp: new Date(),
      image: currentImage || undefined,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setSelectedImage(null);
    setIsTyping(true);
    setStreamingContent('');
    setCurrentGrounding([]);

    try {
      const stream = GeminiService.streamChat(
        messages,
        currentInput,
        currentImage || undefined,
        deepThink,
        userLocation,
        profile.preferredModel
      );
      let fullContent = '';
      let latestGrounding: any[] = [];
      for await (const chunk of stream) {
        if (chunk.text) {
          fullContent += chunk.text;
          setStreamingContent(fullContent);
        }
        if (chunk.grounding?.groundingChunks) {
          latestGrounding = chunk.grounding.groundingChunks;
          setCurrentGrounding(latestGrounding);
        }
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: Role.ASSISTANT,
          content: fullContent || "I've encountered a disruption. Please try again.",
          timestamp: new Date(),
          grounding: latestGrounding.length > 0 ? latestGrounding : undefined,
        },
      ]);
      setStreamingContent('');
    } finally {
      setIsTyping(false);
    }
  };

  const handleImageGeneration = async (prompt: string) => {
    setIsGenerating('image');
    try {
      const imageUrl = await GeminiService.generateImage(prompt);
      if (imageUrl) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-img-${Date.now()}`,
            role: Role.ASSISTANT,
            content: `Generated: "${prompt}"`,
            timestamp: new Date(),
            image: imageUrl,
          },
        ]);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to generate image.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: Role.ASSISTANT,
          content: `Image generation failed: ${message}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsGenerating(null);
    }
  };

  const handleImageEdit = async (image: string, prompt: string) => {
    setIsGenerating('edit');
    try {
      const imageUrl = await GeminiService.editImage(image, prompt);
      if (imageUrl) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-edit-${Date.now()}`,
            role: Role.ASSISTANT,
            content: `Edited: "${prompt}"`,
            timestamp: new Date(),
            image: imageUrl,
          },
        ]);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to edit image.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: Role.ASSISTANT,
          content: `Image edit failed: ${message}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setSelectedImage(null);
      setIsGenerating(null);
    }
  };

  const handleVideoGeneration = async (prompt: string) => {
    if (!selectedImage) return;
    setIsGenerating('video');
    try {
      const videoUrl = await GeminiService.generateVideo(selectedImage, prompt);
      if (videoUrl) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-vid-${Date.now()}`,
            role: Role.ASSISTANT,
            content: `Animation complete: "${prompt}"`,
            timestamp: new Date(),
            video: videoUrl,
          },
        ]);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to generate video.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: Role.ASSISTANT,
          content: `Video generation failed: ${message}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setSelectedImage(null);
      setIsGenerating(null);
    }
  };

  const activeModelLabel =
    MODEL_LABELS[profile.preferredModel || 'gemini-4-hydrogen'] || 'Gemini 4 Hydrogen';

  return (
    <div className="w-full max-w-5xl h-full md:h-[calc(100vh-2rem)] flex flex-col bg-white dark:bg-zinc-900 md:border border-zinc-200 dark:border-zinc-800 md:rounded-2xl overflow-hidden shadow-sm">
      {/* Top Bar */}
      <header className="px-5 sm:px-7 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={profile.avatar}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
            alt={`${profile.username} avatar`}
          />
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
              Lumina AI
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
              <span className="truncate">{activeModelLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{deepThink ? 'Deep Think' : 'Standard'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDeepThink(!deepThink)}
            aria-pressed={deepThink}
            className={`min-h-[40px] flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              deepThink
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <i className="fas fa-brain text-xs" aria-hidden="true"></i>
            <span>Deep Think</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={profile.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={profile.theme === 'light' ? 'Dark mode' : 'Light mode'}
            className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <i className={`fas ${profile.theme === 'light' ? 'fa-moon' : 'fa-sun'} text-sm`} aria-hidden="true"></i>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Open settings"
            title="Settings"
            className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <i className="fas fa-sliders text-sm" aria-hidden="true"></i>
          </button>

          <button
            type="button"
            onClick={clearChat}
            aria-label="Clear conversation"
            title="Clear chat"
            className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/50 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <i className="fas fa-trash-can text-sm" aria-hidden="true"></i>
          </button>
        </div>
      </header>

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onClose={() => setShowSettings(false)}
          onResetSession={onResetSession}
        />
      )}

      {/* Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8 custom-scrollbar">
        <div className="max-w-3xl mx-auto space-y-6 h-full">
          {messages.length === 0 && !streamingContent && !isGenerating && (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-5">
                <i className="fas fa-comment-dots text-lg" aria-hidden="true"></i>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Hello, {profile.username}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2 max-w-md leading-relaxed">
                Ask anything, search the web or maps, or use commands like{' '}
                <code className="font-mono text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 px-1.5 py-0.5 rounded">
                  /draw
                </code>{' '}
                and{' '}
                <code className="font-mono text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 px-1.5 py-0.5 rounded">
                  /animate
                </code>
                .
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setInputValue(item.prompt)}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 hover:border-indigo-400 dark:hover:border-indigo-500 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} profile={profile} />
          ))}

          {streamingContent && (
            <MessageBubble
              message={{
                id: 'streaming',
                role: Role.ASSISTANT,
                content: streamingContent,
                timestamp: new Date(),
                grounding: currentGrounding.length > 0 ? currentGrounding : undefined,
              }}
              profile={profile}
            />
          )}

          {isGenerating && (
            <div className="flex justify-start">
              <div className="bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl px-5 py-4 flex items-center gap-3.5">
                <i
                  className={`fas ${
                    isGenerating === 'video' ? 'fa-video' : 'fa-wand-magic-sparkles'
                  } text-indigo-600 dark:text-indigo-400 text-base`}
                  aria-hidden="true"
                ></i>
                <div>
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {isGenerating === 'video' ? 'Generating video' : 'Creating image'}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    This may take a moment to finish
                  </p>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Composer */}
      <footer className="px-4 sm:px-8 pb-5 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 bg-white dark:bg-zinc-900 shrink-0">
        <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto relative">
          {selectedImage && !isGenerating && (
            <div className="mb-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={selectedImage}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-cover rounded-lg border border-zinc-200 dark:border-zinc-800 shrink-0"
                  alt="Selected attachment preview"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInputValue('/animate ')}
                    className="min-h-[34px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <i className="fas fa-film" aria-hidden="true"></i>
                    <span>Animate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputValue('/edit ')}
                    className="min-h-[34px] px-3 py-1.5 bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <i className="fas fa-wand-magic-sparkles" aria-hidden="true"></i>
                    <span>Edit</span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                aria-label="Remove attachment"
                className="w-8 h-8 rounded-lg text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <i className="fas fa-times text-xs" aria-hidden="true"></i>
              </button>
            </div>
          )}

          <div
            className={`flex items-center gap-2 p-1.5 rounded-2xl border transition-colors bg-zinc-50 dark:bg-zinc-950 ${
              deepThink
                ? 'border-indigo-400 dark:border-indigo-500/60'
                : 'border-zinc-200 dark:border-zinc-800 focus-within:border-indigo-500'
            }`}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image"
              title="Attach image"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <i className="fas fa-image text-sm" aria-hidden="true"></i>
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onloadend = () => setSelectedImage(reader.result as string);
                  reader.readAsDataURL(file);
                }
                e.target.value = '';
              }}
              className="hidden"
              accept="image/*"
            />

            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                selectedImage
                  ? 'Describe an edit or animation, or ask about the image...'
                  : 'Ask Lumina anything, or try /draw...'
              }
              className="flex-1 min-w-0 bg-transparent py-2.5 px-1.5 outline-none text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />

            <button
              type="submit"
              disabled={isTyping || (!inputValue.trim() && !selectedImage)}
              aria-label="Send message"
              className="w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center text-white transition-all duration-150 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <i className="fas fa-arrow-up text-sm" aria-hidden="true"></i>
            </button>
          </div>
        </form>
      </footer>
    </div>
  );
};

export default ChatInterface;
