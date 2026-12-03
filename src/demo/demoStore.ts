import {
  AdRequest,
  Announcement,
  AppNotification,
  BuyerRequest,
  BuyerRequestStatus,
  Conversation,
  MediaPost,
  Message,
  Notification,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductCategory,
  PublicAnnouncementMessage,
  Report,
  Review,
  TariroMatchedProduct,
  User
} from '../types';
import {
  DEMO_BUYER_USER_ID,
  DEMO_CART_KEY_PREFIX,
  DEMO_DISMISSED_ANNOUNCEMENTS_KEY,
  DEMO_SESSION_ACTIVE_KEY,
  DEMO_SESSION_ID_KEY,
  DEMO_SESSION_USER_KEY,
  DEMO_STATE_KEY_PREFIX,
  DEMO_TOKEN_PREFIX,
  DEMO_VIEW_STORAGE_KEY,
  isDemoUserId
} from './demoConfig';
import { ALL_DEMO_USERS, DEMO_BUYER_USER } from './demoFarmers';
import {
  DEMO_AD_REQUESTS,
  DEMO_ANNOUNCEMENTS,
  DEMO_CATEGORIES,
  DEMO_POSTS,
  DEMO_PRODUCTS,
  DEMO_PUBLIC_ANNOUNCEMENT_MESSAGES
} from './demoCatalog';
import {
  INITIAL_DEMO_BUYER_REQUESTS,
  INITIAL_DEMO_CONVERSATIONS,
  INITIAL_DEMO_FAVORITES,
  INITIAL_DEMO_MESSAGES,
  INITIAL_DEMO_NOTIFICATIONS,
  INITIAL_DEMO_ORDERS,
  INITIAL_DEMO_REVIEWS
} from './demoActivity';
import { pushNotificationService } from '../services/pushNotificationService';

export interface DemoSandboxState {
  buyerUser: User;
  users: User[];
  categories: ProductCategory[];
  products: Product[];
  orders: Order[];
  reviews: Review[];
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  buyerRequests: BuyerRequest[];
  notifications: Notification[];
  favorites: string[];
  posts: MediaPost[];
  adRequests: AdRequest[];
  announcements: Announcement[];
  publicMessages: PublicAnnouncementMessage[];
  reports: Report[];
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function safeSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // ignore in non-browser/SSR test contexts
  }
  return null;
}

