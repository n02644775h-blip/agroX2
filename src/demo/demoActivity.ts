import {
  BuyerRequest,
  Conversation,
  Message,
  Notification,
  Order,
  Review
} from '../types';
import { DEMO_BUYER_USER_ID } from './demoConfig';
import { DEMO_BUYER_USER, DEMO_FARMERS } from './demoFarmers';
import { DEMO_PRODUCTS } from './demoCatalog';

const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 86400_000).toISOString();

const p = (idx: number) => DEMO_PRODUCTS[idx];
const f = (idx: number) => DEMO_FARMERS[idx];

export const INITIAL_DEMO_FAVORITES: string[] = [
  p(0).id,  // Greenhouse Roma Tomatoes (Bulawayo)
  p(5).id,  // Farm-Fresh Brown Eggs (Bulawayo)
  p(7).id,  // Lucerne Hay Bales (Bulawayo)
  p(10).id, // Washed Amethyst Potatoes (Umguza)
  p(23).id, // Wild Mopane Forest Honey (Matobo)
  p(60).id  // Vumba Hass Avocados (Mutare)
];

export const INITIAL_DEMO_ORDERS: Order[] = [
  // 1. Received (Delivery, Cash on Delivery)
  {
    id: 'demo-order-1',
    orderNumber: 'ORD-DEMO-1001',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(0).id,
    farmerName: f(0).name,
    farmName: f(0).farmerProfile!.farmName,
    items: [
      {
        productId: p(0).id,
        productName: p(0).name,
        productImage: p(0).images[0],
        farmerId: f(0).id,
        price: p(0).price,
        unit: p(0).unit,
        quantity: 10,
        subtotal: 14.5
      },
      {
        productId: p(2).id,
        productName: p(2).name,
        productImage: p(2).images[0],
        farmerId: f(0).id,
        price: p(2).price,
        unit: p(2).unit,
        quantity: 6,
        subtotal: 4.5
      }
    ],
    subtotalAmount: 19.0,
    deliveryFee: 5.0,
    totalAmount: 24.0,
    status: 'received',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    deliveryLocation: {
      mode: 'manual',
      street: '18 Leopold Takawira Ave',
      suburb: 'Suburbs',
      city: 'Bulawayo',
      formattedAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
      instructions: 'Call Alson at main gate'
    },
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'awaiting_payment',
    farmerPaymentDetails: {
      ecocash: f(0).farmerProfile!.paymentInfo?.ecocash,
      onemoney: f(0).farmerProfile!.paymentInfo?.onemoney,
      bankAccount: f(0).farmerProfile!.paymentInfo?.bankAccount,
      phone: f(0).phone
    },
    buyerNotes: 'Please select firm tomatoes for slicing.',
    farmerNotes: 'Order logged for morning crate harvest.',
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(2),
    statusHistory: [
      { status: 'received', timestamp: hoursAgo(2), note: 'Demo order received by farm team.' }
    ]
  },

  // 2. Packaged (Delivery, EcoCash Pending Farmer Verification with simulated POP)
  {
    id: 'demo-order-2',
    orderNumber: 'ORD-DEMO-1002',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(3).id,
    farmerName: f(3).name,
    farmName: f(3).farmerProfile!.farmName,
    items: [
      {
        productId: p(10).id,
        productName: p(10).name,
        productImage: p(10).images[0],
        farmerId: f(3).id,
        price: p(10).price,
        unit: p(10).unit,
        quantity: 2,
        subtotal: 23.0
      },
      {
        productId: p(11).id,
        productName: p(11).name,
        productImage: p(11).images[0],
        farmerId: f(3).id,
        price: p(11).price,
        unit: p(11).unit,
        quantity: 1,
        subtotal: 7.2
      }
    ],
    subtotalAmount: 30.2,
    deliveryFee: 5.0,
    totalAmount: 35.2,
    status: 'packaged',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    deliveryLocation: {
      mode: 'gps',
      lat: -20.159,
      lng: 28.594,
      formattedAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo'
    },
    paymentMethod: 'ecocash',
    paymentStatus: 'pending_verification',
    paymentReference: 'DEMO-ECOCASH-88412',
    proofOfPaymentFileName: 'demo-ecocash-receipt.svg',
    proofOfPaymentUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><rect width="100%" height="100%" fill="#062B1F"/><rect x="16" y="16" width="388" height="188" rx="14" fill="#F8FAF7"/><text x="34" y="54" font-family="sans-serif" font-size="18" font-weight="bold" fill="#062B1F">SIMULATED ECOCASH RECEIPT (DEMO)</text><text x="34" y="88" font-family="sans-serif" font-size="13" fill="#145A38">Ref: DEMO-ECOCASH-88412</text><text x="34" y="114" font-family="sans-serif" font-size="13" fill="#2B4338">Paid By: Alson (Demo Buyer)</text><text x="34" y="140" font-family="sans-serif" font-size="13" fill="#2B4338">Amount: $35.20 USD (Simulated)</text><text x="34" y="172" font-family="sans-serif" font-size="11" fill="#64748B">Non-financial demonstration confirmation</text></svg>'
      ),
    paymentSubmittedAt: hoursAgo(6),
    farmerPaymentDetails: {
      ecocash: f(3).farmerProfile!.paymentInfo?.ecocash,
      onemoney: f(3).farmerProfile!.paymentInfo?.onemoney,
      bankAccount: f(3).farmerProfile!.paymentInfo?.bankAccount,
      phone: f(3).phone
    },
    farmerNotes: 'Washed pockets weighed & tagged for Bulawayo morning shuttle.',
    createdAt: hoursAgo(8),
    updatedAt: hoursAgo(3),
    statusHistory: [
      { status: 'received', timestamp: hoursAgo(8), note: 'Order logged at Umguza Packhouse.' },
      { status: 'packaged', timestamp: hoursAgo(3), note: 'Produce washed, graded, and sealed in mesh bags.' }
    ]
  },

  // 3. Delivering (Delivery, Paid)
  {
    id: 'demo-order-3',
    orderNumber: 'ORD-DEMO-1003',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(1).id,
    farmerName: f(1).name,
    farmName: f(1).farmerProfile!.farmName,
    items: [
      {
        productId: p(4).id,
        productName: p(4).name,
        productImage: p(4).images[0],
        farmerId: f(1).id,
        price: p(4).price,
        unit: p(4).unit,
        quantity: 4,
        subtotal: 25.0
      },
      {
        productId: p(5).id,
        productName: p(5).name,
        productImage: p(5).images[0],
        farmerId: f(1).id,
        price: p(5).price,
        unit: p(5).unit,
        quantity: 2,
        subtotal: 8.8
      }
    ],
    subtotalAmount: 33.8,
    deliveryFee: 5.0,
    totalAmount: 38.8,
    status: 'delivering',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    deliveryLocation: {
      mode: 'manual',
      street: '18 Leopold Takawira Ave',
      suburb: 'Suburbs',
      city: 'Bulawayo',
      formattedAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo'
    },
    paymentMethod: 'ecocash',
    paymentStatus: 'paid',
    paymentReference: 'DEMO-ECOCASH-55201',
    paymentSubmittedAt: daysAgo(1),
    paymentVerifiedAt: hoursAgo(12),
    farmerNotes: 'Chilled van departed Waterford — ETA 25 mins.',
    createdAt: daysAgo(1),
    updatedAt: hoursAgo(1),
    statusHistory: [
      { status: 'received', timestamp: daysAgo(1), note: 'Order confirmed.' },
      { status: 'packaged', timestamp: hoursAgo(10), note: 'Chilled birds and egg trays packed.' },
      { status: 'delivering', timestamp: hoursAgo(1), note: 'Courier van en route to Suburbs, Bulawayo.' }
    ]
  },

  // 4. Ready for Pickup (Pickup at farm, Paid via OneMoney)
  {
    id: 'demo-order-4',
    orderNumber: 'ORD-DEMO-1004',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(2).id,
    farmerName: f(2).name,
    farmName: f(2).farmerProfile!.farmName,
    items: [
      {
        productId: p(7).id,
        productName: p(7).name,
        productImage: p(7).images[0],
        farmerId: f(2).id,
        price: p(7).price,
        unit: p(7).unit,
        quantity: 10,
        subtotal: 92.0
      }
    ],
    subtotalAmount: 92.0,
    deliveryFee: 0,
    totalAmount: 92.0,
    status: 'ready_for_pickup',
    deliveryMethod: 'pickup',
    pickupLocation: {
      farmName: f(2).farmerProfile!.farmName,
      address: f(2).farmerProfile!.address || f(2).location.address || '',
      city: f(2).location.city,
      province: f(2).location.province,
      instructions: f(2).farmerProfile!.pickupInstructions,
      phone: f(2).phone
    },
    pickupTimeWindow: 'Today 09:00 – 16:30',
    pickupInstructions: f(2).farmerProfile!.pickupInstructions,
    paymentMethod: 'onemoney',
    paymentStatus: 'paid',
    paymentReference: 'DEMO-OM-30119',
    paymentSubmittedAt: daysAgo(1),
    paymentVerifiedAt: hoursAgo(18),
    farmerNotes: '10 prime lucerne bales stacked on loading bay 2.',
    createdAt: daysAgo(1),
    updatedAt: hoursAgo(4),
    statusHistory: [
      { status: 'received', timestamp: daysAgo(1), note: 'Order logged at Kensington Depot.' },
      { status: 'packaged', timestamp: hoursAgo(16), note: 'Bales weighed & moisture checked.' },
      { status: 'ready_for_pickup', timestamp: hoursAgo(4), note: 'Ready at Kensington Weighbridge Gate.' }
    ]
  },

  // 5. Done & UNREVIEWED (so Alson can immediately test "Rate Order"!)
  {
    id: 'demo-order-5',
    orderNumber: 'ORD-DEMO-1005',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(7).id,
    farmerName: f(7).name,
    farmName: f(7).farmerProfile!.farmName,
    items: [
      {
        productId: p(23).id,
        productName: p(23).name,
        productImage: p(23).images[0],
        farmerId: f(7).id,
        price: p(23).price,
        unit: p(23).unit,
        quantity: 2,
        subtotal: 17.0
      },
      {
        productId: p(24).id,
        productName: p(24).name,
        productImage: p(24).images[0],
        farmerId: f(7).id,
        price: p(24).price,
        unit: p(24).unit,
        quantity: 1,
        subtotal: 25.0
      }
    ],
    subtotalAmount: 42.0,
    deliveryFee: 5.0,
    totalAmount: 47.0,
    status: 'done',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'paid',
    completedAt: daysAgo(2),
    isReviewed: false,
    farmerNotes: 'Thank you for supporting Matobo cooperative growers!',
    createdAt: daysAgo(4),
    updatedAt: daysAgo(2),
    statusHistory: [
      { status: 'received', timestamp: daysAgo(4), note: 'Order placed.' },
      { status: 'packaged', timestamp: daysAgo(3), note: 'Sealed glass honey jars and 50kg sorghum sack prepared.' },
      { status: 'delivering', timestamp: daysAgo(2.5), note: 'Dispatched via Matopos-Bulawayo courier.' },
      { status: 'done', timestamp: daysAgo(2), note: 'Delivered & signed by Alson.' }
    ]
  },

  // 6. Done & REVIEWED (shows completed review & star badge)
  {
    id: 'demo-order-6',
    orderNumber: 'ORD-DEMO-1006',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(19).id,
    farmerName: f(19).name,
    farmName: f(19).farmerProfile!.farmName,
    items: [
      {
        productId: p(60).id,
        productName: p(60).name,
        productImage: p(60).images[0],
        farmerId: f(19).id,
        price: p(60).price,
        unit: p(60).unit,
        quantity: 2,
        subtotal: 18.0
      }
    ],
    subtotalAmount: 18.0,
    deliveryFee: 5.0,
    totalAmount: 23.0,
    status: 'done',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    paymentMethod: 'ecocash',
    paymentStatus: 'paid',
    paymentReference: 'DEMO-ECOCASH-19200',
    completedAt: daysAgo(6),
    isReviewed: true,
    rating: 5,
    reviewComment: 'Rich creamy Vumba avocados arrived well-protected and ripened evenly.',
    ratedAt: daysAgo(5),
    createdAt: daysAgo(8),
    updatedAt: daysAgo(5),
    statusHistory: [
      { status: 'received', timestamp: daysAgo(8) },
      { status: 'packaged', timestamp: daysAgo(7) },
      { status: 'delivering', timestamp: daysAgo(6.5) },
      { status: 'done', timestamp: daysAgo(6) }
    ]
  },

  // 7. Received — Awaiting Buyer POP Submission (so visitor can also test uploading/simulating POP on an open order!)
  {
    id: 'demo-order-7',
    orderNumber: 'ORD-DEMO-1007',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: DEMO_BUYER_USER.name,
    buyerPhone: DEMO_BUYER_USER.phone || '+263 77 410 8820',
    buyerEmail: DEMO_BUYER_USER.email,
    farmerId: f(17).id,
    farmerName: f(17).name,
    farmName: f(17).farmerProfile!.farmName,
    items: [
      {
        productId: p(53).id,
        productName: p(53).name,
        productImage: p(53).images[0],
        farmerId: f(17).id,
        price: p(53).price,
        unit: p(53).unit,
        quantity: 2,
        subtotal: 77.0
      }
    ],
    subtotalAmount: 77.0,
    deliveryFee: 5.0,
    totalAmount: 82.0,
    status: 'received',
    deliveryMethod: 'delivery',
    deliveryAddress: '18 Leopold Takawira Ave, Suburbs, Bulawayo',
    paymentMethod: 'bank_transfer',
    paymentStatus: 'awaiting_payment',
    farmerPaymentDetails: {
      ecocash: f(17).farmerProfile!.paymentInfo?.ecocash,
      onemoney: f(17).farmerProfile!.paymentInfo?.onemoney,
      bankAccount: f(17).farmerProfile!.paymentInfo?.bankAccount,
      phone: f(17).phone
    },
    buyerNotes: 'Reserve 2 bags Compound D pending demo POP submission.',
    createdAt: hoursAgo(1),
    updatedAt: hoursAgo(1),
    statusHistory: [
      { status: 'received', timestamp: hoursAgo(1), note: 'Awaiting simulated Proof of Payment submission.' }
    ]
  }
];

