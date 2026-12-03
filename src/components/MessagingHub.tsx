import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { fetchAllFirebaseUsers } from '../services/firebaseUsers';
import { demoStore } from '../demo/demoStore';
import {
  get1on1ConversationId,
  fetchUserFromFirestore,
  subscribeToFirebaseConversations,
  subscribeToFirebaseMessages,
  sendFirebaseMessage,
  markFirebaseConversationRead
} from '../services/firebaseMessaging';
import { Message, User, Product, Conversation, MediaPost, BuyerRequest, isSellerRole } from '../types';
import { PublicAnnouncementsChat } from './PublicAnnouncementsChat';
import { LiquidGlassCard, LiquidGlassButton, LiquidGlassModal } from './glass';
import {
  Send,
  MessageSquare,
  Search,
  CheckCheck,
  MapPin,
  ShieldCheck,
  Package,
  Megaphone,
  ChevronRight,
  ChevronLeft,
  UserPlus,
  X,
  AlertCircle,
  Sprout,
  Wheat,
  ShoppingBag,
  Loader2,
  Sparkles
} from 'lucide-react';

interface MessagingHubProps {
  initialRecipientId?: string | null;
  initialRecipientUser?: User | null;
  initialProductId?: string | null;
  initialProduct?: Product | null;
  initialPost?: MediaPost | null;
  initialBuyerRequest?: BuyerRequest | null;
  defaultChannel?: 'direct' | 'announcements';
}

function mergeUsersLists(fbUsers: User[], apiUsers: User[]): User[] {
  const map = new Map<string, User>();
  apiUsers.forEach(u => {
    if (u?.id) map.set(u.id, u);
  });
  fbUsers.forEach(u => {
    if (u?.id) {
      const existing = map.get(u.id);
      map.set(u.id, existing ? { ...existing, ...u } : u);
    }
  });
  return Array.from(map.values());
}

function mergeConversationsLists(fbConvs: Conversation[], apiConvs: Conversation[]): Conversation[] {
  const map = new Map<string, Conversation>();
  apiConvs.forEach(c => {
    if (c?.id) map.set(c.id, c);
  });
  fbConvs.forEach(c => {
    if (c?.id) {
      const existing = map.get(c.id);
      if (!existing) {
        map.set(c.id, c);
      } else {
        const fbTime = new Date(c.lastMessageTime).getTime() || 0;
        const apiTime = new Date(existing.lastMessageTime).getTime() || 0;
        map.set(c.id, fbTime >= apiTime ? c : existing);
      }
    }
  });
  return Array.from(map.values()).sort(
    (a, b) => (new Date(b.lastMessageTime).getTime() || 0) - (new Date(a.lastMessageTime).getTime() || 0)
  );
}

function mergeMessagesLists(primary: Message[], secondary: Message[]): Message[] {
  const result: Message[] = [...primary];
  for (const candidate of secondary) {
    const candText = (candidate.text || candidate.content || '').trim();
    const candTime = new Date(candidate.createdAt).getTime() || 0;
    const isDuplicate = result.some(existing => {
      if (existing.id && candidate.id && existing.id === candidate.id) return true;
      const existText = (existing.text || existing.content || '').trim();
      const existTime = new Date(existing.createdAt).getTime() || 0;
      return (
        existing.senderId === candidate.senderId &&
        existText === candText &&
        Math.abs(existTime - candTime) < 15000
      );
    });
    if (!isDuplicate) {
      result.push(candidate);
    }
  }
  return result.sort(
    (a, b) => (new Date(a.createdAt).getTime() || 0) - (new Date(b.createdAt).getTime() || 0)
  );
}

