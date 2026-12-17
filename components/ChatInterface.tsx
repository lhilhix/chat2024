import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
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

  // Search & Bookmark Filter state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  // Scroll & Export Menu state
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => {}
      );
    }
  }, []);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputValue]);

  // Global keyboard shortcuts (Cmd/Ctrl+K for search, Esc to close menus/search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === 'Escape') {
        if (showExportMenu) {
          setShowExportMenu(false);
        } else if (isSearchOpen && !showSettings) {
          setIsSearchOpen(false);
          setSearchQuery('');
          setBookmarkedOnly(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, showExportMenu, showSettings]);

  // Close export menu on outside click
  useEffect(() => {
    if (!showExportMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showExportMenu]);

  const bookmarkedCount = useMemo(
    () => messages.filter((m) => Boolean(m.bookmarked)).length,
    [messages]
  );

  const isFilterActive = Boolean(searchQuery.trim()) || bookmarkedOnly;

  const matchedMessageIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q && !bookmarkedOnly) return [];
    return messages
      .filter((m) => {
        if (bookmarkedOnly && !m.bookmarked) return false;
        if (q && !m.content.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((m) => m.id);
  }, [messages, searchQuery, bookmarkedOnly]);

  const matchedIdSet = useMemo(() => new Set(matchedMessageIds), [matchedMessageIds]);

  const activeMatchId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[Math.min(activeMatchIndex, matchedMessageIds.length - 1)]
      : null;

  const scrollToMessage = useCallback((messageId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(messageId)}"]`
    );
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  // Reset match index when query or filter changes
  useEffect(() => {
    setActiveMatchIndex(0);
  }, [searchQuery, bookmarkedOnly]);

  // Scroll to active match when search is open and active match changes
  useEffect(() => {
    if (isSearchOpen && activeMatchId) {
      scrollToMessage(activeMatchId);
    }
  }, [isSearchOpen, activeMatchId, scrollToMessage]);

  const handleJumpMatch = useCallback(
    (direction: 'next' | 'prev') => {
      if (matchedMessageIds.length === 0) return;
      setActiveMatchIndex((prev) => {
        const len = matchedMessageIds.length;
        return direction === 'next' ? (prev + 1) % len : (prev - 1 + len) % len;
      });
    },
    [matchedMessageIds.length]
  );

  // Auto-scroll to bottom on new messages when not scrolled up and not searching
  useEffect(() => {
    if (!showScrollToBottom && !isSearchOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, streamingContent, isGenerating, showScrollToBottom, isSearchOpen]);

  const handleStreamScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollToBottom(distanceFromBottom > 140);
  }, []);

  const scrollToLatest = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollToBottom(false);
  }, []);

  const streamAssistantReply = async (
    priorHistory: Message[],
    promptText: string,
    promptImage?: string
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsTyping(true);
    setStreamingContent('');
    setCurrentGrounding([]);

    let fullContent = '';
    let latestGrounding: any[] = [];

    try {
      const stream = GeminiService.streamChat(
        priorHistory,
        promptText,
        promptImage,
        deepThink,
        userLocation,
        profile.preferredModel,
        controller.signal
      );

      for await (const chunk of stream) {
        if (controller.signal.aborted) break;
        if (chunk.text) {
          fullContent += chunk.text;
          setStreamingContent(fullContent);
        }
        if (chunk.grounding?.groundingChunks) {
          latestGrounding = chunk.grounding.groundingChunks;
          setCurrentGrounding(latestGrounding);
        }
      }

      if (fullContent || !controller.signal.aborted) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: Role.ASSISTANT,
            content:
              fullContent ||
              (controller.signal.aborted
                ? 'Response stopped.'
                : "I've encountered a disruption. Please try again."),
            timestamp: new Date(),
            grounding: latestGrounding.length > 0 ? latestGrounding : undefined,
          },
        ]);
      }
    } finally {
      abortControllerRef.current = null;
      setStreamingContent('');
      setIsTyping(false);
    }
  };

  const handleStopGenerating = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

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
    const priorHistory = messages;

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
    setShowScrollToBottom(false);

    await streamAssistantReply(priorHistory, currentInput, currentImage || undefined);
  };

  const handleToggleBookmark = useCallback(
    (id: string) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, bookmarked: !m.bookmarked } : m))
      );
    },
    [setMessages]
  );

  const handleRegenerate = async (assistantMsgId: string) => {
    if (isTyping) return;
    const idx = messages.findIndex((m) => m.id === assistantMsgId);
    if (idx === -1) return;

    // Find the preceding user message
    let userIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === Role.USER) {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;

    const targetUserMsg = messages[userIdx];
    const priorHistory = messages.slice(0, userIdx);
    const updatedThread = messages.slice(0, userIdx + 1);
    setMessages(updatedThread);

    await streamAssistantReply(
      priorHistory,
      targetUserMsg.content,
      targetUserMsg.image
    );
  };

  const handleEditUserMessage = async (userMsgId: string, newContent: string) => {
    if (isTyping) return;
    const idx = messages.findIndex((m) => m.id === userMsgId);
    if (idx === -1) return;

    const editedUserMsg: Message = {
      ...messages[idx],
      content: newContent,
      timestamp: new Date(),
    };
    const priorHistory = messages.slice(0, idx);
    setMessages([...priorHistory, editedUserMsg]);

    await streamAssistantReply(priorHistory, newContent, editedUserMsg.image);
  };

  const handleExport = (format: 'markdown' | 'json') => {
    if (messages.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    let content = '';
    let mimeType = 'text/plain;charset=utf-8';
    let ext = 'txt';

    if (format === 'markdown') {
      mimeType = 'text/markdown;charset=utf-8';
      ext = 'md';
      const lines = [
        `# Lumina Conversation (${dateStamp})`,
        '',
        ...messages.map((m) => {
          const sender = m.role === Role.USER ? profile.username || 'You' : 'Lumina';
          const time = new Date(m.timestamp).toLocaleString();
          const savedTag = m.bookmarked ? ' · Bookmarked' : '';
          return `### ${sender} (${time}${savedTag})\n\n${m.content}\n`;
        }),
      ];
      content = lines.join('\n');
    } else {
      mimeType = 'application/json;charset=utf-8';
      ext = 'json';
      content = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          model: profile.preferredModel || 'gemini-4-hydrogen',
          messages: messages.map(({ id, role, content: text, timestamp, bookmarked, grounding }) => ({
            id,
            role,
            content: text,
            timestamp,
            bookmarked: Boolean(bookmarked),
            ...(grounding ? { grounding } : {}),
          })),
        },
        null,
        2
      );
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumina-chat-${dateStamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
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
    <div className="w-full max-w-5xl h-full md:h-[calc(100vh-2rem)] flex flex-col bg-white dark:bg-zinc-900 md:border border-zinc-200 dark:border-zinc-800 md:rounded-2xl overflow-hidden shadow-sm relative">
      {/* Top Bar */}
      <header className="px-4 sm:px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-3 min-w-0">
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

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen((prev) => {
                const next = !prev;
                if (next) {
                  setTimeout(() => searchInputRef.current?.focus(), 0);
                } else {
                  setSearchQuery('');
                  setBookmarkedOnly(false);
                }
                return next;
              });
            }}
            aria-pressed={isSearchOpen}
            aria-label="Search messages (Ctrl+K)"
            title="Search messages (Ctrl/Cmd + K)"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isSearchOpen
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <i className="fas fa-magnifying-glass text-sm" aria-hidden="true"></i>
          </button>

          <button
            type="button"
            onClick={() => setDeepThink(!deepThink)}
            aria-pressed={deepThink}
            className={`min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              deepThink
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <i className="fas fa-brain text-xs" aria-hidden="true"></i>
            <span className="hidden sm:inline">Deep Think</span>
          </button>

          {/* Export dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={messages.length === 0}
              onClick={() => setShowExportMenu((prev) => !prev)}
              aria-label="Export conversation"
              aria-expanded={showExportMenu}
              title="Export conversation"
              className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <i className="fas fa-download text-sm" aria-hidden="true"></i>
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={() => handleExport('markdown')}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <i className="fas fa-file-lines text-zinc-400 w-3.5" aria-hidden="true"></i>
                  <span>Export Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <i className="fas fa-code text-zinc-400 w-3.5" aria-hidden="true"></i>
                  <span>Export JSON (.json)</span>
                </button>
              </div>
            )}
          </div>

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

      {/* Inline Search & Bookmark Filter Bar */}
      {isSearchOpen && (
        <div className="px-4 sm:px-6 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-950/80 flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <i
              className="fas fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-xs"
              aria-hidden="true"
            ></i>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleJumpMatch(e.shiftKey ? 'prev' : 'next');
                }
              }}
              placeholder="Search messages in this conversation..."
              aria-label="Search messages"
              className="w-full h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl pl-8 pr-8 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search text"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <i className="fas fa-times text-[10px]" aria-hidden="true"></i>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setBookmarkedOnly((prev) => !prev)}
            aria-pressed={bookmarkedOnly}
            className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              bookmarkedOnly
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <i
              className={`${bookmarkedOnly ? 'fas' : 'far'} fa-bookmark text-[11px]`}
              aria-hidden="true"
            ></i>
            <span>Bookmarked</span>
            {bookmarkedCount > 0 && (
              <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                ({bookmarkedCount})
              </span>
            )}
          </button>

          {isFilterActive && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 px-1.5 whitespace-nowrap">
                {matchedMessageIds.length > 0
                  ? `${activeMatchIndex + 1} / ${matchedMessageIds.length}`
                  : bookmarkedOnly && !searchQuery.trim()
                    ? 'No saved'
                    : '0 matches'}
              </span>

              <button
                type="button"
                disabled={matchedMessageIds.length === 0}
                onClick={() => handleJumpMatch('prev')}
                aria-label="Previous match"
                title="Previous match (Shift+Enter)"
                className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fas fa-chevron-up text-[10px]" aria-hidden="true"></i>
              </button>

              <button
                type="button"
                disabled={matchedMessageIds.length === 0}
                onClick={() => handleJumpMatch('next')}
                aria-label="Next match"
                title="Next match (Enter)"
                className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fas fa-chevron-down text-[10px]" aria-hidden="true"></i>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIsSearchOpen(false);
              setSearchQuery('');
              setBookmarkedOnly(false);
            }}
            aria-label="Close search bar"
            title="Close (Esc)"
            className="w-8 h-8 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <i className="fas fa-times text-xs" aria-hidden="true"></i>
          </button>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onClose={() => setShowSettings(false)}
          onResetSession={onResetSession}
        />
      )}

      {/* Conversation Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleStreamScroll}
        className="flex-1 overflow-y-auto px-4 sm:px-8 py-8 custom-scrollbar"
      >
        <div className="max-w-3xl mx-auto space-y-6 min-h-full">
          {messages.length === 0 && !streamingContent && !isGenerating && (
            <div className="min-h-[60vh] flex flex-col items-center justify-center text-center py-12">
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
                    onClick={() => {
                      setInputValue(item.prompt);
                      textareaRef.current?.focus();
                    }}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 hover:border-indigo-400 dark:hover:border-indigo-500 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              profile={profile}
              highlight={isSearchOpen ? searchQuery : undefined}
              isMatched={isSearchOpen && isFilterActive && matchedIdSet.has(msg.id)}
              isActiveMatch={isSearchOpen && activeMatchId === msg.id}
              disabledActions={isTyping || Boolean(isGenerating)}
              onToggleBookmark={handleToggleBookmark}
              onRegenerate={handleRegenerate}
              onEditUserMessage={handleEditUserMessage}
            />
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
              isStreaming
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

      {/* Floating Jump to Latest button */}
      {showScrollToBottom && messages.length > 0 && (
        <div className="pointer-events-none absolute bottom-24 inset-x-0 flex justify-center z-20">
          <button
            type="button"
            onClick={scrollToLatest}
            className="pointer-events-auto px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-400 dark:hover:border-indigo-500 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <i className="fas fa-arrow-down text-[11px]" aria-hidden="true"></i>
            <span>Jump to latest</span>
          </button>
        </div>
      )}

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
            className={`flex items-end gap-2 p-1.5 rounded-2xl border transition-colors bg-zinc-50 dark:bg-zinc-950 ${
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

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={
                selectedImage
                  ? 'Describe an edit or animation, or ask about the image...'
                  : 'Ask Lumina anything... (Shift+Enter for new line, /draw for images)'
              }
              className="flex-1 min-w-0 bg-transparent py-2.5 px-1.5 outline-none text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 resize-none max-h-40 custom-scrollbar leading-relaxed"
            />

            {isTyping ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                aria-label="Stop generating"
                title="Stop generating"
                className="w-10 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 flex items-center justify-center text-white transition-all duration-150 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <i className="fas fa-stop text-xs" aria-hidden="true"></i>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputValue.trim() && !selectedImage}
                aria-label="Send message"
                title="Send (Enter)"
                className="w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center text-white transition-all duration-150 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <i className="fas fa-arrow-up text-sm" aria-hidden="true"></i>
              </button>
            )}
          </div>
        </form>
      </footer>
    </div>
  );
};

export default ChatInterface;