export const INITIAL_DEMO_REVIEWS: Review[] = [
  {
    id: 'demo-rev-1',
    orderId: 'demo-order-6',
    orderNumber: 'ORD-DEMO-1006',
    productId: p(60).id,
    productName: p(60).name,
    farmerId: f(19).id,
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: 'Alson',
    buyerAvatar: DEMO_BUYER_USER.avatar,
    rating: 5,
    ratingLabel: '5 Stars - Excellent',
    comment: 'Rich creamy Vumba avocados arrived well-protected and ripened evenly.',
    createdAt: daysAgo(5),
    farmerResponse: 'Thank you Alson! Glad our Vumba valley harvest reached Bulawayo in great shape.'
  },
  {
    id: 'demo-rev-2',
    orderId: 'demo-ext-order-1',
    orderNumber: 'ORD-9821',
    productId: p(0).id,
    productName: p(0).name,
    farmerId: f(0).id,
    buyerId: 'buyer-sample-1',
    buyerName: 'Rudo Mupanduki',
    buyerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
    rating: 5,
    ratingLabel: '5 Stars - Excellent',
    comment: 'Crisp Roma tomatoes picked the exact morning of delivery. Consistent crate weights.',
    createdAt: daysAgo(7)
  },
  {
    id: 'demo-rev-3',
    orderId: 'demo-ext-order-2',
    orderNumber: 'ORD-9834',
    productId: p(4).id,
    productName: p(4).name,
    farmerId: f(1).id,
    buyerId: 'buyer-sample-2',
    buyerName: 'Bongani Sibanda',
    buyerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=400',
    rating: 5,
    ratingLabel: '5 Stars - Excellent',
    comment: 'Clean chilled broilers and zero cracked egg trays on arrival in Suburbs.',
    createdAt: daysAgo(4)
  },
  {
    id: 'demo-rev-4',
    orderId: 'demo-ext-order-3',
    orderNumber: 'ORD-9850',
    productId: p(7).id,
    productName: p(7).name,
    farmerId: f(2).id,
    buyerId: 'buyer-sample-3',
    buyerName: 'Mandla Nkomo',
    buyerAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=400',
    rating: 5,
    ratingLabel: '5 Stars - Excellent',
    comment: 'High leaf retention in the Kensington lucerne bales. Zero dust or mold.',
    createdAt: daysAgo(9)
  },
  {
    id: 'demo-rev-5',
    orderId: 'demo-ext-order-4',
    orderNumber: 'ORD-9861',
    productId: p(10).id,
    productName: p(10).name,
    farmerId: f(3).id,
    buyerId: 'buyer-sample-4',
    buyerName: 'Sithabile Phiri',
    buyerAvatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&q=80&w=400',
    rating: 5,
    ratingLabel: '5 Stars - Excellent',
    comment: 'Umguza washed potatoes are spotless and cook up crisp.',
    createdAt: daysAgo(6)
  }
];

