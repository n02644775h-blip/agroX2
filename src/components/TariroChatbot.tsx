import React, { useState, useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { LiquidGlassOverlay } from './glass';
import {
  TariroChatMessage,
  TariroLanguage,
  TariroMatchedProduct
} from '../types';
import {
  Sprout,
  Send,
  X,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  BookOpen,
  ShoppingBag,
  Sparkles,
  AlertCircle,
  Globe2,
  MapPin,
  ChevronRight
} from 'lucide-react';

interface TariroChatbotProps {
  onSelectProductById?: (productId: string) => void;
}

const WELCOME_MESSAGE =
  "Hello! I'm TARIRO, your FarmBridge agricultural knowledge assistant. I search our curated Zimbabwean farming knowledge base and live marketplace listings to answer your questions accurately — completely free, without external AI subscriptions. What would you like to learn or check today?";

const SUGGESTED_QUESTIONS: Record<TariroLanguage, string[]> = {
  auto: [
    'How do I prepare soil for maize under Pfumvudza?',
    'What livestock fodder or tomatoes are listed on FarmBridge?',
    'How can I verify my email and upload farm produce?'
  ],
  en: [
    'Best practices for broiler vaccination & housing in Zimbabwe?',
    'What fresh produce is available on FarmBridge right now?',
    'How do I prevent Fall Armyworm early in maize?',
    'How do buyers place an order & track delivery?'
  ],
  sn: [
    'Ndingagadzirira sei munda wechibage nePfumvudza?',
    'Ndezvipi zvirimwa kana chikafu chemombe zviri kutengeswa izvozvi?',
    'Ndingachengeta sei huku dzebroiler zvakanaka?',
    'Ndingatengesa sei zvinhu zvangu paFarmBridge?'
  ],
  nd: [
    'Ngingawulungiselela njani umhlabathi womumbu ngePfumvudza?',
    'Kuyini okuthengiswayo emakethe yeFarmBridge khathesi?',
    'Ngingavikela njani izinkukhu zami emkhuhlaneni?',
    'Ngingathengisa njani izilimo zami kuFarmBridge?'
  ]
};

const createWelcomeMessage = (): TariroChatMessage => ({
  id: 'tariro-welcome',
  role: 'assistant',
  content: WELCOME_MESSAGE,
  language: 'en',
  timestamp: new Date().toISOString()
});

const TariroCrestIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <div className={`relative flex items-center justify-center ${className}`}>
    <Sprout className="w-full h-full text-[#38765A] dark:text-[#B7E36D]" strokeWidth={2.2} />
  </div>
);

const renderInlineRichText = (line: string): React.ReactNode => {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#16181D] dark:text-[#F5F5F7]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (
      ((part.startsWith('*') && part.endsWith('*')) ||
        (part.startsWith('_') && part.endsWith('_'))) &&
      part.length > 2
    ) {
      return (
        <em key={idx} className="italic text-[#525B66] dark:text-[#A1A1AA]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const renderStructuredReply = (text: string): React.ReactNode => {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('## ')) {
          return (
            <h4 key={idx} className="text-[13px] font-extrabold text-[#16181D] dark:text-[#F5F5F7] pt-0.5">
              {renderInlineRichText(line.slice(3))}
            </h4>
          );
        }
        if (line.startsWith('### ')) {
          return (
            <h5 key={idx} className="text-[11px] font-extrabold uppercase tracking-wide text-[#38765A] dark:text-[#B7E36D] pt-1.5">
              {renderInlineRichText(line.slice(4))}
            </h5>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          return (
            <div key={idx} className="pl-1.5 flex items-start gap-1.5 leading-relaxed">
              <span className="font-extrabold text-[#38765A] dark:text-[#B7E36D] shrink-0">
                {line.match(/^\d+\./)?.[0]}
              </span>
              <span>{renderInlineRichText(line.replace(/^\d+\.\s+/, ''))}</span>
            </div>
          );
        }
        if (/^[•\-]\s+/.test(line)) {
          return (
            <div key={idx} className="pl-2 flex items-start gap-1.5 leading-relaxed">
              <span className="text-[#38765A] dark:text-[#B7E36D] font-bold shrink-0">•</span>
              <span>{renderInlineRichText(line.replace(/^[•\-]\s+/, ''))}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineRichText(line)}
          </p>
        );
      })}
    </div>
  );
};