export const MessagingHub: React.FC<MessagingHubProps> = ({
  initialRecipientId,
  initialRecipientUser,
  initialProductId,
  initialProduct,
  initialPost,
  initialBuyerRequest,
  defaultChannel = 'direct'
}) => {
  const { user, isDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<'direct' | 'announcements'>(
    initialRecipientId ? 'direct' : defaultChannel
  );
  const [fbConversations, setFbConversations] = useState<Conversation[]>([]);
  const [apiConversations, setApiConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeRecipient, setActiveRecipient] = useState<User | null>(null);
  const [fbMessages, setFbMessages] = useState<Message[]>([]);
  const [apiMessages, setApiMessages] = useState<Message[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [newMessageText, setNewMessageText] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [attachedProduct, setAttachedProduct] = useState<Product | null>(initialProduct || null);
  const [attachedPost, setAttachedPost] = useState<MediaPost | null>(initialPost || null);
  const [attachedRequest, setAttachedRequest] = useState<BuyerRequest | null>(initialBuyerRequest || null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [announcementsCount, setAnnouncementsCount] = useState<number>(0);

  // New Chat Directory Modal
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const conversations = useMemo(
    () => mergeConversationsLists(fbConversations, apiConversations),
    [fbConversations, apiConversations]
  );

  const messages = useMemo(
    () => mergeMessagesLists(fbMessages, apiMessages),
    [fbMessages, apiMessages]
  );

  // Sync defaultChannel changes when navigating via navbar
  useEffect(() => {
    if (initialRecipientId) {
      setActiveTab('direct');
    } else {
      setActiveTab(defaultChannel);
    }
  }, [defaultChannel, initialRecipientId]);

  // Attach initial product/post/request immediately when passed
  useEffect(() => {
    if (initialProduct) {
      setAttachedProduct(initialProduct);
    } else if (initialProductId) {
      api.getProduct(initialProductId).then(p => setAttachedProduct(p)).catch(() => {});
    }
  }, [initialProduct, initialProductId]);

  useEffect(() => {
    if (initialPost) {
      setAttachedPost(initialPost);
      setNewMessageText(prev =>
        prev.trim()
          ? prev
          : `Hi! I saw your FarmBridge Community post${initialPost.productName ? ` about ${initialPost.productName}` : ''} and would like to request a quote.`
      );
    }
  }, [initialPost]);

  useEffect(() => {
    if (initialBuyerRequest) {
      setAttachedRequest(initialBuyerRequest);
      setNewMessageText(prev =>
        prev.trim()
          ? prev
          : `Hi ${initialBuyerRequest.buyerName}! I saw your request for ${initialBuyerRequest.quantityRequired} of ${initialBuyerRequest.productName} in ${initialBuyerRequest.location} and can assist.`
      );
    }
  }, [initialBuyerRequest]);

  // Real-time conversations subscription + initial users/API load
  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    setLoading(true);

    const unsubConvs = subscribeToFirebaseConversations(
      user.id,
      (convs) => {
        if (isMounted) {
          setFbConversations(convs);
          setLoading(false);
        }
      },
      () => {
        if (isMounted) setLoading(false);
      }
    );

    Promise.all([
      isDemoMode || demoStore.isActive() ? Promise.resolve([]) : api.getConversations(user.id).catch(() => []),
      api.getUsers().catch(() => []),
      isDemoMode || demoStore.isActive() ? Promise.resolve([]) : fetchAllFirebaseUsers().catch(() => []),
      api.getAnnouncements(user.role).catch(() => [])
    ]).then(([apiConvs, apiUsers, fbUsers, anns]) => {
      if (!isMounted) return;
      setApiConversations(apiConvs);
      setAllUsers(mergeUsersLists(fbUsers, apiUsers));
      setAnnouncementsCount(anns.length);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubConvs();
    };
  }, [user?.id, user?.role, isDemoMode]);

  // Resolve recipient & conversation whenever initialRecipientId or conversations update
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const resolveInitialTarget = async () => {
      if (initialRecipientId) {
        setActiveTab('direct');
        setSendError(null);

        const deterministicId = get1on1ConversationId(user.id, initialRecipientId);
        const existingConv = conversations.find(
          c => c.id === deterministicId || c.participants.some(p => p.id === initialRecipientId)
        );

        const targetConvId = existingConv ? existingConv.id : deterministicId;
        setActiveConvId(targetConvId);

        const knownUser =
          allUsers.find(u => u.id === initialRecipientId) ||
          initialRecipientUser ||
          null;

        if (knownUser) {
          setActiveRecipient(knownUser);
        } else {
          const partnerFromConv = existingConv?.participants.find(p => p.id === initialRecipientId);
          setActiveRecipient({
            id: initialRecipientId,
            name: partnerFromConv?.name || 'Farm Seller',
            email: '',
            phone: '',
            role: partnerFromConv?.role || 'farmer',
            avatar:
              partnerFromConv?.avatar ||
              'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400',
            location: { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
            status: 'active',
            createdAt: '',
            farmerProfile: partnerFromConv?.farmName
              ? { farmName: partnerFromConv.farmName, isVerified: true }
              : undefined
          } as User);

          const fetched = isDemoMode || demoStore.isActive()
            ? await api.getUserById(initialRecipientId).catch(() => null)
            : (await fetchUserFromFirestore(initialRecipientId).catch(() => null)) ||
              (await api.getUserById(initialRecipientId).catch(() => null));
          if (!cancelled && fetched) {
            setActiveRecipient(fetched);
          }
        }

        if (isDemoMode || demoStore.isActive()) {
          api.markConversationRead(targetConvId, user.id).catch(() => {});
        } else {
          markFirebaseConversationRead(targetConvId, user.id);
          api.markConversationRead(targetConvId, user.id).catch(() => {});
        }
      } else if (!activeRecipient && conversations.length > 0 && !activeConvId) {
        const firstConv = conversations[0];
        setActiveConvId(firstConv.id);
        const partner = firstConv.participants.find(p => p.id !== user.id);
        if (partner) {
          const partnerUser =
            allUsers.find(u => u.id === partner.id) ||
            ({
              id: partner.id,
              name: partner.name,
              role: partner.role,
              avatar: partner.avatar,
              email: '',
              phone: '',
              status: 'active',
              location: { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
              createdAt: '',
              farmerProfile: partner.farmName ? { farmName: partner.farmName } : undefined
            } as User);
          setActiveRecipient(partnerUser);
        }
      }
    };

    resolveInitialTarget();

    return () => {
      cancelled = true;
    };
  }, [user?.id, initialRecipientId, initialRecipientUser, conversations.length, allUsers.length]);

  // Real-time messages listener for the active conversation
  useEffect(() => {
    if (!activeConvId || !user) {
      setFbMessages([]);
      setApiMessages([]);
      return;
    }

    let isMounted = true;
    setFbMessages([]);
    setApiMessages([]);

    const unsubMsgs = subscribeToFirebaseMessages(
      activeConvId,
      (msgs) => {
        if (isMounted) setFbMessages(msgs);
      },
      () => {}
    );

    if (!isDemoMode && !demoStore.isActive()) {
      api.getMessages(activeConvId).then(msgs => {
        if (isMounted) setApiMessages(msgs);
      }).catch(() => {});
    }

    return () => {
      isMounted = false;
      unsubMsgs();
    };
  }, [activeConvId, user?.id, isDemoMode]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, activeConvId]);

  const startChatWithUser = async (targetUser: User) => {
    if (!user) return;
    setSendError(null);
    setActiveTab('direct');
    setShowNewChatPicker(false);

    const deterministicId = get1on1ConversationId(user.id, targetUser.id);
    const existingConv = conversations.find(
      c => c.id === deterministicId || c.participants.some(p => p.id === targetUser.id)
    );
    const convId = existingConv ? existingConv.id : deterministicId;

    setActiveRecipient(targetUser);
    setActiveConvId(convId);

    if (isDemoMode || demoStore.isActive()) {
      api.markConversationRead(convId, user.id).catch(() => {});
    } else {
      markFirebaseConversationRead(convId, user.id);
      api.markConversationRead(convId, user.id).catch(() => {});
    }
  };

  const selectConversation = async (conv: Conversation) => {
    setSendError(null);
    setActiveConvId(conv.id);
    const partner = conv.participants.find(p => p.id !== user?.id);
    if (partner) {
      const partnerUser =
        allUsers.find(u => u.id === partner.id) ||
        ({
          id: partner.id,
          name: partner.name,
          role: partner.role,
          avatar: partner.avatar,
          email: '',
          phone: '',
          status: 'active',
          location: { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
          createdAt: '',
          farmerProfile: partner.farmName ? { farmName: partner.farmName } : undefined
        } as User);
      setActiveRecipient(partnerUser);
    }

    if (user) {
      if (isDemoMode || demoStore.isActive()) {
        api.markConversationRead(conv.id, user.id).catch(() => {});
      } else {
        markFirebaseConversationRead(conv.id, user.id);
        api.markConversationRead(conv.id, user.id).catch(() => {});
      }
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = newMessageText.trim();
    if (!cleanText || !user || !activeRecipient || sending) return;

    const convId = activeConvId || get1on1ConversationId(user.id, activeRecipient.id);
    const productSnippet = attachedProduct
      ? {
          name: attachedProduct.name,
          price: attachedProduct.price,
          unit: attachedProduct.unit,
          image: attachedProduct.images?.[0] || ''
        }
      : undefined;

    const postReference = attachedPost
      ? {
          postId: attachedPost.id,
          caption: attachedPost.caption,
          productName: attachedPost.productName || attachedPost.taggedProductName,
          price: attachedPost.price,
          unit: attachedPost.unit,
          mediaUrl: attachedPost.media?.[0]?.url,
          mediaType: attachedPost.media?.[0]?.type,
          farmerName: attachedPost.farmerName,
          farmName: attachedPost.farmName
        }
      : undefined;

    const requestReference = attachedRequest
      ? {
          requestId: attachedRequest.id,
          productName: attachedRequest.productName,
          categoryName: attachedRequest.categoryName,
          quantityRequired: attachedRequest.quantityRequired,
          location: attachedRequest.location,
          budgetText:
            attachedRequest.preferredPrice !== undefined
              ? `$${attachedRequest.preferredPrice.toFixed(2)}`
              : undefined,
          status: attachedRequest.status,
          buyerName: attachedRequest.buyerName
        }
      : undefined;

    setSending(true);
    setSendError(null);

    try {
      if (!activeConvId) {
        setActiveConvId(convId);
      }

      let fbSavedMsg: Message | null = null;
      let apiSavedMsg: Message | null = null;

      if (isDemoMode || demoStore.isActive()) {
        const res = await api.sendMessage({
          conversationId: convId,
          senderId: user.id,
          recipientId: activeRecipient.id,
          text: cleanText,
          productId: attachedProduct?.id,
          productSnippet,
          postReference,
          requestReference,
          postId: attachedPost?.id,
          requestId: attachedRequest?.id,
          senderName: user.name,
          senderAvatar: user.avatar,
          senderRole: user.role,
          recipientName: activeRecipient.name,
          recipientAvatar: activeRecipient.avatar,
          recipientRole: activeRecipient.role,
          recipientFarmName: activeRecipient.farmerProfile?.farmName || ''
        });
        apiSavedMsg = res.message;
        if (res.conversation && !activeConvId) {
          setActiveConvId(res.conversation.id);
        }
      } else {
        const [fbResult, apiResult] = await Promise.allSettled([
          sendFirebaseMessage(convId, {
            sender: user,
            recipient: activeRecipient,
            text: cleanText,
            productId: attachedProduct?.id,
            productSnippet,
            postReference,
            requestReference
          }),
          api.sendMessage({
            conversationId: convId,
            senderId: user.id,
            recipientId: activeRecipient.id,
            text: cleanText,
            productId: attachedProduct?.id,
            productSnippet,
            postReference,
            requestReference,
            postId: attachedPost?.id,
            requestId: attachedRequest?.id,
            senderName: user.name,
            senderAvatar: user.avatar,
            senderRole: user.role,
            recipientName: activeRecipient.name,
            recipientAvatar: activeRecipient.avatar,
            recipientRole: activeRecipient.role,
            recipientFarmName: activeRecipient.farmerProfile?.farmName || ''
          })
        ]);

        if (fbResult.status === 'fulfilled') {
          fbSavedMsg = fbResult.value;
        }
        if (apiResult.status === 'fulfilled') {
          apiSavedMsg = apiResult.value.message;
          if (apiResult.value.conversation) {
            setApiConversations(prev => {
              const others = prev.filter(c => c.id !== apiResult.value.conversation.id);
              return [apiResult.value.conversation, ...others];
            });
          }
        }

        if (!fbSavedMsg && !apiSavedMsg) {
          throw new Error('Could not send message. Please check your connection and try again.');
        }

        if (apiSavedMsg) {
          setApiMessages(prev => mergeMessagesLists(prev, [apiSavedMsg!]));
        } else if (fbSavedMsg) {
          setFbMessages(prev => mergeMessagesLists(prev, [fbSavedMsg!]));
        }
      }

      setNewMessageText('');
      setAttachedProduct(null);
      setAttachedPost(null);
      setAttachedRequest(null);
    } catch (err: any) {
      console.error('Failed to send message:', err);
      setSendError(err?.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = conversations.filter(c => {
    const partner = c.participants.find(p => p.id !== user?.id);
    if (!partner) return false;
    return (
      partner.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (partner.farmName || '').toLowerCase().includes(searchFilter.toLowerCase())
    );
  });

  const directoryUsers = useMemo(() => {
    return allUsers.filter(u => {
      if (!u || u.id === user?.id) return false;
      if (u.status === 'suspended') return false;
      const q = directorySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        (u.farmerProfile?.farmName || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.location?.city || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, user?.id, directorySearch]);

  const quickTemplates = isSellerRole(user?.role)
    ? [
        'Yes, fresh stock is available today!',
        'We can prepare your order for farm pickup or delivery.',
        'Bulk pricing is available — how many units do you need?',
        'Let me know your preferred delivery address.'
      ]
    : [
        'Is this listing available for pickup today?',
        'Do you offer bulk delivery for larger orders?',
        'When was this batch harvested?',
        'Could you confirm your exact farm gate location?'
      ];

  const getRoleBadgeLabel = (role?: string) => {
    if (role === 'fodder_supplier') return 'Fodder Supplier';
    if (role === 'farmer') return 'Farmer';
    if (role === 'admin') return 'Admin';
    return 'Buyer';
  };

  return (
    <div className="space-y-4">
      {/* Primary Channel Selector Header Bar */}
      <LiquidGlassCard variant="light" className="p-2.5 sm:p-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <button
              id="tab-public-announcements-chat"
              type="button"
              onClick={() => setActiveTab('announcements')}
              className={`px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer text-center whitespace-normal sm:whitespace-nowrap ${
                activeTab === 'announcements'
                  ? 'bg-[#B7E36D] text-[#101114] shadow-xs'
                  : 'text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8'
              }`}
            >
              <Megaphone className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${activeTab === 'announcements' ? 'text-[#101114]' : 'text-[#38765A] dark:text-[#B7E36D]'}`} />
              <span>Public Announcements</span>
              {announcementsCount > 0 && (
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                    activeTab === 'announcements'
                      ? 'bg-[#101114]/15 text-[#101114]'
                      : 'bg-slate-900/8 dark:bg-white/10 text-[#16181D] dark:text-[#F5F5F7]'
                  }`}
                >
                  {announcementsCount}
                </span>
              )}
            </button>

            <button
              id="tab-direct-p2p-messages"
              type="button"
              onClick={() => setActiveTab('direct')}
              className={`px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer text-center whitespace-normal sm:whitespace-nowrap ${
                activeTab === 'direct'
                  ? 'bg-[#B7E36D] text-[#101114] shadow-xs'
                  : 'text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8'
              }`}
            >
              <MessageSquare className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${activeTab === 'direct' ? 'text-[#101114]' : 'text-[#38765A] dark:text-[#B7E36D]'}`} />
              <span>Direct Messages</span>
              <span className="text-[10px] opacity-75 font-normal tabular-nums shrink-0">({conversations.length})</span>
            </button>
          </div>

          <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] hidden md:flex items-center gap-2 px-3">
            {isDemoMode ? (
              <>
                <Sparkles className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Interactive Demo Chat · Farmers send contextual [Simulated Farmer Reply] responses automatically</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Real-Time Buyer, Farmer &amp; Fodder Supplier Messaging</span>
              </>
            )}
          </div>
        </div>
      </LiquidGlassCard>

      {/* RENDER ACTIVE CHANNEL */}
      {activeTab === 'announcements' ? (
        <PublicAnnouncementsChat />
      ) : (
        /* Direct Messages Interface */
        <LiquidGlassCard variant="light" className="overflow-hidden p-0">
          <div className="h-[calc(100dvh-14.5rem)] min-h-[440px] max-h-[680px] sm:h-[640px] flex flex-col md:flex-row">
            {/* Left Sidebar: Conversations */}
            <div
              className={`w-full md:w-80 min-h-0 border-r border-slate-900/10 dark:border-white/10 flex-col bg-[#F5F6F8]/80 dark:bg-[#181A1E]/85 ${
                activeRecipient ? 'hidden md:flex' : 'flex flex-1 md:flex-none'
              }`}
            >
              <div className="p-3 sm:p-4 border-b border-slate-900/10 dark:border-white/10 space-y-2.5 sm:space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Direct Messages</h2>
                  <LiquidGlassButton
                    id="new-direct-chat-btn"
                    type="button"
                    variant="lime"
                    size="xs"
                    onClick={() => setShowNewChatPicker(true)}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </LiquidGlassButton>
                </div>

                {/* Quick switch to Announcements inside list */}
                <button
                  type="button"
                  onClick={() => setActiveTab('announcements')}
                  className="w-full text-left p-3 bg-[#16181D] dark:bg-[#24272C] text-white rounded-2xl cursor-pointer hover:brightness-110 transition-all flex items-center justify-between border border-slate-900/15 dark:border-white/12"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#B7E36D]/20 border border-[#B7E36D]/35 flex items-center justify-center">
                      <Megaphone className="w-4 h-4 text-[#B7E36D]" />
                    </div>
                    <div>
                      <h5 className="font-bold text-xs text-white">Public Announcements</h5>
                      <p className="text-[10px] text-white/70">Official admin channel</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B7E36D]" />
                </button>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={e => setSearchFilter(e.target.value)}
                    placeholder="Search conversations..."
                    className="fb-input w-full pl-9 pr-3 py-2 rounded-xl text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-900/8 dark:divide-white/8">
                {loading && filteredConversations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#68717C] dark:text-[#8B929C]">Loading chats...</div>
                ) : filteredConversations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#525B66] dark:text-[#A1A1AA] space-y-3">
                    <p>No 1-on-1 conversations yet.</p>
                    <p className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-medium">
                      Click <strong>Contact Farmer</strong> on any product or start a new chat below!
                    </p>
                    <LiquidGlassButton
                      type="button"
                      variant="light"
                      size="xs"
                      onClick={() => setShowNewChatPicker(true)}
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                      <span>Browse Farmers &amp; Buyers</span>
                    </LiquidGlassButton>
                  </div>
                ) : (
                  filteredConversations.map(conv => {
                    const partner = conv.participants.find(p => p.id !== user?.id);
                    if (!partner) return null;
                    const isSelected = activeConvId === conv.id;
                    const unread = conv.unreadCountFor?.[user?.id || ''] || 0;

                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => selectConversation(conv)}
                        className={`w-full text-left p-3.5 flex items-center gap-3 cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#B7E36D]/16 dark:bg-[#B7E36D]/12'
                            : 'hover:bg-white/70 dark:hover:bg-white/6'
                        }`}
                      >
                        <img
                          src={
                            partner.avatar ||
                            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'
                          }
                          alt={partner.name}
                          referrerPolicy="no-referrer"
                          className={`w-11 h-11 rounded-2xl object-cover shrink-0 ${
                            isSelected ? 'ring-2 ring-[#38765A] dark:ring-[#B7E36D]' : 'border border-slate-900/10 dark:border-white/15'
                          }`}
                        />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5 gap-2">
                            <h4 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs truncate">{partner.name}</h4>
                            <span className="text-[10px] text-[#68717C] dark:text-[#8B929C] shrink-0 tabular-nums">
                              {conv.lastMessageTime
                                ? new Date(conv.lastMessageTime).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] truncate">
                              {conv.lastMessage || 'Click to view messages'}
                            </p>
                            {unread > 0 && (
                              <span className="min-w-4 h-4 px-1 rounded-full bg-[#B7E36D] text-[#101114] text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Active Chat Area */}
            <div className={`flex-1 min-w-0 min-h-0 flex-col bg-[#F1F3F6]/65 dark:bg-[#101114]/70 ${activeRecipient ? 'flex' : 'hidden md:flex'}`}>
              {activeRecipient ? (
                <>
                  {/* Chat Top Header */}
                  <div className="p-3 sm:p-4 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between bg-white/85 dark:bg-[#181A1E]/90 backdrop-blur-md z-10 shrink-0">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRecipient(null);
                          setActiveConvId(null);
                        }}
                        className="md:hidden p-1.5 rounded-xl bg-white dark:bg-white/10 border border-slate-900/12 dark:border-white/15 text-[#16181D] dark:text-[#F5F5F7] shrink-0 cursor-pointer"
                        aria-label="Back to conversations"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <img
                        src={
                          activeRecipient.avatar ||
                          'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=200'
                        }
                        alt={activeRecipient.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl object-cover border border-slate-900/10 dark:border-white/15 shadow-xs shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm min-w-0">
                          <span className="truncate">{activeRecipient.name}</span>
                          {isSellerRole(activeRecipient.role) && (
                            <span
                              title={
                                activeRecipient.role === 'fodder_supplier'
                                  ? 'Verified Fodder Supplier'
                                  : 'Verified Producer'
                              }
                              className="inline-flex items-center shrink-0"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] flex items-center gap-1.5 min-w-0 truncate">
                          <span className="font-semibold text-[#38765A] dark:text-[#B7E36D] shrink-0">
                            {getRoleBadgeLabel(activeRecipient.role)}
                          </span>
                          {activeRecipient.farmerProfile?.farmName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">
                                {activeRecipient.farmerProfile.farmName}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            <MapPin className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
                            {activeRecipient.location?.city || 'Local Hub'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Messages Thread Container */}
                  <div
                    ref={messagesContainerRef}
                    className="flex-1 min-h-0 p-3 sm:p-6 overflow-y-auto space-y-3 sm:space-y-4"
                  >
                    {attachedProduct && (
                      <div className="max-w-md mx-auto p-3 rounded-2xl fb-glass border border-[#38765A]/25 dark:border-[#B7E36D]/30 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={attachedProduct.images?.[0]}
                            alt={attachedProduct.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="truncate text-xs">
                            <span className="text-[10px] font-bold text-[#38765A] dark:text-[#B7E36D] uppercase block">
                              Product Inquiry
                            </span>
                            <strong className="text-[#16181D] dark:text-[#F5F5F7] block truncate">{attachedProduct.name}</strong>
                            <span className="text-[#38765A] dark:text-[#B7E36D] font-bold tabular-nums">
                              ${attachedProduct.price.toFixed(2)} / {attachedProduct.unit}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedProduct(null)}
                          className="p-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-[#525B66] dark:text-[#A1A1AA] cursor-pointer"
                          title="Remove product card"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {attachedPost && (
                      <div className="max-w-md mx-auto p-3 rounded-2xl fb-glass border border-[#38765A]/25 dark:border-[#B7E36D]/30 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {attachedPost.media?.[0]?.type === 'video' ? (
                            <div className="w-12 h-12 rounded-xl bg-[#16181D] text-[#B7E36D] flex items-center justify-center text-[10px] font-bold shrink-0">
                              VIDEO
                            </div>
                          ) : (
                            <img
                              src={attachedPost.media?.[0]?.url || '/images/community/community_tomato_greenhouse.jpg'}
                              alt={attachedPost.productName || 'Showcase post'}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                          )}
                          <div className="truncate text-xs">
                            <span className="text-[10px] font-bold text-[#38765A] dark:text-[#B7E36D] uppercase flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              Quote Inquiry — Showcase Post
                            </span>
                            <strong className="text-[#16181D] dark:text-[#F5F5F7] block truncate">
                              {attachedPost.productName || attachedPost.caption}
                            </strong>
                            <span className="text-[#38765A] dark:text-[#B7E36D] font-bold tabular-nums">
                              {attachedPost.farmName}
                              {attachedPost.price !== undefined
                                ? ` · $${attachedPost.price.toFixed(2)}${attachedPost.unit ? `/${attachedPost.unit}` : ''}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedPost(null)}
                          className="p-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-[#525B66] dark:text-[#A1A1AA] cursor-pointer"
                          title="Remove post card"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {attachedRequest && (
                      <div className="max-w-md mx-auto p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-3">
                        <div className="min-w-0 text-xs space-y-0.5">
                          <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase flex items-center gap-1">
                            <Megaphone className="w-3 h-3" />
                            Buyer Request Reference
                          </span>
                          <strong className="text-[#16181D] dark:text-[#F5F5F7] block truncate">
                            {attachedRequest.productName} ({attachedRequest.quantityRequired})
                          </strong>
                          <span className="text-[#525B66] dark:text-[#A1A1AA] block truncate tabular-nums">
                            {attachedRequest.location}
                            {attachedRequest.preferredPrice !== undefined
                              ? ` · Target $${attachedRequest.preferredPrice.toFixed(2)}`
                              : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedRequest(null)}
                          className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-amber-800 dark:text-amber-300 shrink-0 cursor-pointer"
                          title="Remove request card"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {messages.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[#525B66] dark:text-[#A1A1AA] space-y-2">
                        <MessageSquare className="w-8 h-8 mx-auto text-[#68717C]/45 dark:text-[#8B929C]/45" />
                        <p className="font-bold text-[#16181D] dark:text-[#F5F5F7]">
                          Start a direct 1-on-1 conversation with {activeRecipient.name}
                        </p>
                        <p>
                          Ask about stock levels, harvest dates, bulk pricing, or arrange pickup &amp; delivery.
                        </p>
                      </div>
                    ) : (
                      messages.map(msg => {
                        const isMe = msg.senderId === user?.id;
                        const messageText = msg.text || msg.content || '';
                        return (
                          <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-xs sm:max-w-md rounded-2xl px-4 py-2.5 text-xs shadow-xs space-y-1 ${
                                isMe
                                  ? 'bg-[#16181D] dark:bg-[#B7E36D] text-white dark:text-[#101114] rounded-br-xs'
                                  : 'bg-white/95 dark:bg-[#24272C] text-[#16181D] dark:text-[#F5F5F7] border border-slate-900/10 dark:border-white/12 rounded-bl-xs'
                              }`}
                            >
                              {msg.productSnippet && (
                                <div
                                  className={`p-2 rounded-xl mb-1.5 flex items-center gap-2 text-[11px] ${
                                    isMe
                                      ? 'bg-white/12 dark:bg-black/12 text-white dark:text-[#101114]'
                                      : 'bg-slate-100 dark:bg-white/8 text-[#16181D] dark:text-[#F5F5F7]'
                                  }`}
                                >
                                  <Package className="w-4 h-4 shrink-0" />
                                  <span className="font-semibold truncate tabular-nums">
                                    {msg.productSnippet.name} (${Number(msg.productSnippet.price || 0).toFixed(2)}/{msg.productSnippet.unit})
                                  </span>
                                </div>
                              )}
                              {msg.postReference && (
                                <div
                                  className={`p-2.5 rounded-xl mb-1.5 flex items-center gap-2.5 text-[11px] ${
                                    isMe
                                      ? 'bg-white/12 dark:bg-black/12 text-white dark:text-[#101114]'
                                      : 'bg-slate-100 dark:bg-white/8 text-[#16181D] dark:text-[#F5F5F7] border border-slate-900/10 dark:border-white/10'
                                  }`}
                                >
                                  {msg.postReference.mediaUrl && msg.postReference.mediaType !== 'video' ? (
                                    <img
                                      src={msg.postReference.mediaUrl}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-9 h-9 rounded-lg object-cover shrink-0"
                                    />
                                  ) : (
                                    <Sparkles className="w-4 h-4 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold uppercase opacity-80">
                                      Community Quote Request
                                    </div>
                                    <div className="font-bold truncate">
                                      {msg.postReference.productName || msg.postReference.caption}
                                    </div>
                                    {msg.postReference.price !== undefined && (
                                      <div className="opacity-90 tabular-nums">
                                        ${Number(msg.postReference.price).toFixed(2)}
                                        {msg.postReference.unit ? `/${msg.postReference.unit}` : ''}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                              {msg.requestReference && (
                                <div
                                  className={`p-2.5 rounded-xl mb-1.5 text-[11px] space-y-0.5 ${
                                    isMe
                                      ? 'bg-white/12 dark:bg-black/12 text-white dark:text-[#101114]'
                                      : 'bg-amber-500/15 text-[#16181D] dark:text-[#F5F5F7] border border-amber-500/35'
                                  }`}
                                >
                                  <div className="text-[10px] font-bold uppercase opacity-80 flex items-center gap-1">
                                    <Megaphone className="w-3 h-3" />
                                    <span>Buyer Request</span>
                                  </div>
                                  <div className="font-bold">
                                    {msg.requestReference.productName} ({msg.requestReference.quantityRequired})
                                  </div>
                                  <div className="opacity-90">
                                    {msg.requestReference.location}
                                    {msg.requestReference.budgetText ? ` · ${msg.requestReference.budgetText}` : ''}
                                  </div>
                                </div>
                              )}
                              <p className="leading-relaxed whitespace-pre-wrap">{messageText}</p>
                              <div
                                className={`flex items-center justify-end gap-1 text-[9px] tabular-nums ${
                                  isMe ? 'text-white/70 dark:text-[#101114]/70' : 'text-[#68717C] dark:text-[#8B929C]'
                                }`}
                              >
                                <span>
                                  {new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                                {isMe && <CheckCheck className="w-3 h-3 text-[#B7E36D] dark:text-[#101114]" />}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {sendError && (
                    <div className="px-4 py-2 bg-rose-500/10 border-t border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{sendError}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSendError(null)}
                        className="text-rose-600 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Quick Inquiry Templates */}
                  <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-white/75 dark:bg-[#181A1E]/85 border-t border-slate-900/10 dark:border-white/10 flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0">
                    {quickTemplates.map((tmpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setNewMessageText(tmpl)}
                        className="px-2.5 sm:px-3 py-1 bg-white/95 dark:bg-white/8 hover:bg-[#B7E36D]/25 border border-slate-900/10 dark:border-white/12 hover:border-[#38765A]/30 dark:hover:border-[#B7E36D]/40 rounded-full text-[11px] text-[#16181D] dark:text-[#F5F5F7] whitespace-nowrap transition-colors cursor-pointer shrink-0"
                      >
                        {tmpl}
                      </button>
                    ))}
                  </div>

                  {/* Message Input Box */}
                  <form
                    onSubmit={handleSendMessage}
                    className="p-2.5 sm:p-4 border-t border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-[#181A1E]/90 backdrop-blur-md flex items-center gap-2 shrink-0"
                  >
                    <input
                      id="message-text-input"
                      type="text"
                      value={newMessageText}
                      onChange={e => setNewMessageText(e.target.value)}
                      placeholder={`Message ${activeRecipient.name}...`}
                      className="fb-input flex-1 min-w-0 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-base sm:text-xs"
                    />
                    <LiquidGlassButton
                      id="send-direct-message-btn"
                      type="submit"
                      variant="lime"
                      size="sm"
                      disabled={!newMessageText.trim() || sending}
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </LiquidGlassButton>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center text-[#525B66] dark:text-[#A1A1AA] space-y-3">
                  <MessageSquare className="w-10 h-10 sm:w-12 sm:h-12 text-[#68717C]/40 dark:text-[#8B929C]/40" />
                  <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm">Select or Start a 1-on-1 Chat</h3>
                  <p className="text-xs max-w-xs">
                    Choose an existing conversation or click below to message any farmer, fodder supplier, or buyer directly.
                  </p>
                  <LiquidGlassButton
                    type="button"
                    variant="lime"
                    size="sm"
                    onClick={() => setShowNewChatPicker(true)}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Start New 1-on-1 Chat</span>
                  </LiquidGlassButton>
                </div>
              )}
            </div>
          </div>
        </LiquidGlassCard>
      )}

      {/* New Chat Directory Picker Modal */}
      <LiquidGlassModal
        isOpen={showNewChatPicker}
        onClose={() => setShowNewChatPicker(false)}
        title="Start 1-on-1 Conversation"
        subtitle="Select a farmer, fodder supplier, or buyer to message"
        icon={<UserPlus className="w-5 h-5 text-[#B7E36D]" />}
        maxWidthClass="max-w-md"
      >
        <div className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 flex flex-col max-h-[75dvh]">
          <div className="relative shrink-0">
            <Search className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={directorySearch}
              onChange={e => setDirectorySearch(e.target.value)}
              placeholder="Search by name, farm, fodder, or city..."
              className="fb-input w-full pl-9 pr-3 py-2 rounded-xl text-base sm:text-xs"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-900/10 dark:divide-white/10 pr-1">
            {directoryUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#68717C] dark:text-[#8B929C]">
                No matching members found.
              </div>
            ) : (
              directoryUsers.map(member => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => startChatWithUser(member)}
                  className="w-full p-3 flex items-center justify-between gap-3 hover:bg-slate-900/5 dark:hover:bg-white/8 rounded-xl transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        member.avatar ||
                        'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=200'
                      }
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-2xl object-cover border border-slate-900/10 dark:border-white/15 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs truncate">{member.name}</div>
                      <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#38765A] dark:text-[#B7E36D]">
                          {member.role === 'fodder_supplier' ? (
                            <Wheat className="w-3 h-3 text-amber-500" />
                          ) : member.role === 'farmer' ? (
                            <Sprout className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
                          ) : (
                            <ShoppingBag className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          )}
                          {getRoleBadgeLabel(member.role)}
                        </span>
                        {member.farmerProfile?.farmName && (
                          <span className="truncate">· {member.farmerProfile.farmName}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      </LiquidGlassModal>
    </div>
  );
};