export const INITIAL_DEMO_CONVERSATIONS: Conversation[] = [
  {
    id: 'demo-conv-1',
    participants: [
      { id: DEMO_BUYER_USER_ID, name: 'Alson', role: 'buyer', avatar: DEMO_BUYER_USER.avatar },
      { id: f(0).id, name: f(0).name, role: f(0).role, avatar: f(0).avatar, farmName: f(0).farmerProfile!.farmName }
    ],
    lastMessage: '[Simulated Farmer] Morning Alson! Your 10kg Roma tomatoes and spinach are freshly harvested for ORD-DEMO-1001.',
    lastMessageTime: hoursAgo(1.5),
    unreadCountFor: { [DEMO_BUYER_USER_ID]: 1, [f(0).id]: 0 },
    productId: p(0).id,
    productName: p(0).name
  },
  {
    id: 'demo-conv-2',
    participants: [
      { id: DEMO_BUYER_USER_ID, name: 'Alson', role: 'buyer', avatar: DEMO_BUYER_USER.avatar },
      { id: f(2).id, name: f(2).name, role: f(2).role, avatar: f(2).avatar, farmName: f(2).farmerProfile!.farmName }
    ],
    lastMessage: '[Simulated Farmer] Loading bay 2 in Kensington has your 10 lucerne bales ready anytime before 16:30.',
    lastMessageTime: hoursAgo(3.8),
    unreadCountFor: { [DEMO_BUYER_USER_ID]: 1, [f(2).id]: 0 },
    productId: p(7).id,
    productName: p(7).name
  },
  {
    id: 'demo-conv-3',
    participants: [
      { id: DEMO_BUYER_USER_ID, name: 'Alson', role: 'buyer', avatar: DEMO_BUYER_USER.avatar },
      { id: f(3).id, name: f(3).name, role: f(3).role, avatar: f(3).avatar, farmName: f(3).farmerProfile!.farmName }
    ],
    lastMessage: '[Simulated Farmer] Received your demo POP for the Umguza potatoes & onions — packing onto the morning truck now.',
    lastMessageTime: hoursAgo(5),
    unreadCountFor: { [DEMO_BUYER_USER_ID]: 0, [f(3).id]: 0 },
    productId: p(10).id,
    productName: p(10).name
  },
  {
    id: 'demo-conv-4',
    participants: [
      { id: DEMO_BUYER_USER_ID, name: 'Alson', role: 'buyer', avatar: DEMO_BUYER_USER.avatar },
      { id: f(12).id, name: f(12).name, role: f(12).role, avatar: f(12).avatar, farmName: f(12).farmerProfile!.farmName }
    ],
    lastMessage: '[Simulated Farmer] Yes! Our Esigodini roadrunners are fully vaccinated and can be picked up live or dressed.',
    lastMessageTime: daysAgo(1),
    unreadCountFor: { [DEMO_BUYER_USER_ID]: 0, [f(12).id]: 0 },
    productId: p(39).id,
    productName: p(39).name
  }
];

