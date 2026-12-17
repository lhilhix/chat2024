import React, { useMemo, useState, useRef } from 'react';
import { Message, Role, UserProfile } from '../types';
import { GeminiService } from '../services/geminiService';

interface Props {
  message: Message;
  profile: UserProfile;
  highlight?: string;
}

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

const InlineMarkdown: React.FC<{ text: string }> = ({ text }) => {
  const inlineRegex = /(\*\*.*?\*\*|\*.*?\*|`.*?`|https?:\/\/[^\s]+)/g;
  const segments = text.split(inlineRegex);
  return (
    <>
      {segments.map((segment, i) => {
        if (!segment) return null;
        if (segment.startsWith('**') && segment.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-zinc-950 dark:text-zinc-50">
              {segment.slice(2, -2)}
            </strong>
          );
        }
        if (segment.startsWith('*') && segment.endsWith('*')) {
          return (
            <em key={i} className="italic">
              {segment.slice(1, -1)}
            </em>
          );
        }
        if (segment.startsWith('`') && segment.endsWith('`')) {
          return (
            <code
              key={i}
              className="bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-indigo-600 dark:text-indigo-300 font-mono text-[0.875em]"
            >
              {segment.slice(1, -1)}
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
              className="text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-2 break-all"
            >
              {segment}
            </a>
          );
        }
        return segment;
      })}
    </>
  );
};

const MessageBubble: React.FC<Props> = ({ message }) => {
  const isUser = message.role === Role.USER;
  const [playbackState, setPlaybackState] = useState<
    'idle' | 'loading' | 'playing' | 'paused'
  >('idle');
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

  const renderContent = () => {
    const parts = message.content.split(/```(\w+)?\n([\s\S]*?)```/g);
    if (parts.length === 1) {
      return (
        <div className="leading-relaxed whitespace-pre-wrap">{<InlineMarkdown text={message.content} />}</div>
      );
    }
    const results = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 3 === 0 && parts[i]) {
        results.push(
          <div key={i} className="mb-3 last:mb-0 leading-relaxed whitespace-pre-wrap">
            <InlineMarkdown text={parts[i]} />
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

  return (
    <div className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`flex flex-col max-w-[92%] md:max-w-[82%] ${
          isUser ? 'items-end' : 'items-start'
        } gap-1.5`}
      >
        {!isUser && (
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">Lumina</span>
            {formattedTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formattedTime}</span>
              </>
            )}
          </div>
        )}

        <div className="flex items-end gap-2 group/message">
          <div
            className={`px-5 py-3.5 rounded-2xl transition-colors ${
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

            <div className="text-[15px] leading-relaxed">{renderContent()}</div>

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

          {!isUser && message.content && (
            <button
              type="button"
              onClick={handlePlayPause}
              aria-label={playbackState === 'playing' ? 'Pause audio' : 'Read aloud'}
              title={playbackState === 'playing' ? 'Pause audio' : 'Read aloud'}
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all duration-150 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                playbackState === 'playing'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 opacity-75 group-hover/message:opacity-100 hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              {playbackState === 'loading' ? (
                <i className="fas fa-circle-notch fa-spin text-xs" aria-hidden="true"></i>
              ) : (
                <i
                  className={`fas ${playbackState === 'playing' ? 'fa-pause' : 'fa-volume-high'} text-xs`}
                  aria-hidden="true"
                ></i>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