export function createSampleDemoPopDataUrl(reference = 'DEMO-POP-2026', method = 'EcoCash'): string {
  const safeRef = reference.replace(/[<>&"']/g, '');
  const safeMethod = method.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="240">
    <rect width="100%" height="100%" fill="#062B1F"/>
    <rect x="16" y="16" width="428" height="208" rx="16" fill="#F8FAF7"/>
    <text x="34" y="54" font-family="sans-serif" font-size="17" font-weight="bold" fill="#062B1F">SIMULATED ${safeMethod.toUpperCase()} POP (DEMO)</text>
    <text x="34" y="88" font-family="sans-serif" font-size="13" font-weight="bold" fill="#145A38">Reference: ${safeRef}</text>
    <text x="34" y="116" font-family="sans-serif" font-size="13" fill="#2B4338">Sender: Alson (Interactive Demo Buyer • Bulawayo)</text>
    <text x="34" y="144" font-family="sans-serif" font-size="13" fill="#2B4338">Status: Simulated Confirmation Receipt</text>
    <text x="34" y="184" font-family="sans-serif" font-size="11" fill="#64748B">Generated locally inside Demo Sandbox — no real money transferred</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

class DemoSandboxStore {
  private memoryFallback: DemoSandboxState | null = null;
  private listeners: Set<() => void> = new Set();
  private timers: Set<ReturnType<typeof setTimeout>> = new Set();

  public getSessionId(): string {
    const ss = safeSessionStorage();
    if (!ss) return 'mem-session';
    let id = ss.getItem(DEMO_SESSION_ID_KEY);
    if (!id) {
      id = `ds_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      ss.setItem(DEMO_SESSION_ID_KEY, id);
    }
    return id;
  }

  public getCartStorageKey(): string {
    return `${DEMO_CART_KEY_PREFIX}${this.getSessionId()}`;
  }

  private getStateStorageKey(): string {
    return `${DEMO_STATE_KEY_PREFIX}${this.getSessionId()}`;
  }

  public isActive(): boolean {
    const ss = safeSessionStorage();
    if (ss) {
      if (ss.getItem(DEMO_SESSION_ACTIVE_KEY) === 'true') return true;
      const rawUser = ss.getItem(DEMO_SESSION_USER_KEY);
      if (rawUser) {
        try {
          const parsed = JSON.parse(rawUser);
          if (isDemoUserId(parsed?.id)) return true;
        } catch {
          // ignore
        }
      }
      return false;
    }
    return this.memoryFallback !== null;
  }

  private buildInitialState(): DemoSandboxState {
    const buyerUser = deepClone(DEMO_BUYER_USER);
    const users = [buyerUser, ...deepClone(ALL_DEMO_USERS.slice(1))];
    return {
      buyerUser,
      users,
      categories: deepClone(DEMO_CATEGORIES),
      products: deepClone(DEMO_PRODUCTS),
      orders: deepClone(INITIAL_DEMO_ORDERS),
      reviews: deepClone(INITIAL_DEMO_REVIEWS),
      conversations: deepClone(INITIAL_DEMO_CONVERSATIONS),
      messages: deepClone(INITIAL_DEMO_MESSAGES),
      buyerRequests: deepClone(INITIAL_DEMO_BUYER_REQUESTS),
      notifications: deepClone(INITIAL_DEMO_NOTIFICATIONS),
      favorites: deepClone(INITIAL_DEMO_FAVORITES),
      posts: deepClone(DEMO_POSTS),
      adRequests: deepClone(DEMO_AD_REQUESTS),
      announcements: deepClone(DEMO_ANNOUNCEMENTS),
      publicMessages: deepClone(DEMO_PUBLIC_ANNOUNCEMENT_MESSAGES),
      reports: []
    };
  }

  private loadState(): DemoSandboxState {
    const ss = safeSessionStorage();
    if (ss) {
      const key = this.getStateStorageKey();
      const raw = ss.getItem(key);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as DemoSandboxState;
          if (parsed && parsed.buyerUser && Array.isArray(parsed.products)) {
            return parsed;
          }
        } catch {
          // re-seed below
        }
      }
      const fresh = this.buildInitialState();
      this.saveState(fresh);
      return fresh;
    }
    if (!this.memoryFallback) {
      this.memoryFallback = this.buildInitialState();
    }
    return this.memoryFallback;
  }

  private saveState(state: DemoSandboxState) {
    const ss = safeSessionStorage();
    if (ss) {
      try {
        ss.setItem(this.getStateStorageKey(), JSON.stringify(state));
        ss.setItem(DEMO_SESSION_USER_KEY, JSON.stringify(state.buyerUser));
        ss.setItem(DEMO_SESSION_ACTIVE_KEY, 'true');
      } catch (err) {
        console.warn('Demo sessionStorage save warning:', err);
      }
    } else {
      this.memoryFallback = state;
    }
    this.notify();
  }

  private notify() {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.warn('Demo subscriber error:', err);
      }
    });
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private clearAllTimers() {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
  }

  private scheduleTimer(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (this.isActive()) {
        fn();
      }
    }, ms);
    this.timers.add(id);
  }

  public activate(): User {
    this.getSessionId();
    const ss = safeSessionStorage();
    if (ss) {
      ss.setItem(DEMO_SESSION_ACTIVE_KEY, 'true');
    }
    const state = this.loadState();
    this.saveState(state);
    return state.buyerUser;
  }

  public getToken(): string {
    return `${DEMO_TOKEN_PREFIX}${DEMO_BUYER_USER_ID}`;
  }

  public getCurrentBuyer(): User {
    return this.loadState().buyerUser;
  }

  public reset(): User {
    this.clearAllTimers();
    const ss = safeSessionStorage();
    const fresh = this.buildInitialState();
    if (ss) {
      ss.removeItem(this.getCartStorageKey());
      ss.removeItem(DEMO_DISMISSED_ANNOUNCEMENTS_KEY);
      ss.setItem(this.getStateStorageKey(), JSON.stringify(fresh));
      ss.setItem(DEMO_SESSION_USER_KEY, JSON.stringify(fresh.buyerUser));
      ss.setItem(DEMO_SESSION_ACTIVE_KEY, 'true');
    } else {
      this.memoryFallback = fresh;
    }
    this.notify();
    return fresh.buyerUser;
  }

  public deactivate() {
    this.clearAllTimers();
    const ss = safeSessionStorage();
    if (ss) {
      ss.removeItem(this.getStateStorageKey());
      ss.removeItem(this.getCartStorageKey());
      ss.removeItem(DEMO_SESSION_ACTIVE_KEY);
      ss.removeItem(DEMO_SESSION_USER_KEY);
      ss.removeItem(DEMO_VIEW_STORAGE_KEY);
      ss.removeItem(DEMO_DISMISSED_ANNOUNCEMENTS_KEY);
    }
    this.memoryFallback = null;
    this.notify();
  }

  // --- Users ---
  public getUsers(): User[] {
    return this.loadState().users;
  }

  public getUserById(id: string): User | null {
    const state = this.loadState();
    if (id === DEMO_BUYER_USER_ID) return state.buyerUser;
    return state.users.find((u) => u.id === id) || null;
  }

  public updateBuyerProfile(updates: Partial<User>): User {
    const state = this.loadState();
    const nextBuyer: User = {
      ...state.buyerUser,
      ...updates,
      id: DEMO_BUYER_USER_ID,
      role: 'buyer', // never allow elevating demo buyer role
      status: 'active',
      location: {
        ...state.buyerUser.location,
        ...(updates.location || {})
      },
      buyerProfile: {
        ...state.buyerUser.buyerProfile,
        ...(updates.buyerProfile || {})
      }
    };
    state.buyerUser = nextBuyer;
    state.users = state.users.map((u) => (u.id === DEMO_BUYER_USER_ID ? nextBuyer : u));
    this.saveState(state);
    return nextBuyer;
  }

  // --- Categories & Products ---
  public getCategories(): ProductCategory[] {
    const state = this.loadState();
    return state.categories.map((cat) => ({
      ...cat,
      itemCount: state.products.filter((p) => p.category === cat.id).length
    }));
  }

  public getProducts(filters?: {
    search?: string;
    category?: string;
    province?: string;
    city?: string;
    availability?: string;
    organic?: boolean;
    farmerId?: string;
    sortBy?: string;
  }): Product[] {
    let list = [...this.loadState().products];
    if (filters) {
      if (filters.category && filters.category !== 'all') {
        list = list.filter((p) => p.category === filters.category);
      }
      if (filters.province && filters.province !== 'all') {
        list = list.filter((p) => p.location.province === filters.province);
      }
      if (filters.city && filters.city !== 'all') {
        list = list.filter((p) => p.location.city === filters.city);
      }
      if (filters.availability && filters.availability !== 'all') {
        list = list.filter((p) => p.availability === filters.availability);
      }
      if (filters.organic) {
        list = list.filter((p) => p.isOrganic);
      }
      if (filters.farmerId) {
        list = list.filter((p) => p.farmerId === filters.farmerId);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase().trim();
        if (q) {
          list = list.filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q) ||
              p.categoryName.toLowerCase().includes(q) ||
              p.farmName.toLowerCase().includes(q) ||
              p.farmerName.toLowerCase().includes(q) ||
              p.location.city.toLowerCase().includes(q) ||
              p.location.province.toLowerCase().includes(q)
          );
        }
      }
      if (filters.sortBy === 'price_asc') {
        list.sort((a, b) => a.price - b.price);
      } else if (filters.sortBy === 'price_desc') {
        list.sort((a, b) => b.price - a.price);
      } else if (filters.sortBy === 'rating') {
        list.sort((a, b) => b.rating - a.rating);
      } else if (filters.sortBy === 'popular') {
        list.sort((a, b) => b.reviewsCount - a.reviewsCount);
      } else {
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    }
    return list;
  }

  public getProductById(id: string): Product | null {
    return this.loadState().products.find((p) => p.id === id) || null;
  }

  public searchProductsForTariro(query: string, limit = 3): TariroMatchedProduct[] {
    const q = query.toLowerCase().trim();
    const products = this.loadState().products.filter((p) => p.availability !== 'out_of_stock' && p.quantityAvailable > 0);
    if (!q) return [];
    const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
    const scored = products
      .map((p) => {
        const hay = `${p.name} ${p.categoryName} ${p.description} ${p.location.city} ${p.farmName}`.toLowerCase();
        let score = 0;
        if (hay.includes(q)) score += 6;
        for (const tok of tokens) {
          if (hay.includes(tok)) score += 2;
        }
        return { p, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return scored.map(({ p }) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      unit: p.unit,
      farmName: p.farmName,
      farmerName: p.farmerName,
      city: p.location.city,
      province: p.location.province,
      availability: p.availability,
      quantityAvailable: p.quantityAvailable,
      categoryName: p.categoryName,
      image: p.images[0]
    }));
  }

  // --- Favorites ---
  public getFavorites(): string[] {
    return this.loadState().favorites;
  }

  public toggleFavorite(productId: string): string[] {
    const state = this.loadState();
    const exists = state.favorites.includes(productId);
    state.favorites = exists
      ? state.favorites.filter((id) => id !== productId)
      : [productId, ...state.favorites];
    this.saveState(state);
    return state.favorites;
  }

  // --- Orders & Automated Simulated Progression ---
  public getOrders(userId?: string): Order[] {
    const list = this.loadState().orders;
    const filtered = userId
      ? list.filter((o) => o.buyerId === userId || o.farmerId === userId)
      : list;
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public createOrder(payload: Partial<Order> & { items: Order['items'] }): Order {
    const state = this.loadState();
    const buyer = state.buyerUser;
    const farmer = state.users.find((u) => u.id === payload.farmerId);
    const nowIso = new Date().toISOString();
    const orderNum =
      payload.orderNumber ||
      `ORD-DEMO-${Math.floor(1100 + Math.random() * 8800)}`;

    const computedSubtotal =
      payload.subtotalAmount ??
      payload.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const deliveryFee =
      payload.deliveryMethod === 'delivery' ? (payload.deliveryFee ?? 5.0) : 0;
    const totalAmount = payload.totalAmount ?? computedSubtotal + deliveryFee;

    const paymentMethod: PaymentMethod = payload.paymentMethod || 'cash_on_delivery';
    const hasPop = Boolean(payload.proofOfPaymentUrl);
    const paymentStatus: PaymentStatus =
      paymentMethod === 'cash_on_delivery'
        ? 'awaiting_payment'
        : hasPop
          ? 'pending_verification'
          : 'awaiting_payment';

    const newOrder: Order = {
      id: payload.id || `demo-order-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: orderNum,
      checkoutGroupId: payload.checkoutGroupId,
      buyerId: buyer.id,
      buyerName: payload.buyerName || buyer.name,
      buyerPhone: payload.buyerPhone || buyer.phone || '+263 77 410 8820',
      buyerEmail: buyer.email,
      farmerId: payload.farmerId || farmer?.id || 'demo-farmer-1',
      farmerName: payload.farmerName || farmer?.name || 'Simulated Farmer',
      farmName: payload.farmName || farmer?.farmerProfile?.farmName || 'Demo Farm',
      items: payload.items,
      subtotalAmount: computedSubtotal,
      deliveryFee,
      totalAmount,
      status: 'received',
      deliveryMethod: payload.deliveryMethod || 'delivery',
      deliveryAddress:
        payload.deliveryAddress ||
        payload.deliveryLocation?.formattedAddress ||
        buyer.location.address,
      deliveryLocation: payload.deliveryLocation,
      pickupLocation: payload.pickupLocation,
      pickupTimeWindow: payload.pickupTimeWindow,
      pickupInstructions: payload.pickupInstructions,
      paymentMethod,
      paymentStatus,
      proofOfPaymentUrl: payload.proofOfPaymentUrl,
      proofOfPaymentFileName: payload.proofOfPaymentFileName,
      paymentReference: payload.paymentReference,
      paymentSubmittedAt: hasPop ? nowIso : undefined,
      farmerPaymentDetails: payload.farmerPaymentDetails || (farmer?.farmerProfile?.paymentInfo
        ? { ...farmer.farmerProfile.paymentInfo, phone: farmer.phone }
        : undefined),
      buyerNotes: payload.buyerNotes,
      farmerNotes: 'Demo order received — simulated farm dispatch queue active.',
      createdAt: nowIso,
      updatedAt: nowIso,
      statusHistory: [
        {
          status: 'received',
          timestamp: nowIso,
          note:
            paymentStatus === 'pending_verification'
              ? 'Order placed with simulated Proof of Payment submitted.'
              : 'Order received by simulated farm store.'
        }
      ],
      isReviewed: false
    };

    // Deduct ordered stock cleanly inside demo state
    for (const item of newOrder.items) {
      const prod = state.products.find((pr) => pr.id === item.productId);
      if (prod) {
        prod.quantityAvailable = Math.max(0, prod.quantityAvailable - item.quantity);
        if (prod.quantityAvailable === 0) {
          prod.availability = 'out_of_stock';
        } else if (prod.quantityAvailable <= 10) {
          prod.availability = 'low_stock';
        }
      }
    }

    state.orders = [newOrder, ...state.orders];
    state.buyerUser.buyerProfile = {
      ...state.buyerUser.buyerProfile,
      totalOrdersPlaced: (state.buyerUser.buyerProfile?.totalOrdersPlaced || 0) + 1
    };
    this.saveState(state);

    this.pushDemoNotification({
      title: `Order Placed (${newOrder.orderNumber})`,
      message: `${newOrder.farmName} received your demo order ($${newOrder.totalAmount.toFixed(2)}). Simulated status updates will run automatically.`,
      type: 'order',
      link: 'orders',
      metadata: { orderId: newOrder.id, status: 'received' }
    });

    // If COD or electronic POP already attached, launch simulated progression lifecycle
    if (paymentMethod === 'cash_on_delivery' || paymentStatus === 'pending_verification') {
      this.scheduleOrderProgression(newOrder.id);
    }

    return newOrder;
  }

  public submitOrderPayment(
    orderId: string,
    payload: {
      paymentMethod: PaymentMethod;
      paymentStatus?: PaymentStatus;
      proofOfPaymentUrl?: string;
      proofOfPaymentFileName?: string;
      paymentReference?: string;
    }
  ): Order | null {
    const state = this.loadState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return null;

    const nowIso = new Date().toISOString();
    order.paymentMethod = payload.paymentMethod;
    order.paymentStatus = payload.paymentStatus || 'pending_verification';
    order.proofOfPaymentUrl =
      payload.proofOfPaymentUrl ||
      order.proofOfPaymentUrl ||
      createSampleDemoPopDataUrl(payload.paymentReference || order.orderNumber, payload.paymentMethod);
    order.proofOfPaymentFileName = payload.proofOfPaymentFileName || 'simulated-demo-pop.svg';
    order.paymentReference = payload.paymentReference || `DEMO-${order.orderNumber}`;
    order.paymentSubmittedAt = nowIso;
    order.updatedAt = nowIso;

    this.saveState(state);

    this.pushDemoNotification({
      title: `Demo POP Submitted (${order.orderNumber})`,
      message: `${order.farmName} is verifying your simulated ${payload.paymentMethod.replace('_', ' ')} confirmation.`,
      type: 'order',
      link: 'orders',
      metadata: { orderId: order.id }
    });

    this.scheduleOrderProgression(order.id);
    return order;
  }

  public updateOrderStatus(orderId: string, status: OrderStatus, note?: string): Order | null {
    const state = this.loadState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return null;

    const nowIso = new Date().toISOString();
    order.status = status;
    order.updatedAt = nowIso;
    if (note) order.farmerNotes = note;
    if (status === 'done' || status === 'completed') {
      order.completedAt = nowIso;
      if (order.paymentStatus !== 'paid') {
        order.paymentStatus = 'paid';
        order.paymentVerifiedAt = nowIso;
      }
    }
    order.statusHistory = [
      ...(order.statusHistory || []),
      { status, timestamp: nowIso, note }
    ];
    this.saveState(state);
    return order;
  }

  private scheduleOrderProgression(orderId: string) {
    // Stage 1 (+4s): Verify electronic POP if pending & advance received -> packaged
    this.scheduleTimer(() => {
      const state = this.loadState();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || order.status !== 'received') return;
      const nowIso = new Date().toISOString();
      if (order.paymentStatus === 'pending_verification') {
        order.paymentStatus = 'paid';
        order.paymentVerifiedAt = nowIso;
      }
      order.status = 'packaged';
      order.farmerNotes = 'Produce packed, weighed, and sealed in crates (Simulated Update).';
      order.updatedAt = nowIso;
      order.statusHistory = [
        ...(order.statusHistory || []),
        { status: 'packaged', timestamp: nowIso, note: 'Simulated farm team packed your items.' }
      ];
      this.saveState(state);

      this.pushDemoNotification({
        title: `Order Packaged (${order.orderNumber})`,
        message: `${order.farmName} packed your items${order.paymentStatus === 'paid' ? ' & verified demo payment' : ''}.`,
        type: 'order',
        link: 'orders',
        metadata: { orderId: order.id, status: 'packaged' }
      });
    }, 4000);

    // Stage 2 (+8.5s): Advance packaged -> delivering OR ready_for_pickup
    this.scheduleTimer(() => {
      const state = this.loadState();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || order.status !== 'packaged') return;
      const nowIso = new Date().toISOString();
      const nextStatus: OrderStatus =
        order.deliveryMethod === 'pickup' ? 'ready_for_pickup' : 'delivering';
      order.status = nextStatus;
      order.updatedAt = nowIso;
      order.farmerNotes =
        nextStatus === 'ready_for_pickup'
          ? 'Ready at farm dispatch gate for Alson pickup (Simulated Update).'
          : 'AgriDelivery courier departed towards Suburbs, Bulawayo (Simulated Update).';
      order.statusHistory = [
        ...(order.statusHistory || []),
        { status: nextStatus, timestamp: nowIso, note: order.farmerNotes }
      ];
      this.saveState(state);

      this.pushDemoNotification({
        title:
          nextStatus === 'ready_for_pickup'
            ? `Ready for Pickup (${order.orderNumber})`
            : `Out for Delivery (${order.orderNumber})`,
        message:
          nextStatus === 'ready_for_pickup'
            ? `${order.farmName} has your order waiting at farm pickup.`
            : `${order.farmName} courier is on the way to your Bulawayo address.`,
        type: 'order',
        link: 'orders',
        metadata: { orderId: order.id, status: nextStatus }
      });
    }, 8500);

    // Stage 3 (+14s): Advance delivering / ready_for_pickup -> done
    this.scheduleTimer(() => {
      const state = this.loadState();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || (order.status !== 'delivering' && order.status !== 'ready_for_pickup')) return;
      const nowIso = new Date().toISOString();
      order.status = 'done';
      order.completedAt = nowIso;
      order.updatedAt = nowIso;
      order.paymentStatus = 'paid';
      order.paymentVerifiedAt = order.paymentVerifiedAt || nowIso;
      order.farmerNotes = 'Completed & handed over to Alson (Simulated Delivery Complete).';
      order.statusHistory = [
        ...(order.statusHistory || []),
        { status: 'done', timestamp: nowIso, note: 'Order completed — ready for rating.' }
      ];
      this.saveState(state);

      this.pushDemoNotification({
        title: `Order Delivered & Done (${order.orderNumber})`,
        message: `${order.farmName} order completed! You can now leave a 1–5 star review.`,
        type: 'order',
        link: 'orders',
        metadata: { orderId: order.id, status: 'done' }
      });
    }, 14000);
  }

  // --- Reviews ---
  public getReviews(farmerId?: string, productId?: string): Review[] {
    let list = this.loadState().reviews;
    if (farmerId) list = list.filter((r) => r.farmerId === farmerId);
    if (productId) list = list.filter((r) => !r.productId || r.productId === productId);
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public submitReview(input: {
    orderId: string;
    orderNumber?: string;
    productId?: string;
    productName?: string;
    farmerId: string;
    rating: number;
    comment?: string;
  }): Review {
    const state = this.loadState();
    const existing = state.reviews.find((r) => r.orderId === input.orderId);
    if (existing) {
      return existing;
    }

    const labels: Record<number, string> = {
      1: '1 Star - Very Poor',
      2: '2 Stars - Fair',
      3: '3 Stars - Good',
      4: '4 Stars - Very Good',
      5: '5 Stars - Excellent'
    };

    const clamped = Math.max(1, Math.min(5, Math.round(input.rating)));
    const nowIso = new Date().toISOString();
    const review: Review = {
      id: `demo-rev-${Date.now()}`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      productId: input.productId,
      productName: input.productName,
      farmerId: input.farmerId,
      buyerId: state.buyerUser.id,
      buyerName: state.buyerUser.name,
      buyerAvatar: state.buyerUser.avatar,
      rating: clamped,
      ratingLabel: labels[clamped],
      comment: input.comment?.trim() || undefined,
      createdAt: nowIso
    };

    state.reviews = [review, ...state.reviews];
    const order = state.orders.find((o) => o.id === input.orderId);
    if (order) {
      order.isReviewed = true;
      order.rating = clamped;
      order.reviewComment = review.comment;
      order.ratedAt = nowIso;
    }

    // Recalculate farmer rating
    const farmerReviews = state.reviews.filter((r) => r.farmerId === input.farmerId);
    if (farmerReviews.length > 0) {
      const avg = Number(
        (farmerReviews.reduce((s, r) => s + r.rating, 0) / farmerReviews.length).toFixed(1)
      );
      const farmer = state.users.find((u) => u.id === input.farmerId);
      if (farmer?.farmerProfile) {
        farmer.farmerProfile.rating = avg;
        farmer.farmerProfile.totalReviews = farmerReviews.length;
      }
    }

    this.saveState(state);
    return review;
  }

  // --- Notifications ---
  public getNotifications(userId?: string): Notification[] {
    const target = userId || DEMO_BUYER_USER_ID;
    return this.loadState()
      .notifications.filter((n) => n.userId === target)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public pushDemoNotification(
    notif: Omit<Notification, 'id' | 'userId' | 'read' | 'createdAt'> & { userId?: string }
  ): Notification {
    const state = this.loadState();
    const created: AppNotification = {
      id: `demo-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: notif.userId || DEMO_BUYER_USER_ID,
      title: notif.title,
      message: notif.message,
      type: notif.type,
      link: notif.link,
      read: false,
      createdAt: new Date().toISOString(),
      metadata: notif.metadata
    };
    state.notifications = [created, ...state.notifications];
    this.saveState(state);

    if (created.userId === DEMO_BUYER_USER_ID) {
      pushNotificationService.presentRealtimeOrderNotification(created);
    }
    return created;
  }

  public markNotificationRead(id: string) {
    const state = this.loadState();
    state.notifications = state.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    this.saveState(state);
  }

  public markAllNotificationsRead(userId?: string) {
    const target = userId || DEMO_BUYER_USER_ID;
    const state = this.loadState();
    state.notifications = state.notifications.map((n) =>
      n.userId === target ? { ...n, read: true } : n
    );
    this.saveState(state);
  }

  public deleteNotification(id: string) {
    const state = this.loadState();
    state.notifications = state.notifications.filter((n) => n.id !== id);
    this.saveState(state);
  }

  public clearAllNotifications(userId?: string) {
    const target = userId || DEMO_BUYER_USER_ID;
    const state = this.loadState();
    state.notifications = state.notifications.filter((n) => n.userId !== target);
    this.saveState(state);
  }

  // --- Messaging & Simulated Farmer Replies ---
  public getConversations(userId?: string): Conversation[] {
    const uid = userId || DEMO_BUYER_USER_ID;
    return this.loadState()
      .conversations.filter((c) => c.participants.some((p) => p.id === uid))
      .sort(
        (a, b) =>
          new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime()
      );
  }

  public getMessages(conversationId: string): Message[] {
    const list = this.loadState().messages[conversationId] || [];
    return [...list].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }

  public markConversationRead(conversationId: string, userId?: string) {
    const uid = userId || DEMO_BUYER_USER_ID;
    const state = this.loadState();
    const conv = state.conversations.find((c) => c.id === conversationId);
    if (conv) {
      conv.unreadCountFor = { ...(conv.unreadCountFor || {}), [uid]: 0 };
    }
    const msgs = state.messages[conversationId] || [];
    state.messages[conversationId] = msgs.map((m) =>
      m.senderId !== uid ? { ...m, read: true } : m
    );
    this.saveState(state);
  }

  public sendMessage(input: {
    senderId: string;
    receiverId: string;
    content?: string;
    text?: string;
    productId?: string;
    productSnippet?: Message['productSnippet'];
    postReference?: Message['postReference'];
    requestReference?: Message['requestReference'];
    conversationId?: string;
  }): { conversationId: string; message: Message } {
    const cleanContent = String(input.content ?? input.text ?? '').trim();
    const state = this.loadState();
    const buyer = state.buyerUser;
    const farmer = state.users.find((u) => u.id === input.receiverId) || state.users[1];

    let conv = input.conversationId
      ? state.conversations.find((c) => c.id === input.conversationId)
      : state.conversations.find(
          (c) =>
            c.participants.some((p) => p.id === input.senderId) &&
            c.participants.some((p) => p.id === farmer.id)
        );

    const nowIso = new Date().toISOString();
    if (!conv) {
      conv = {
        id: `demo-conv-${Date.now()}`,
        participants: [
          { id: buyer.id, name: buyer.name, role: 'buyer', avatar: buyer.avatar },
          {
            id: farmer.id,
            name: farmer.name,
            role: farmer.role,
            avatar: farmer.avatar,
            farmName: farmer.farmerProfile?.farmName
          }
        ],
        lastMessage: cleanContent,
        lastMessageTime: nowIso,
        unreadCountFor: { [buyer.id]: 0, [farmer.id]: 1 },
        productId: input.productId,
        productName: input.productSnippet?.name || input.postReference?.productName
      };
      state.conversations = [conv, ...state.conversations];
    } else {
      conv.lastMessage = cleanContent;
      conv.lastMessageTime = nowIso;
    }

    const msg: Message = {
      id: `demo-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId: conv.id,
      senderId: buyer.id,
      senderName: buyer.name,
      senderAvatar: buyer.avatar,
      senderRole: 'buyer',
      receiverId: farmer.id,
      receiverName: farmer.name,
      receiverAvatar: farmer.avatar,
      content: cleanContent,
      text: cleanContent,
      createdAt: nowIso,
      read: true,
      productId: input.productId,
      productSnippet: input.productSnippet,
      postReference: input.postReference,
      requestReference: input.requestReference
    };

    const existingMsgs = state.messages[conv.id] || [];
    state.messages[conv.id] = [...existingMsgs, msg];
    this.saveState(state);

    // Schedule contextual Simulated Farmer Reply
    const convId = conv.id;
    const farmerId = farmer.id;
    const promptLower = cleanContent.toLowerCase();
    this.scheduleTimer(() => {
      const current = this.loadState();
      const targetFarmer = current.users.find((u) => u.id === farmerId);
      const targetConv = current.conversations.find((c) => c.id === convId);
      if (!targetFarmer || !targetConv) return;

      const replyBody = this.buildSimulatedFarmerReply(targetFarmer, promptLower, {
        productSnippet: input.productSnippet,
        postReference: input.postReference
      });
      const replyIso = new Date().toISOString();
      const replyMsg: Message = {
        id: `demo-msg-${Date.now()}-sim`,
        conversationId: convId,
        senderId: targetFarmer.id,
        senderName: targetFarmer.name,
        senderAvatar: targetFarmer.avatar,
        senderRole: targetFarmer.role,
        receiverId: DEMO_BUYER_USER_ID,
        receiverName: 'Alson',
        content: replyBody,
        text: replyBody,
        createdAt: replyIso,
        read: false
      };

      current.messages[convId] = [...(current.messages[convId] || []), replyMsg];
      targetConv.lastMessage = replyBody;
      targetConv.lastMessageTime = replyIso;
      targetConv.unreadCountFor = {
        ...(targetConv.unreadCountFor || {}),
        [DEMO_BUYER_USER_ID]: (targetConv.unreadCountFor?.[DEMO_BUYER_USER_ID] || 0) + 1
      };
      this.saveState(current);

      this.pushDemoNotification({
        title: `Message from ${targetFarmer.name}`,
        message: replyBody,
        type: 'message',
        link: 'messages',
        metadata: { conversationId: convId }
      });
    }, 1100);

    return { conversationId: conv.id, message: msg };
  }

  private buildSimulatedFarmerReply(
    farmer: User,
    lowerPrompt: string,
    input: { productSnippet?: Message['productSnippet']; postReference?: Message['postReference'] }
  ): string {
    const farmName = farmer.farmerProfile?.farmName || farmer.name;
    const city = farmer.location.city;
    const productHint =
      input.productSnippet?.name || input.postReference?.productName;

    if (lowerPrompt.includes('price') || lowerPrompt.includes('discount') || lowerPrompt.includes('bulk')) {
      return `[Simulated Farmer Reply] Thank you Alson! At ${farmName} (${city}), bulk orders receive priority packing and farm-gate pricing. You can add directly to your cart or confirm quantity in Checkout.`;
    }
    if (lowerPrompt.includes('deliver') || lowerPrompt.includes('bulawayo') || lowerPrompt.includes('pickup')) {
      return `[Simulated Farmer Reply] Hi Alson — ${farmName} dispatches daily into Bulawayo ($5 flat delivery) or welcomes free collection in ${city}: ${farmer.farmerProfile?.pickupInstructions || 'gate open 08:00–17:00'}.`;
    }
    if (lowerPrompt.includes('ecocash') || lowerPrompt.includes('pay') || lowerPrompt.includes('pop')) {
      return `[Simulated Farmer Reply] Yes! We accept Cash on Delivery as well as EcoCash (${farmer.farmerProfile?.paymentInfo?.ecocash || 'demo number'}) or Bank Transfer during demo checkout.`;
    }
    if (productHint) {
      return `[Simulated Farmer Reply] Hello Alson! Our ${productHint} at ${farmName} (${city}) is freshly graded and in stock today. Let us know how many units you need!`;
    }
    return `[Simulated Farmer Reply] Mhoro / Sawubona Alson! Thanks for messaging ${farmName} in ${city}. Our fresh harvest is ready for delivery to Suburbs, Bulawayo or farm collection.`;
  }

  // --- Buyer Requests ---
  public getBuyerRequests(): BuyerRequest[] {
    return [...this.loadState().buyerRequests].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public createBuyerRequest(input: Partial<BuyerRequest>): BuyerRequest {
    const state = this.loadState();
    const nowIso = new Date().toISOString();
    const created: BuyerRequest = {
      id: `demo-req-${Date.now()}`,
      buyerId: state.buyerUser.id,
      buyerName: state.buyerUser.name,
      buyerAvatar: state.buyerUser.avatar,
      buyerPhone: input.buyerPhone || state.buyerUser.phone,
      productName: input.productName || 'Farm Produce Request',
      category: input.category || 'cat-veg',
      categoryName: input.categoryName || 'Vegetables',
      description: input.description || '',
      quantityRequired: input.quantityRequired || '10 units',
      preferredPrice: input.preferredPrice,
      budgetCurrency: input.budgetCurrency || 'USD',
      budgetNotes: input.budgetNotes,
      location: input.location || 'Bulawayo',
      requiredDate: input.requiredDate,
      notes: input.notes,
      referenceImages: input.referenceImages,
      status: 'open',
      respondedFarmerIds: [],
      responseCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    state.buyerRequests = [created, ...state.buyerRequests];
    this.saveState(state);

    // Simulated nearby farmer response after 2.6 seconds
    this.scheduleTimer(() => {
      const current = this.loadState();
      const targetReq = current.buyerRequests.find((r) => r.id === created.id);
      if (!targetReq || targetReq.status === 'cancelled') return;

      const matchingFarmer =
        current.users.find(
          (u) => u.id !== DEMO_BUYER_USER_ID && u.location.city === 'Bulawayo'
        ) || current.users[1];

      targetReq.respondedFarmerIds = [matchingFarmer.id];
      targetReq.responseCount = 1;
      targetReq.status = 'in_discussion';
      targetReq.updatedAt = new Date().toISOString();
      this.saveState(current);

      this.pushDemoNotification({
        title: `Farmer Responded to Your Request`,
        message: `${matchingFarmer.farmerProfile?.farmName || matchingFarmer.name} offered stock for "${targetReq.productName}".`,
        type: 'request',
        link: 'requests',
        metadata: { requestId: targetReq.id }
      });
    }, 2600);

    return created;
  }

  public updateBuyerRequestStatus(id: string, status: BuyerRequestStatus) {
    const state = this.loadState();
    const req = state.buyerRequests.find((r) => r.id === id);
    if (!req) return;
    req.status = status;
    req.updatedAt = new Date().toISOString();
    if (status === 'handled') req.handledAt = req.updatedAt;
    this.saveState(state);
  }

  public deleteBuyerRequest(id: string) {
    const state = this.loadState();
    state.buyerRequests = state.buyerRequests.filter((r) => r.id !== id);
    this.saveState(state);
  }

  // --- Community Showcase Posts ---
  public getPosts(): MediaPost[] {
    return [...this.loadState().posts].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public togglePostLike(postId: string, userId = DEMO_BUYER_USER_ID) {
    const state = this.loadState();
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;
    const liked = post.likedBy.includes(userId);
    post.likedBy = liked
      ? post.likedBy.filter((id) => id !== userId)
      : [...post.likedBy, userId];
    post.likesCount = Math.max(0, post.likesCount + (liked ? -1 : 1));
    this.saveState(state);
  }

  public incrementPostQuote(postId: string) {
    const state = this.loadState();
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;
    post.quoteRequestsCount = (post.quoteRequestsCount || 0) + 1;
    this.saveState(state);
  }

  // --- Hot Deals (AdRequests) ---
  public getAdRequests(): AdRequest[] {
    return this.loadState().adRequests;
  }

  // --- Announcements & Public Announcements Chat ---
  public getAnnouncements(role?: string): Announcement[] {
    return this.loadState().announcements.filter(
      (a) =>
        a.active &&
        (a.targetAudience === 'all' ||
          (role === 'buyer' && a.targetAudience === 'buyers'))
    );
  }

  public getPublicMessages(): PublicAnnouncementMessage[] {
    return this.loadState().publicMessages;
  }

  public reactToAnnouncement(id: string, emoji: string) {
    const state = this.loadState();
    const ann = state.announcements.find((a) => a.id === id);
    if (ann) {
      ann.reactions = { ...(ann.reactions || {}), [emoji]: ((ann.reactions?.[emoji] || 0) + 1) };
      ann.likesCount = (ann.likesCount || 0) + 1;
    }
    const pub = state.publicMessages.find((m) => m.id === id);
    if (pub) {
      const uid = state.buyerUser.id;
      const already = pub.likedBy?.includes(uid);
      pub.likedBy = already
        ? (pub.likedBy || []).filter((i) => i !== uid)
        : [...(pub.likedBy || []), uid];
      pub.likesCount = Math.max(0, (pub.likesCount || 0) + (already ? -1 : 1));
    }
    this.saveState(state);
  }

  // --- Reports ---
  public createReport(input: Partial<Report>): Report {
    const state = this.loadState();
    const report: Report = {
      id: `demo-report-${Date.now()}`,
      reporterId: state.buyerUser.id,
      reporterName: state.buyerUser.name,
      targetId: input.targetId,
      reportedItemId: input.reportedItemId || input.targetId,
      itemType: input.itemType || 'product',
      itemTitle: input.itemTitle || 'Listing',
      reason: input.reason || 'other',
      description: input.description || '',
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    state.reports = [report, ...state.reports];
    this.saveState(state);
    return report;
  }
}

export const demoStore = new DemoSandboxStore();