export const INITIAL_DEMO_MESSAGES: Record<string, Message[]> = {
  'demo-conv-1': [
    {
      id: 'demo-msg-101',
      conversationId: 'demo-conv-1',
      senderId: DEMO_BUYER_USER_ID,
      senderName: 'Alson',
      senderAvatar: DEMO_BUYER_USER.avatar,
      senderRole: 'buyer',
      receiverId: f(0).id,
      receiverName: f(0).name,
      content: 'Hi Nkosana, are your Roma tomatoes firm enough for delivery to Suburbs today?',
      text: 'Hi Nkosana, are your Roma tomatoes firm enough for delivery to Suburbs today?',
      createdAt: hoursAgo(2.2),
      read: true,
      productId: p(0).id,
      productSnippet: { name: p(0).name, price: p(0).price, unit: p(0).unit, image: p(0).images[0] }
    },
    {
      id: 'demo-msg-102',
      conversationId: 'demo-conv-1',
      senderId: f(0).id,
      senderName: f(0).name,
      senderAvatar: f(0).avatar,
      senderRole: f(0).role,
      receiverId: DEMO_BUYER_USER_ID,
      receiverName: 'Alson',
      content: '[Simulated Farmer] Morning Alson! Your 10kg Roma tomatoes and spinach are freshly harvested for ORD-DEMO-1001.',
      text: '[Simulated Farmer] Morning Alson! Your 10kg Roma tomatoes and spinach are freshly harvested for ORD-DEMO-1001.',
      createdAt: hoursAgo(1.5),
      read: false
    }
  ],
  'demo-conv-2': [
    {
      id: 'demo-msg-201',
      conversationId: 'demo-conv-2',
      senderId: DEMO_BUYER_USER_ID,
      senderName: 'Alson',
      senderAvatar: DEMO_BUYER_USER.avatar,
      senderRole: 'buyer',
      receiverId: f(2).id,
      receiverName: f(2).name,
      content: 'Hello Mthokozisi, I booked 10 lucerne hay bales for farm pickup. What time is the gate open?',
      text: 'Hello Mthokozisi, I booked 10 lucerne hay bales for farm pickup. What time is the gate open?',
      createdAt: hoursAgo(5),
      read: true,
      productId: p(7).id
    },
    {
      id: 'demo-msg-202',
      conversationId: 'demo-conv-2',
      senderId: f(2).id,
      senderName: f(2).name,
      senderAvatar: f(2).avatar,
      senderRole: f(2).role,
      receiverId: DEMO_BUYER_USER_ID,
      receiverName: 'Alson',
      content: '[Simulated Farmer] Loading bay 2 in Kensington has your 10 lucerne bales ready anytime before 16:30.',
      text: '[Simulated Farmer] Loading bay 2 in Kensington has your 10 lucerne bales ready anytime before 16:30.',
      createdAt: hoursAgo(3.8),
      read: false
    }
  ],
  'demo-conv-3': [
    {
      id: 'demo-msg-301',
      conversationId: 'demo-conv-3',
      senderId: DEMO_BUYER_USER_ID,
      senderName: 'Alson',
      senderAvatar: DEMO_BUYER_USER.avatar,
      senderRole: 'buyer',
      receiverId: f(3).id,
      receiverName: f(3).name,
      content: 'Uploaded my demo EcoCash POP for the 2 pockets of washed Amethyst potatoes.',
      text: 'Uploaded my demo EcoCash POP for the 2 pockets of washed Amethyst potatoes.',
      createdAt: hoursAgo(6),
      read: true
    },
    {
      id: 'demo-msg-302',
      conversationId: 'demo-conv-3',
      senderId: f(3).id,
      senderName: f(3).name,
      senderAvatar: f(3).avatar,
      senderRole: f(3).role,
      receiverId: DEMO_BUYER_USER_ID,
      receiverName: 'Alson',
      content: '[Simulated Farmer] Received your demo POP for the Umguza potatoes & onions — packing onto the morning truck now.',
      text: '[Simulated Farmer] Received your demo POP for the Umguza potatoes & onions — packing onto the morning truck now.',
      createdAt: hoursAgo(5),
      read: true
    }
  ],
  'demo-conv-4': [
    {
      id: 'demo-msg-401',
      conversationId: 'demo-conv-4',
      senderId: DEMO_BUYER_USER_ID,
      senderName: 'Alson',
      senderAvatar: DEMO_BUYER_USER.avatar,
      senderRole: 'buyer',
      receiverId: f(12).id,
      receiverName: f(12).name,
      content: 'Hi Nomusa, following up on my buyer request — do you supply live roadrunners in Esigodini?',
      text: 'Hi Nomusa, following up on my buyer request — do you supply live roadrunners in Esigodini?',
      createdAt: daysAgo(1.2),
      read: true
    },
    {
      id: 'demo-msg-402',
      conversationId: 'demo-conv-4',
      senderId: f(12).id,
      senderName: f(12).name,
      senderAvatar: f(12).avatar,
      senderRole: f(12).role,
      receiverId: DEMO_BUYER_USER_ID,
      receiverName: 'Alson',
      content: '[Simulated Farmer] Yes! Our Esigodini roadrunners are fully vaccinated and can be picked up live or dressed.',
      text: '[Simulated Farmer] Yes! Our Esigodini roadrunners are fully vaccinated and can be picked up live or dressed.',
      createdAt: daysAgo(1),
      read: true
    }
  ]
};

