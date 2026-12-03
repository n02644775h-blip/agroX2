import React, { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { auth } from '../firebase/config';
import {
  subscribeToFirebasePosts,
  saveFirebasePost,
  deleteFirebasePost
} from '../services/firebasePosts';
import {
  uploadMediaAsset,
  validateMediaFile,
  deleteFirebaseStorageFile
} from '../services/firebaseStorage';
import { MediaPost, MediaPostItem, Product, ProductUnit, User } from '../types';
import { LiquidGlassCard, LiquidGlassButton } from './glass';
import {
  ImagePlus,
  Video,
  Sparkles,
  Trash2,
  Edit3,
  MapPin,
  Tag,
  Heart,
  MessageSquareQuote,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  Hash,
  RotateCcw
} from 'lucide-react';

interface FarmerPostsTabProps {
  user: User;
  products: Product[];
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'];

const UNITS: ProductUnit[] = [
  'kg',
  'crate',
  'tray',
  'bag',
  'bag_50kg',
  'bale',
  'bunch',
  'bundle',
  'dozen',
  'litre',
  'bird',
  'head',
  'ton',
  'piece'
];

export const FarmerPostsTab: React.FC<FarmerPostsTabProps> = ({ user, products }) => {
  const [posts, setPosts] = useState<MediaPost[]>([]);
  const [loading, setLoading] = useState(true);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<MediaPost | null>(null);

  const [mediaItems, setMediaItems] = useState<MediaPostItem[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState('');
  const [uploadStatusNote, setUploadStatusNote] = useState('');
  const [uploadingPreview, setUploadingPreview] = useState<{
    url: string;
    type: 'image' | 'video';
    fileName: string;
  } | null>(null);
  const [uploadSuccessBanner, setUploadSuccessBanner] = useState('');
  const [failedUploadEntry, setFailedUploadEntry] = useState<{
    file: File;
    error: string;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [productName, setProductName] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<string>('kg');
  const [hashtagsInput, setHashtagsInput] = useState('');
  const [taggedProductId, setTaggedProductId] = useState('');
  const [shareLocation, setShareLocation] = useState(true);
  const [customLocation, setCustomLocation] = useState(
    `${user.location?.city || 'Harare'}, ${user.location?.province || 'Zimbabwe'}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const submitLockRef = useRef(false);
  const pendingStoragePathsRef = useRef<string[]>([]);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const revokePreviewUrl = (previewUrl?: string | null) => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(previewUrl);
      } catch {
        // ignore
      }
    }
  };

  const cleanupPendingStorageUploads = async (paths?: string[]) => {
    const targets = paths ? [...paths] : [...pendingStoragePathsRef.current];
    if (targets.length === 0) return;
    if (!paths) {
      pendingStoragePathsRef.current = [];
    }
    for (const p of targets) {
      await deleteFirebaseStorageFile(p);
    }
  };

  useEffect(() => {
    return () => {
      if (uploadAbortRef.current) {
        uploadAbortRef.current.abort();
      }
      if (pendingStoragePathsRef.current.length > 0) {
        const paths = [...pendingStoragePathsRef.current];
        pendingStoragePathsRef.current = [];
        paths.forEach((p) => {
          void deleteFirebaseStorageFile(p);
        });
      }
    };
  }, []);

  const extractFriendlyError = (err: any, fallback: string): string => {
    const raw = err?.message ? String(err.message) : '';
    if (!raw) return fallback;
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.error) {
          if (String(parsed.error).toLowerCase().includes('permission')) {
            return 'Permission denied saving your showcase post. Please confirm you are signed in as the farm owner.';
          }
          return String(parsed.error);
        }
      } catch {
        // fallback below
      }
    }
    return raw;
  };

  const apiPostsRef = useRef<MediaPost[]>([]);
  const fsPostsRef = useRef<MediaPost[] | null>(null);
  const deletedPostIdsRef = useRef<Set<string>>(new Set());

  const reconcilePosts = () => {
    const map = new Map<string, MediaPost>();
    for (const p of apiPostsRef.current) {
      if (p.farmerId === user.id && !deletedPostIdsRef.current.has(p.id)) {
        map.set(p.id, p);
      }
    }
    if (fsPostsRef.current !== null) {
      for (const p of fsPostsRef.current) {
        if (p.farmerId === user.id && !deletedPostIdsRef.current.has(p.id)) {
          map.set(p.id, p);
        }
      }
    }
    setPosts(
      Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiPostsRef.current = [];
    fsPostsRef.current = null;
    deletedPostIdsRef.current.clear();

    api
      .getMediaPosts(user.id)
      .then((list) => {
        if (active && Array.isArray(list)) {
          apiPostsRef.current = list;
          reconcilePosts();
        }
      })
      .catch((err) => console.warn('Could not load farmer posts from API:', err))
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = subscribeToFirebasePosts(
      user.id,
      (fsPosts) => {
        if (!active) return;
        const previousFsIds = new Set<string>((fsPostsRef.current || []).map((p) => p.id));
        const currentFsIds = new Set<string>(fsPosts.map((p) => p.id));
        previousFsIds.forEach((id: string) => {
          if (!currentFsIds.has(id)) {
            deletedPostIdsRef.current.add(id);
          }
        });
        fsPosts.forEach((p) => deletedPostIdsRef.current.delete(p.id));
        fsPostsRef.current = fsPosts;
        reconcilePosts();
        setLoading(false);
      },
      (err) => console.warn('Firebase posts sub warning:', err)
    );

    return () => {
      active = false;
      unsub();
    };
  }, [user.id]);

  const resetForm = (discardPendingUploads = true) => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    if (discardPendingUploads) {
      void cleanupPendingStorageUploads();
    } else {
      pendingStoragePathsRef.current = [];
    }
    setEditingPost(null);
    setMediaItems([]);
    setUploadProgress(null);
    setUploadingFileName('');
    setUploadStatusNote('');
    setUploadingPreview((prev) => {
      revokePreviewUrl(prev?.url);
      return null;
    });
    setUploadSuccessBanner('');
    setFailedUploadEntry(null);
    setCaption('');
    setDescription('');
    setProductName('');
    setPrice('');
    setUnit('kg');
    setHashtagsInput('');
    setTaggedProductId('');
    setShareLocation(true);
    setCustomLocation(
      `${user.location?.city || 'Harare'}, ${user.location?.province || 'Zimbabwe'}`
    );
    setErrorMsg('');
  };

  const openCreateForm = () => {
    resetForm(true);
    setIsFormOpen(true);
  };

  const openEditForm = (post: MediaPost) => {
    setEditingPost(post);
    setMediaItems(post.media || []);
    setUploadProgress(null);
    setUploadingFileName('');
    setCaption(post.caption || '');
    setDescription(post.description || '');
    setProductName(post.productName || '');
    setPrice(post.price !== undefined ? String(post.price) : '');
    setUnit(post.unit || 'kg');
    setHashtagsInput((post.hashtags || []).join(' '));
    setTaggedProductId(post.taggedProductId || '');
    setShareLocation(post.shareLocation !== false && Boolean(post.location));
    setCustomLocation(
      post.location ||
        `${user.location?.city || 'Harare'}, ${user.location?.province || 'Zimbabwe'}`
    );
    setErrorMsg('');
    setIsFormOpen(true);
  };

  const handleTaggedProductChange = (prodId: string) => {
    setTaggedProductId(prodId);
    const found = products.find((p) => p.id === prodId);
    if (found) {
      if (!productName.trim()) setProductName(found.name);
      if (!price.trim()) setPrice(String(found.price));
      if (found.unit) setUnit(found.unit);
    }
  };

  const handleCancelActiveUpload = () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    setUploadProgress(null);
    setUploadingFileName('');
    setUploadStatusNote('');
    setUploadingPreview((prev) => {
      revokePreviewUrl(prev?.url);
      return null;
    });
  };

  const processUploadedFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (uploadProgress !== null || submitting) return;
    setErrorMsg('');
    setUploadSuccessBanner('');
    setFailedUploadEntry(null);

    if (!user?.id) {
      setErrorMsg('Please sign in as a farmer before uploading showcase media.');
      return;
    }

    if (mediaItems.length + files.length > 6) {
      setErrorMsg('You can attach up to 6 photos or videos in a single showcase post.');
      return;
    }

    const validatedFiles: { file: File; kind: 'image' | 'video' }[] = [];

    for (const file of files) {
      const check = validateMediaFile(file, {
        fileName: file.name,
        allowVideo: true
      });
      if (!check.valid || (check.kind !== 'image' && check.kind !== 'video')) {
        setErrorMsg(check.error || `Invalid file "${file.name}".`);
        return;
      }
      validatedFiles.push({ file, kind: check.kind });
    }

    for (const entry of validatedFiles) {
      const { file, kind } = entry;
      const previewUrl = URL.createObjectURL(file);
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      try {
        setUploadingFileName(file.name);
        setUploadStatusNote(kind === 'video' ? 'Preparing video upload...' : 'Preparing photo upload...');
        setUploadProgress(4);
        setUploadingPreview({
          url: previewUrl,
          type: kind,
          fileName: file.name
        });

        const result = await uploadMediaAsset({
          file,
          fileName: file.name,
          folder: 'showcase',
          userId: user.id,
          allowVideo: true,
          compressImages: true,
          maxDimension: 1440,
          signal: controller.signal,
          onProgress: (percent) => setUploadProgress(percent),
          onStatusNote: (note) => setUploadStatusNote(note)
        });

        if (result.canceled) {
          setUploadStatusNote('');
          break;
        }

        if (!result.ok || !result.url) {
          const message = result.errorMessage || `Failed to upload "${file.name}".`;
          setFailedUploadEntry({ file, error: message });
          setErrorMsg(message);
          break;
        }

        if (result.storagePath) {
          pendingStoragePathsRef.current.push(result.storagePath);
        }

        const uploadedItem: MediaPostItem = {
          url: result.url,
          thumbnailUrl: result.thumbnailUrl,
          type: result.type === 'video' ? 'video' : 'image',
          mimeType: result.mimeType,
          fileName: result.fileName || file.name,
          convertedFrom: result.convertedFrom,
          durationSec: result.durationSec,
          storagePath: result.storagePath,
          size: result.size || file.size
        };

        setMediaItems((prev) => [...prev, uploadedItem]);
        setUploadSuccessBanner(
          uploadedItem.type === 'video'
            ? 'Video uploaded successfully!'
            : 'Photo uploaded successfully!'
        );
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          const message = extractFriendlyError(
            err,
            `Failed to process "${file.name}". Please check your file format and connection.`
          );
          setFailedUploadEntry({ file, error: message });
          setErrorMsg(message);
        }
        break;
      } finally {
        uploadAbortRef.current = null;
        setUploadProgress(null);
        setUploadingFileName('');
        setUploadStatusNote('');
        setUploadingPreview(null);
        revokePreviewUrl(previewUrl);
      }
    }
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    await processUploadedFiles(files);
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (uploadProgress !== null) return;
    const files: File[] = e.dataTransfer?.files ? (Array.from(e.dataTransfer.files) as File[]) : [];
    await processUploadedFiles(files);
  };

  const parseHashtags = (raw: string): string[] => {
    return Array.from(
      new Set(
        raw
          .split(/[\s,]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`))
      )
    ).slice(0, 10);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting || uploadProgress !== null) return;
    setErrorMsg('');

    if (!user?.id) {
      setErrorMsg('Your session has expired. Please sign in again to publish.');
      return;
    }

    if (!caption.trim() && mediaItems.length === 0) {
      setErrorMsg('Please write an update caption or upload a photo/video.');
      return;
    }

    const taggedProd = products.find((p) => p.id === taggedProductId);
    const parsedPrice = price.trim() && !isNaN(Number(price)) ? Number(price) : undefined;
    const parsedHashtags = parseHashtags(hashtagsInput);

    submitLockRef.current = true;
    setSubmitting(true);
    let apiCreatedPostId: string | null = null;
    try {
      const payload = {
        farmerId: user.id,
        farmerName: user.name,
        farmerAvatar: user.avatar,
        farmName: user.farmerProfile?.farmName || `${user.name}'s Farm`,
        sellerRole: user.role,
        media: mediaItems,
        caption: caption.trim(),
        description: description.trim() || undefined,
        productName: productName.trim() || taggedProd?.name || undefined,
        price: parsedPrice,
        unit: parsedPrice !== undefined ? unit : undefined,
        hashtags: parsedHashtags,
        taggedProductId: taggedProd?.id || undefined,
        taggedProductName: taggedProd?.name || undefined,
        shareLocation,
        location: shareLocation ? customLocation.trim() : undefined
      };

      let savedPost: MediaPost;
      if (editingPost) {
        try {
          savedPost = await api.updateMediaPost(editingPost.id, payload);
        } catch {
          savedPost = {
            ...editingPost,
            ...payload,
            updatedAt: new Date().toISOString()
          };
        }
        await saveFirebasePost(savedPost);
        setStatusMsg('Showcase post updated successfully.');
      } else {
        try {
          savedPost = await api.createMediaPost(payload);
          apiCreatedPostId = savedPost.id;
        } catch {
          const now = new Date().toISOString();
          savedPost = {
            id: `post-${Date.now()}`,
            ...payload,
            likesCount: 0,
            likedBy: [],
            quoteRequestsCount: 0,
            createdAt: now,
            updatedAt: now
          };
        }
        try {
          await saveFirebasePost(savedPost);
        } catch (fsErr: any) {
          if (apiCreatedPostId) {
            await api.deleteMediaPost(apiCreatedPostId, user.id).catch(() => {});
          }
          throw fsErr;
        }
        setStatusMsg('Your Farm Showcase post is now live in the FarmBridge Community!');
      }

      pendingStoragePathsRef.current = [];
      deletedPostIdsRef.current.delete(savedPost.id);
      apiPostsRef.current = [savedPost, ...apiPostsRef.current.filter((p) => p.id !== savedPost.id)];
      if (fsPostsRef.current) {
        fsPostsRef.current = [savedPost, ...fsPostsRef.current.filter((p) => p.id !== savedPost.id)];
      }
      reconcilePosts();
      setIsFormOpen(false);
      resetForm(false);
    } catch (err: any) {
      setErrorMsg(extractFriendlyError(err, 'Could not publish post. Please try again.'));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      const targetPost = posts.find((p) => p.id === postId);
      if (targetPost?.media) {
        for (const m of targetPost.media) {
          if (m.storagePath) {
            await deleteFirebaseStorageFile(m.storagePath);
          }
        }
      }
      await api.deleteMediaPost(postId, user.id).catch(() => {});
      await deleteFirebasePost(postId);
      deletedPostIdsRef.current.add(postId);
      apiPostsRef.current = apiPostsRef.current.filter((p) => p.id !== postId);
      if (fsPostsRef.current) {
        fsPostsRef.current = fsPostsRef.current.filter((p) => p.id !== postId);
      }
      reconcilePosts();
      setConfirmDeleteId(null);
      setStatusMsg('Post deleted from FarmBridge Community.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete post.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <LiquidGlassCard
        variant="light"
        className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#38765A] dark:text-[#B7E36D] bg-[#B7E36D]/20 border border-[#38765A]/20 dark:border-[#B7E36D]/30 px-2.5 py-0.5 rounded-full mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Farm Showcase</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#16181D] dark:text-[#F5F5F7]">
            Posts &amp; Community Showcase
          </h2>
          <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
            Share photos and short videos of your harvests, livestock, or fodder directly with
            marketplace buyers.
          </p>
        </div>

        <LiquidGlassButton
          id="new-showcase-post-btn"
          variant="lime"
          size="sm"
          onClick={openCreateForm}
        >
          <Plus className="w-4 h-4" />
          <span>Create Showcase Post</span>
        </LiquidGlassButton>
      </LiquidGlassCard>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-[#B7E36D]/20 border border-[#38765A]/25 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg('')}
            className="text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white p-1 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create / Edit Post Drawer */}
      {isFormOpen && (
        <LiquidGlassCard variant="light" className="p-3.5 sm:p-6 border border-[#38765A]/25 dark:border-[#B7E36D]/30">
          <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between border-b border-slate-900/8 dark:border-white/10 pb-3">
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">
                {editingPost ? 'Edit Showcase Post' : 'New Farm Showcase Post'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm(true);
                }}
                className="p-1.5 rounded-xl text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Media Uploader */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7]">
                  Photos or Videos (Optional — JPG, PNG, WebP, HEIC ≤15MB • MP4, WebM, MOV ≤50MB)
                </label>
                <span className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] tabular-nums">
                  {mediaItems.length}/6 uploaded
                </span>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingOver(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingOver(false);
                }}
                onDrop={handleDropFiles}
                className={`flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed cursor-pointer transition-colors text-center ${
                  isDraggingOver
                    ? 'border-[#38765A] dark:border-[#B7E36D] bg-[#B7E36D]/15'
                    : 'border-slate-900/15 dark:border-white/15 bg-white/60 dark:bg-white/5 hover:border-[#38765A] dark:hover:border-[#B7E36D]'
                }`}
              >
                <div className="flex items-center gap-2 text-[#38765A] dark:text-[#B7E36D]">
                  <ImagePlus className="w-5 h-5" />
                  <Video className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7]">
                  Drag &amp; drop or click to select photos / videos
                </span>
                <span className="text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                  Supports iPhone HEIC/HEIF &amp; MOV (auto-converted for instant web playback)
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif,.heic,.heif,video/mp4,video/webm,video/quicktime,.mov"
                  onChange={handleMediaUpload}
                  className="hidden"
                  disabled={uploadProgress !== null}
                />
              </label>

              {uploadProgress !== null && (
                <div className="p-3.5 rounded-xl fb-glass-subtle space-y-2.5">
                  <div className="flex items-center gap-3">
                    {uploadingPreview && (
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#181A1E] shrink-0 border border-slate-900/10 dark:border-white/12">
                        {uploadingPreview.type === 'video' ? (
                          <video
                            src={uploadingPreview.url}
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={uploadingPreview.url}
                            alt={uploadingPreview.fileName}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                        <span className="truncate">
                          {uploadStatusNote || 'Uploading'} ({uploadingFileName})
                        </span>
                        <span className="tabular-nums text-[#38765A] dark:text-[#B7E36D] font-bold shrink-0">
                          {uploadProgress}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#38765A] dark:bg-[#B7E36D] transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelActiveUpload}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-500/25 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {uploadSuccessBanner && uploadProgress === null && (
                <div className="p-2.5 rounded-xl bg-[#B7E36D]/20 border border-[#38765A]/25 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] text-xs font-bold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <span>{uploadSuccessBanner}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setUploadSuccessBanner('')}
                    className="text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
                    aria-label="Dismiss upload message"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {failedUploadEntry && uploadProgress === null && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    Could not upload &ldquo;{failedUploadEntry.file.name}&rdquo;
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const fileToRetry = failedUploadEntry.file;
                        setFailedUploadEntry(null);
                        setErrorMsg('');
                        void processUploadedFiles([fileToRetry]);
                      }}
                      className="fb-btn-accent inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry Upload</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFailedUploadEntry(null)}
                      className="fb-btn-glass px-2 py-1 rounded-lg font-semibold text-[11px] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {mediaItems.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                  {mediaItems.map((m, idx) => (
                    <div
                      key={`${m.url}-${idx}`}
                      className="relative rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/12 bg-[#181A1E] aspect-square group"
                    >
                      {m.type === 'video' ? (
                        <video
                          src={m.url}
                          poster={m.thumbnailUrl}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={m.url}
                          alt={m.fileName || `Media ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (m.storagePath) {
                            pendingStoragePathsRef.current =
                              pendingStoragePathsRef.current.filter((p) => p !== m.storagePath);
                            void deleteFirebaseStorageFile(m.storagePath);
                          }
                          setMediaItems((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600 transition-colors cursor-pointer"
                        aria-label="Remove media"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {m.type === 'video' && (
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[#B7E36D] text-[10px] font-bold">
                          {m.convertedFrom ? `${m.convertedFrom.toUpperCase()}→MP4` : 'VIDEO'}
                        </span>
                      )}
                      {m.type === 'image' && m.convertedFrom && (
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[#B7E36D] text-[10px] font-bold">
                          {m.convertedFrom.toUpperCase()}→JPG
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Post Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Update Headline / Caption *</label>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Share a farm update, new harvest alert, stock arrival, or seasonal note..."
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Detailed Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share quality notes, pack sizes, harvest practices, or bulk delivery terms..."
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Tag Existing Listing (Optional)
                </label>
                <select
                  value={taggedProductId}
                  onChange={(e) => handleTaggedProductChange(e.target.value)}
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                >
                  <option value="">-- No linked product --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.price.toFixed(2)}/{p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Featured Product Name (Optional)
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Organic Roma Tomatoes"
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Indicative Price USD (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 12.00"
                    className="fb-input flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-base sm:text-xs tabular-nums"
                  />
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="fb-input w-24 sm:w-28 px-2.5 py-2.5 rounded-xl text-base sm:text-xs"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        /{u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1 flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Hashtags (Optional)</span>
                </label>
                <input
                  type="text"
                  value={hashtagsInput}
                  onChange={(e) => setHashtagsInput(e.target.value)}
                  placeholder="#FreshHarvest #HarareFarms #Organic"
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                />
              </div>

              <div className="sm:col-span-2 p-3 sm:p-3.5 rounded-2xl fb-glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-center gap-2 font-semibold text-[#16181D] dark:text-[#F5F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareLocation}
                    onChange={(e) => setShareLocation(e.target.checked)}
                    className="rounded accent-[#38765A] dark:accent-[#B7E36D]"
                  />
                  <MapPin className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Share farm location on this post</span>
                </label>
                {shareLocation && (
                  <input
                    type="text"
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="City, Province"
                    className="fb-input sm:w-64 px-3 py-1.5 rounded-xl text-base sm:text-xs"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <LiquidGlassButton
                variant="light"
                size="sm"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm(true);
                }}
              >
                Cancel
              </LiquidGlassButton>
              <LiquidGlassButton
                type="submit"
                variant="lime"
                size="sm"
                disabled={submitting || uploadProgress !== null}
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{editingPost ? 'Save Post Changes' : 'Publish to Community'}</span>
              </LiquidGlassButton>
            </div>
          </form>
        </LiquidGlassCard>
      )}

      {/* Existing Posts List */}
      {loading ? (
        <LiquidGlassCard
          variant="light"
          className="p-12 text-center text-[#525B66] dark:text-[#A1A1AA] text-xs flex flex-col items-center gap-2"
        >
          <Loader2 className="w-6 h-6 animate-spin text-[#38765A] dark:text-[#B7E36D]" />
          <span>Loading your Farm Showcase posts...</span>
        </LiquidGlassCard>
      ) : posts.length === 0 ? (
        <LiquidGlassCard variant="light" className="p-10 text-center space-y-3">
          <ImagePlus className="w-10 h-10 text-[#525B66]/45 dark:text-[#A1A1AA]/45 mx-auto" />
          <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">No Showcase Posts Yet</h3>
          <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-md mx-auto">
            Upload photos or videos of your crops, livestock, or fodder bales so buyers can discover
            your farm and request quotes directly.
          </p>
          <LiquidGlassButton variant="emerald" size="sm" onClick={openCreateForm}>
            <Plus className="w-4 h-4" />
            <span>Post Your First Update</span>
          </LiquidGlassButton>
        </LiquidGlassCard>
      ) : (
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {posts.map((post) => {
            const leadMedia = post.media?.[0];
            return (
              <LiquidGlassCard
                key={post.id}
                variant="light"
                interactive
                className="overflow-hidden flex flex-col"
              >
                {leadMedia ? (
                  <div className="relative aspect-[4/3] bg-[#181A1E]">
                    {leadMedia.type === 'video' ? (
                      <video
                        src={leadMedia.url}
                        poster={leadMedia.thumbnailUrl}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={leadMedia.url}
                        alt={post.caption}
                        className="w-full h-full object-cover"
                      />
                    )}
                    {post.media.length > 1 && (
                      <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[11px] font-bold">
                        1 / {post.media.length}
                      </span>
                    )}
                    {post.price !== undefined && (
                      <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-[#181A1E]/95 text-[#16181D] dark:text-[#F5F5F7] text-xs font-extrabold shadow-xs tabular-nums border border-white/60 dark:border-white/15">
                        ${post.price.toFixed(2)}
                        {post.unit ? `/${post.unit}` : ''}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="px-4 pt-4 pb-3 bg-[#16181D] dark:bg-[#24272C] text-white flex items-center justify-between gap-2 border-b border-white/10">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B7E36D]">
                      <Sparkles className="w-3.5 h-3.5" />
                      Farm Update
                    </span>
                    {post.price !== undefined && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#B7E36D] text-[#101114] text-xs font-extrabold tabular-nums">
                        ${post.price.toFixed(2)}
                        {post.unit ? `/${post.unit}` : ''}
                      </span>
                    )}
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                      <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                      {post.location && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                          <MapPin className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                          {post.location}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm line-clamp-2">{post.caption}</h4>
                    {post.description && (
                      <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] line-clamp-2">{post.description}</p>
                    )}
                    {post.taggedProductName && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] text-[11px] font-semibold">
                        <Tag className="w-3 h-3" />
                        <span>{post.taggedProductName}</span>
                      </div>
                    )}
                    {post.hashtags && post.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {post.hashtags.slice(0, 4).map((tag) => (
                          <span key={tag} className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-semibold">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[#525B66] dark:text-[#A1A1AA]">
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                        <Heart className="w-3.5 h-3.5 text-rose-500" />
                        {post.likesCount || 0} likes
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                        <MessageSquareQuote className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                        {post.quoteRequestsCount || 0} quote inquiries
                      </span>
                    </div>

                    {confirmDeleteId === post.id ? (
                      <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/25 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-rose-700 dark:text-rose-300">Delete this post?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(post.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="fb-btn-glass px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(post)}
                          className="fb-btn-glass flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(post.id)}
                          className="py-2 px-3 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