export const TariroChatbot: React.FC<TariroChatbotProps> = ({ onSelectProductById }) => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState<TariroLanguage>('auto');
  const [messages, setMessages] = useState<TariroChatMessage[]>(() => [createWelcomeMessage()]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen, messages, isLoading]);

  const handleClearChat = () => {
    setMessages([createWelcomeMessage()]);
    setCommentTargetId(null);
    setCommentDraft('');
  };

  const handleSend = async (overrideText?: string) => {
    const query = (overrideText ?? inputValue).trim();
    if (!query || isLoading) return;

    if (!overrideText) setInputValue('');

    const userMsg: TariroChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString()
    };

    const nextHistory = [...messages, userMsg]
      .filter(m => m.id !== 'tariro-welcome' && !m.error)
      .slice(-8)
      .map(m => ({ role: m.role, content: m.content }));

    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await api.chatWithTariro({
        message: query,
        history: nextHistory.slice(0, -1),
        language,
        userId: user?.id,
        userRole: user?.role
      });

      const assistantMsg: TariroChatMessage = {
        id: res.interactionId || `tar-${Date.now()}`,
        interactionId: res.interactionId,
        role: 'assistant',
        content: res.reply,
        language: res.language,
        topic: res.topic,
        timestamp: new Date().toISOString(),
        citations: res.citations,
        matchedProducts: res.matchedProducts,
        followUpQuestions: res.followUpQuestions,
        confidenceScore: res.confidenceScore,
        confidenceBand: res.confidenceBand,
        needsClarification: res.needsClarification,
        correctedTerms: res.correctedTerms,
        lowConfidence: res.lowConfidence
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorText =
        err?.message ||
        'TARIRO could not reach the knowledge base server right now. Please check your connection and try again.';
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: errorText,
          timestamp: new Date().toISOString(),
          error: true
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFeedback = async (
    msg: TariroChatMessage,
    rating: 'helpful' | 'not_helpful',
    comment?: string
  ) => {
    if (!msg.interactionId) return;
    const msgIdx = messages.findIndex(m => m.id === msg.id);
    const prevUserMsg =
      msgIdx > 0
        ? [...messages.slice(0, msgIdx)].reverse().find(m => m.role === 'user')?.content || ''
        : '';

    setMessages(prev =>
      prev.map(m => (m.id === msg.id ? { ...m, feedbackGiven: rating } : m))
    );
    if (rating === 'not_helpful' && !comment) {
      setCommentTargetId(msg.id);
    } else {
      setCommentTargetId(null);
      setCommentDraft('');
    }

    try {
      await api.submitTariroFeedback({
        interactionId: msg.interactionId,
        userId: user?.id,
        userRole: user?.role,
        question: prevUserMsg,
        answerSnippet: msg.content.slice(0, 260),
        rating,
        comment,
        language: msg.language
      });
    } catch {
      // keep optimistic feedback badge
    }
  };

  const handleProductCardClick = (prod: TariroMatchedProduct) => {
    if (onSelectProductById) {
      onSelectProductById(prod.id);
    }
  };

  const prefersReducedMotion = useReducedMotion();
  const starters = SUGGESTED_QUESTIONS[language] || SUGGESTED_QUESTIONS.auto;
  const hasUserMessages = messages.some(m => m.role === 'user');

  return (
    <>
      {/* Floating Homescreen Launcher Button */}
      {!isOpen && (
        <button
          id="tariro-floating-launcher-btn"
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open TARIRO AI Agricultural Assistant"
          className="fixed bottom-[calc(5.15rem+env(safe-area-inset-bottom,0px))] left-3 md:left-auto md:bottom-6 md:right-6 z-40 overflow-hidden group flex items-center gap-2 pl-2 pr-3.5 py-1.5 sm:pl-2.5 sm:pr-4 sm:py-2 rounded-full fb-floating-capsule hover:scale-[1.03] active:scale-95 transition-transform cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white to-transparent opacity-95 dark:opacity-80"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-px bg-gradient-to-r from-transparent via-white/85 to-transparent opacity-80 dark:opacity-45"
          />
          <span className="relative z-10 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-white/25 via-[#B7E36D]/18 to-[#B7E36D]/10 dark:from-white/10 dark:to-[#B7E36D]/10 border border-white/80 dark:border-[#B7E36D]/50 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.9),0_4px_10px_-4px_rgba(132,184,52,0.3)] shrink-0">
            <TariroCrestIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
          <div className="relative z-10 text-left leading-tight">
            <div className="text-xs font-extrabold tracking-tight flex items-center gap-1">
              <span>TARIRO</span>
              <Sparkles className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
            </div>
            <div className="hidden sm:block text-[10px] text-[#525B66] dark:text-[#A1A1AA] font-medium">
              Agri Knowledge &amp; Market Guide
            </div>
          </div>
        </button>
      )}

      {/* Floating Popup Liquid Glass Chat Window */}
      <LiquidGlassOverlay
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        variant="custom"
        ariaLabel="TARIRO Agricultural Knowledge Assistant"
      >
        <motion.div
          id="tariro-chat-popup"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-2.5 bottom-[calc(5.05rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:right-6 md:bottom-6 sm:w-[420px] max-w-[calc(100vw-1.25rem)] sm:max-w-[440px] h-[min(74dvh,560px)] sm:h-[610px] max-h-[calc(100dvh-6.5rem)] sm:max-h-[82dvh] flex flex-col rounded-[28px] sm:rounded-3xl overflow-hidden fb-tariro-glass origin-bottom-right"
        >
            {/* Specular Glass Rim */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-95 dark:opacity-70 z-20"
            />
            {/* Header */}
            <div className="px-3.5 py-2.5 sm:px-4 sm:py-3.5 bg-gradient-to-b from-white/34 to-white/10 dark:from-white/8 dark:to-transparent border-b border-white/45 dark:border-white/12 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#B7E36D]/22 dark:bg-[#B7E36D]/16 border border-[#B7E36D]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center justify-center shrink-0">
                    <TariroCrestIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-extrabold text-sm tracking-tight text-[#16181D] dark:text-[#F5F5F7]">TARIRO</h3>
                      <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-b from-[#D4F394] to-[#B7E36D] text-[#101114] text-[9px] font-black uppercase tracking-wide border border-white/60">
                        AGRI KB
                      </span>
                    </div>
                    <p className="text-[10px] text-[#525B66] dark:text-[#A1A1AA] truncate">
                      Growing Hope. Growing Futures.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleClearChat}
                    title="Clear chat history"
                    aria-label="Clear chat"
                    className="fb-icon-glass p-2 rounded-xl text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Minimize TARIRO"
                    aria-label="Close TARIRO"
                    className="fb-icon-glass p-2 rounded-xl text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Multilingual Switcher (English, Shona, Ndebele) */}
              <div className="flex items-center gap-1 text-[10px] fb-glass-subtle p-1 rounded-xl">
                <Globe2 className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D] ml-1.5 mr-0.5 shrink-0" />
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'en', label: 'English' },
                    { id: 'sn', label: 'Shona' },
                    { id: 'nd', label: 'Ndebele' }
                  ] as const
                ).map(lang => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setLanguage(lang.id)}
                    className={`flex-1 py-1 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                      language === lang.id
                        ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#101114] border border-white/60 shadow-2xs'
                        : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Thread */}
            <div className="flex-1 overflow-y-auto fb-scroll-contain p-3.5 space-y-3.5 bg-white/[0.06] dark:bg-black/14">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isUser
                          ? 'bg-gradient-to-b from-[#262A32] to-[#16181D] text-white dark:from-[#D4F394] dark:to-[#B7E36D] dark:text-[#101114] border border-white/15 dark:border-white/65 shadow-[0_6px_16px_-6px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_6px_16px_-6px_rgba(132,184,52,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] font-medium rounded-br-sm'
                          : msg.error
                            ? 'bg-rose-50/90 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/25 text-rose-900 dark:text-rose-200 rounded-bl-sm shadow-xs'
                            : 'fb-glass rounded-bl-sm'
                      }`}
                    >
                    {msg.error && (
                      <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300 mb-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>TARIRO Connection Notice</span>
                      </div>
                    )}

                    {isUser ? (
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                    ) : (
                      renderStructuredReply(msg.content)
                    )}

                    {/* Cited Knowledge Library Excerpts */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#38765A] dark:text-[#B7E36D] flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            <span>Agricultural Library Sources</span>
                          </span>
                          {typeof msg.confidenceScore === 'number' && msg.confidenceScore > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] text-[9px] font-bold tabular-nums">
                              {Math.round(msg.confidenceScore * 100)}% Match
                            </span>
                          )}
                        </div>
                        {msg.citations.map((cit) => (
                          <div
                            key={cit.docId}
                            className="p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-900/8 dark:border-white/10 text-[11px]"
                          >
                            <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{cit.title}</div>
                            <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA] font-semibold">
                              {cit.category}
                              {cit.sourceOrganization ? ` · ${cit.sourceOrganization}` : ''}
                              {cit.reviewedAt ? ` · Reviewed ${cit.reviewedAt}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Real Marketplace Matches */}
                    {msg.matchedProducts && msg.matchedProducts.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#38765A] dark:text-[#B7E36D] flex items-center gap-1">
                          <ShoppingBag className="w-3 h-3" />
                          <span>Live FarmBridge Listings</span>
                        </div>
                        {msg.matchedProducts.map((prod) => (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => handleProductCardClick(prod)}
                            className="w-full text-left p-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-900/10 dark:border-white/10 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            {prod.image && (
                              <img
                                src={prod.image}
                                alt={prod.name}
                                className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-white/10"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-[11px] truncate">
                                {prod.name}
                              </div>
                              <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA] truncate">
                                {prod.farmName} · <MapPin className="w-2.5 h-2.5 inline" /> {prod.city}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-black text-[#38765A] dark:text-[#B7E36D] text-[11px] tabular-nums">
                                ${prod.price.toFixed(2)}/{prod.unit}
                              </div>
                              <span className="text-[9px] text-[#525B66] dark:text-[#A1A1AA] inline-flex items-center font-bold">
                                View <ChevronRight className="w-2.5 h-2.5" />
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Suggested Follow-Up Questions */}
                    {!isUser && msg.followUpQuestions && msg.followUpQuestions.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#38765A] dark:text-[#B7E36D]">
                          Follow-Up Questions
                        </div>
                        <div className="flex flex-col gap-1">
                          {msg.followUpQuestions.map((fq) => (
                            <button
                              key={fq}
                              type="button"
                              onClick={() => handleSend(fq)}
                              className="text-left px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-[#B7E36D]/15 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-900/10 dark:border-white/10 text-[11px] font-semibold text-[#16181D] dark:text-[#F5F5F7] transition-colors cursor-pointer flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{fq}</span>
                              <ChevronRight className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Helpfulness Feedback Controls */}
                  {!isUser && msg.interactionId && !msg.error && (
                    <div className="flex flex-col items-start gap-1.5 px-1">
                      <div className="flex items-center gap-2 text-[10px] text-[#68717C] dark:text-[#8B929C]">
                        <span>Helpful?</span>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg, 'helpful')}
                          className={`p-1 rounded-lg transition-colors cursor-pointer ${
                            msg.feedbackGiven === 'helpful'
                              ? 'bg-[#B7E36D]/25 text-[#38765A] dark:text-[#B7E36D]'
                              : 'hover:bg-slate-900/8 dark:hover:bg-white/10 text-[#68717C] dark:text-[#A1A1AA]'
                          }`}
                          aria-label="Mark answer helpful"
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg, 'not_helpful')}
                          className={`p-1 rounded-lg transition-colors cursor-pointer ${
                            msg.feedbackGiven === 'not_helpful'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              : 'hover:bg-slate-900/8 dark:hover:bg-white/10 text-[#68717C] dark:text-[#A1A1AA]'
                          }`}
                          aria-label="Mark answer needs improvement"
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                        {msg.topic && (
                          <span className="text-[9px] font-semibold text-[#38765A] dark:text-[#B7E36D]">
                            · {msg.topic}
                          </span>
                        )}
                      </div>

                      {commentTargetId === msg.id && (
                        <div className="flex items-center gap-1.5 w-full max-w-[260px]">
                          <input
                            type="text"
                            value={commentDraft}
                            onChange={e => setCommentDraft(e.target.value)}
                            placeholder="What could TARIRO improve?"
                            className="flex-1 min-w-0 px-2.5 py-1 rounded-lg fb-input text-base sm:text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg, 'not_helpful', commentDraft)}
                            className="px-2.5 py-1 rounded-lg fb-btn-accent text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            Send
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Suggested Starter Prompts */}
            {!hasUserMessages && !isLoading && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#525B66] dark:text-[#A1A1AA] px-1">
                  Suggested Questions
                </div>
                <div className="flex flex-col gap-1.5">
                  {starters.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/12 text-left px-3 py-2 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex items-start gap-2">
                <div className="fb-glass-subtle rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-2 text-xs">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38765A] dark:bg-[#B7E36D] animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38765A] dark:bg-[#B7E36D] animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38765A] dark:bg-[#B7E36D] animate-bounce" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#525B66] dark:text-[#A1A1AA]">
                    TARIRO is researching...
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 sm:p-3 bg-gradient-to-b from-white/18 to-white/38 dark:from-white/4 dark:to-black/18 border-t border-white/45 dark:border-white/12 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              id="tariro-chat-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
              placeholder={
                language === 'sn'
                  ? 'Bvunza TARIRO nezvekurima kana musika...'
                  : language === 'nd'
                    ? 'Buza uTARIRO ngezolimo loba imakethe...'
                    : 'Ask TARIRO in English, Shona, or Ndebele...'
              }
              className="flex-1 min-w-0 px-3.5 py-2 rounded-2xl fb-input text-base sm:text-xs disabled:opacity-60"
            />
            <button
              id="tariro-chat-send-btn"
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              aria-label="Send message to TARIRO"
              className="p-2.5 min-w-[42px] min-h-[42px] flex items-center justify-center rounded-2xl fb-btn-accent active:scale-95 transition-all disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </LiquidGlassOverlay>
    </>
  );
};