export const INITIAL_DEMO_BUYER_REQUESTS: BuyerRequest[] = [
  {
    id: 'demo-req-1',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: 'Alson',
    buyerAvatar: DEMO_BUYER_USER.avatar,
    buyerPhone: DEMO_BUYER_USER.phone,
    productName: 'Greenhouse Grade A Roma Tomatoes (Weekly Supply)',
    category: 'cat-veg',
    categoryName: 'Vegetables',
    description: 'Looking for reliable weekly supply of firm Grade A Roma tomatoes delivered to Suburbs, Bulawayo every Tuesday.',
    quantityRequired: '40 kg per week',
    preferredPrice: 1.4,
    budgetCurrency: 'USD',
    budgetNotes: 'Prefer drip-irrigated Bulawayo or Umguza growers',
    location: 'Bulawayo, Suburbs',
    requiredDate: new Date(now + 4 * 86400_000).toISOString().split('T')[0],
    status: 'in_discussion',
    respondedFarmerIds: [f(0).id, f(3).id],
    responseCount: 2,
    createdAt: daysAgo(3),
    updatedAt: hoursAgo(8)
  },
  {
    id: 'demo-req-2',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: 'Alson',
    buyerAvatar: DEMO_BUYER_USER.avatar,
    buyerPhone: DEMO_BUYER_USER.phone,
    productName: 'Prime Lucerne Hay Bales & Maize Silage',
    category: 'cat-fodder',
    categoryName: 'Fodder & Animal Feed',
    description: 'Seeking 25 lucerne bales and 10 maize silage bags for dry-season dairy goat feeding near Bulawayo.',
    quantityRequired: '25 bales + 10 bags',
    preferredPrice: 9.0,
    budgetCurrency: 'USD',
    location: 'Bulawayo / Umguza',
    requiredDate: new Date(now + 7 * 86400_000).toISOString().split('T')[0],
    status: 'open',
    respondedFarmerIds: [f(2).id],
    responseCount: 1,
    createdAt: daysAgo(1),
    updatedAt: hoursAgo(10)
  },
  {
    id: 'demo-req-3',
    buyerId: DEMO_BUYER_USER_ID,
    buyerName: 'Alson',
    buyerAvatar: DEMO_BUYER_USER.avatar,
    buyerPhone: DEMO_BUYER_USER.phone,
    productName: 'Free-Range Indigenous Roadrunner Chickens',
    category: 'cat-poultry',
    categoryName: 'Poultry & Eggs',
    description: 'Need 12 live healthy roadrunners from Esigodini or Gweru farms.',
    quantityRequired: '12 live birds',
    preferredPrice: 8.0,
    budgetCurrency: 'USD',
    location: 'Bulawayo / Esigodini',
    status: 'handled',
    respondedFarmerIds: [f(12).id],
    responseCount: 1,
    handledAt: daysAgo(1),
    createdAt: daysAgo(5),
    updatedAt: daysAgo(1)
  },
  {
    id: 'demo-req-4',
    buyerId: 'buyer-sample-bulawayo',
    buyerName: 'Nothando Khumalo',
    buyerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400',
    productName: 'White Milling Maize & Sugar Beans',
    category: 'cat-grains',
    categoryName: 'Grains & Cereals',
    description: 'Looking for 10x 50kg clean white maize bags and 2x 20kg red speckled sugar beans delivered to Hillside, Bulawayo.',
    quantityRequired: '12 bags total',
    preferredPrice: 21.0,
    budgetCurrency: 'USD',
    location: 'Hillside, Bulawayo',
    status: 'open',
    respondedFarmerIds: [f(16).id],
    responseCount: 1,
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2)
  }
];

