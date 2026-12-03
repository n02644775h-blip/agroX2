import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import {
  User,
  Product,
  Report,
  Announcement,
  ProductCategory,
  AdRequest,
  AdStatus,
  SupportRequest,
  SupportRequestStatus,
  AdminAuditLog,
  isSellerRole
} from '../types';
import {
  subscribeToFirebaseUsers,
  fetchAllFirebaseUsers,
  updateFirebaseUserStatus,
  deleteFirebaseUserAccount,
  FirebaseSignupStats,
  calculateSignupStats
} from '../services/firebaseUsers';
import {
  subscribeToFirebaseSupportRequests,
  updateFirebaseSupportRequestStatus,
  subscribeToFirebaseAdminAuditLogs
} from '../services/firebaseSupportRequests';
import { AdminEditFarmerModal } from './AdminEditFarmerModal';
import { AdminTariroPanel } from './AdminTariroPanel';
import {
  subscribeToFirebaseAnnouncements,
  createFirebaseAnnouncement,
  deleteFirebaseAnnouncement
} from '../services/firebaseAnnouncements';
import {
  subscribeToFirebaseAdRequests,
  updateFirebaseAdRequestStatus,
  deleteFirebaseAdRequest,
  expireFirebaseAdRequest
} from '../services/firebaseAdRequests';
import { db } from '../firebase/config';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { sanitizeForFirestore, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { uploadMediaAsset } from '../services/firebaseStorage';
import { getAdLifecycle, getAdStatusBadgeMeta, formatAdDate } from '../utils/adLifecycle';
import {
  LiquidGlassCard,
  LiquidGlassButton,
  LiquidGlassModal,
  LiquidGlassSidebar,
  type SidebarNavItem
} from './glass';
import heroFarmlandSunrise from '../assets/images/hero_farmland_sunrise_1794742072298.jpg';
import {
  ShieldCheck,
  Users,
  ShoppingBag,
  AlertTriangle,
  Send,
  CheckCircle,
  Trash2,
  Tag,
  Flame,
  Check,
  X,
  Receipt,
  FileCheck,
  AlertCircle,
  RefreshCw,
  Search,
  UserPlus,
  Sparkles,
  ArrowUpRight,
  Database,
  Camera,
  Upload,
  LayoutDashboard,
  Megaphone,
  Menu,
  Edit2,
  Headphones,
  History,
  Clock,
  CheckCircle2,
  Bot
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';

const ADMIN_PRESET_AVATARS = [
  { label: 'Executive Shield', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400' },
  { label: 'Agronomy Director', url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=400' },
  { label: 'Operations Lead', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400' },
  { label: 'Governance Lead', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400' }
];

type AdminTabId =
  | 'overview'
  | 'users'
  | 'support_requests'
  | 'advertisers'
  | 'products'
  | 'reports'
  | 'announcements'
  | 'categories'
  | 'tariro_ai';

export const AdminDashboard: React.FC = () => {
  const { user: adminUser, updateUserProfile } = useAuth();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [signupStats, setSignupStats] = useState<FirebaseSignupStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [adRequests, setAdRequests] = useState<AdRequest[]>([]);
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Farmer Edit & Support Queue / Audit Trail
  const [editingFarmer, setEditingFarmer] = useState<User | null>(null);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([]);
  const [supportStatusFilter, setSupportStatusFilter] = useState<'all' | SupportRequestStatus>('all');
  const [supportNoteDrafts, setSupportNoteDrafts] = useState<Record<string, string>>({});
  const [updatingSupportId, setUpdatingSupportId] = useState<string | null>(null);

  // Admin Profile Picture Edit Modal
  const [showAdminAvatarModal, setShowAdminAvatarModal] = useState(false);
  const [pendingDeleteProductId, setPendingDeleteProductId] = useState<string | null>(null);
  const [pendingDeleteAnnId, setPendingDeleteAnnId] = useState<string | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<User | null>(null);
  const [deleteForceConfirm, setDeleteForceConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState('Spam / policy violation');
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);
  const [deleteBlockingOrders, setDeleteBlockingOrders] = useState<string[]>([]);
  const [adminAvatarDraft, setAdminAvatarDraft] = useState(
    adminUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400'
  );
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadNotice, setAvatarUploadNotice] = useState('');
  const [avatarError, setAvatarError] = useState('');

  // Real-time Firebase Sync Status
  const [isLiveConnected, setIsLiveConnected] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [isSeedingUsers, setIsSeedingUsers] = useState(false);

  // User Filtering & Search
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'farmer' | 'fodder_supplier' | 'buyer' | 'admin'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userTimeFilter, setUserTimeFilter] = useState<'all' | 'today' | 'week'>('all');

  // Announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'urgent'>('normal');
  const [annTarget, setAnnTarget] = useState<'all' | 'farmers' | 'buyers'>('all');
  const [annPinned, setAnnPinned] = useState(false);
  const [annSuccess, setAnnSuccess] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);
  const [isPublishingAnn, setIsPublishingAnn] = useState(false);
  const [announcementsList, setAnnouncementsList] = useState<Announcement[]>([]);

  // Advertisers POP Viewer Modal
  const [viewingPopAd, setViewingPopAd] = useState<AdRequest | null>(null);
  const [adStatusFilter, setAdStatusFilter] = useState<'all' | 'pending' | 'approved' | 'active' | 'expired' | 'rejected'>('all');
  const [adminNotesInput, setAdminNotesInput] = useState<{ [key: string]: string }>({});
  const [updatingAdId, setUpdatingAdId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadAdminData = async () => {
    try {
      const [
        statsData,
        apiUsersData,
        prodsData,
        repsData,
        catsData,
        annsData,
        adsData,
        apiSupportData,
        apiAuditData
      ] = await Promise.all([
        api.getAdminStats(),
        api.getUsers().catch(() => []),
        api.getProducts({}),
        api.getReports(),
        api.getCategories(),
        api.getAnnouncements(),
        api.getAdRequests().catch(() => []),
        adminUser?.id ? api.getSupportRequests(adminUser.id).catch(() => []) : Promise.resolve([]),
        adminUser?.id ? api.getAdminAuditLogs(adminUser.id).catch(() => []) : Promise.resolve([])
      ]);
      setStats(statsData);
      setProducts(prodsData);
      setReports(repsData);
      setCategories(catsData);
      setAnnouncementsList(annsData);
      setAdRequests(adsData);

      if (apiSupportData.length > 0) {
        setSupportRequests(prev => {
          const map = new Map<string, SupportRequest>();
          prev.forEach(r => map.set(r.id, r));
          apiSupportData.forEach(r => map.set(r.id, r));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
      if (apiAuditData.length > 0) {
        setAdminAuditLogs(prev => {
          const map = new Map<string, AdminAuditLog>();
          prev.forEach(l => map.set(l.id, l));
          apiAuditData.forEach(l => map.set(l.id, l));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );
        });
      }

      if (users.length === 0 && apiUsersData.length > 0) {
        setUsers(apiUsersData);
        setSignupStats(calculateSignupStats(apiUsersData, true));
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
    }
  };

  useEffect(() => {
    loadAdminData();

    const unsubscribeUsers = subscribeToFirebaseUsers(
      (fbUsers, fbStats) => {
        setUsers(fbUsers);
        setSignupStats(fbStats);
        setIsLiveConnected(true);
        setLastSyncTime(new Date().toLocaleTimeString());
      },
      (err) => {
        console.warn('Real-time Firestore user listener issue:', err);
        setIsLiveConnected(false);
      }
    );

    const unsubscribeAnnouncements = subscribeToFirebaseAnnouncements('admin', (anns) => {
      setAnnouncementsList(anns);
    });

    const unsubscribeAds = subscribeToFirebaseAdRequests(
      undefined,
      (fbAds) => {
        if (fbAds && fbAds.length > 0) {
          setAdRequests(fbAds);
        }
      },
      (err) => {
        console.warn('Real-time Firestore ad requests listener issue:', err);
      }
    );

    const unsubscribeSupport = subscribeToFirebaseSupportRequests(
      (fbRequests) => {
        setSupportRequests(prev => {
          const map = new Map<string, SupportRequest>();
          prev.forEach(r => map.set(r.id, r));
          fbRequests.forEach(r => map.set(r.id, r));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      },
      (err) => {
        console.warn('Real-time Firestore support requests listener issue:', err);
      }
    );

    const unsubscribeAuditLogs = subscribeToFirebaseAdminAuditLogs(
      (fbLogs) => {
        setAdminAuditLogs(prev => {
          const map = new Map<string, AdminAuditLog>();
          prev.forEach(l => map.set(l.id, l));
          fbLogs.forEach(l => map.set(l.id, l));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );
        });
      },
      (err) => {
        console.warn('Real-time Firestore admin audit logs listener issue:', err);
      }
    );

    const adTicker = setInterval(() => setNowMs(Date.now()), 30000);

    return () => {
      unsubscribeUsers();
      unsubscribeAnnouncements();
      unsubscribeAds();
      unsubscribeSupport();
      unsubscribeAuditLogs();
      clearInterval(adTicker);
    };
  }, [adminUser?.id]);

  const handleManualSync = async () => {
    setIsManualSyncing(true);
    try {
      const fbUsers = await fetchAllFirebaseUsers();
      setUsers(fbUsers);
      setSignupStats(calculateSignupStats(fbUsers, true));
      setIsLiveConnected(true);
      setLastSyncTime(new Date().toLocaleTimeString());
      setSyncToast(`Successfully synced ${fbUsers.length} live users from Firebase.`);
      setTimeout(() => setSyncToast(null), 4000);
    } catch (err) {
      console.error('Manual sync failed:', err);
      setSyncToast('Sync error: Check Firebase credentials.');
      setTimeout(() => setSyncToast(null), 4000);
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleSeedDefaultUsersToFirebase = async () => {
    setIsSeedingUsers(true);
    try {
      const defaultUsers: Partial<User>[] = [
        {
          id: 'farmer-tendai-moyo',
          name: 'Tendai Moyo',
          email: 'tendai.moyo@greenfields.co.zw',
          phone: '+263 77 212 3456',
          role: 'farmer',
          avatar: 'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400',
          location: { country: 'Zimbabwe', province: 'Mashonaland East', city: 'Marondera', community: 'Ruzawi Valley' },
          status: 'active',
          farmerProfile: {
            farmName: 'GreenFields Organic Farm',
            bio: 'Specializing in organic heirloom vegetables and natural honey.',
            establishedYear: 2018,
            isVerified: true
          }
        },
        {
          id: 'farmer-chipo-sibanda',
          name: 'Chipo Sibanda',
          email: 'chipo@sunrisepoultry.co.zw',
          phone: '+263 71 889 0123',
          role: 'farmer',
          avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400',
          location: { country: 'Zimbabwe', province: 'Midlands', city: 'Gweru', community: 'Thornhill Farmlands' },
          status: 'active',
          farmerProfile: {
            farmName: 'Sunrise Pastoral & Poultry',
            bio: 'Pasture-raised broiler chickens and farm-fresh graded brown eggs.',
            establishedYear: 2020,
            isVerified: true
          }
        },
        {
          id: 'buyer-tinashe-k',
          name: 'Tinashe Kuruneri',
          email: 'tinashe.k@freshgrocers.co.zw',
          phone: '+263 77 999 1122',
          role: 'buyer',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
          location: { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
          status: 'active'
        }
      ];

      for (const u of defaultUsers) {
        if (!u.id) continue;
        const userDocRef = doc(db, 'users', u.id);
        await setDoc(userDocRef, sanitizeForFirestore({
          uid: u.id,
          fullName: u.name,
          email: u.email,
          role: u.role,
          phone: u.phone,
          avatar: u.avatar,
          location: u.location,
          status: u.status,
          farmerProfile: u.farmerProfile,
          createdAt: serverTimestamp()
        }), { merge: true });
      }

      setSyncToast('Seeded verified platform users into Firebase Firestore.');
      setTimeout(() => setSyncToast(null), 4000);
    } catch (err) {
      console.error('Failed to seed users:', err);
      setSyncToast('Seeding error: Ensure Firebase permissions are granted.');
      setTimeout(() => setSyncToast(null), 4000);
    } finally {
      setIsSeedingUsers(false);
    }
  };

  const handleToggleUserStatus = async (userId: string, currentStatus: string, userEmail?: string) => {
    const next = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await updateFirebaseUserStatus(userId, next as any, userEmail).catch((err) => {
        console.warn('Firestore status update warning:', err);
      });
      await api.toggleUserStatus(userId, next, userEmail).catch((err) => {
        console.warn('API status update warning:', err);
      });
      setUsers(prev =>
        prev.map(u =>
          u.id === userId || (userEmail && u.email?.toLowerCase() === userEmail.toLowerCase())
            ? { ...u, status: next as any }
            : u
        )
      );
      setSyncToast(`Account ${next === 'suspended' ? 'suspended — login access revoked' : 'reactivated'}.`);
      setTimeout(() => setSyncToast(null), 3500);
    } catch (err) {
      console.error('Failed to toggle status:', err);
    }
  };

  const handleOpenDeleteUserModal = (target: User) => {
    if (target.id === adminUser?.id) return;
    setPendingDeleteUser(target);
    setDeleteForceConfirm(false);
    setDeleteReason('Spam / policy violation');
    setDeleteUserError(null);
    setDeleteBlockingOrders([]);
  };

  const handleConfirmDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDeleteUser || !adminUser?.id) return;
    if (pendingDeleteUser.id === adminUser.id) {
      setDeleteUserError('You cannot delete your own active administrator account.');
      return;
    }

    const target = pendingDeleteUser;
    const isSeller = isSellerRole(target.role);

    setDeletingUserId(target.id);
    setDeleteUserError(null);
    setDeleteBlockingOrders([]);

    try {
      try {
        await api.adminDeleteUser(target.id, {
          actingAdminId: adminUser.id,
          email: target.email,
          force: deleteForceConfirm,
          reason: deleteReason.trim()
        });
      } catch (apiErr: any) {
        const msg = apiErr?.message || '';
        if (msg.toLowerCase().includes('active or unverified order')) {
          const matchOrders = msg.match(/\(([^)]+)\)/);
          if (matchOrders?.[1]) {
            setDeleteBlockingOrders(matchOrders[1].split(',').map((s: string) => s.trim()).filter(Boolean));
          }
          throw apiErr;
        }
        if (msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('cannot delete your own')) {
          throw apiErr;
        }
        console.warn('Backend admin delete warning (continuing Firebase deletion):', msg);
      }

      await deleteFirebaseUserAccount({
        userId: target.id,
        email: target.email,
        isSeller,
        force: deleteForceConfirm,
        deletedByAdminId: adminUser.id,
        reason: deleteReason.trim()
      });

      const targetEmailLower = target.email?.trim().toLowerCase();
      setUsers(prev => {
        const nextUsers = prev.filter(
          u => u.id !== target.id && (!targetEmailLower || u.email?.trim().toLowerCase() !== targetEmailLower)
        );
        setSignupStats(calculateSignupStats(nextUsers, true));
        return nextUsers;
      });
      setProducts(prev => prev.filter(p => p.farmerId !== target.id));
      setAdRequests(prev => prev.filter(a => a.farmerId !== target.id));

      setPendingDeleteUser(null);
      setSyncToast(`Permanently deleted ${target.name} and synced cleanup to Firebase.`);
      setTimeout(() => setSyncToast(null), 4500);
    } catch (err: any) {
      console.error('Admin delete user failed:', err);
      setDeleteUserError(err?.message || 'Failed to delete user account. Please try again.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleAdminFarmerSaved = (updatedUser: User, auditLog?: AdminAuditLog) => {
    setUsers(prev => {
      const next = prev.map(u => (u.id === updatedUser.id ? updatedUser : u));
      setSignupStats(calculateSignupStats(next, true));
      return next;
    });
    if (auditLog) {
      setAdminAuditLogs(prev => [auditLog, ...prev.filter(l => l.id !== auditLog.id)]);
    }
    loadAdminData();
    setSyncToast(`Updated ${updatedUser.name}'s farmer profile & logged audit record.`);
    setTimeout(() => setSyncToast(null), 4500);
  };

  const handleUpdateSupportRequest = async (req: SupportRequest, status: SupportRequestStatus) => {
    if (!adminUser?.id) return;
    setUpdatingSupportId(req.id);
    const adminNotes = (supportNoteDrafts[req.id] ?? req.adminNotes ?? '').trim();
    try {
      await Promise.all([
        updateFirebaseSupportRequestStatus(req.id, {
          status,
          adminNotes: adminNotes || undefined,
          resolvedBy: adminUser.id
        }),
        api
          .updateSupportRequest(req.id, {
            actingAdminId: adminUser.id,
            status,
            adminNotes: adminNotes || undefined
          })
          .catch(() => null)
      ]);
      setSupportRequests(prev =>
        prev.map(item =>
          item.id === req.id
            ? { ...item, status, adminNotes: adminNotes || item.adminNotes, updatedAt: new Date().toISOString() }
            : item
        )
      );
      setSyncToast(`Support request ${req.id} marked as ${status.replace('_', ' ')}.`);
      setTimeout(() => setSyncToast(null), 3500);
    } catch (err) {
      console.error('Failed to update support request:', err);
    } finally {
      setUpdatingSupportId(null);
    }
  };

  const handleOpenFarmerFromSupport = (req: SupportRequest) => {
    const matched = users.find(
      u =>
        u.id === req.userId ||
        (req.userEmail && u.email?.toLowerCase() === req.userEmail.toLowerCase())
    );
    if (matched) {
      setEditingFarmer(matched);
      return;
    }
    setEditingFarmer({
      id: req.userId,
      name: req.requestedName || req.currentName,
      email: req.userEmail,
      phone: req.requestedPhone || req.currentPhone,
      role: req.userRole,
      avatar: 'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400',
      location: { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
      status: 'active',
      createdAt: req.createdAt
    });
  };

  const handleResolveReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    try {
      await api.resolveReport(reportId, status, 'Resolved by Admin Portal');
      await loadAdminData();
    } catch (err) {
      console.error('Resolve report failed:', err);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setPendingDeleteProductId(null);
    try {
      await api.deleteProduct(productId);
      await loadAdminData();
    } catch (err) {
      console.error('Delete product failed:', err);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) {
      setAnnError('Please provide both a headline and content for the announcement.');
      return;
    }

    try {
      setIsPublishingAnn(true);
      setAnnError(null);
      const payload: Partial<Announcement> = {
        title: annTitle.trim(),
        content: annContent.trim(),
        priority: annPriority,
        targetAudience: annTarget,
        author: adminUser?.name || 'FarmBridge Admin Team',
        authorRole: 'admin',
        authorAvatar:
          adminUser?.avatar ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
        category: 'general',
        pinned: annPinned,
        reactions: { '👍': 1 },
        likesCount: 1
      };

      const created = await createFirebaseAnnouncement(payload);
      try {
        await api.createAnnouncement(payload);
      } catch (err) {
        console.warn('API announcement store fallback:', err);
      }

      setAnnSuccess(true);
      setAnnouncementsList(prev => [created, ...prev.filter(a => a.id !== created.id)]);
      setAnnTitle('');
      setAnnContent('');
      setAnnPriority('normal');
      setAnnTarget('all');
      setAnnPinned(false);
      setTimeout(() => setAnnSuccess(false), 4000);
    } catch (err: any) {
      console.error('Failed to publish announcement:', err);
      setAnnError(err?.message || 'Failed to broadcast announcement. Please try again.');
    } finally {
      setIsPublishingAnn(false);
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    setPendingDeleteAnnId(null);
    try {
      setAnnouncementsList(prev => prev.filter(a => a.id !== annId));
      await deleteFirebaseAnnouncement(annId);
      try {
        await api.deleteAnnouncement(annId);
      } catch {}
    } catch (err) {
      console.error('Failed to delete announcement:', err);
    }
  };

  const handleUpdateAdStatus = async (adId: string, status: AdStatus) => {
    setUpdatingAdId(adId);
    try {
      const targetAd = adRequests.find(a => a.id === adId);
      const durationDays = targetAd ? getAdLifecycle(targetAd, nowMs).durationDays : undefined;
      const notes = adminNotesInput[adId] || '';
      if (status === 'expired') {
        await expireFirebaseAdRequest(adId).catch(() => {});
      } else {
        await updateFirebaseAdRequestStatus(adId, status, notes, adminUser?.name, durationDays).catch(fbErr => {
          console.warn('Firebase ad status update warning:', fbErr);
        });
      }
      await api.updateAdRequestStatus(adId, status, notes).catch(() => {});
      await loadAdminData();
      if (viewingPopAd && viewingPopAd.id === adId) {
        setViewingPopAd(prev => prev ? { ...prev, status, adminNotes: notes } : null);
      }
      setSyncToast(`Advertisement status updated to ${status.replace(/_/g, ' ')}.`);
      setTimeout(() => setSyncToast(null), 3000);
    } catch (err) {
      console.error('Failed to update ad status:', err);
    } finally {
      setUpdatingAdId(null);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    try {
      await deleteFirebaseAdRequest(adId).catch(fbErr => {
        console.warn('Firebase delete ad request warning:', fbErr);
      });
      await api.deleteAdRequest(adId).catch(() => {});
      await loadAdminData();
      if (viewingPopAd && viewingPopAd.id === adId) {
        setViewingPopAd(null);
      }
      setSyncToast('Advertisement request deleted.');
      setTimeout(() => setSyncToast(null), 3000);
    } catch (err) {
      console.error('Failed to delete ad request:', err);
    }
  };

  const pendingAdsCount = adRequests.filter(a => getAdLifecycle(a, nowMs).effectiveStatus === 'pending').length;
  const pendingReportsCount = reports.filter(r => r.status === 'pending').length;

  const filteredAds = adRequests.filter(a => {
    if (adStatusFilter === 'all') return true;
    const eff = getAdLifecycle(a, nowMs).effectiveStatus;
    if (adStatusFilter === 'approved') {
      return eff === 'approved' || eff === 'active';
    }
    return eff === adStatusFilter;
  });

  const filteredUsers = users.filter(u => {
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase().trim();
      const matchName = u.name?.toLowerCase().includes(q);
      const matchEmail = u.email?.toLowerCase().includes(q);
      const matchPhone = u.phone?.toLowerCase().includes(q);
      const matchCity = u.location?.city?.toLowerCase().includes(q);
      const matchFarm = u.farmerProfile?.farmName?.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchPhone && !matchCity && !matchFarm) {
        return false;
      }
    }

    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) {
      return false;
    }

    if (userStatusFilter !== 'all' && u.status !== userStatusFilter) {
      return false;
    }

    if (userTimeFilter !== 'all') {
      const created = new Date(u.createdAt);
      const now = new Date();
      if (isNaN(created.getTime())) return true;
      if (userTimeFilter === 'today') {
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        if (created < oneDayAgo) return false;
      } else if (userTimeFilter === 'week') {
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (created < oneWeekAgo) return false;
      }
    }

    return true;
  });

  const totalSignups = users.length;
  const farmersCount = signupStats
    ? signupStats.farmersCount
    : users.filter(u => u.role === 'farmer' || u.role === 'fodder_supplier').length;
  const buyersCount = signupStats
    ? signupStats.buyersCount
    : users.filter(u => u.role === 'buyer').length;
  const signupsToday = signupStats ? signupStats.signupsToday : 0;
  const signupsThisWeek = signupStats ? signupStats.signupsThisWeek : 0;

  const handleOpenAdminAvatarModal = () => {
    setAdminAvatarDraft(
      adminUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400'
    );
    setAvatarError('');
    setAvatarUploadNotice('');
    setShowAdminAvatarModal(true);
  };

  const handleAdminAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError('');
    setAvatarUploadNotice('');
    setIsUploadingAvatar(true);
    try {
      const result = await uploadMediaAsset({
        file,
        folder: 'avatars',
        userId: adminUser?.id || 'admin-1',
        allowVideo: false,
        compressImages: true,
        maxDimension: 400
      });
      if (!result.ok || !result.url) {
        setAvatarError(result.errorMessage || 'Failed to upload profile photo.');
        return;
      }
      setAdminAvatarDraft(result.url);
      setAvatarUploadNotice('Photo uploaded successfully!');
    } catch (err: any) {
      setAvatarError(err?.message || 'Failed to upload profile photo.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveAdminAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAvatarDraft.trim()) {
      setAvatarError('Please select or enter an image URL.');
      return;
    }
    setIsSavingAvatar(true);
    setAvatarError('');
    try {
      await updateUserProfile({ avatar: adminAvatarDraft.trim() });
      setShowAdminAvatarModal(false);
      setSyncToast('Admin profile picture updated.');
      setTimeout(() => setSyncToast(null), 3500);
    } catch (err: any) {
      setAvatarError(err?.message || 'Failed to update profile picture.');
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const pendingSupportCount = supportRequests.filter(r => r.status === 'pending' || r.status === 'in_review').length;

  const filteredSupportRequests = supportRequests.filter(r =>
    supportStatusFilter === 'all' ? true : r.status === supportStatusFilter
  );

  const sidebarItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Platform Analytics', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Signups', icon: <Users className="w-4 h-4" />, badge: users.length },
    {
      id: 'support_requests',
      label: 'Support Queue',
      icon: <Headphones className="w-4 h-4" />,
      badge: pendingSupportCount > 0 ? pendingSupportCount : undefined,
      buttonId: 'admin-sidebar-support-btn'
    },
    {
      id: 'advertisers',
      label: 'Advertisements',
      icon: <Flame className="w-4 h-4" />,
      badge: pendingAdsCount || adRequests.length,
      buttonId: 'admin-sidebar-advertisers-btn'
    },
    { id: 'products', label: 'Catalog Moderation', icon: <ShoppingBag className="w-4 h-4" />, badge: products.length },
    { id: 'reports', label: 'Reports', icon: <AlertTriangle className="w-4 h-4" />, badge: pendingReportsCount },
    { id: 'announcements', label: 'Broadcasts', icon: <Megaphone className="w-4 h-4" />, badge: announcementsList.length },
    { id: 'categories', label: 'Categories', icon: <Tag className="w-4 h-4" />, badge: categories.length },
    {
      id: 'tariro_ai',
      label: 'TARIRO AI & Library',
      icon: <Bot className="w-4 h-4" />,
      buttonId: 'admin-sidebar-tariro-btn'
    }
  ];

  return (
    <div className="flex flex-col lg:flex-row gap-6 pb-16">
      {/* Toast Notification */}
      {syncToast && (
        <div className="fixed bottom-24 right-4 left-4 sm:left-auto sm:right-6 md:bottom-6 z-50 fb-glass-elevated text-[#16181D] dark:text-[#F5F5F7] text-xs font-semibold px-4 py-3 rounded-2xl border border-[#B7E36D]/50 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
          <span>{syncToast}</span>
        </div>
      )}

      {/* Left Liquid Glass Sidebar */}
      <LiquidGlassSidebar
        brandTitle="FarmBridge Admin"
        sectionTitle="GOVERNANCE HUB"
        items={sidebarItems}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as AdminTabId)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        showThemeToggle={true}
        layoutNamespace="admin-sidebar"
        userSummary={{
          name: adminUser?.name || 'Administrator',
          subtitle: 'Platform Governance',
          avatar: adminUser?.avatar
        }}
        footerAction={{
          label: 'Edit Avatar',
          icon: <Camera className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />,
          onClick: handleOpenAdminAvatarModal,
          id: 'admin-sidebar-avatar-btn'
        }}
      />

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 space-y-4 sm:space-y-6">
        {/* Top Translucent Control Bar */}
        <LiquidGlassCard variant="light" className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl fb-btn-glass text-[#16181D] dark:text-[#F5F5F7] cursor-pointer shrink-0"
                aria-label="Open admin navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <Database className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#16181D] dark:text-[#F5F5F7] truncate">
                    {isLiveConnected ? 'Live Cloud Firestore Stream' : 'Sync Reconnecting'}
                    {lastSyncTime ? ` · Updated ${lastSyncTime}` : ''}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {totalSignups === 0 && (
                <LiquidGlassButton
                  type="button"
                  variant="light"
                  size="xs"
                  onClick={handleSeedDefaultUsersToFirebase}
                  disabled={isSeedingUsers}
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>{isSeedingUsers ? 'Seeding...' : 'Populate Verified Users'}</span>
                </LiquidGlassButton>
              )}

              <LiquidGlassButton
                type="button"
                variant="light"
                size="xs"
                onClick={handleManualSync}
                disabled={isManualSyncing}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] ${isManualSyncing ? 'animate-spin' : ''}`} />
                <span>{isManualSyncing ? 'Syncing...' : 'Force Sync'}</span>
              </LiquidGlassButton>

              <LiquidGlassButton
                id="admin-nav-advertisers-btn"
                type="button"
                variant="lime"
                size="xs"
                onClick={() => setActiveTab('advertisers')}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Advertisers {pendingAdsCount > 0 ? `(${pendingAdsCount})` : ''}</span>
              </LiquidGlassButton>
            </div>
          </div>
        </LiquidGlassCard>

        {/* Sunrise Panorama Executive Banner + Near-Transparent Liquid Glass KPI Strip */}
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden fb-glass">
          <img
            src={heroFarmlandSunrise}
            alt="Agricultural overview landscape"
            className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-white/64 via-white/40 to-white/12 dark:from-[#101114]/84 dark:via-[#101114]/58 dark:to-black/26 backdrop-blur-[2px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/45 via-transparent to-transparent dark:from-white/10"
          />

          <div className="relative z-10 p-4 sm:p-8 space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="relative group shrink-0">
                  <img
                    src={
                      adminUser?.avatar ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400'
                    }
                    alt={adminUser?.name || 'Admin'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#B7E36D] shadow-lg"
                  />
                  <button
                    id="admin-avatar-overlay-btn"
                    type="button"
                    onClick={handleOpenAdminAvatarModal}
                    className="absolute inset-0 bg-black/50 rounded-2xl flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    title="Edit Admin Profile Picture"
                  >
                    <Camera className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#275E44] dark:text-[#B7E36D] drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)] dark:drop-shadow-none">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Platform Administration &amp; Governance</span>
                  </div>
                  <h1 className="text-xl sm:text-3xl font-extrabold text-[#0D1117] dark:text-white tracking-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] dark:drop-shadow-none">
                    FarmBridge Executive Controls
                  </h1>
                  <p className="text-xs font-medium text-[#1F2732] dark:text-white/85 line-clamp-2 sm:line-clamp-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
                    Signed in as <strong>{adminUser?.name || 'Administrator'}</strong> · Live Firebase analytics, ad governance, and official broadcasts.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <LiquidGlassButton
                  id="admin-edit-avatar-btn"
                  type="button"
                  variant="glass"
                  size="xs"
                  onClick={handleOpenAdminAvatarModal}
                >
                  <Camera className="w-3.5 h-3.5 text-[#275E44] dark:text-[#B7E36D]" />
                  <span>Edit Picture</span>
                </LiquidGlassButton>
                <LiquidGlassButton
                  type="button"
                  variant="lime"
                  size="xs"
                  onClick={() => setActiveTab('announcements')}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Broadcast Update</span>
                </LiquidGlassButton>
              </div>
            </div>

            {/* Translucent Liquid Glass Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2 sm:gap-3">
              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Total Signups</div>
                <div className="text-xl sm:text-2xl font-black text-[#0D1117] dark:text-white mt-0.5 sm:mt-1">{totalSignups}</div>
                <div className="text-[10px] sm:text-[11px] text-[#275E44] dark:text-[#B7E36D] font-bold mt-0.5">
                  +{signupsToday} today · +{signupsThisWeek} wk
                </div>
              </div>

              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Producers</div>
                <div className="text-xl sm:text-2xl font-black text-[#0D1117] dark:text-white mt-0.5 sm:mt-1">{farmersCount}</div>
                <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-white/70 mt-0.5">Farmers &amp; Suppliers</div>
              </div>

              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Buyers</div>
                <div className="text-xl sm:text-2xl font-black text-[#0D1117] dark:text-white mt-0.5 sm:mt-1">{buyersCount}</div>
                <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-white/70 mt-0.5">Active Accounts</div>
              </div>

              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Ad Requests</div>
                <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-[#F4D35E] mt-0.5 sm:mt-1">{adRequests.length}</div>
                <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-white/70 mt-0.5">{pendingAdsCount} pending</div>
              </div>

              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Products</div>
                <div className="text-xl sm:text-2xl font-black text-[#0D1117] dark:text-white mt-0.5 sm:mt-1">{products.length}</div>
                <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-white/70 mt-0.5">Listed Produce</div>
              </div>

              <div className="fb-glass-subtle dark:bg-[#181A1E]/55! rounded-xl sm:rounded-2xl p-3 sm:p-4 tabular-nums">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#2B3440] dark:text-white/75">Reports</div>
                <div className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-300 mt-0.5 sm:mt-1">{pendingReportsCount}</div>
                <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-white/70 mt-0.5">Needs Review</div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Quick-Switch Tab Strip */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {sidebarItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTabId)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'fb-btn-accent text-[#16181D]'
                  : 'fb-glass-subtle text-[#525B66] dark:text-[#A1A1AA]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && Number(tab.badge) > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#16181D] text-[#B7E36D] tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <LiquidGlassCard variant="light" className="p-3.5 sm:p-6 space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Firebase User Signups Timeline</h3>
                    <p className="text-xs text-[#525B66] dark:text-[#A1A1AA]">Live breakdown of farmer vs buyer registrations</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold text-[#16181D] dark:text-[#F5F5F7] shrink-0">
                    <span>Farmers</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#38765A] dark:text-[#B7E36D]">Buyers</span>
                  </div>
                </div>
                <div className="h-52 sm:h-64 w-full pt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={signupStats?.signupsByMonth || stats?.volumeChart || []}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: isDark ? '#A1A1AA' : '#525B66' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: isDark ? '#A1A1AA' : '#525B66' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? 'rgba(24, 26, 30, 0.84)' : 'rgba(255, 255, 255, 0.78)',
                          backdropFilter: 'blur(16px)',
                          borderRadius: '14px',
                          border: isDark ? '1px solid rgba(255,255,255,0.18)' : '1px solid rgba(255,255,255,0.88)',
                          color: isDark ? '#F5F7FA' : '#0D1117',
                          fontSize: '12px'
                        }}
                      />
                      <Bar dataKey="farmers" fill={isDark ? '#38765A' : '#16181D'} name="Farmers" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="buyers" fill="#B7E36D" name="Buyers" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </LiquidGlassCard>

              <LiquidGlassCard variant="light" className="p-3.5 sm:p-6 space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Marketplace Transaction Volume ($)</h3>
                    <p className="text-xs text-[#525B66] dark:text-[#A1A1AA]">Gross transaction turnover through farm-gate sales</p>
                  </div>
                  <span className="text-xs font-bold text-[#38765A] dark:text-[#B7E36D] bg-[#B7E36D]/20 px-2.5 sm:px-3 py-1 rounded-full border border-[#B7E36D]/35 tabular-nums shrink-0">
                    GMV: ${Number(stats?.totalVolume || 0).toFixed(2)}
                  </span>
                </div>
                <div className="h-52 sm:h-64 w-full pt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats?.volumeChart || []}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: isDark ? '#A1A1AA' : '#525B66' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: isDark ? '#A1A1AA' : '#525B66' }} axisLine={false} tickLine={false} tickFormatter={v => `$${v}`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? 'rgba(24, 26, 30, 0.84)' : 'rgba(255, 255, 255, 0.78)',
                          backdropFilter: 'blur(16px)',
                          borderRadius: '14px',
                          border: isDark ? '1px solid rgba(255,255,255,0.18)' : '1px solid rgba(255,255,255,0.88)',
                          color: isDark ? '#F5F7FA' : '#0D1117',
                          fontSize: '12px'
                        }}
                        formatter={(val: number) => [`$${val}`, 'Gross Sales']}
                      />
                      <Line type="monotone" dataKey="volume" stroke={isDark ? '#B7E36D' : '#38765A'} strokeWidth={3} dot={{ r: 4, fill: '#B7E36D', stroke: isDark ? '#181A1E' : '#16181D' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </LiquidGlassCard>
            </div>

            <LiquidGlassCard variant="light" className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D]" />
                  <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Live Real-Time Signups Stream</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="text-xs font-bold text-[#38765A] dark:text-[#B7E36D] hover:underline flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <span>View all ({users.length})</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {users.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-300 dark:border-white/15 rounded-2xl p-6 space-y-3">
                  <Users className="w-10 h-10 text-[#68717C] dark:text-[#8B929C] mx-auto" />
                  <div className="text-sm font-bold text-[#16181D] dark:text-[#F5F5F7]">No registered signups recorded yet in Firestore</div>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-md mx-auto">
                    New registrations via the Login/Signup modal will appear here instantly in real-time.
                  </p>
                  <LiquidGlassButton
                    type="button"
                    variant="emerald"
                    size="sm"
                    onClick={handleSeedDefaultUsersToFirebase}
                    disabled={isSeedingUsers}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{isSeedingUsers ? 'Seeding...' : 'Populate Verified Accounts'}</span>
                  </LiquidGlassButton>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {users.slice(0, 6).map(u => (
                    <div
                      key={u.id}
                      className="p-3.5 rounded-2xl fb-glass-subtle flex items-start gap-3 hover:border-[#B7E36D]/45 transition-colors"
                    >
                      <img
                        src={u.avatar}
                        alt={u.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover bg-slate-200 dark:bg-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs truncate">{u.name}</div>
                          <span className="px-2 py-0.5 rounded-full font-extrabold text-[9px] uppercase bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D]">
                            {u.role === 'fodder_supplier' ? 'Fodder Supplier' : u.role}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate">{u.email}</div>
                        {u.farmerProfile?.farmName && (
                          <div className="text-[10px] font-semibold text-[#38765A] dark:text-[#B7E36D] truncate mt-0.5">
                            {u.farmerProfile.farmName}
                          </div>
                        )}
                        <div className="text-[10px] text-[#68717C] dark:text-[#8B929C] mt-1 flex items-center justify-between">
                          <span>{u.location?.city || 'Harare'}</span>
                          <span className="tabular-nums">
                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recent'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassCard>
          </div>
        )}

        {/* TAB: USERS */}
        {activeTab === 'users' && (
          <div className="space-y-3.5 sm:space-y-4">
            <LiquidGlassCard variant="light" className="p-3.5 sm:p-4">
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 sm:gap-4">
                <div className="flex-1 w-full relative">
                  <Search className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search registered users by name, email, farm, phone, city..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl fb-input text-base sm:text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <div className="flex items-center fb-glass-subtle p-1 rounded-xl text-xs overflow-x-auto no-scrollbar max-w-full">
                    {(['all', 'farmer', 'fodder_supplier', 'buyer', 'admin'] as const).map(role => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setUserRoleFilter(role)}
                        className={`px-3 py-1 rounded-lg font-bold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                          userRoleFilter === role
                            ? 'bg-[#16181D] dark:bg-[#B7E36D] text-[#B7E36D] dark:text-[#101114] shadow-xs'
                            : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
                        }`}
                      >
                        {role === 'all' ? 'All Roles' : role === 'fodder_supplier' ? 'Fodder Supplier' : role}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center fb-glass-subtle p-1 rounded-xl text-xs overflow-x-auto no-scrollbar max-w-full">
                    {(['all', 'active', 'suspended'] as const).map(st => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setUserStatusFilter(st)}
                        className={`px-2.5 py-1 rounded-lg font-bold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                          userStatusFilter === st
                            ? 'bg-[#16181D] dark:bg-[#B7E36D] text-white dark:text-[#101114] shadow-xs'
                            : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center fb-glass-subtle p-1 rounded-xl text-xs overflow-x-auto no-scrollbar max-w-full">
                    {[
                      { id: 'all', label: 'All Time' },
                      { id: 'today', label: 'Today (24h)' },
                      { id: 'week', label: 'This Week' }
                    ].map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setUserTimeFilter(t.id as any)}
                        className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          userTimeFilter === t.id
                            ? 'bg-[#16181D] dark:bg-[#B7E36D] text-[#B7E36D] dark:text-[#101114] shadow-xs'
                            : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </LiquidGlassCard>

            <LiquidGlassCard variant="light" className="overflow-hidden p-0">
              <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                  <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm tabular-nums">
                    Registered Accounts ({filteredUsers.length})
                  </h3>
                </div>
                <span className="text-[11px] sm:text-xs text-[#68717C] dark:text-[#8B929C] font-medium">
                  Live stream updating from Firestore
                </span>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="text-center py-12 sm:py-16 p-5 sm:p-6 space-y-3">
                  <Users className="w-12 h-12 text-[#68717C] dark:text-[#8B929C] mx-auto" />
                  <h4 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-base">No matching signups found</h4>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-sm mx-auto">
                    {users.length === 0
                      ? 'No user documents currently exist in Firestore collection "users".'
                      : 'Try clearing your search query or adjusting role/date filters.'}
                  </p>
                  {users.length === 0 && (
                    <LiquidGlassButton
                      type="button"
                      variant="emerald"
                      size="sm"
                      onClick={handleSeedDefaultUsersToFirebase}
                      disabled={isSeedingUsers}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{isSeedingUsers ? 'Seeding...' : 'Populate Verified Producers'}</span>
                    </LiquidGlassButton>
                  )}
                </div>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-200/80 dark:divide-white/10">
                    {filteredUsers.map(u => (
                      <div key={u.id} className="p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <img
                              src={u.avatar}
                              alt={u.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover bg-slate-200 dark:bg-white/10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{u.name}</div>
                              <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate">{u.email}</div>
                              {u.phone && <div className="text-[10px] text-[#68717C] dark:text-[#8B929C] tabular-nums">{u.phone}</div>}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className="px-2 py-0.5 rounded-full font-bold text-[10px] uppercase bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D]">
                              {u.role === 'fodder_supplier' ? 'Fodder Supplier' : u.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                u.status === 'active'
                                  ? 'bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D]'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {u.status}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525B66] dark:text-[#A1A1AA] fb-glass-subtle px-2.5 py-1.5 rounded-xl">
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                              {u.location?.city || 'Harare'}, {u.location?.province || 'Harare'}
                            </span>
                            {u.farmerProfile?.farmName && (
                              <span className="text-[#38765A] dark:text-[#B7E36D] font-medium"> · {u.farmerProfile.farmName}</span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#68717C] dark:text-[#8B929C] tabular-nums shrink-0">
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                              : 'Recent'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {isSellerRole(u.role) && (
                            <button
                              type="button"
                              onClick={() => setEditingFarmer(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-xs bg-[#B7E36D]/20 hover:bg-[#B7E36D]/30 text-[#38765A] dark:text-[#B7E36D] border border-[#B7E36D]/35 transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit Farmer Info</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u.id, u.status, u.email)}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                              u.status === 'active'
                                ? 'fb-btn-glass text-[#16181D] dark:text-[#F5F5F7]'
                                : 'bg-[#16181D] dark:bg-[#B7E36D] text-white dark:text-[#101114]'
                            }`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                          {u.id !== adminUser?.id ? (
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteUserModal(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-xs bg-rose-500/12 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-500/25 hover:border-rose-600 transition-colors cursor-pointer ml-auto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          ) : (
                            <span className="px-2 py-1 rounded-xl text-[10px] font-semibold bg-[#16181D] dark:bg-[#B7E36D] text-[#B7E36D] dark:text-[#101114] ml-auto">
                              Current Admin
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/35 dark:bg-white/5 text-[#2B3440] dark:text-[#A1A1AA] font-bold uppercase tracking-wider border-b border-white/60 dark:border-white/10">
                        <tr>
                          <th className="px-4 py-3">User &amp; Identity</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Location &amp; Farm</th>
                          <th className="px-4 py-3">Signed Up</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/6 dark:divide-white/10">
                        {filteredUsers.map(u => (
                          <tr key={u.id} className="hover:bg-white/35 dark:hover:bg-white/5 transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={u.avatar}
                                  alt={u.name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover bg-slate-200 dark:bg-white/10 shrink-0"
                                />
                                <div>
                                  <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{u.name}</div>
                                  <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA]">{u.email}</div>
                                  {u.phone && <div className="text-[10px] text-[#68717C] dark:text-[#8B929C] tabular-nums">{u.phone}</div>}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2.5 py-1 rounded-full font-bold text-[10px] uppercase bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D]">
                                {u.role === 'fodder_supplier' ? 'Fodder Supplier' : u.role}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[#525B66] dark:text-[#A1A1AA]">
                              <div className="font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                                {u.location?.city || 'Harare'}, {u.location?.province || 'Harare'}
                              </div>
                              {u.farmerProfile?.farmName && (
                                <div className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-medium">
                                  {u.farmerProfile.farmName}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-[#68717C] dark:text-[#8B929C] tabular-nums">
                              {u.createdAt
                                ? new Date(u.createdAt).toLocaleString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : 'Recent'}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  u.status === 'active'
                                    ? 'bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D]'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {isSellerRole(u.role) && (
                                  <button
                                    id={`admin-edit-farmer-${u.id}`}
                                    type="button"
                                    onClick={() => setEditingFarmer(u)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 rounded-xl font-bold text-xs bg-[#B7E36D]/20 hover:bg-[#B7E36D]/30 text-[#38765A] dark:text-[#B7E36D] border border-[#B7E36D]/35 transition-colors cursor-pointer"
                                    title={`Edit ${u.name}'s farmer profile & info`}
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                    <span>Edit Farmer Info</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u.id, u.status, u.email)}
                                  className={`px-3 py-1.5 sm:py-1 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                                    u.status === 'active'
                                      ? 'fb-btn-glass text-[#16181D] dark:text-[#F5F5F7]'
                                      : 'bg-[#16181D] dark:bg-[#B7E36D] text-white dark:text-[#101114]'
                                  }`}
                                >
                                  {u.status === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                                {u.id !== adminUser?.id ? (
                                  <button
                                    id={`admin-delete-user-${u.id}`}
                                    type="button"
                                    onClick={() => handleOpenDeleteUserModal(u)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 rounded-xl font-bold text-xs bg-rose-500/12 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-500/25 hover:border-rose-600 transition-colors cursor-pointer"
                                    title={`Permanently delete ${u.name}'s account`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                ) : (
                                  <span className="px-2 py-1 rounded-xl text-[10px] font-semibold bg-[#16181D] dark:bg-[#B7E36D] text-[#B7E36D] dark:text-[#101114]">
                                    Current Admin
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </LiquidGlassCard>
          </div>
        )}

        {/* TAB: ADVERTISERS */}
        {activeTab === 'advertisers' && (
          <div className="space-y-4 sm:space-y-6">
            <LiquidGlassCard variant="light" className="p-3.5 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-amber-500 fill-amber-500 shrink-0" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#16181D] dark:text-[#F5F5F7]">
                      Farmer Advertisement Requests &amp; POP Approvals
                    </h2>
                  </div>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                    Review farmer Hot Deals submissions, verify Proof of Payments (POP), and approve or decline $1/day promotions.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full py-1">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'active', label: 'Active' },
                    { id: 'expired', label: 'Expired' },
                    { id: 'rejected', label: 'Rejected' }
                  ].map(pill => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setAdStatusFilter(pill.id as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        adStatusFilter === pill.id
                          ? 'bg-[#16181D] text-white dark:bg-[#B7E36D] dark:text-[#101114] shadow-xs'
                          : 'fb-glass-subtle text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>
            </LiquidGlassCard>

            {filteredAds.length === 0 ? (
              <LiquidGlassCard variant="light" className="text-center py-12 sm:py-16 p-5 sm:p-6 space-y-3">
                <Flame className="w-12 h-12 text-[#38765A]/45 dark:text-[#B7E36D]/45 mx-auto" />
                <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-base">No advertisement requests found</h3>
                <p className="text-xs text-[#68717C] dark:text-[#8B929C] max-w-sm mx-auto">
                  {adStatusFilter === 'all'
                    ? 'No farmers have submitted ad requests yet. Farmers can request ads at $1/day from their dashboard.'
                    : `No requests match the "${adStatusFilter}" filter.`}
                </p>
              </LiquidGlassCard>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:gap-4">
                {filteredAds.map(ad => {
                  const lifecycle = getAdLifecycle(ad, nowMs);
                  const badge = getAdStatusBadgeMeta(lifecycle.effectiveStatus);
                  const feeVal = Number(ad.totalFee ?? ad.totalAmount ?? (lifecycle.durationDays * 1.0));
                  const daysVal = lifecycle.durationDays;

                  return (
                    <LiquidGlassCard key={ad.id} variant="light" className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200/80 dark:border-white/10 pb-3">
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                            <Flame className="w-5 h-5 fill-amber-500 text-amber-500" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm sm:text-base">{ad.dealHeadline}</h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border uppercase tracking-wider ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            <div className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5 break-words">
                              Farmer: <strong className="text-[#16181D] dark:text-[#F5F5F7]">{ad.farmerName}</strong> ({ad.farmName}) · {ad.farmerPhone || 'No phone'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 sm:text-right tabular-nums pt-1 sm:pt-0">
                          <div>
                            <div className="text-[11px] sm:text-xs text-[#68717C] dark:text-[#8B929C]">Campaign Fee</div>
                            <div className="text-base font-black text-[#38765A] dark:text-[#B7E36D]">${feeVal.toFixed(2)}</div>
                          </div>
                          <div className="text-xs text-[#68717C] dark:text-[#8B929C] text-right">
                            <div>Duration</div>
                            <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{daysVal} Days ($1/day)</div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 fb-glass-subtle px-3.5 sm:px-4 py-2.5 rounded-2xl text-xs tabular-nums">
                        <div>
                          <span className="text-[#68717C] dark:text-[#8B929C] font-semibold block text-[11px]">Start Date</span>
                          <span className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{formatAdDate(lifecycle.startDateIso)}</span>
                        </div>
                        <div>
                          <span className="text-[#68717C] dark:text-[#8B929C] font-semibold block text-[11px]">Expiry Date</span>
                          <span className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{formatAdDate(lifecycle.endDateIso)}</span>
                        </div>
                        <div>
                          <span className="text-[#68717C] dark:text-[#8B929C] font-semibold block text-[11px]">Remaining Duration</span>
                          <span className="font-bold text-[#38765A] dark:text-[#B7E36D]">{lifecycle.remainingLabel}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 text-xs">
                        <div className="fb-glass-subtle p-3 sm:p-3.5 rounded-2xl space-y-1">
                          <div className="text-[#68717C] dark:text-[#8B929C] font-semibold text-[11px]">Product &amp; Discount</div>
                          <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">{ad.productName}</div>
                          <div className="text-amber-600 dark:text-amber-400 font-bold">Offer: {ad.discountText}</div>
                          <div className="text-[#525B66] dark:text-[#A1A1AA] mt-1 line-clamp-2">{ad.dealDescription}</div>
                        </div>

                        <div className="fb-glass-subtle p-3 sm:p-3.5 rounded-2xl space-y-1">
                          <div className="text-[#68717C] dark:text-[#8B929C] font-semibold text-[11px]">Payment Verification</div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold uppercase text-[#16181D] dark:text-[#F5F5F7]">{ad.paymentMethod}</span>
                            {ad.paymentReference && (
                              <span className="font-mono text-[#525B66] dark:text-[#A1A1AA] break-all">Ref: {ad.paymentReference}</span>
                            )}
                          </div>
                          {ad.proofOfPaymentUrl ? (
                            <button
                              type="button"
                              onClick={() => setViewingPopAd(ad)}
                              className="mt-2 text-xs font-bold text-[#38765A] dark:text-[#B7E36D] hover:opacity-80 underline flex items-center gap-1 cursor-pointer"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                              <span>View Attached POP Receipt</span>
                            </button>
                          ) : (
                            <div className="text-amber-600 dark:text-amber-400 font-medium mt-1">No proof of payment uploaded</div>
                          )}
                        </div>

                        <div className="fb-glass-subtle p-3 sm:p-3.5 rounded-2xl space-y-2 flex flex-col justify-between">
                          <div>
                            <div className="text-[#68717C] dark:text-[#8B929C] font-semibold text-[11px]">Admin Decision Notes</div>
                            <input
                              type="text"
                              placeholder="Add reason or note for farmer..."
                              defaultValue={ad.adminNotes || ''}
                              onChange={e => setAdminNotesInput({ ...adminNotesInput, [ad.id]: e.target.value })}
                              className="fb-input w-full text-base sm:text-xs px-3 py-2 rounded-xl mt-1"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {lifecycle.effectiveStatus !== 'active' && lifecycle.effectiveStatus !== 'approved' && (
                              <LiquidGlassButton
                                type="button"
                                variant="emerald"
                                size="xs"
                                onClick={() => handleUpdateAdStatus(ad.id, 'approved')}
                                disabled={updatingAdId === ad.id}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve Ad</span>
                              </LiquidGlassButton>
                            )}

                            {(lifecycle.effectiveStatus === 'active' || lifecycle.effectiveStatus === 'approved') && (
                              <LiquidGlassButton
                                type="button"
                                variant="light"
                                size="xs"
                                onClick={() => handleUpdateAdStatus(ad.id, 'expired')}
                                disabled={updatingAdId === ad.id}
                              >
                                Mark Expired
                              </LiquidGlassButton>
                            )}

                            {lifecycle.effectiveStatus !== 'rejected' && (
                              <LiquidGlassButton
                                type="button"
                                variant="danger"
                                size="xs"
                                onClick={() => handleUpdateAdStatus(ad.id, 'rejected')}
                                disabled={updatingAdId === ad.id}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </LiquidGlassButton>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteAd(ad.id)}
                              disabled={updatingAdId === ad.id}
                              className="p-1.5 text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer ml-auto"
                              title="Delete Ad Request"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </LiquidGlassCard>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: PRODUCTS */}
        {activeTab === 'products' && (
          <LiquidGlassCard variant="light" className="overflow-hidden p-0">
            <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm tabular-nums">
                Active Product Listings ({products.length})
              </h3>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200/80 dark:divide-white/10">
              {products.map(prod => (
                <div key={prod.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src={prod.images[0]}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover bg-slate-100 dark:bg-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{prod.name}</div>
                        <div className="text-[11px] text-[#68717C] dark:text-[#8B929C] truncate">{prod.categoryName}</div>
                        <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] font-medium truncate">
                          {prod.farmerName} ({prod.farmName})
                        </div>
                      </div>
                    </div>

                    {pendingDeleteProductId === prod.id ? (
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteProductId(null)}
                          className="fb-btn-glass px-2.5 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteProductId(prod.id)}
                        className="p-2 text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                        title="Remove Listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 tabular-nums">
                    <span className="font-bold text-[#38765A] dark:text-[#B7E36D]">
                      ${prod.price.toFixed(2)} / {prod.unit}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        prod.availability === 'available'
                          ? 'bg-[#B7E36D]/25 text-[#38765A] dark:bg-[#B7E36D]/15 dark:text-[#B7E36D]'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {prod.quantityAvailable} {prod.unit}s
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/35 dark:bg-white/5 text-[#2B3440] dark:text-[#A1A1AA] font-bold uppercase tracking-wider border-b border-white/60 dark:border-white/10">
                  <tr>
                    <th className="px-4 py-3">Listing</th>
                    <th className="px-4 py-3">Producer</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/6 dark:divide-white/8">
                  {products.map(prod => (
                    <tr key={prod.id} className="hover:bg-white/35 dark:hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={prod.images[0]}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover bg-slate-100 dark:bg-white/10"
                          />
                          <div>
                            <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{prod.name}</div>
                            <div className="text-[11px] text-[#68717C] dark:text-[#8B929C]">{prod.categoryName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#525B66] dark:text-[#A1A1AA] font-medium">
                        {prod.farmerName} ({prod.farmName})
                      </td>
                      <td className="px-4 py-3 font-bold text-[#38765A] dark:text-[#B7E36D] tabular-nums">
                        ${prod.price.toFixed(2)} / {prod.unit}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                            prod.availability === 'available'
                              ? 'bg-[#B7E36D]/25 text-[#38765A] dark:bg-[#B7E36D]/15 dark:text-[#B7E36D]'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {prod.quantityAvailable} {prod.unit}s
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {pendingDeleteProductId === prod.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(prod.id)}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteProductId(null)}
                              className="fb-btn-glass px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteProductId(prod.id)}
                            className="p-1.5 text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Remove Listing"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LiquidGlassCard>
        )}

        {/* TAB: REPORTS */}
        {activeTab === 'reports' && (
          <LiquidGlassCard variant="light" className="overflow-hidden p-0">
            <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm">Marketplace Incident &amp; Content Reports</h3>
            </div>
            <div className="divide-y divide-slate-200/80 dark:divide-white/10">
              {reports.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#68717C] dark:text-[#8B929C]">No reports filed.</div>
              ) : (
                reports.map(rep => (
                  <div key={rep.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{rep.reason.toUpperCase()}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rep.status === 'pending'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-[#B7E36D]/25 text-[#38765A] dark:bg-[#B7E36D]/15 dark:text-[#B7E36D]'
                          }`}
                        >
                          {rep.status}
                        </span>
                      </div>
                      <p className="text-[#525B66] dark:text-[#A1A1AA] break-words">{rep.description}</p>
                    </div>
                    {rep.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <LiquidGlassButton
                          type="button"
                          variant="emerald"
                          size="xs"
                          onClick={() => handleResolveReport(rep.id, 'resolved')}
                        >
                          Resolve
                        </LiquidGlassButton>
                        <LiquidGlassButton
                          type="button"
                          variant="light"
                          size="xs"
                          onClick={() => handleResolveReport(rep.id, 'dismissed')}
                        >
                          Dismiss
                        </LiquidGlassButton>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </LiquidGlassCard>
        )}

        {/* TAB: ANNOUNCEMENTS */}
        {activeTab === 'announcements' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <LiquidGlassCard variant="light" className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Broadcast Platform Announcement</h3>
              {annSuccess && (
                <div className="p-3 bg-[#B7E36D]/20 border border-[#38765A]/30 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] rounded-xl text-xs font-semibold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Broadcast successfully published.</span>
                </div>
              )}
              {annError && (
                <div className="p-3 bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>{annError}</span>
                </div>
              )}
              <form onSubmit={handleSendAnnouncement} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-[#16181D] dark:text-[#F5F5F7]">Headline</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={e => setAnnTitle(e.target.value)}
                    placeholder="e.g. Harare Regional Logistics Update"
                    className="fb-input w-full mt-1 px-3 py-2.5 rounded-xl text-base sm:text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7]">Target Group</label>
                    <select
                      value={annTarget}
                      onChange={e => setAnnTarget(e.target.value as any)}
                      className="fb-input w-full mt-1 px-3 py-2.5 rounded-xl text-base sm:text-xs"
                    >
                      <option value="all">Everyone</option>
                      <option value="farmers">Farmers &amp; Producers</option>
                      <option value="buyers">Buyers &amp; Wholesalers</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7]">Urgency Level</label>
                    <select
                      value={annPriority}
                      onChange={e => setAnnPriority(e.target.value as any)}
                      className="fb-input w-full mt-1 px-3 py-2.5 rounded-xl text-base sm:text-xs"
                    >
                      <option value="normal">Normal Priority</option>
                      <option value="urgent">Urgent / Alert</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-[#16181D] dark:text-[#F5F5F7]">Announcement Body</label>
                  <textarea
                    rows={4}
                    value={annContent}
                    onChange={e => setAnnContent(e.target.value)}
                    placeholder="Detailed broadcast content for stakeholders..."
                    className="fb-input w-full mt-1 px-3 py-2.5 rounded-xl text-base sm:text-xs"
                  />
                </div>

                <LiquidGlassButton
                  type="submit"
                  variant="emerald"
                  size="sm"
                  disabled={isPublishingAnn}
                  className="w-full"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isPublishingAnn ? 'Broadcasting...' : 'Publish Official Broadcast'}</span>
                </LiquidGlassButton>
              </form>
            </LiquidGlassCard>

            <LiquidGlassCard variant="light" className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base tabular-nums">
                Past Platform Broadcasts ({announcementsList.length})
              </h3>
              <div className="space-y-3 lg:max-h-96 lg:overflow-y-auto lg:pr-1">
                {announcementsList.map(ann => (
                  <div
                    key={ann.id}
                    className="fb-glass-subtle p-3.5 rounded-2xl space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{ann.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ann.priority === 'urgent'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-[#B7E36D]/25 text-[#38765A] dark:bg-[#B7E36D]/15 dark:text-[#B7E36D]'
                          }`}
                        >
                          {ann.priority}
                        </span>
                        {pendingDeleteAnnId === ann.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnouncement(ann.id)}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteAnnId(null)}
                              className="fb-btn-glass px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteAnnId(ann.id)}
                            className="text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-500/10 cursor-pointer"
                            title="Delete broadcast"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[#525B66] dark:text-[#A1A1AA] line-clamp-2">{ann.content}</p>
                    <div className="flex items-center justify-between text-[10px] text-[#68717C] dark:text-[#8B929C] pt-1 border-t border-slate-200/80 dark:border-white/10 tabular-nums">
                      <span>Target: {ann.targetAudience}</span>
                      <span>{new Date(ann.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </LiquidGlassCard>
          </div>
        )}

        {/* TAB: CATEGORIES */}
        {activeTab === 'categories' && (
          <LiquidGlassCard variant="light" className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Agricultural Catalog Categories</h3>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {categories.map(cat => (
                <div
                  key={cat.id}
                  className="fb-glass-subtle p-3 sm:p-3.5 rounded-2xl flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{cat.name}</div>
                    <div className="text-[11px] text-[#68717C] dark:text-[#8B929C] truncate">{cat.slug}</div>
                  </div>
                  <Tag className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                </div>
              ))}
            </div>
          </LiquidGlassCard>
        )}

        {/* TAB: SUPPORT REQUESTS & ADMIN AUDIT LOGS */}
        {activeTab === 'support_requests' && (
          <div className="space-y-4 sm:space-y-6">
            <LiquidGlassCard variant="light" className="p-3.5 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Headphones className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#16181D] dark:text-[#F5F5F7]">
                      Identity Update Support Queue
                    </h2>
                  </div>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                    Review buyer &amp; farmer requests to update locked Full Name or Phone Number details.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full py-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'pending', label: 'Pending' },
                      { id: 'in_review', label: 'In Review' },
                      { id: 'resolved', label: 'Resolved' },
                      { id: 'rejected', label: 'Rejected' }
                    ] as const
                  ).map(pill => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setSupportStatusFilter(pill.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        supportStatusFilter === pill.id
                          ? 'bg-[#16181D] text-white dark:bg-[#B7E36D] dark:text-[#101114] shadow-xs'
                          : 'fb-glass-subtle text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>
            </LiquidGlassCard>

            {filteredSupportRequests.length === 0 ? (
              <LiquidGlassCard variant="light" className="text-center py-12 p-6 space-y-2">
                <Headphones className="w-10 h-10 text-[#38765A]/45 dark:text-[#B7E36D]/45 mx-auto" />
                <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">No support requests in this view</h3>
                <p className="text-xs text-[#68717C] dark:text-[#8B929C]">
                  Requests submitted via &ldquo;Contact Support to Update Details&rdquo; appear here automatically.
                </p>
              </LiquidGlassCard>
            ) : (
              <div className="space-y-4">
                {filteredSupportRequests.map(req => {
                  const statusColor =
                    req.status === 'resolved'
                      ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
                      : req.status === 'in_review'
                        ? 'bg-amber-500/15 text-amber-800 border-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
                        : req.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-700 border-rose-500/25 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
                          : 'bg-sky-500/15 text-sky-700 border-sky-500/25 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30';

                  return (
                    <LiquidGlassCard key={req.id} variant="light" className="p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/10 pb-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm">
                              {req.currentName}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#B7E36D]/25 text-[#38765A] dark:bg-[#B7E36D]/15 dark:text-[#B7E36D]">
                              {req.userRole.replace('_', ' ')}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusColor}`}>
                              {req.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] mt-0.5 break-all">
                            {req.userEmail} • Current Phone: <strong className="text-[#16181D] dark:text-[#F5F5F7]">{req.currentPhone || 'Not set'}</strong> • Ref: <span className="font-mono">{req.id}</span>
                          </div>
                        </div>

                        <div className="text-[11px] text-[#68717C] dark:text-[#8B929C] flex items-center gap-1 shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{new Date(req.createdAt).toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 fb-glass-subtle p-3 sm:p-3.5 rounded-2xl">
                        {req.requestedName && (
                          <div>
                            <span className="text-[10px] font-bold uppercase text-[#68717C] dark:text-[#8B929C] block">
                              Requested New Full Name
                            </span>
                            <span className="font-extrabold text-[#38765A] dark:text-[#B7E36D] text-sm">
                              {req.requestedName}
                            </span>
                          </div>
                        )}
                        {req.requestedPhone && (
                          <div>
                            <span className="text-[10px] font-bold uppercase text-[#68717C] dark:text-[#8B929C] block">
                              Requested New Phone Number
                            </span>
                            <span className="font-extrabold text-[#38765A] dark:text-[#B7E36D] text-sm">
                              {req.requestedPhone}
                            </span>
                          </div>
                        )}
                        <div className="sm:col-span-2">
                          <span className="text-[10px] font-bold uppercase text-[#68717C] dark:text-[#8B929C] block">
                            User Reason
                          </span>
                          <p className="text-[#16181D] dark:text-[#F5F5F7] font-medium mt-0.5 leading-relaxed">
                            {req.reason}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <input
                          type="text"
                          value={supportNoteDrafts[req.id] ?? req.adminNotes ?? ''}
                          onChange={e =>
                            setSupportNoteDrafts(prev => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Add admin resolution note..."
                          className="fb-input flex-1 px-3.5 py-2 rounded-xl text-base sm:text-xs"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          {isSellerRole(req.userRole) && (
                            <button
                              type="button"
                              onClick={() => handleOpenFarmerFromSupport(req)}
                              className="fb-btn-glass px-3 py-2 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                              <span>Edit Farmer Info</span>
                            </button>
                          )}

                          {req.status !== 'in_review' && req.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={updatingSupportId === req.id}
                              onClick={() => handleUpdateSupportRequest(req, 'in_review')}
                              className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 font-bold cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              Mark In Review
                            </button>
                          )}

                          {req.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={updatingSupportId === req.id}
                              onClick={() => handleUpdateSupportRequest(req, 'resolved')}
                              className="fb-btn-accent px-3 py-2 rounded-xl font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Resolve</span>
                            </button>
                          )}

                          {req.status !== 'rejected' && req.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={updatingSupportId === req.id}
                              onClick={() => handleUpdateSupportRequest(req, 'rejected')}
                              className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-bold cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </div>
                    </LiquidGlassCard>
                  );
                })}
              </div>
            )}

            {/* Immutable Admin Audit Trail */}
            <LiquidGlassCard variant="light" className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                  <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm">
                    Immutable Admin Audit Trail
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-[#68717C] dark:text-[#8B929C]">
                  {adminAuditLogs.length} recorded edits
                </span>
              </div>

              {adminAuditLogs.length === 0 ? (
                <p className="text-xs text-[#68717C] dark:text-[#8B929C] py-4 text-center">
                  Admin farmer profile edits will appear here with before/after field diffs.
                </p>
              ) : (
                <div className="space-y-3 lg:max-h-96 lg:overflow-y-auto lg:pr-1">
                  {adminAuditLogs.map(log => (
                    <div
                      key={log.id}
                      className="fb-glass-subtle p-3.5 rounded-2xl text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">
                          {log.adminName} updated{' '}
                          <span className="text-[#38765A] dark:text-[#B7E36D]">{log.affectedUserName}</span>
                        </div>
                        <span className="text-[11px] text-[#68717C] dark:text-[#8B929C]">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {log.note && (
                        <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] italic">
                          Note: {log.note}
                        </div>
                      )}
                      <div className="space-y-1 pt-1">
                        {Object.entries(log.changedFields || {}).map(([field, diff]) => {
                          const diffObj = diff as { before?: unknown; after?: unknown } | undefined;
                          return (
                            <div key={field} className="text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                              <span className="font-bold text-[#16181D] dark:text-[#F5F5F7]">{field}:</span>{' '}
                              <span className="line-through text-rose-600/80 dark:text-rose-400/80">
                                {String(diffObj?.before ?? '—')}
                              </span>{' '}
                              &rarr;{' '}
                              <span className="font-semibold text-[#38765A] dark:text-[#B7E36D]">
                                {String(diffObj?.after ?? '—')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassCard>
          </div>
        )}

        {/* TARIRO AI Knowledge Library & Governance Tab */}
        {activeTab === 'tariro_ai' && adminUser && (
          <AdminTariroPanel
            adminId={adminUser.id}
            onNotice={(msg) => {
              setSyncToast(msg);
              setTimeout(() => setSyncToast(null), 4000);
            }}
          />
        )}
      </div>

      {/* POP Full-Screen Inspection Modal */}
      <LiquidGlassModal
        isOpen={Boolean(viewingPopAd)}
        onClose={() => setViewingPopAd(null)}
        title={viewingPopAd ? `Proof of Payment: ${viewingPopAd.farmerName}` : 'Proof of Payment'}
        subtitle={viewingPopAd?.dealHeadline}
        icon={<Receipt className="w-5 h-5 text-[#B7E36D]" />}
        maxWidthClass="max-w-2xl"
      >
        {viewingPopAd && (
          <div className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs fb-glass-subtle p-3.5 rounded-2xl tabular-nums text-[#525B66] dark:text-[#A1A1AA]">
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Deal Headline:</strong> {viewingPopAd.dealHeadline}</div>
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Method:</strong> {viewingPopAd.paymentMethod.toUpperCase()}</div>
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Duration:</strong> {viewingPopAd.durationDays ?? viewingPopAd.days ?? 7} Days @ $1/day</div>
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Amount Due:</strong> <span className="font-bold text-[#38765A] dark:text-[#B7E36D]">${Number(viewingPopAd.totalFee ?? viewingPopAd.totalAmount ?? 7).toFixed(2)}</span></div>
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Ref ID:</strong> {viewingPopAd.paymentReference || 'N/A'}</div>
              <div><strong className="text-[#16181D] dark:text-[#F5F5F7]">Status:</strong> <span className="uppercase font-bold text-amber-600 dark:text-amber-400">{viewingPopAd.status}</span></div>
            </div>

            <div className="max-h-80 sm:max-h-96 overflow-auto rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#101114] flex items-center justify-center p-2">
              {viewingPopAd.proofOfPaymentUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={viewingPopAd.proofOfPaymentUrl}
                  title="Proof of Payment PDF"
                  className="w-full h-72 sm:h-80 rounded-xl bg-white"
                />
              ) : (
                <img
                  src={viewingPopAd.proofOfPaymentUrl}
                  alt="Proof of Payment"
                  className="max-h-72 sm:max-h-80 w-auto rounded-xl object-contain"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <LiquidGlassButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleUpdateAdStatus(viewingPopAd.id, 'rejected')}
              >
                Decline POP
              </LiquidGlassButton>
              <LiquidGlassButton
                type="button"
                variant="emerald"
                size="sm"
                onClick={() => handleUpdateAdStatus(viewingPopAd.id, 'approved')}
              >
                <Check className="w-4 h-4" />
                <span>Approve &amp; Launch Hot Deal</span>
              </LiquidGlassButton>
            </div>
          </div>
        )}
      </LiquidGlassModal>

      {/* Admin Profile Picture Edit Modal */}
      <LiquidGlassModal
        id="admin-avatar-modal-dialog"
        isOpen={showAdminAvatarModal}
        onClose={() => setShowAdminAvatarModal(false)}
        title="Edit Admin Profile Picture"
        subtitle="Shown on navbar and official broadcasts"
        icon={<Camera className="w-5 h-5 text-[#B7E36D]" />}
        maxWidthClass="max-w-md"
      >
        <div className="p-4 sm:p-6 space-y-4">
          {avatarError && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{avatarError}</span>
            </div>
          )}

          {avatarUploadNotice && (
            <div className="p-3 rounded-xl bg-[#B7E36D]/20 border border-[#38765A]/30 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>{avatarUploadNotice}</span>
            </div>
          )}

          <form onSubmit={handleSaveAdminAvatar} className="space-y-4 text-xs">
            <div className="flex items-center gap-3.5 sm:gap-4 fb-glass-subtle p-3.5 sm:p-4 rounded-2xl">
              <img
                src={adminAvatarDraft}
                alt="Admin Avatar Preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#B7E36D] shadow-sm bg-white dark:bg-[#181A1E] shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block">Upload Photo (400×400px)</label>
                <label className="fb-btn-glass inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold cursor-pointer transition-colors">
                  {isUploadingAvatar ? (
                    <RefreshCw className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  )}
                  <span>{isUploadingAvatar ? 'Uploading photo...' : 'Choose Image File'}</span>
                  <input
                    id="admin-avatar-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    disabled={isUploadingAvatar}
                    onChange={handleAdminAvatarFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Or Paste Image URL</label>
              <input
                id="admin-avatar-url-input"
                type="text"
                value={adminAvatarDraft}
                onChange={e => setAdminAvatarDraft(e.target.value)}
                placeholder="https://..."
                className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
              />
            </div>

            <div>
              <label className="font-bold text-[#68717C] dark:text-[#8B929C] uppercase text-[10px] tracking-wider block mb-1.5">
                Executive Presets
              </label>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {ADMIN_PRESET_AVATARS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAdminAvatarDraft(preset.url)}
                    className={`w-10 h-10 shrink-0 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      adminAvatarDraft === preset.url
                        ? 'border-[#38765A] dark:border-[#B7E36D] scale-105 shadow-xs'
                        : 'border-white/70 dark:border-white/15 opacity-75 hover:opacity-100'
                    }`}
                    title={preset.label}
                  >
                    <img src={preset.url} alt={preset.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <LiquidGlassButton
                type="button"
                variant="light"
                size="sm"
                onClick={() => setShowAdminAvatarModal(false)}
              >
                Cancel
              </LiquidGlassButton>
              <LiquidGlassButton
                id="save-admin-avatar-btn"
                type="submit"
                variant="emerald"
                size="sm"
                disabled={isSavingAvatar}
              >
                <CheckCircle className="w-4 h-4" />
                <span>{isSavingAvatar ? 'Saving...' : 'Save Picture'}</span>
              </LiquidGlassButton>
            </div>
          </form>
        </div>
      </LiquidGlassModal>

      {/* Delete User Account Confirmation Modal */}
      <LiquidGlassModal
        id="admin-delete-user-modal"
        isOpen={Boolean(pendingDeleteUser)}
        onClose={() => !deletingUserId && setPendingDeleteUser(null)}
        title="Delete User Account"
        subtitle="Permanent Firebase & marketplace removal"
        icon={<AlertTriangle className="w-5 h-5 text-rose-400" />}
        maxWidthClass="max-w-md"
      >
        {pendingDeleteUser && (
          <div className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-2xl fb-glass-subtle">
              <img
                src={pendingDeleteUser.avatar}
                alt={pendingDeleteUser.name}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover bg-slate-100 dark:bg-white/10 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs truncate">{pendingDeleteUser.name}</div>
                <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate">{pendingDeleteUser.email}</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] font-bold uppercase text-[#38765A] dark:text-[#B7E36D] bg-[#B7E36D]/25 dark:bg-[#B7E36D]/15 px-2 py-0.5 rounded-full">
                    {pendingDeleteUser.role === 'fodder_supplier' ? 'Fodder Supplier' : pendingDeleteUser.role}
                  </span>
                  {pendingDeleteUser.farmerProfile?.farmName && (
                    <span className="text-[10px] text-[#38765A] dark:text-[#B7E36D] font-medium truncate">
                      {pendingDeleteUser.farmerProfile.farmName}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-rose-800 dark:text-rose-200 text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>This action cannot be undone</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] text-rose-800 dark:text-rose-200/90 space-y-0.5">
                <li>Deletes the user profile from Firebase Firestore and the marketplace directory.</li>
                <li>Removes all products, community media posts, ad requests, buyer requests, and notifications created by this account.</li>
                <li>Anonymizes historical order records and blocks this account from signing back in.</li>
              </ul>
            </div>

            {deleteUserError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Deletion blocked</span>
                </div>
                <p className="text-[11px]">{deleteUserError}</p>
                {deleteBlockingOrders.length > 0 && (
                  <p className="text-[11px] font-semibold">
                    Open orders: {deleteBlockingOrders.join(', ')}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleConfirmDeleteUser} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Removal Reason (Audit Log)</label>
                <input
                  id="admin-delete-reason-input"
                  type="text"
                  value={deleteReason}
                  onChange={e => setDeleteReason(e.target.value)}
                  placeholder="e.g. Spam / fake listings"
                  className="fb-input w-full px-3 py-2 rounded-xl text-base sm:text-xs"
                />
              </div>

              {isSellerRole(pendingDeleteUser.role) && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[#16181D] dark:text-[#F5F5F7] cursor-pointer">
                  <input
                    id="admin-force-delete-checkbox"
                    type="checkbox"
                    checked={deleteForceConfirm}
                    onChange={e => setDeleteForceConfirm(e.target.checked)}
                    className="mt-0.5 accent-rose-600 cursor-pointer"
                  />
                  <span className="text-[11px] leading-snug text-[#525B66] dark:text-[#A1A1AA]">
                    <strong className="block font-bold text-[#16181D] dark:text-[#F5F5F7]">Force delete spam seller account</strong>
                    Cancel any open or unverified orders from this seller automatically (preserving anonymized order records) and purge immediately.
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
                <LiquidGlassButton
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={Boolean(deletingUserId)}
                  onClick={() => setPendingDeleteUser(null)}
                >
                  Cancel
                </LiquidGlassButton>
                <LiquidGlassButton
                  id="confirm-admin-delete-user-btn"
                  type="submit"
                  variant="danger"
                  size="sm"
                  disabled={Boolean(deletingUserId)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingUserId ? 'Deleting & Syncing...' : 'Permanently Delete Account'}</span>
                </LiquidGlassButton>
              </div>
            </form>
          </div>
        )}
      </LiquidGlassModal>

      {/* Admin Edit Farmer Information Modal */}
      {adminUser && (
        <AdminEditFarmerModal
          isOpen={Boolean(editingFarmer)}
          onClose={() => setEditingFarmer(null)}
          farmer={editingFarmer}
          adminUser={adminUser}
          onSaved={handleAdminFarmerSaved}
        />
      )}
    </div>
  );
};
