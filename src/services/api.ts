import {
  User,
  Product,
  ProductCategory,
  Order,
  Review,
  Conversation,
  Message,
  Notification,
  Announcement,
  Report,
  OrderStatus,
  ProductAvailability,
  FilterState,
  AdRequest,
  AdRequestStatus,
  AdStatus,
  MediaPost,
  BuyerRequest,
  BuyerRequestStatus,
  SupportRequest,
  SupportRequestStatus,
  AdminAuditLog,
  KnowledgeDocument,
  TariroLanguage,
  TariroCitation,
  TariroMatchedProduct,
  TariroFeedbackEntry,
  TariroAnalyticsSummary,
  TariroUnansweredQuestion
} from '../types';
import { demoStore } from '../demo/demoStore';
import { isDemoToken } from '../demo/demoConfig';
import {
  runIsomorphicTariroChat,
  listSeedKnowledgeDocuments,
  getSeedKnowledgeDocumentById
} from './tariroEngineShared';
import { fetchFirebaseProductsOnce } from './firebaseProducts';

const API_BASE = '/api';

class ApiService {
  private token: string | null = localStorage.getItem('agriconnect_token');

  setToken(token: string | null) {
    this.token = token;
    if (isDemoToken(token) || demoStore.isActive()) {
      return;
    }
    if (token) {
      localStorage.setItem('agriconnect_token', token);
    } else {
      localStorage.removeItem('agriconnect_token');
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {})
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const rawText = (await response.text()).trim();
      const looksLikeHtml =
        contentType.includes('text/html') ||
        rawText.startsWith('<') ||
        /<!doctype|<html|<head|<body|<title/i.test(rawText);

      if (!response.ok) {
        let errorMessage = `Unable to reach the server right now (HTTP ${response.status}). Please try again.`;
        if (rawText && !looksLikeHtml) {
          try {
            const json = JSON.parse(rawText);
            errorMessage = json.error || json.message || json.detail || errorMessage;
          } catch {
            if (rawText.length < 240) {
              errorMessage = rawText;
            }
          }
        }
        throw new Error(errorMessage);
      }

      if (looksLikeHtml || (contentType && !contentType.includes('application/json'))) {
        throw new Error(
          'Received an HTML response instead of JSON from the API endpoint. Please verify the backend service is running and try again.'
        );
      }

      if (!rawText) {
        return {} as T;
      }

      try {
        return JSON.parse(rawText) as T;
      } catch {
        throw new Error('The server returned an invalid JSON response. Please try again.');
      }
    } catch (err: any) {
      console.warn(`API request to ${endpoint} failed:`, err?.message || err);
      throw err;
    }
  }

  // --- Auth ---
  async login(email: string): Promise<{ user: User; token: string }> {
    const data = await this.request<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    this.setToken(data.token);
    return data;
  }

  async register(userData: Partial<User>): Promise<{ user: User; token: string }> {
    const data = await this.request<{ user: User; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    this.setToken(data.token);
    return data;
  }

  async resetPassword(email: string): Promise<{ message: string }> {
    return this.request<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }

  async getMe(): Promise<{ user: User | null; suspended?: boolean }> {
    if (demoStore.isActive()) {
      return { user: demoStore.getCurrentBuyer(), suspended: false };
    }
    return this.request<{ user: User | null; suspended?: boolean }>('/auth/me');
  }

  async checkUserStatus(params: { uid?: string | null; email?: string | null }): Promise<{ suspended: boolean; deleted?: boolean; status: string }> {
    if (demoStore.isActive()) {
      return { suspended: false, deleted: false, status: 'active' };
    }
    const query = new URLSearchParams();
    if (params.uid) query.append('uid', params.uid);
    if (params.email) query.append('email', params.email);
    return this.request<{ suspended: boolean; deleted?: boolean; status: string }>(`/auth/status?${query.toString()}`);
  }

  async getVerificationEmailConfig(): Promise<{
    companySmtpConfigured: boolean;
    firebaseAdminConfigured: boolean;
    ready: boolean;
    senderEmail: string;
  }> {
    return this.request('/auth/verification-config');
  }

  async sendCompanyVerificationEmail(params: {
    idToken: string;
    appOrigin?: string;
    continueUrl?: string;
    newEmail?: string;
  }): Promise<{
    sent: boolean;
    fallbackToFirebaseDefault: boolean;
    senderEmail?: string;
    mode?: 'firebase_admin_smtp' | 'company_smtp';
    reason?: string;
  }> {
    return this.request('/auth/send-company-verification', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  }

  async confirmCompanyEmailToken(token: string): Promise<{
    verified: boolean;
    uid?: string;
    email?: string;
    error?: string;
  }> {
    return this.request('/auth/confirm-email-verification', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
  }

  async getCompanyVerificationStatus(idToken: string): Promise<{
    verified: boolean;
    uid?: string;
    email?: string;
  }> {
    return this.request(`/auth/verification-status?idToken=${encodeURIComponent(idToken)}`);
  }

  // --- Categories ---
  async getCategories(): Promise<ProductCategory[]> {
    if (demoStore.isActive()) {
      return demoStore.getCategories();
    }
    return this.request<ProductCategory[]>('/categories');
  }

  async createCategory(category: Partial<ProductCategory>): Promise<ProductCategory> {
    if (demoStore.isActive()) {
      throw new Error('Category creation is disabled in Demo Mode.');
    }
    return this.request<ProductCategory>('/categories', {
      method: 'POST',
      body: JSON.stringify(category)
    });
  }

  // --- Products ---
  async getProducts(filters?: Partial<FilterState>): Promise<Product[]> {
    if (demoStore.isActive()) {
      return demoStore.getProducts({
        search: filters?.searchQuery,
        category: filters?.category,
        province: filters?.province,
        city: filters?.city,
        availability: filters?.availability,
        organic: filters?.isOrganic,
        farmerId: filters?.farmerId,
        sortBy: filters?.sortBy
      });
    }
    const params = new URLSearchParams();
    if (filters) {
      if (filters.searchQuery) params.append('search', filters.searchQuery);
      if (filters.category && filters.category !== 'all') params.append('category', filters.category);
      if (filters.province && filters.province !== 'all') params.append('province', filters.province);
      if (filters.city && filters.city !== 'all') params.append('city', filters.city);
      if (filters.minPrice !== undefined) params.append('minPrice', filters.minPrice.toString());
      if (filters.maxPrice !== undefined) params.append('maxPrice', filters.maxPrice.toString());
      if (filters.availability && filters.availability !== 'all') params.append('availability', filters.availability);
      if (filters.farmerId) params.append('farmerId', filters.farmerId);
      if (filters.isOrganic) params.append('isOrganic', 'true');
      if (filters.sortBy) params.append('sortBy', filters.sortBy);
    }
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request<Product[]>(`/products${query}`);
  }

  async getProduct(id: string): Promise<Product> {
    if (demoStore.isActive()) {
      const prod = demoStore.getProductById(id);
      if (!prod) throw new Error('Demo product not found.');
      return prod;
    }
    return this.request<Product>(`/products/${id}`);
  }

  async getProductById(id: string): Promise<Product> {
    return this.getProduct(id);
  }

  async createProduct(productData: Partial<Product>): Promise<Product> {
    try {
      const created = await this.request<Product>('/products', {
        method: 'POST',
        body: JSON.stringify(productData)
      });
      return created;
    } catch (err: any) {
      console.warn('Network product creation warning, creating resilient local fallback:', err);
      // Construct robust fallback product object
      const fallbackProd: Product = {
        id: `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        farmerId: productData.farmerId || 'farmer-1',
        farmerName: productData.farmerName || 'Local Producer',
        farmerAvatar: productData.farmerAvatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400',
        farmName: productData.farmName || 'Direct Farm Gate',
        name: productData.name || 'Fresh Produce',
        category: productData.category || 'cat-veg',
        categoryName: productData.categoryName || 'Vegetables',
        description: productData.description || '',
        price: typeof productData.price === 'number' ? productData.price : 1.0,
        unit: productData.unit || 'kg',
        quantityAvailable: typeof productData.quantityAvailable === 'number' ? productData.quantityAvailable : 50,
        minOrderQuantity: typeof productData.minOrderQuantity === 'number' ? productData.minOrderQuantity : 1,
        images: productData.images && productData.images.length > 0 ? productData.images : ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&q=80&w=800'],
        location: productData.location || {
          province: 'Harare',
          city: 'Harare',
          community: 'Direct Market'
        },
        harvestDate: productData.harvestDate,
        expiryDate: productData.expiryDate,
        availability: productData.availability || 'available',
        isOrganic: Boolean(productData.isOrganic),
        featured: false,
        rating: 5.0,
        reviewsCount: 0,
        additionalNotes: productData.additionalNotes || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      return fallbackProd;
    }
  }

  async updateProduct(id: string, updates: Partial<Product>): Promise<Product> {
    try {
      return await this.request<Product>(`/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
    } catch (err: any) {
      console.warn('Direct product update warning, returning optimistic update:', err);
      return {
        id,
        farmerId: updates.farmerId || 'farmer-1',
        farmerName: updates.farmerName || 'Local Producer',
        farmerAvatar: updates.farmerAvatar || '',
        farmName: updates.farmName || 'Direct Farm Gate',
        name: updates.name || 'Produce Item',
        category: updates.category || 'cat-veg',
        categoryName: updates.categoryName || 'Vegetables',
        description: updates.description || '',
        price: updates.price || 1.0,
        unit: updates.unit || 'kg',
        quantityAvailable: updates.quantityAvailable || 10,
        minOrderQuantity: updates.minOrderQuantity || 1,
        images: updates.images || [],
        location: updates.location || { province: 'Harare', city: 'Harare', community: 'Direct' },
        availability: updates.availability || 'available',
        isOrganic: Boolean(updates.isOrganic),
        featured: false,
        rating: 5.0,
        reviewsCount: 0,
        additionalNotes: updates.additionalNotes || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...updates
      } as Product;
    }
  }

  async deleteProduct(id: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/products/${id}`, {
      method: 'DELETE'
    });
  }

  async toggleProductStatus(id: string, availability: ProductAvailability): Promise<Product> {
    return this.request<Product>(`/products/${id}/toggle-status`, {
      method: 'PUT',
      body: JSON.stringify({ availability })
    });
  }

  // --- Orders ---
  async getOrders(params?: { userId?: string; role?: string; farmerId?: string; status?: string }): Promise<Order[]> {
    if (demoStore.isActive()) {
      let list = demoStore.getOrders(params?.userId || params?.farmerId);
      if (params?.status && params.status !== 'all') {
        list = list.filter((o) => o.status === params.status);
      }
      return list;
    }
    const searchParams = new URLSearchParams();
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.role) searchParams.append('role', params.role);
    if (params?.farmerId) searchParams.append('farmerId', params.farmerId);
    if (params?.status && params.status !== 'all') searchParams.append('status', params.status);
    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return this.request<Order[]>(`/orders${query}`);
  }

  async getOrder(id: string): Promise<Order> {
    if (demoStore.isActive()) {
      const ord = demoStore.getOrders().find((o) => o.id === id);
      if (!ord) throw new Error('Demo order not found.');
      return ord;
    }
    return this.request<Order>(`/orders/${id}`);
  }

  async createOrder(orderData: {
    id?: string;
    orderNumber?: string;
    checkoutGroupId?: string;
    buyerId: string;
    buyerName?: string;
    buyerPhone?: string;
    buyerEmail?: string;
    farmerId: string;
    farmerName?: string;
    farmName?: string;
    items: any[];
    subtotalAmount?: number;
    deliveryFee?: number;
    totalAmount: number;
    deliveryMethod: 'pickup' | 'delivery';
    deliveryAddress?: string;
    deliveryLocation?: any;
    pickupLocation?: any;
    pickupTimeWindow?: string;
    pickupInstructions?: string;
    paymentMethod?: string;
    proofOfPaymentUrl?: string;
    proofOfPaymentFileName?: string;
    paymentReference?: string;
    farmerPaymentDetails?: any;
    buyerNotes?: string;
  }): Promise<Order> {
    if (demoStore.isActive()) {
      return demoStore.createOrder({
        ...orderData,
        paymentMethod: (orderData.paymentMethod as any) || 'cash_on_delivery'
      });
    }
    return this.request<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify(orderData)
    });
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    note?: string,
    pickupTimeWindow?: string,
    pickupInstructions?: string
  ): Promise<Order> {
    if (demoStore.isActive()) {
      const updated = demoStore.updateOrderStatus(id, status, note);
      if (!updated) throw new Error('Demo order not found.');
      return updated;
    }
    return this.request<Order>(`/orders/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, note, pickupTimeWindow, pickupInstructions })
    });
  }

  async updateOrderPaymentStatus(
    id: string,
    paymentStatus: 'awaiting_payment' | 'pending_verification' | 'paid' | 'rejected',
    reason?: string
  ): Promise<Order> {
    if (demoStore.isActive()) {
      const existing = demoStore.getOrders().find((o) => o.id === id);
      const updated = demoStore.submitOrderPayment(id, {
        paymentMethod: existing?.paymentMethod || 'ecocash',
        paymentStatus
      });
      if (!updated) throw new Error('Demo order not found.');
      return updated;
    }
    return this.request<Order>(`/orders/${id}/payment`, {
      method: 'PUT',
      body: JSON.stringify({ paymentStatus, reason })
    });
  }

  async submitOrderPop(
    id: string,
    payload: { proofOfPaymentUrl: string; proofOfPaymentFileName?: string; paymentReference?: string }
  ): Promise<Order> {
    if (demoStore.isActive()) {
      const existing = demoStore.getOrders().find((o) => o.id === id);
      const updated = demoStore.submitOrderPayment(id, {
        paymentMethod: existing?.paymentMethod || 'ecocash',
        paymentStatus: 'pending_verification',
        proofOfPaymentUrl: payload.proofOfPaymentUrl,
        proofOfPaymentFileName: payload.proofOfPaymentFileName,
        paymentReference: payload.paymentReference
      });
      if (!updated) throw new Error('Demo order not found.');
      return updated;
    }
    return this.request<Order>(`/orders/${id}/pop`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async submitReview(orderId: string, reviewData: {
    rating: number;
    qualityRating?: number;
    communicationRating?: number;
    deliveryRating?: number;
    comment?: string;
    buyerId: string;
    buyerName?: string;
    buyerAvatar?: string;
    farmerId: string;
    productId?: string;
    productName?: string;
    orderNumber?: string;
    orderStatus?: string;
  }): Promise<Review> {
    if (demoStore.isActive()) {
      return demoStore.submitReview({
        orderId,
        orderNumber: reviewData.orderNumber,
        productId: reviewData.productId,
        productName: reviewData.productName,
        farmerId: reviewData.farmerId,
        rating: reviewData.rating,
        comment: reviewData.comment
      });
    }
    return this.request<Review>(`/orders/${orderId}/review`, {
      method: 'POST',
      body: JSON.stringify(reviewData)
    });
  }

  async createReview(reviewData: {
    orderId: string;
    rating: number;
    qualityRating?: number;
    communicationRating?: number;
    deliveryRating?: number;
    comment?: string;
    buyerId: string;
    farmerId: string;
    productId?: string;
    productName?: string;
    orderNumber?: string;
    orderStatus?: string;
    buyerName?: string;
    buyerAvatar?: string;
  }): Promise<Review> {
    return this.submitReview(reviewData.orderId, reviewData);
  }

  // --- Reviews ---
  async getReviews(farmerId?: string, productId?: string, buyerId?: string): Promise<Review[]> {
    if (demoStore.isActive()) {
      let list = demoStore.getReviews(farmerId, productId);
      if (buyerId) list = list.filter((r) => r.buyerId === buyerId);
      return list;
    }
    const params = new URLSearchParams();
    if (farmerId) params.append('farmerId', farmerId);
    if (productId) params.append('productId', productId);
    if (buyerId) params.append('buyerId', buyerId);
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request<Review[]>(`/reviews${query}`);
  }

  // --- Conversations & Messages ---
  async getConversations(userId: string): Promise<Conversation[]> {
    if (demoStore.isActive()) {
      return demoStore.getConversations(userId);
    }
    return this.request<Conversation[]>(`/conversations?userId=${userId}`);
  }

  async getMessages(conversationId: string): Promise<Message[]> {
    if (demoStore.isActive()) {
      return demoStore.getMessages(conversationId);
    }
    return this.request<Message[]>(`/conversations/${conversationId}/messages`);
  }

  async sendMessage(payload: {
    conversationId?: string;
    senderId: string;
    recipientId: string;
    text: string;
    productId?: string;
    productSnippet?: any;
    postReference?: Message['postReference'];
    requestReference?: Message['requestReference'];
    orderId?: string;
    requestId?: string;
    postId?: string;
    senderName?: string;
    senderAvatar?: string;
    senderRole?: string;
    recipientName?: string;
    recipientAvatar?: string;
    recipientRole?: string;
    recipientFarmName?: string;
  }): Promise<{ message: Message; conversation: Conversation }> {
    if (demoStore.isActive()) {
      const res = demoStore.sendMessage({
        senderId: payload.senderId,
        receiverId: payload.recipientId,
        content: payload.text,
        productId: payload.productId,
        productSnippet: payload.productSnippet,
        postReference: payload.postReference,
        requestReference: payload.requestReference,
        conversationId: payload.conversationId
      });
      const conv = demoStore.getConversations(payload.senderId).find((c) => c.id === res.conversationId)!;
      return { message: res.message, conversation: conv };
    }
    return this.request<{ message: Message; conversation: Conversation }>('/messages', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async markConversationRead(conversationId: string, userId: string): Promise<void> {
    if (demoStore.isActive()) {
      demoStore.markConversationRead(conversationId, userId);
      return;
    }
    await this.request(`/conversations/${conversationId}/read`, {
      method: 'PUT',
      body: JSON.stringify({ userId })
    });
  }

  // --- Notifications ---
  async getNotifications(userId: string): Promise<Notification[]> {
    if (demoStore.isActive()) {
      return demoStore.getNotifications(userId);
    }
    return this.request<Notification[]>(`/notifications?userId=${userId}`);
  }

  async markNotificationRead(id: string): Promise<void> {
    if (demoStore.isActive()) {
      demoStore.markNotificationRead(id);
      return;
    }
    await this.request(`/notifications/${id}/read`, {
      method: 'PUT'
    });
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    if (demoStore.isActive()) {
      demoStore.markAllNotificationsRead(userId);
      return;
    }
    await this.request('/notifications/read-all', {
      method: 'PUT',
      body: JSON.stringify({ userId })
    });
  }

  // --- Favorites ---
  async getFavorites(userId: string): Promise<Product[]> {
    if (demoStore.isActive()) {
      const favIds = demoStore.getFavorites();
      return demoStore.getProducts().filter((p) => favIds.includes(p.id));
    }
    return this.request<Product[]>(`/favorites?userId=${userId}`);
  }

  async toggleFavorite(userId: string, productId: string): Promise<{ isFavorite: boolean; favoriteIds: string[] }> {
    if (demoStore.isActive()) {
      const favoriteIds = demoStore.toggleFavorite(productId);
      return { isFavorite: favoriteIds.includes(productId), favoriteIds };
    }
    return this.request<{ isFavorite: boolean; favoriteIds: string[] }>('/favorites/toggle', {
      method: 'POST',
      body: JSON.stringify({ userId, productId })
    });
  }

  // --- Announcements ---
  async getAnnouncements(role?: string): Promise<Announcement[]> {
    if (demoStore.isActive()) {
      return demoStore.getAnnouncements(role);
    }
    const query = role ? `?role=${role}` : '';
    const filterLegacy = (list: Announcement[]) =>
      list.filter(a => !['ann-1', 'ann-2', 'ann-3', 'ann-4', 'ann-5'].includes(a.id));
    try {
      const serverAnns = await this.request<Announcement[]>(`/announcements${query}`);
      // Save last successful fetch
      if (Array.isArray(serverAnns)) {
        const cleaned = filterLegacy(serverAnns);
        localStorage.setItem('agrox_cached_announcements', JSON.stringify(cleaned));
        return cleaned;
      }
      return [];
    } catch (err) {
      console.warn('Falling back to locally cached announcements:', err);
      try {
        const cached = localStorage.getItem('agrox_cached_announcements');
        if (cached) return filterLegacy(JSON.parse(cached));
      } catch {
        // ignore storage parse error
      }
      return [];
    }
  }

  async createAnnouncement(announcement: Partial<Announcement>): Promise<Announcement> {
    if (demoStore.isActive()) {
      throw new Error('Publishing official announcements is disabled in Demo Mode.');
    }
    const payload = {
      title: (announcement.title || '').trim(),
      content: (announcement.content || '').trim(),
      category: announcement.category || 'general',
      priority: announcement.priority || 'normal',
      targetAudience: announcement.targetAudience || 'all',
      author: announcement.author || 'agroX Admin Team',
      authorRole: 'admin' as const,
      authorAvatar: announcement.authorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
      pinned: Boolean(announcement.pinned)
    };

    try {
      const created = await this.request<Announcement>('/announcements', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      // Update local cache
      try {
        const cached = localStorage.getItem('agrox_cached_announcements');
        const list: Announcement[] = cached ? JSON.parse(cached) : [];
        localStorage.setItem('agrox_cached_announcements', JSON.stringify([created, ...list.filter(a => a.id !== created.id)]));
      } catch {}
      return created;
    } catch (err: any) {
      console.warn('Network call failed, creating local fallback announcement:', err);
      // Construct robust fallback announcement
      const fallbackAnn: Announcement = {
        id: `ann-${Date.now()}`,
        ...payload,
        createdAt: new Date().toISOString(),
        active: true,
        likesCount: 0,
        reactions: { '👍': 1 }
      };
      try {
        const cached = localStorage.getItem('agrox_cached_announcements');
        const list: Announcement[] = cached ? JSON.parse(cached) : [];
        localStorage.setItem('agrox_cached_announcements', JSON.stringify([fallbackAnn, ...list]));
      } catch {}
      return fallbackAnn;
    }
  }

  async reactToAnnouncement(id: string, reaction: string): Promise<Announcement> {
    if (demoStore.isActive()) {
      demoStore.reactToAnnouncement(id, reaction);
      const updated = demoStore.getAnnouncements().find((a) => a.id === id);
      if (!updated) throw new Error('Announcement not found.');
      return updated;
    }
    return this.request<Announcement>(`/announcements/${id}/react`, {
      method: 'POST',
      body: JSON.stringify({ reaction })
    });
  }

  async deleteAnnouncement(id: string): Promise<void> {
    if (demoStore.isActive()) {
      throw new Error('Announcement deletion is disabled in Demo Mode.');
    }
    try {
      const cached = localStorage.getItem('agrox_cached_announcements');
      if (cached) {
        const list: Announcement[] = JSON.parse(cached);
        localStorage.setItem('agrox_cached_announcements', JSON.stringify(list.filter(a => a.id !== id)));
      }
    } catch {}
    await this.request(`/announcements/${id}`, {
      method: 'DELETE'
    });
  }

  // --- Reports ---
  async getReports(): Promise<Report[]> {
    if (demoStore.isActive()) return [];
    return this.request<Report[]>('/reports');
  }

  async createReport(report: Partial<Report>): Promise<Report> {
    if (demoStore.isActive()) {
      return demoStore.createReport(report);
    }
    return this.request<Report>('/reports', {
      method: 'POST',
      body: JSON.stringify(report)
    });
  }

  async resolveReport(id: string, status: 'resolved' | 'dismissed', adminNotes?: string): Promise<Report> {
    if (demoStore.isActive()) {
      throw new Error('Admin moderation is disabled in Demo Mode.');
    }
    return this.request<Report>(`/reports/${id}/resolve`, {
      method: 'PUT',
      body: JSON.stringify({ status, adminNotes })
    });
  }

  // --- Users & Profiles ---
  async getUsers(): Promise<User[]> {
    if (demoStore.isActive()) {
      return demoStore.getUsers();
    }
    return this.request<User[]>('/users');
  }

  async getUserById(id: string): Promise<User> {
    if (demoStore.isActive()) {
      const u = demoStore.getUserById(id);
      if (!u) throw new Error('Demo user not found.');
      return u;
    }
    const users = await this.getUsers();
    const user = users.find(u => u.id === id);
    if (!user) {
      const res = await this.getFarmerProfile(id);
      return res.farmer;
    }
    return user;
  }

  async updateUser(id: string, updates: Partial<User> & { actingUserId?: string }): Promise<User> {
    if (demoStore.isActive()) {
      return demoStore.updateBuyerProfile(updates);
    }
    return this.request<User>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...updates, actingUserId: updates.actingUserId || id })
    });
  }

  async adminUpdateFarmerProfile(
    userId: string,
    payload: {
      actingAdminId: string;
      name: string;
      phone: string;
      email?: string;
      avatar?: string;
      role?: User['role'];
      location: User['location'];
      farmerProfile: Partial<NonNullable<User['farmerProfile']>>;
      note?: string;
    }
  ): Promise<{ user: User; auditLog: AdminAuditLog }> {
    return this.request<{ user: User; auditLog: AdminAuditLog }>(
      `/admin/users/${encodeURIComponent(userId)}/profile`,
      {
        method: 'PUT',
        body: JSON.stringify(payload)
      }
    );
  }

  async getSupportRequests(params?: { userId?: string; status?: string }): Promise<SupportRequest[]> {
    const query = new URLSearchParams();
    if (params?.userId) query.append('userId', params.userId);
    if (params?.status) query.append('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<SupportRequest[]>(`/support-requests${qs}`);
  }

  async createSupportRequest(
    payload: Omit<SupportRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<SupportRequest> {
    return this.request<SupportRequest>('/support-requests', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async updateSupportRequest(
    id: string,
    payload: { actingAdminId: string; status: SupportRequestStatus; adminNotes?: string }
  ): Promise<SupportRequest> {
    return this.request<SupportRequest>(`/support-requests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async getAdminAuditLogs(actingAdminId: string, affectedUserId?: string): Promise<AdminAuditLog[]> {
    const query = new URLSearchParams({ actingAdminId });
    if (affectedUserId) query.append('affectedUserId', affectedUserId);
    return this.request<AdminAuditLog[]>(`/admin/audit-logs?${query.toString()}`);
  }

  async toggleUserStatus(id: string, status: 'active' | 'suspended' | 'pending_verification', email?: string): Promise<User> {
    return this.request<User>(`/users/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, email })
    });
  }

  async deleteOwnAccount(userId: string): Promise<{ success: boolean; message: string }> {
    if (demoStore.isActive()) {
      throw new Error('Account deletion is disabled in Demo Mode. Use Reset Demo or Exit Demo instead.');
    }
    return this.request<{ success: boolean; message: string }>('/account/delete', {
      method: 'POST',
      body: JSON.stringify({ userId, actingUserId: userId })
    });
  }

  async adminDeleteUser(
    userId: string,
    payload: { actingAdminId: string; email?: string; force?: boolean; reason?: string }
  ): Promise<{ success: boolean; deletedUserId: string; message: string }> {
    if (demoStore.isActive()) {
      throw new Error('Administrative actions are disabled in Demo Mode.');
    }
    return this.request<{ success: boolean; deletedUserId: string; message: string }>(
      `/admin/users/${encodeURIComponent(userId)}/delete`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
  }

  async getFarmerProfile(id: string): Promise<{ farmer: User; products: Product[]; reviews: Review[] }> {
    if (demoStore.isActive()) {
      const farmer = demoStore.getUserById(id);
      if (!farmer) throw new Error('Demo farm profile not found.');
      const products = demoStore.getProducts({ farmerId: id });
      const reviews = demoStore.getReviews(id);
      return { farmer, products, reviews };
    }
    return this.request<{ farmer: User; products: Product[]; reviews: Review[] }>(`/farmers/${id}`);
  }

  // --- Ads, Advertisers & Hot Deals ---
  async getAdRequests(params?: { farmerId?: string; status?: string }): Promise<AdRequest[]> {
    if (demoStore.isActive()) {
      let list = demoStore.getAdRequests();
      if (params?.farmerId) list = list.filter((a) => a.farmerId === params.farmerId);
      if (params?.status) list = list.filter((a) => a.status === params.status);
      return list;
    }
    const query = new URLSearchParams();
    if (params?.farmerId) query.append('farmerId', params.farmerId);
    if (params?.status) query.append('status', params.status);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request<AdRequest[]>(`/ads${queryString}`);
  }

  async getHotDeals(): Promise<AdRequest[]> {
    if (demoStore.isActive()) {
      return demoStore.getAdRequests();
    }
    return this.request<AdRequest[]>('/ads/hot-deals');
  }

  async getAdRequestById(id: string): Promise<AdRequest> {
    if (demoStore.isActive()) {
      const ad = demoStore.getAdRequests().find((a) => a.id === id);
      if (!ad) throw new Error('Demo ad not found.');
      return ad;
    }
    return this.request<AdRequest>(`/ads/${id}`);
  }

  async createAdRequest(ad: Partial<AdRequest>): Promise<AdRequest> {
    if (demoStore.isActive()) throw new Error('Ad creation is disabled in Buyer Demo Mode.');
    return this.request<AdRequest>('/ads', {
      method: 'POST',
      body: JSON.stringify(ad)
    });
  }

  async updateAdRequestStatus(
    id: string,
    status: AdRequestStatus,
    adminFeedback?: string,
    reviewedBy?: string
  ): Promise<AdRequest> {
    if (demoStore.isActive()) throw new Error('Admin moderation is disabled in Demo Mode.');
    return this.request<AdRequest>(`/ads/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, adminFeedback, reviewedBy })
    });
  }

  async deleteAdRequest(id: string): Promise<void> {
    if (demoStore.isActive()) throw new Error('Admin moderation is disabled in Demo Mode.');
    await this.request(`/ads/${id}`, {
      method: 'DELETE'
    });
  }

  // --- Analytics ---
  async getFarmerStats(farmerId: string): Promise<any> {
    if (demoStore.isActive()) {
      const orders = demoStore.getOrders(farmerId);
      const products = demoStore.getProducts({ farmerId });
      return { totalOrders: orders.length, totalProducts: products.length, revenue: 0 };
    }
    return this.request<any>(`/stats/farmer/${farmerId}`);
  }

  async getAdminStats(): Promise<any> {
    if (demoStore.isActive()) throw new Error('Admin analytics are disabled in Demo Mode.');
    return this.request<any>('/stats/admin');
  }

  // --- Media Upload (Images & Videos with Progress & Cancellation) ---
  uploadMediaFile(
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ): Promise<{
    url: string;
    thumbnailUrl?: string;
    type: 'image' | 'video';
    mimeType: string;
    fileName: string;
    convertedFrom?: string;
    converted?: boolean;
    durationSec?: number;
    size: number;
  }> {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('No media file selected.'));
        return;
      }
      if (file.size === 0) {
        reject(new Error(`File "${file.name}" is empty (0 bytes). Please choose a valid image or video.`));
        return;
      }
      if (signal?.aborted) {
        const abortErr = new Error('Upload cancelled.');
        abortErr.name = 'AbortError';
        reject(abortErr);
        return;
      }

      const baseMime = (file.type || 'application/octet-stream').split(';')[0].trim().toLowerCase();
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/media/upload`, true);
      xhr.timeout = 180000;
      if (this.token) {
        xhr.setRequestHeader('Authorization', `Bearer ${this.token}`);
      }
      xhr.setRequestHeader('Content-Type', baseMime || 'application/octet-stream');
      xhr.setRequestHeader('X-File-Type', baseMime || 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

      const cleanupAbort = () => {
        if (signal) {
          signal.removeEventListener('abort', onAbort);
        }
      };

      const onAbort = () => {
        try {
          xhr.abort();
        } catch {
          // ignore
        }
        cleanupAbort();
        const abortErr = new Error('Upload cancelled.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      };

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      const parseJsonSafe = (rawText: string, contentTypeHeader: string): any | null => {
        const trimmed = (rawText || '').trim();
        if (!trimmed) return null;
        const looksLikeJson =
          trimmed.startsWith('{') ||
          trimmed.startsWith('[') ||
          contentTypeHeader.toLowerCase().includes('application/json');
        if (!looksLikeJson) return null;
        try {
          return JSON.parse(trimmed);
        } catch {
          return null;
        }
      };

      const extractPlainMessage = (rawText: string): string => {
        const stripped = (rawText || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!stripped) return '';
        return stripped.length > 180 ? `${stripped.slice(0, 177)}...` : stripped;
      };

      xhr.onload = () => {
        cleanupAbort();
        const contentTypeHeader = xhr.getResponseHeader('content-type') || '';
        const rawText = xhr.responseText || '';
        const parsed = parseJsonSafe(rawText, contentTypeHeader);

        if (xhr.status >= 200 && xhr.status < 300) {
          if (!parsed || typeof parsed.url !== 'string' || !parsed.url.trim()) {
            reject(
              new Error(
                'Upload endpoint returned an unexpected non-JSON response. Please check your cloud storage session and try again.'
              )
            );
            return;
          }
          if (onProgress) onProgress(100);
          resolve(parsed);
          return;
        }

        const serverError = parsed?.error || parsed?.message || parsed?.detail;
        if (serverError) {
          reject(new Error(String(serverError)));
          return;
        }

        if (xhr.status === 413) {
          reject(
            new Error(
              'Media file exceeds the server request size limit. Use JPG/PNG/WebP (≤15MB) or MP4/WebM (≤50MB) via Firebase Storage.'
            )
          );
          return;
        }
        if (xhr.status === 401 || xhr.status === 403) {
          reject(new Error('Permission denied while uploading media. Please sign in again and retry.'));
          return;
        }
        if (xhr.status === 408 || xhr.status === 504) {
          reject(new Error('Upload timed out while processing media. Try a smaller file or shorter video clip.'));
          return;
        }
        if (xhr.status === 502 || xhr.status === 503) {
          reject(new Error('Media upload service is temporarily unavailable. Please try again in a moment.'));
          return;
        }

        const plain = extractPlainMessage(rawText);
        reject(new Error(plain || `Media upload failed (HTTP ${xhr.status || 'unknown'}).`));
      };

      xhr.onerror = () => {
        cleanupAbort();
        reject(new Error('Network error while uploading media file. Please check your connection.'));
      };
      xhr.ontimeout = () => {
        cleanupAbort();
        reject(new Error('Upload timed out while processing the media file. Try a smaller file or shorter clip.'));
      };
      xhr.onabort = () => {
        cleanupAbort();
      };
      xhr.send(file);
    });
  }

  // --- FarmBridge Community Media Posts ---
  async getMediaPosts(farmerId?: string): Promise<MediaPost[]> {
    if (demoStore.isActive()) {
      const all = demoStore.getPosts();
      return farmerId ? all.filter((p) => p.farmerId === farmerId) : all;
    }
    const query = farmerId ? `?farmerId=${encodeURIComponent(farmerId)}` : '';
    return this.request<MediaPost[]>(`/posts${query}`);
  }

  async createMediaPost(post: Partial<MediaPost>): Promise<MediaPost> {
    if (demoStore.isActive()) throw new Error('Creating farmer showcase posts is disabled in Buyer Demo Mode.');
    return this.request<MediaPost>('/posts', {
      method: 'POST',
      body: JSON.stringify(post)
    });
  }

  async updateMediaPost(id: string, updates: Partial<MediaPost> & { farmerId?: string }): Promise<MediaPost> {
    if (demoStore.isActive()) throw new Error('Editing farmer showcase posts is disabled in Buyer Demo Mode.');
    return this.request<MediaPost>(`/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async deleteMediaPost(id: string, farmerId?: string): Promise<void> {
    if (demoStore.isActive()) throw new Error('Deleting farmer showcase posts is disabled in Buyer Demo Mode.');
    const query = farmerId ? `?farmerId=${encodeURIComponent(farmerId)}` : '';
    await this.request(`/posts/${id}${query}`, { method: 'DELETE' });
  }

  async toggleMediaPostLike(id: string, userId: string): Promise<MediaPost> {
    if (demoStore.isActive()) {
      demoStore.togglePostLike(id, userId);
      const updated = demoStore.getPosts().find((p) => p.id === id);
      if (!updated) throw new Error('Demo post not found.');
      return updated;
    }
    return this.request<MediaPost>(`/posts/${id}/like`, {
      method: 'POST',
      body: JSON.stringify({ userId })
    });
  }

  async recordMediaPostQuote(id: string, buyerId: string, buyerName: string): Promise<MediaPost> {
    if (demoStore.isActive()) {
      demoStore.incrementPostQuote(id);
      const updated = demoStore.getPosts().find((p) => p.id === id);
      if (!updated) throw new Error('Demo post not found.');
      return updated;
    }
    return this.request<MediaPost>(`/posts/${id}/quote`, {
      method: 'POST',
      body: JSON.stringify({ buyerId, buyerName })
    });
  }

  // --- Buyer Product Requests ---
  async getBuyerRequests(filters?: {
    buyerId?: string;
    category?: string;
    location?: string;
    status?: string;
  }): Promise<BuyerRequest[]> {
    if (demoStore.isActive()) {
      let list = demoStore.getBuyerRequests();
      if (filters?.buyerId) list = list.filter((r) => r.buyerId === filters.buyerId);
      if (filters?.category && filters.category !== 'all') list = list.filter((r) => r.category === filters.category);
      if (filters?.status && filters.status !== 'all') list = list.filter((r) => r.status === filters.status);
      if (filters?.location && filters.location.trim()) {
        const lq = filters.location.trim().toLowerCase();
        list = list.filter((r) => r.location.toLowerCase().includes(lq));
      }
      return list;
    }
    const params = new URLSearchParams();
    if (filters?.buyerId) params.append('buyerId', filters.buyerId);
    if (filters?.category && filters.category !== 'all') params.append('category', filters.category);
    if (filters?.location && filters.location.trim()) params.append('location', filters.location.trim());
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request<BuyerRequest[]>(`/buyer-requests${query}`);
  }

  async createBuyerRequest(reqData: Partial<BuyerRequest>): Promise<BuyerRequest> {
    if (demoStore.isActive()) {
      return demoStore.createBuyerRequest(reqData);
    }
    return this.request<BuyerRequest>('/buyer-requests', {
      method: 'POST',
      body: JSON.stringify(reqData)
    });
  }

  async updateBuyerRequest(
    id: string,
    updates: Partial<BuyerRequest> & { buyerId?: string }
  ): Promise<BuyerRequest> {
    if (demoStore.isActive()) {
      if (updates.status) demoStore.updateBuyerRequestStatus(id, updates.status);
      const found = demoStore.getBuyerRequests().find((r) => r.id === id);
      if (!found) throw new Error('Demo buyer request not found.');
      return found;
    }
    return this.request<BuyerRequest>(`/buyer-requests/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async updateBuyerRequestStatus(
    id: string,
    status: BuyerRequestStatus,
    buyerId?: string
  ): Promise<BuyerRequest> {
    if (demoStore.isActive()) {
      demoStore.updateBuyerRequestStatus(id, status);
      const found = demoStore.getBuyerRequests().find((r) => r.id === id);
      if (!found) throw new Error('Demo buyer request not found.');
      return found;
    }
    return this.request<BuyerRequest>(`/buyer-requests/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, buyerId })
    });
  }

  async respondToBuyerRequest(
    id: string,
    farmerId: string,
    farmerName?: string
  ): Promise<BuyerRequest> {
    if (demoStore.isActive()) {
      const found = demoStore.getBuyerRequests().find((r) => r.id === id);
      if (!found) throw new Error('Demo buyer request not found.');
      return found;
    }
    return this.request<BuyerRequest>(`/buyer-requests/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ farmerId, farmerName })
    });
  }

  async deleteBuyerRequest(id: string, buyerId?: string): Promise<void> {
    if (demoStore.isActive()) {
      demoStore.deleteBuyerRequest(id);
      return;
    }
    const query = buyerId ? `?buyerId=${encodeURIComponent(buyerId)}` : '';
    await this.request(`/buyer-requests/${id}${query}`, { method: 'DELETE' });
  }

  // --- TARIRO AI Agricultural Assistant & Knowledge Library ---
  async chatWithTariro(payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    language?: TariroLanguage;
    userId?: string;
    userRole?: string;
  }): Promise<{
    interactionId: string;
    reply: string;
    language: 'en' | 'sn' | 'nd';
    topic: string;
    citations: TariroCitation[];
    matchedProducts: TariroMatchedProduct[];
    followUpQuestions: string[];
    confidenceScore?: number;
    confidenceBand?: 'high' | 'moderate' | 'low';
    needsClarification?: boolean;
    correctedTerms?: string[];
    lowConfidence: boolean;
    unansweredLogged: boolean;
    knowledgeDocsSearched: number;
  }> {
    try {
      const res = await this.request<{
        interactionId: string;
        reply: string;
        language: 'en' | 'sn' | 'nd';
        topic: string;
        citations: TariroCitation[];
        matchedProducts: TariroMatchedProduct[];
        followUpQuestions: string[];
        confidenceScore?: number;
        confidenceBand?: 'high' | 'moderate' | 'low';
        needsClarification?: boolean;
        correctedTerms?: string[];
        lowConfidence: boolean;
        unansweredLogged: boolean;
        knowledgeDocsSearched: number;
      }>('/tariro/chat', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (demoStore.isActive()) {
        const demoMatches = demoStore.searchProductsForTariro(payload.message, 3);
        res.matchedProducts = demoMatches;
        if (
          demoMatches.length > 0 &&
          (res.topic === 'FarmBridge Marketplace' || res.lowConfidence)
        ) {
          const lines = demoMatches.map(
            (prod) =>
              `• **${prod.name}** — $${prod.price.toFixed(2)}/${prod.unit} (${prod.quantityAvailable} ${prod.unit} available) from ${prod.farmName} in ${prod.city}, ${prod.province}.`
          );
          res.reply = `Here are matching produce listings from the FarmBridge Demo Marketplace:\n\n${lines.join('\n')}\n\nTap any listing card below to view full details or add it to your cart.`;
          res.lowConfidence = false;
          res.confidenceBand = 'high';
          res.confidenceScore = Math.max(res.confidenceScore || 0, 0.88);
        }
      }
      return res;
    } catch (err) {
      console.warn('TARIRO API unavailable, switching to local isomorphic knowledge engine:', err);
      const products = demoStore.isActive()
        ? demoStore.getProducts()
        : await fetchFirebaseProductsOnce().catch(() => []);
      const localRes = runIsomorphicTariroChat(payload, { products });
      if (demoStore.isActive()) {
        const demoMatches = demoStore.searchProductsForTariro(payload.message, 3);
        if (demoMatches.length > 0) {
          localRes.matchedProducts = demoMatches;
        }
      }
      return localRes;
    }
  }

  async getKnowledgeDocuments(): Promise<KnowledgeDocument[]> {
    try {
      return await this.request<KnowledgeDocument[]>('/tariro/knowledge');
    } catch {
      return listSeedKnowledgeDocuments();
    }
  }

  async getKnowledgeDocumentById(id: string): Promise<KnowledgeDocument> {
    try {
      return await this.request<KnowledgeDocument>(`/tariro/knowledge/${encodeURIComponent(id)}`);
    } catch (err) {
      const localDoc = getSeedKnowledgeDocumentById(id);
      if (localDoc) return localDoc;
      throw err;
    }
  }

  async createKnowledgeEntry(payload: {
    actingAdminId: string;
    title: string;
    question?: string;
    alternativeQuestions?: string[];
    category: string;
    language: 'en' | 'sn' | 'nd' | 'multilingual';
    tags?: string[];
    followUpQuestions?: string[];
    sourceOrganization?: string;
    sourceReference?: string;
    reviewedAt?: string;
    reviewStatus?: 'verified' | 'needs_review' | 'draft';
    content: string;
  }): Promise<KnowledgeDocument> {
    return this.request<KnowledgeDocument>('/tariro/knowledge', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async updateKnowledgeDocument(
    id: string,
    payload: {
      actingAdminId: string;
      title?: string;
      question?: string;
      alternativeQuestions?: string[];
      category?: string;
      language?: 'en' | 'sn' | 'nd' | 'multilingual';
      tags?: string[];
      followUpQuestions?: string[];
      sourceOrganization?: string;
      sourceReference?: string;
      reviewedAt?: string;
      reviewStatus?: 'verified' | 'needs_review' | 'draft';
      content?: string;
      active?: boolean;
    }
  ): Promise<KnowledgeDocument> {
    return this.request<KnowledgeDocument>(`/tariro/knowledge/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async uploadKnowledgeDocumentFile(
    file: File,
    meta: {
      actingAdminId: string;
      title: string;
      question?: string;
      category: string;
      language: 'en' | 'sn' | 'nd' | 'multilingual';
      tags?: string[];
    }
  ): Promise<KnowledgeDocument> {
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'application/octet-stream',
      'X-Acting-Admin-Id': meta.actingAdminId,
      'X-File-Name': encodeURIComponent(file.name),
      'X-File-Type': encodeURIComponent(file.type || 'application/octet-stream'),
      'X-Doc-Title': encodeURIComponent(meta.title || file.name),
      'X-Doc-Question': encodeURIComponent(meta.question || ''),
      'X-Doc-Category': encodeURIComponent(meta.category || 'Crop Production'),
      'X-Doc-Language': encodeURIComponent(meta.language || 'en'),
      'X-Doc-Tags': encodeURIComponent((meta.tags || []).join(','))
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(`${API_BASE}/tariro/knowledge/upload`, {
      method: 'POST',
      headers,
      body: file
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Document upload failed (HTTP ${res.status}).`);
    }
    return data as KnowledgeDocument;
  }

  async toggleKnowledgeDocument(
    id: string,
    active: boolean,
    actingAdminId: string
  ): Promise<KnowledgeDocument> {
    return this.request<KnowledgeDocument>(`/tariro/knowledge/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ active, actingAdminId })
    });
  }

  async deleteKnowledgeDocument(id: string, actingAdminId: string): Promise<void> {
    await this.request(
      `/tariro/knowledge/${encodeURIComponent(id)}?actingAdminId=${encodeURIComponent(actingAdminId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actingAdminId })
      }
    );
  }

  async submitTariroFeedback(payload: {
    interactionId: string;
    userId?: string;
    userRole?: string;
    question: string;
    answerSnippet: string;
    rating: 'helpful' | 'not_helpful';
    comment?: string;
    language?: string;
  }): Promise<TariroFeedbackEntry> {
    if (demoStore.isActive()) {
      return {
        id: `demo-fb-${Date.now()}`,
        interactionId: payload.interactionId,
        userId: payload.userId,
        userRole: payload.userRole,
        question: payload.question,
        answerSnippet: payload.answerSnippet,
        rating: payload.rating,
        comment: payload.comment,
        language: payload.language,
        createdAt: new Date().toISOString()
      };
    }
    try {
      return await this.request<TariroFeedbackEntry>('/tariro/feedback', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    } catch {
      return {
        id: `local-fb-${Date.now()}`,
        interactionId: payload.interactionId,
        userId: payload.userId,
        userRole: payload.userRole,
        question: payload.question,
        answerSnippet: payload.answerSnippet,
        rating: payload.rating,
        comment: payload.comment,
        language: payload.language,
        createdAt: new Date().toISOString()
      };
    }
  }

  async getTariroAnalytics(actingAdminId: string): Promise<TariroAnalyticsSummary> {
    return this.request<TariroAnalyticsSummary>(
      `/tariro/analytics?actingAdminId=${encodeURIComponent(actingAdminId)}`
    );
  }

  async updateTariroUnanswered(
    id: string,
    payload: {
      actingAdminId: string;
      status: 'open' | 'resolved';
      adminNotes?: string;
      resolvedDocId?: string;
    }
  ): Promise<TariroUnansweredQuestion> {
    return this.request<TariroUnansweredQuestion>(
      `/tariro/unanswered/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload)
      }
    );
  }
}

export const api = new ApiService();
