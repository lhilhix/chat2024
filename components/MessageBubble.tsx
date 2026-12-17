import React, { useMemo, useState, useRef } from 'react';
import { Message, Role, UserProfile } from '../types';
import { GeminiService } from '../services/geminiService';

interface Props {
  message: Message;
  profile: UserProfile;
  highlight?: string;
  isActiveMatch?: boolean;
  isMatched?: boolean;
  isStreaming?: boolean;
  disabledActions?: boolean;
  onToggleBookmark?: (id: string) => void;
  onRegenerate?: (id: string) => void;
  onEditUserMessage?: (id: string, newContent: string) => void;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightText: React.FC<{
  text: string;
  highlight?: string;
  isActiveMatch?: boolean;
  isUser?: boolean;
}> = ({ text, highlight, isActiveMatch, isUser }) => {
  const trimmed = highlight?.trim();
  if (!trimmed) return <>{text}</>;

  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length === 1) return <>{text}</>;

  const markClass = isUser
    ? isActiveMatch
      ? 'bg-amber-300 text-zinc-950 rounded px-0.5 ring-1 ring-amber-200'
      : 'bg-amber-300/80 text-zinc-950 rounded px-0.5'
    : isActiveMatch
      ? 'bg-amber-300 dark:bg-amber-400/40 text-zinc-950 dark:text-amber-50 rounded px-0.5 ring-1 ring-amber-500/70'
      : 'bg-amber-200/80 dark:bg-amber-500/20 text-zinc-950 dark:text-amber-100 rounded px-0.5';

  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark key={idx} className={markClass}>
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

const CodeBlock: React.FC<{ code: string; language: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);
  const highlightedCode = useMemo(() => {
    if ((window as any).Prism && (window as any).Prism.languages[language]) {
      return (window as any).Prism.highlight(
        code,
        (window as any).Prism.languages[language],
        language
      );
    }
    return code.replace(
      /[&<>"']/g,
      (m) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
          m
        ] || m)
    );
  }, [code, language]);

  return (
    <div className="my-4 rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
      <div className="flex items-center justify-between px-4 py-2 bg-zinc-900 border-b border-zinc-800">
        <span className="text-[11px] font-mono font-medium text-zinc-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className={`text-xs font-medium flex items-center gap-1.5 px-2 py-1 rounded-md transition-colors cursor-pointer ${
            copied
              ? 'text-emerald-400 bg-emerald-500/10'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
        >
          <i className={`fas ${copied ? 'fa-check' : 'fa-copy'}`} aria-hidden="true"></i>
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto custom-scrollbar">
        <code
          className={`language-${language} text-[13px] leading-relaxed`}
          dangerouslySetInnerHTML={{ __html: highlightedCode }}
        />
      </pre>
    </div>
  );
};

const InlineMarkdown: React.FC<{
  text: string;
  highlight?: string;
  isActiveMatch?: boolean;
  isUser?: boolean;
}> = ({ text, highlight, isActiveMatch, isUser }) => {
  const inlineRegex = /(\*\*.*?\*\*|\*.*?\*|`.*?`|https?:\/\/[^\s]+)/g;
  const segments = text.split(inlineRegex);
  return (
    <>
      {segments.map((segment, i) => {
        if (!segment) return null;
        if (segment.startsWith('**') && segment.endsWith('**')) {
          return (
            <strong
              key={i}
              className={`font-semibold ${
                isUser ? 'text-white' : 'text-zinc-950 dark:text-zinc-50'
              }`}
            >
              <HighlightText
                text={segment.slice(2, -2)}
                highlight={highlight}
                isActiveMatch={isActiveMatch}
                isUser={isUser}
              />
            </strong>
          );
        }
        if (segment.startsWith('*') && segment.endsWith('*')) {
          return (
            <em key={i} className="italic">
              <HighlightText
                text={segment.slice(1, -1)}
                highlight={highlight}
                isActiveMatch={isActiveMatch}
                isUser={isUser}
              />
            </em>
          );
        }
        if (segment.startsWith('`') && segment.endsWith('`')) {
          return (
            <code
              key={i}
              className={`px-1.5 py-0.5 rounded font-mono text-[0.875em] ${
                isUser
                  ? 'bg-white/15 text-white'
                  : 'bg-zinc-200/70 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-300'
              }`}
            >
              <HighlightText
                text={segment.slice(1, -1)}
                highlight={highlight}
                isActiveMatch={isActiveMatch}
                isUser={isUser}
              />
            </code>
          );
        }
        if (segment.startsWith('http')) {
          return (
            <a
              key={i}
              href={segment}
              target="_blank"
              rel="noopener noreferrer"
              className={`hover:underline underline-offset-2 break-all ${
                isUser
                  ? 'text-indigo-200'
                  : 'text-indigo-600 dark:text-indigo-400'
              }`}
            >
              {segment}
            </a>
          );
        }
        return (
          <HighlightText
            key={i}
            text={segment}
            highlight={highlight}
            isActiveMatch={isActiveMatch}
            isUser={isUser}
          />
        );
      })}
    </>
  );
};