export const INITIAL_DEMO_NOTIFICATIONS: Notification[] = [
  {
    id: 'demo-notif-1',
    userId: DEMO_BUYER_USER_ID,
    title: 'Order En Route (ORD-DEMO-1003)',
    message: 'Waterford Broilers & Layers Co. dispatched your chilled chicken and egg order to Suburbs, Bulawayo.',
    type: 'order',
    link: 'orders',
    read: false,
    createdAt: hoursAgo(1),
    metadata: { orderId: 'demo-order-3' }
  },
  {
    id: 'demo-notif-2',
    userId: DEMO_BUYER_USER_ID,
    title: 'Ready for Farm Pickup (ORD-DEMO-1004)',
    message: 'Your 10 Lucerne Hay Bales are stacked and ready at Kensington Weighbridge Gate, Bulawayo.',
    type: 'order',
    link: 'orders',
    read: false,
    createdAt: hoursAgo(3),
    metadata: { orderId: 'demo-order-4' }
  },
  {
    id: 'demo-notif-3',
    userId: DEMO_BUYER_USER_ID,
    title: 'Message from Nkosana Ncube',
    message: '[Simulated Farmer] Your 10kg Roma tomatoes and spinach are freshly harvested for ORD-DEMO-1001.',
    type: 'message',
    link: 'messages',
    read: false,
    createdAt: hoursAgo(1.5),
    metadata: { conversationId: 'demo-conv-1' }
  },
  {
    id: 'demo-notif-4',
    userId: DEMO_BUYER_USER_ID,
    title: 'Rate Your Completed Order (ORD-DEMO-1005)',
    message: 'Your Silozwi Honey & Sorghum order is Done! Leave a 1–5 star rating to help fellow Bulawayo buyers.',
    type: 'order',
    link: 'orders',
    read: false,
    createdAt: daysAgo(2),
    metadata: { orderId: 'demo-order-5' }
  },
  {
    id: 'demo-notif-5',
    userId: DEMO_BUYER_USER_ID,
    title: 'Farmer Responded to Buyer Request',
    message: 'Khumalo Urban Drip Greens & Umguza Trust responded to your Weekly Roma Tomatoes request.',
    type: 'request',
    link: 'requests',
    read: true,
    createdAt: hoursAgo(8),
    metadata: { requestId: 'demo-req-1' }
  },
  {
    id: 'demo-notif-6',
    userId: DEMO_BUYER_USER_ID,
    title: '[DEMO] Bulawayo Fresh Produce Corridor Active',
    message: 'Morning refrigerated shuttles from Umguza, Esigodini & Matobo are now active in Demo Mode.',
    type: 'announcement',
    link: 'announcements',
    read: true,
    createdAt: hoursAgo(12)
  },
  {
    id: 'demo-notif-7',
    userId: DEMO_BUYER_USER_ID,
    title: 'Interactive Demo Sandbox Ready',
    message: 'Welcome Alson! Browse 90 products from 26 Zimbabwean farmers, test EcoCash/OneMoney/COD checkout, and chat with simulated growers.',
    type: 'system',
    link: 'marketplace',
    read: true,
    createdAt: daysAgo(1)
  }
];