const MessageBubble: React.FC<Props> = ({
  message,
  highlight,
  isActiveMatch,
  isMatched,
  isStreaming,
  disabledActions,
  onToggleBookmark,
  onRegenerate,
  onEditUserMessage,
}) => {
  const isUser = message.role === Role.USER;
  const [playbackState, setPlaybackState] = useState<
    'idle' | 'loading' | 'playing' | 'paused'
  >('idle');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);

  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);

  const handlePlayPause = async () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext ||
        (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioContextRef.current;
    if (playbackState === 'idle') {
      setPlaybackState('loading');
      const audioData = await GeminiService.generateAudio(message.content);
      if (audioData) {
        audioBufferRef.current = await GeminiService.decodeAudio(audioData, ctx);
        startPlayback(0);
      } else {
        setPlaybackState('idle');
      }
    } else if (playbackState === 'playing') {
      offsetRef.current += ctx.currentTime - startTimeRef.current;
      sourceNodeRef.current?.stop();
      setPlaybackState('paused');
    } else {
      startPlayback(offsetRef.current);
    }
  };

  const startPlayback = (offset: number) => {
    if (!audioBufferRef.current || !audioContextRef.current) return;
    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBufferRef.current;
    source.connect(audioContextRef.current.destination);
    source.onended = () => {
      if (sourceNodeRef.current === source) {
        setPlaybackState('idle');
        offsetRef.current = 0;
      }
    };
    sourceNodeRef.current = source;
    startTimeRef.current = audioContextRef.current.currentTime;
    source.start(0, offset);
    setPlaybackState('playing');
  };

  const handleCopyMessage = () => {
    if (!message.content) return;
    navigator.clipboard.writeText(message.content);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editDraft.trim();
    if (!trimmed || !onEditUserMessage) return;
    setIsEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  const renderContent = () => {
    const parts = message.content.split(/```(\w+)?\n([\s\S]*?)```/g);
    if (parts.length === 1) {
      return (
        <div className="leading-relaxed whitespace-pre-wrap">
          <InlineMarkdown
            text={message.content}
            highlight={highlight}
            isActiveMatch={isActiveMatch}
            isUser={isUser}
          />
        </div>
      );
    }
    const results = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 3 === 0 && parts[i]) {
        results.push(
          <div key={i} className="mb-3 last:mb-0 leading-relaxed whitespace-pre-wrap">
            <InlineMarkdown
              text={parts[i]}
              highlight={highlight}
              isActiveMatch={isActiveMatch}
              isUser={isUser}
            />
          </div>
        );
      } else if (i % 3 === 1) {
        results.push(
          <CodeBlock key={i} language={parts[i] || 'js'} code={parts[i + 1]?.trim() || ''} />
        );
      }
    }
    return results;
  };

  const formattedTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(message.timestamp));
    } catch {
      return '';
    }
  }, [message.timestamp]);

  const bubbleHighlightRing = isActiveMatch
    ? 'ring-2 ring-amber-500/80 dark:ring-amber-400/70'
    : isMatched
      ? 'ring-1 ring-amber-400/40 dark:ring-amber-500/30'
      : '';

  return (
    <div
      data-message-id={message.id}
      className={`group/message flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div
        className={`flex flex-col max-w-[92%] md:max-w-[82%] ${
          isUser ? 'items-end' : 'items-start'
        } gap-1.5`}
      >
        {/* Header metadata row */}
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            {isUser ? 'You' : 'Lumina'}
          </span>
          {formattedTime && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formattedTime}</span>
            </>
          )}
          {message.bookmarked && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                <i className="fas fa-bookmark text-[10px]" aria-hidden="true"></i>
                <span>Bookmarked</span>
              </span>
            </>
          )}
        </div>

        {/* Message surface */}
        <div
          className={`px-5 py-3.5 rounded-2xl transition-all duration-150 ${bubbleHighlightRing} ${
            isUser
              ? 'bg-zinc-900 dark:bg-indigo-600 text-white rounded-br-sm'
              : 'bg-zinc-50 dark:bg-zinc-950/70 text-zinc-800 dark:text-zinc-200 border border-zinc-200/90 dark:border-zinc-800 rounded-tl-sm'
          }`}
        >
          {message.image && (
            <div className="mb-3 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900">
              <img
                src={message.image}
                referrerPolicy="no-referrer"
                className="w-full max-h-[460px] object-contain"
                alt="Message attachment"
              />
            </div>
          )}
          {message.video && (
            <div className="mb-3 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-black">
              <video
                src={message.video}
                controls
                className="w-full aspect-video"
                autoPlay
                loop
                muted
              />
            </div>
          )}

          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2.5 min-w-[260px] sm:min-w-[360px]">
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                rows={3}
                autoFocus
                className="w-full bg-zinc-800/80 dark:bg-indigo-700/60 text-white rounded-xl p-2.5 text-sm outline-none border border-white/20 focus:border-white/50 resize-y"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setEditDraft(message.content);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editDraft.trim()}
                  className="px-3 py-1.5 rounded-lg bg-white text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Save &amp; Resend
                </button>
              </div>
            </form>
          ) : (
            <div className="text-[15px] leading-relaxed">{renderContent()}</div>
          )}

          {message.grounding && message.grounding.length > 0 && (
            <div className="mt-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex flex-wrap gap-2">
              {message.grounding.map((chunk: any, i: number) => {
                if (chunk.maps) {
                  return (
                    <a
                      key={`maps-${i}`}
                      href={chunk.maps.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
                    >
                      <i className="fas fa-location-dot text-indigo-500" aria-hidden="true"></i>
                      <span className="truncate max-w-[200px]">
                        {chunk.maps.title || 'View on Maps'}
                      </span>
                    </a>
                  );
                }
                if (chunk.web) {
                  return (
                    <a
                      key={`web-${i}`}
                      href={chunk.web.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
                    >
                      <i className="fas fa-globe text-indigo-500" aria-hidden="true"></i>
                      <span className="truncate max-w-[200px]">
                        {chunk.web.title || 'Search Source'}
                      </span>
                    </a>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>

        {/* Action bar */}
        {!isStreaming && !isEditing && (
          <div
            className={`flex items-center gap-1 px-1 transition-opacity duration-150 ${
              message.bookmarked || playbackState !== 'idle'
                ? 'opacity-100'
                : 'opacity-0 group-hover/message:opacity-100 focus-within:opacity-100'
            }`}
          >
            {message.content && (
              <button
                type="button"
                onClick={handleCopyMessage}
                aria-label="Copy message"
                title="Copy message"
                className="h-7 px-2 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <i
                  className={`fas ${copiedMsg ? 'fa-check text-emerald-500' : 'fa-copy'} text-[11px]`}
                  aria-hidden="true"
                ></i>
                <span>{copiedMsg ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            {onToggleBookmark && (
              <button
                type="button"
                onClick={() => onToggleBookmark(message.id)}
                aria-label={message.bookmarked ? 'Remove bookmark' : 'Bookmark message'}
                aria-pressed={Boolean(message.bookmarked)}
                title={message.bookmarked ? 'Remove bookmark' : 'Bookmark message'}
                className={`h-7 px-2 rounded-lg text-xs transition-colors flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  message.bookmarked
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/15'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <i
                  className={`${message.bookmarked ? 'fas' : 'far'} fa-bookmark text-[11px]`}
                  aria-hidden="true"
                ></i>
                <span>{message.bookmarked ? 'Saved' : 'Save'}</span>
              </button>
            )}

            {!isUser && message.content && (
              <button
                type="button"
                onClick={handlePlayPause}
                aria-label={playbackState === 'playing' ? 'Pause audio' : 'Read aloud'}
                title={playbackState === 'playing' ? 'Pause audio' : 'Read aloud'}
                className={`h-7 px-2 rounded-lg text-xs transition-colors flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  playbackState === 'playing'
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {playbackState === 'loading' ? (
                  <i className="fas fa-circle-notch fa-spin text-[11px]" aria-hidden="true"></i>
                ) : (
                  <i
                    className={`fas ${playbackState === 'playing' ? 'fa-pause' : 'fa-volume-high'} text-[11px]`}
                    aria-hidden="true"
                  ></i>
                )}
                <span>{playbackState === 'playing' ? 'Pause' : 'Listen'}</span>
              </button>
            )}

            {!isUser && onRegenerate && !disabledActions && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                aria-label="Regenerate response"
                title="Regenerate response"
                className="h-7 px-2 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <i className="fas fa-rotate-right text-[11px]" aria-hidden="true"></i>
                <span>Regenerate</span>
              </button>
            )}

            {isUser && onEditUserMessage && !disabledActions && message.content && (
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.content);
                  setIsEditing(true);
                }}
                aria-label="Edit and resend"
                title="Edit and resend"
                className="h-7 px-2 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <i className="fas fa-pen text-[11px]" aria-hidden="true"></i>
                <span>Edit</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MessageBubble;
