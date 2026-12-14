import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as api from "./api";
import { MyReports, MyStanding, NotificationCenter, OrderReviews, ReceivedReviews, PageNav, RequestState, formatCny, useRemote } from "./components/backendViews";

const AccountBackend = lazy(() => import("./features/account/AccountBackend").then(({ AccountBackend }) => ({ default: AccountBackend })));
const BackendOrders = lazy(() => import("./features/account/AccountBackend").then(({ BackendOrders }) => ({ default: BackendOrders })));
const OccupationDetails = lazy(() => import("./features/account/AccountBackend").then(({ OccupationDetails }) => ({ default: OccupationDetails })));
const PublicSeller = lazy(() => import("./features/account/AccountBackend").then(({ PublicSeller }) => ({ default: PublicSeller })));
const AdminBackend = lazy(() => import("./features/governance/AdminBackend").then(({ AdminBackend }) => ({ default: AdminBackend })));

type IconName =
  | "arrow"
  | "book"
  | "cart"
  | "check"
  | "chevron"
  | "heart"
  | "home"
  | "laptop"
  | "location"
  | "menu"
  | "search"
  | "shirt"
  | "sparkles"
  | "star"
  | "swap"
  | "user";

type Product = {
  id: number;
  title: string;
  category: string;
  price: number;
  condition: string;
  location: string;
  posted: string;
  image: string;
  gallery: string[];
  alt: string;
  description: string;
  quantity: number;
  createdAt?: number;
  ownerId?: string;
  sellerId?: number;
  status?: "Active" | "Delisted" | "Removed" | "Sold" | "Reserved" | "Swapping" | "Draft";
  apiStatus?: api.ItemStatus;
  tradeZoneId?: number;
  version?: number;
  seller: {
    name: string;
    avatar: string;
    year: string;
    rating: string;
    joined: string;
    preferences: string[];
    exchangeEnabled?: boolean;
    exchangeCategories?: string[];
    exchangeDescription?: string;
  };
};

type ExchangePreferences = {
  enabled: boolean;
  categories: string[];
  lookingFor: string;
  description: string;
  matchNotifications: boolean;
};

type User = {
  id?: number;
  role?: api.CurrentUser["role"];
  avatarUrl?: string | null;
  restrictedUntil?: string | null;
  status?: api.CurrentUser["status"];
  username: string;
  email: string;
  nickname: string;
  avatar: string;
  tradingAreas: string[];
  tradeZoneIds?: number[];
  exchangePreferences: ExchangePreferences;
};

type AppView = "marketplace" | "login" | "register" | "profile" | "listing-form" | "my-listings" | "cart" | "checkout" | "orders" | "order-details" | "exchange-proposal" | "exchanges" | "exchange-details" | "counteroffer" | "packages" | "seller-profile" | "reviews" | "review-form" | "admin" | "my-appeals" | "notifications" | "my-reports";
type PendingAction = { type: "cart" | "exchange"; productId: number } | { type: "sell" | "checkout" | "view-cart" | "exchanges" | "packages" };

type ReviewTarget = { transactionType: "order" | "exchange"; transactionId: string; counterpartyId: string; counterpartyName: string };

type NavigationSnapshot = {
  view: AppView;
  productId: number | null;
  orderId: string | null;
  exchangeId: string | null;
  adminPage: AdminPage;
  sellerName: string | null;
  reviewTarget: ReviewTarget | null;
};

const VIEW_HASH_SEGMENTS: Partial<Record<AppView, string>> = {
  login: "login",
  register: "register",
  profile: "profile",
  "listing-form": "sell",
  "my-listings": "my-listings",
  cart: "cart",
  checkout: "checkout",
  orders: "orders",
  exchanges: "exchanges",
  packages: "packages",
  reviews: "reviews",
  notifications: "notifications",
  "my-reports": "reports",
  "my-appeals": "appeals",
};

const ADMIN_PAGES: AdminPage[] = ["dashboard", "users", "reports", "products", "penalties", "appeals", "audit"];

const buildNavigationHash = (snapshot: NavigationSnapshot): string => {
  switch (snapshot.view) {
    case "marketplace":
      return snapshot.productId ? `#/product/${snapshot.productId}` : "#/";
    case "order-details":
      return snapshot.orderId ? `#/orders/${encodeURIComponent(snapshot.orderId)}` : "#/orders";
    case "exchange-details":
      return snapshot.exchangeId ? `#/exchanges/${encodeURIComponent(snapshot.exchangeId)}` : "#/exchanges";
    case "counteroffer":
      return snapshot.exchangeId ? `#/exchanges/${encodeURIComponent(snapshot.exchangeId)}/counter` : "#/exchanges";
    case "exchange-proposal":
      return snapshot.productId ? `#/product/${snapshot.productId}/propose` : "#/";
    case "seller-profile":
      return snapshot.sellerName ? `#/seller/${encodeURIComponent(snapshot.sellerName)}` : "#/";
    case "review-form":
      return snapshot.reviewTarget
        ? `#/review/${snapshot.reviewTarget.transactionType}/${encodeURIComponent(snapshot.reviewTarget.transactionId)}/${encodeURIComponent(snapshot.reviewTarget.counterpartyId)}/${encodeURIComponent(snapshot.reviewTarget.counterpartyName)}`
        : "#/reviews";
    case "admin":
      return `#/admin/${snapshot.adminPage}`;
    default:
      return `#/${VIEW_HASH_SEGMENTS[snapshot.view] ?? ""}`;
  }
};

const parseNavigationHash = (hash: string): Partial<NavigationSnapshot> => {
  const segments = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((segment) => decodeURIComponent(segment));
  if (!segments.length) return { view: "marketplace", productId: null };
  const [head, second, third, fourth, fifth] = segments;

  if (head === "product") {
    const productId = Number(second);
    if (Number.isFinite(productId)) {
      return third === "propose" ? { view: "exchange-proposal", productId } : { view: "marketplace", productId };
    }
  }
  if (head === "orders") {
    return second ? { view: "order-details", orderId: second } : { view: "orders" };
  }
  if (head === "exchanges") {
    if (second && third === "counter") return { view: "counteroffer", exchangeId: second };
    return second ? { view: "exchange-details", exchangeId: second } : { view: "exchanges" };
  }
  if (head === "admin") {
    return { view: "admin", adminPage: ADMIN_PAGES.includes(second as AdminPage) ? (second as AdminPage) : "dashboard" };
  }
  if (head === "seller" && second) {
    return { view: "seller-profile", sellerName: second };
  }
  if (head === "review" && second && third) {
    return {
      view: "review-form",
      reviewTarget: {
        transactionType: second === "exchange" ? "exchange" : "order",
        transactionId: third,
        counterpartyId: fourth ?? "",
        counterpartyName: fifth ?? "",
      },
    };
  }

  const viewBySegment: Record<string, AppView> = {
    login: "login",
    register: "register",
    profile: "profile",
    sell: "listing-form",
    "my-listings": "my-listings",
    cart: "cart",
    checkout: "checkout",
    orders: "orders",
    exchanges: "exchanges",
    packages: "packages",
    reviews: "reviews",
    notifications: "notifications",
    reports: "my-reports",
    appeals: "my-appeals",
  };
  return { view: viewBySegment[head] ?? "marketplace" };
};

type CartItem = { productId: number; quantity: number; cartItemId?: number };
type OrderStatus = "Awaiting Payment" | "Awaiting Pickup" | "Completed" | "Cancelled" | "Expired";
type OrderItem = {
  productId: number;
  title: string;
  image: string;
  price: number;
  condition: string;
  location: string;
  sellerName: string;
  sellerId: string;
  quantity: number;
};
type Order = {
  id: string;
  orderNo?: string;
  buyerId: string;
  buyerName: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: number;
  expiresAt: number;
  pickupLocation?: string;
  handedOver: boolean;
  tradeZoneId?: number;
  version?: number;
  remainingSeconds?: number | null;
};

type ListingDraft = {
  title: string;
  description: string;
  category: string;
  condition: string;
  price: string;
  quantity: string;
  location: string;
  photos: string[];
};

const demoUser: User = {
  username: "alexmorgan",
  email: "alex@campushub.edu",
  nickname: "Alex Morgan",
  avatar: "https://images.unsplash.com/photo-1492462543947-040389c4a66c?auto=format&fit=crop&w=160&h=160&q=85",
  tradingAreas: ["Central Campus", "University Village"],
  exchangePreferences: {
    enabled: true,
    categories: ["Electronics", "Books"],
    lookingFor: "A compact keyboard, current textbooks, or useful desk accessories",
    description: "Items should be in good working condition. I’m happy to discuss a fair cash difference for the right exchange.",
    matchNotifications: true,
  },
};

const exchangeCategories = ["Electronics", "Books", "Clothing", "Sports Equipment", "Musical Instruments", "Other"];

const defaultExchangePreferences: ExchangePreferences = {
  enabled: false,
  categories: [],
  lookingFor: "",
  description: "",
  matchNotifications: true,
};

const withExchangePreferences = (user: User): User => ({
  ...user,
  exchangePreferences: { ...defaultExchangePreferences, ...user.exchangePreferences },
});

const profileAvatars = [
  "https://images.unsplash.com/photo-1492462543947-040389c4a66c?auto=format&fit=crop&w=160&h=160&q=85",
  "https://images.unsplash.com/photo-1697593177788-003f08a1a3a6?auto=format&fit=crop&w=160&h=160&q=85",
  "https://images.unsplash.com/photo-1759852692971-a2abc6799cbd?auto=format&fit=crop&w=160&h=160&q=85",
  "https://images.unsplash.com/photo-1613683746628-a54a60277611?auto=format&fit=crop&w=160&h=160&q=85",
];

const tradingAreas = [
  "North Campus",
  "Central Campus",
  "West Campus",
  "East Campus",
  "University Village",
  "Riverside Community",
  "College Park",
  "Downtown Transit Hub",
];

const pickupLocations: Record<string, string[]> = {
  "North Campus": ["North Library Entrance", "Science Building Lobby", "North Campus Café Entrance"],
  "Central Campus": ["Main Library Entrance", "Campus Cafeteria Entrance", "Student Center Lobby"],
  "West Campus": ["West Library Entrance", "Arts Building Lobby", "West Campus Shuttle Stop"],
  "East Campus": ["East Library Entrance", "Teaching Building Lobby", "East Campus Café Entrance"],
  "University Village": ["Village Community Center", "University Village Café Entrance", "Village Transit Stop"],
  "Riverside Community": ["Riverside Community Center", "Riverside Market Entrance", "Riverside Transit Stop"],
  "College Park": ["College Park Library Entrance", "Community Hall Lobby", "College Park Transit Stop"],
  "Downtown Transit Hub": ["Main Concourse Information Desk", "North Entrance", "Campus Shuttle Bay"],
};

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    cart: <><circle cx="9" cy="20" r="1" /><circle cx="19" cy="20" r="1" /><path d="M3 4h2l2.5 11h11l2-7H6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />,
    home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M9 20v-6h6v6" /></>,
    laptop: <><rect x="4" y="4" width="16" height="12" rx="1" /><path d="M2 20h20" /></>,
    location: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    menu: <><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    shirt: <path d="M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z" />,
    sparkles: <><path d="m12 3-1.2 3.8L7 8l3.8 1.2L12 13l1.2-3.8L17 8l-3.8-1.2Z" /><path d="m5 14-.7 2.3L2 17l2.3.7L5 20l.7-2.3L8 17l-2.3-.7Z" /><path d="m19 15-.6 1.9-1.9.6 1.9.6L19 20l.6-1.9 1.9-.6-1.9-.6Z" /></>,
    star: <path d="m12 2.5 2.95 6 6.55.95-4.75 4.6 1.1 6.5L12 17.6l-5.85 3.05 1.1-6.5L2.5 9.45l6.55-.95Z" />,
    swap: <><path d="M7 7h11l-3-3" /><path d="m18 7-3 3" /><path d="M17 17H6l3 3" /><path d="m6 17 3-3" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const categories = [
  { name: "All items", icon: "sparkles" as IconName },
  { name: "Textbooks", icon: "book" as IconName },
  { name: "Electronics", icon: "laptop" as IconName },
  { name: "Clothing", icon: "shirt" as IconName },
  { name: "Daily Essentials", icon: "home" as IconName },
];

const seedNow = Date.now();

const products: Product[] = [
  {
    id: 1,
    title: "Calculus: Early Transcendentals",
    category: "Textbooks",
    price: 42,
    condition: "Like new",
    location: "North Campus",
    posted: "2h ago",
    createdAt: seedNow - 2 * 3600000,
    image: "https://images.unsplash.com/photo-1528208079124-a2387f039c99?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1528208079124-a2387f039c99?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1589578641895-56f5e660549f?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1769794371055-54436b54577e?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "Open textbook on a study desk",
    description: "A clean copy of Calculus: Early Transcendentals, 8th edition. Used for one semester and kept in excellent shape. There are a few light pencil notes in the first two chapters, but no highlighting or torn pages. Perfect for MATH 151 and 152.",
    quantity: 1,
    seller: {
      name: "Maya Chen",
      avatar: "https://images.unsplash.com/photo-1697593177788-003f08a1a3a6?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Junior · Applied Mathematics",
      rating: "4.9",
      joined: "Member since 2023",
      preferences: ["Scientific calculator", "Statistics textbook", "Desk lamp"],
      exchangeEnabled: true,
      exchangeCategories: ["Electronics", "Books"],
      exchangeDescription: "Especially interested in a scientific calculator or a statistics textbook.",
    },
  },
  {
    id: 2,
    title: 'MacBook Air 13" M1',
    category: "Electronics",
    price: 495,
    condition: "Good",
    location: "Central Campus",
    posted: "4h ago",
    createdAt: seedNow - 4 * 3600000,
    image: "https://images.unsplash.com/photo-1630659509482-ea8350aaf4b3?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1630659509482-ea8350aaf4b3?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1650661926447-9efb2610f64c?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1552939262-125eef3f2ddb?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "Silver laptop on a desk",
    description: "2020 MacBook Air with Apple M1 chip, 8GB memory, and 256GB storage. Battery health is at 88%. Everything works smoothly and it has been reset for its next owner. Includes the original USB-C charger and a protective sleeve.",
    quantity: 1,
    seller: {
      name: "Noah Williams",
      avatar: "https://images.unsplash.com/photo-1492462543947-040389c4a66c?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Senior · Computer Science",
      rating: "5.0",
      joined: "Member since 2022",
      preferences: ["iPad Air", "Mechanical keyboard", "Cash + exchange"],
      exchangeEnabled: true,
      exchangeCategories: ["Electronics"],
      exchangeDescription: "Open to recent tablets, keyboards, or another portable computer.",
    },
  },
  {
    id: 3,
    title: "Campus Classic Hoodie",
    category: "Clothing",
    price: 28,
    condition: "Like new",
    location: "West Campus",
    posted: "5h ago",
    createdAt: seedNow - 5 * 3600000,
    image: "https://images.unsplash.com/photo-1620799140188-3b2a02fd9a77?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1620799140188-3b2a02fd9a77?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1564557287817-3785e38ec1f5?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1611817757591-c3f345024273?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "White hoodie and jeans",
    description: "Classic heavyweight university hoodie in heather gray, size medium. Soft fleece lining and relaxed unisex fit. Worn only a handful of times, freshly washed, and free from stains or damage.",
    quantity: 2,
    seller: {
      name: "Jordan Brooks",
      avatar: "https://images.unsplash.com/photo-1759852692971-a2abc6799cbd?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Sophomore · Media Studies",
      rating: "4.8",
      joined: "Member since 2024",
      preferences: ["Campus crewneck", "Denim jacket", "Art supplies"],
      exchangeEnabled: true,
      exchangeCategories: ["Clothing", "Other"],
      exchangeDescription: "Looking for campus apparel or useful visual arts supplies.",
    },
  },
  {
    id: 4,
    title: "Sony Wireless Headphones",
    category: "Electronics",
    price: 65,
    condition: "Good",
    location: "North Campus",
    posted: "Yesterday",
    createdAt: seedNow - 26 * 3600000,
    image: "https://images.unsplash.com/photo-1689872072441-5aed6df99448?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1689872072441-5aed6df99448?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1548030415-e1eb1c684c9b?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1612858249784-5883876e0d52?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "Wireless headphones beside a keyboard",
    description: "Sony wireless over-ear headphones with clear sound and reliable noise cancellation. Around 25 hours of battery life remains per charge. Minor cosmetic wear on the headband, but the ear cushions and controls are in great condition.",
    quantity: 1,
    seller: {
      name: "Eli Thompson",
      avatar: "https://images.unsplash.com/photo-1613683746628-a54a60277611?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Graduate · Engineering",
      rating: "4.7",
      joined: "Member since 2023",
      preferences: ["Bluetooth speaker", "Webcam", "Portable charger"],
      exchangeEnabled: true,
      exchangeCategories: ["Electronics"],
      exchangeDescription: "Small, working electronics are welcome.",
    },
  },
  {
    id: 5,
    title: "Instant Camera + Film",
    category: "Electronics",
    price: 54,
    condition: "Excellent",
    location: "Central Campus",
    posted: "Yesterday",
    createdAt: seedNow - 27 * 3600000,
    image: "https://images.unsplash.com/photo-1526170160160-1a5eb242ab58?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1526170160160-1a5eb242ab58?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1528208079124-a2387f039c99?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1584670473135-fad5fb52e3f2?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "Instant camera beside a book",
    description: "Compact instant camera in excellent working condition. Includes a wrist strap, carrying pouch, and one unopened 10-shot film pack. Great for campus events, parties, and collecting memories with friends.",
    quantity: 1,
    seller: {
      name: "Sofia Martinez",
      avatar: "https://images.unsplash.com/photo-1731213566737-141b29562f90?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Junior · Visual Arts",
      rating: "5.0",
      joined: "Member since 2022",
      preferences: ["35mm film", "Tripod", "Photo books"],
      exchangeEnabled: false,
      exchangeCategories: ["Electronics", "Books"],
      exchangeDescription: "Photography accessories and art books are preferred.",
    },
  },
  {
    id: 6,
    title: "Logitech Wireless Mouse",
    category: "Daily Essentials",
    price: 18,
    condition: "Like new",
    location: "East Campus",
    posted: "2d ago",
    createdAt: seedNow - 50 * 3600000,
    image: "https://images.unsplash.com/photo-1622805199349-ada0338f7c0b?auto=format&fit=crop&w=900&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1622805199349-ada0338f7c0b?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1721720671231-d3107662343f?auto=format&fit=crop&w=1200&q=88",
      "https://images.unsplash.com/photo-1689872072441-5aed6df99448?auto=format&fit=crop&w=1200&q=88",
    ],
    alt: "Wireless mouse beside a laptop",
    description: "Quiet and compact Logitech wireless mouse, ideal for the library or lecture hall. Connects through the included USB receiver, tracks smoothly, and has a fresh battery installed.",
    quantity: 3,
    seller: {
      name: "Priya Shah",
      avatar: "https://images.unsplash.com/photo-1687235468385-fbed32ab04e7?auto=format&fit=crop&w=160&h=160&q=85",
      year: "Senior · Business",
      rating: "4.9",
      joined: "Member since 2023",
      preferences: ["Notebook set", "Water bottle", "USB-C hub"],
      exchangeEnabled: true,
      exchangeCategories: ["Electronics", "Books", "Other"],
      exchangeDescription: "Open to practical study supplies and small desk accessories.",
    },
  },
];

function createDemoOrders(): Order[] {
  const snapshot = (product: Product, quantity: number, sellerId: string): OrderItem => ({
    productId: product.id,
    title: product.title,
    image: product.image,
    price: product.price,
    condition: product.condition,
    location: product.location,
    sellerName: product.seller.name,
    sellerId,
    quantity,
  });
  const now = Date.now();
  return [
    { id: "CH-63912", buyerId: demoUser.username, buyerName: demoUser.nickname, items: [snapshot(products[2], 1, "jordanbrooks")], total: products[2].price, status: "Awaiting Payment", createdAt: now - 300000, expiresAt: now + 1500000, handedOver: false },
    { id: "CH-48271", buyerId: "taylor", buyerName: "Taylor Reed", items: [snapshot(products[0], 1, demoUser.username)], total: products[0].price, status: "Awaiting Pickup", createdAt: now - 7200000, expiresAt: now - 5400000, pickupLocation: "North Library Entrance", handedOver: false },
    { id: "CH-56420", buyerId: demoUser.username, buyerName: demoUser.nickname, items: [snapshot(products[4], 1, "sofiamartinez")], total: products[4].price, status: "Awaiting Pickup", createdAt: now - 10800000, expiresAt: now - 9000000, pickupLocation: "Main Library Entrance", handedOver: true },
    { id: "CH-31784", buyerId: demoUser.username, buyerName: demoUser.nickname, items: [snapshot(products[2], 1, "jordanbrooks")], total: products[2].price, status: "Completed", createdAt: now - 604800000, expiresAt: now - 603000000, pickupLocation: "West Library Entrance", handedOver: true },
    { id: "CH-20593", buyerId: demoUser.username, buyerName: demoUser.nickname, items: [snapshot(products[1], 1, "noahwilliams")], total: products[1].price, status: "Cancelled", createdAt: now - 172800000, expiresAt: now - 171000000, handedOver: false },
    { id: "CH-10946", buyerId: demoUser.username, buyerName: demoUser.nickname, items: [snapshot(products[3], 1, "elithompson")], total: products[3].price, status: "Expired", createdAt: now - 86400000, expiresAt: now - 84600000, handedOver: false },
  ];
}

const campuses = ["All campuses", ...tradingAreas];

type ExchangeStatus = "Pending" | "Accepted" | "Completed" | "Rejected" | "Countered" | "Expired" | "Cancelled";
type ExchangeItem = { productId: number; title: string; image: string; condition: string; value: number; location: string };
type ExchangePackage = { id: string; ownerId: string; name: string; productIds: number[]; createdAt: number; updatedAt: number; version?: number; status?: string };
type ExchangeProposal = {
  myReviewed?: boolean;
  id: string;
  rootId: string;
  version: number;
  previousId?: string;
  supersededBy?: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  offered: ExchangeItem[];
  requested: ExchangeItem[];
  message: string;
  status: ExchangeStatus;
  createdAt: number;
  expiresAt: number;
  acceptedAt?: number;
  completedAt?: number;
  code?: string;
  meetingLocation?: string;
  confirmedBy: string[];
  failureReason?: string;
  codeStatus?: api.SwapCodeStatus;
  codeExpiresAt?: number;
  canAccept?: boolean;
  canReject?: boolean;
  canCounter?: boolean;
  canCancel?: boolean;
};
type ExchangeNotification = { id: string; userId: string; message: string; proposalId?: string; createdAt: number; read: boolean };

const EXCHANGE_TTL = 72 * 60 * 60 * 1000;

type Review = {
  id: string;
  transactionType: "order" | "exchange";
  transactionId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerAvatar: string;
  recipientId: string;
  recipientName: string;
  recipientAvatar: string;
  rating: number;
  tags: string[];
  feedback: string;
  createdAt: number;
};

const REVIEW_TAGS = ["Punctual", "Accurate Description", "Smooth Communication", "Friendly", "Reliable"];

type ReputationBadge = { id: string; label: string; hint: string };
type Reputation = {
  avg: number;
  count: number;
  distribution: { star: number; count: number }[];
  topTags: string[];
  badges: ReputationBadge[];
  recent: Review[];
};

const computeReputation = (allReviews: Review[], userId: string): Reputation => {
  const received = allReviews.filter((review) => review.recipientId === userId);
  const count = received.length;
  const avg = count ? received.reduce((sum, review) => sum + review.rating, 0) / count : 0;
  const tagCounts = new Map<string, number>();
  received.forEach((review) => review.tags.forEach((tag) => tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)));
  const badges: ReputationBadge[] = [];
  if (count >= 3 && avg >= 4.5) badges.push({ id: "reliable-seller", label: "Reliable Seller", hint: "4.5+ average rating across at least 3 completed-transaction reviews" });
  if ((tagCounts.get("Punctual") ?? 0) >= 2) badges.push({ id: "punctual-trader", label: "Punctual Trader", hint: "Tagged Punctual in at least 2 reviews" });
  if ((tagCounts.get("Accurate Description") ?? 0) >= 2) badges.push({ id: "accurate-description", label: "Accurate Description", hint: "Tagged Accurate Description in at least 2 reviews" });
  if ((tagCounts.get("Friendly") ?? 0) >= 2) badges.push({ id: "friendly-member", label: "Friendly Community Member", hint: "Tagged Friendly in at least 2 reviews" });
  return {
    avg,
    count,
    distribution: [5, 4, 3, 2, 1].map((star) => ({ star, count: received.filter((review) => review.rating === star).length })),
    topTags: [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag]) => tag),
    badges,
    recent: [...received].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3),
  };
};

function createDemoReviews(): Review[] {
  const now = Date.now();
  return [
    { id: "RV-DEMO1", transactionType: "order", transactionId: "CH-31784", reviewerId: "jordanbrooks", reviewerName: "Jordan Brooks", reviewerAvatar: profileAvatars[2], recipientId: "alexmorgan", recipientName: "Alex Morgan", recipientAvatar: profileAvatars[0], rating: 5, tags: ["Friendly", "Smooth Communication"], feedback: "Great buyer — quick replies and a smooth pickup.", createdAt: now - 5 * 86400000 },
    { id: "RV-DEMO2", transactionType: "exchange", transactionId: "EX-DEMO42", reviewerId: "bob", reviewerName: "Bob Rivera", reviewerAvatar: profileAvatars[3], recipientId: "alice", recipientName: "Alice Carter", recipientAvatar: profileAvatars[1], rating: 5, tags: ["Punctual", "Smooth Communication"], feedback: "Alice met me right on time and the speaker was exactly as described.", createdAt: now - 4 * 86400000 },
    { id: "RV-DEMO3", transactionType: "order", transactionId: "CH-99881", reviewerId: "mayachen", reviewerName: "Maya Chen", reviewerAvatar: "https://images.unsplash.com/photo-1697593177788-003f08a1a3a6?auto=format&fit=crop&w=160&h=160&q=85", recipientId: "alice", recipientName: "Alice Carter", recipientAvatar: profileAvatars[1], rating: 5, tags: ["Punctual", "Accurate Description"], feedback: "Accurate photos and a fast handover. Would trade again.", createdAt: now - 12 * 86400000 },
    { id: "RV-DEMO4", transactionType: "order", transactionId: "CH-99732", reviewerId: "noahwilliams", reviewerName: "Noah Williams", reviewerAvatar: "https://images.unsplash.com/photo-1492462543947-040389c4a66c?auto=format&fit=crop&w=160&h=160&q=85", recipientId: "alice", recipientName: "Alice Carter", recipientAvatar: profileAvatars[1], rating: 4, tags: ["Accurate Description", "Friendly"], feedback: "Friendly and honest about the small scratches.", createdAt: now - 20 * 86400000 },
  ];
}

function createDemoExchanges(): ExchangeProposal[] {
  const now = Date.now();
  const speaker = demoListings.find((product) => product.id === 102);
  const keyboard = demoListings.find((product) => product.id === 104);
  if (!speaker || !keyboard) return [];
  return [{
    id: "EX-DEMO42",
    rootId: "EX-DEMO42",
    version: 1,
    senderId: "alice",
    senderName: "Alice Carter",
    recipientId: "bob",
    recipientName: "Bob Rivera",
    offered: [snapshotProduct(speaker)],
    requested: [snapshotProduct(keyboard)],
    message: "Hi Bob! Would you trade your keyboard for my Bluetooth speaker?",
    status: "Completed",
    createdAt: now - 6 * 86400000,
    expiresAt: now - 3 * 86400000,
    acceptedAt: now - 5 * 86400000,
    completedAt: now - 4 * 86400000,
    code: "XCH-DM42KD",
    meetingLocation: "Main Library Entrance",
    confirmedBy: ["alice", "bob"],
  }];
}

// ---------- Module 8: Administration & moderation ----------

type BanStatus = "Active" | "Expired" | "Lifted";
type BanRecord = {
  id: string;
  userId: string;
  userName: string;
  reason: string;
  adminId: string;
  adminName: string;
  createdAt: number;
  expiresAt: number;
  status: BanStatus;
  liftedAt?: number;
  liftedBy?: string;
  liftReason?: string;
  relatedReportId?: string;
};

type ReportStatus = "Pending" | "Resolved" | "Dismissed";
type ProductReport = {
  id: string;
  productId: number;
  productTitle: string;
  productImage: string;
  sellerId: string;
  sellerName: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: ReportStatus;
  createdAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
  decision?: string;
  actionTaken?: "removed" | "images-removed" | "none";
};

type AppealStatus = "Pending Review" | "Approved" | "Rejected";
type Appeal = {
  id: string;
  penaltyId: string;
  userId: string;
  userName: string;
  explanation: string;
  status: AppealStatus;
  createdAt: number;
  decidedAt?: number;
  decidedBy?: string;
  decisionReason?: string;
};

type AuditType = "product-removed" | "images-removed" | "report-resolved" | "report-dismissed" | "user-banned" | "user-unbanned" | "ban-expired" | "appeal-approved" | "appeal-rejected";
type AuditRecord = {
  id: string;
  type: AuditType;
  actorId: string;
  actorName: string;
  targetLabel: string;
  reason: string;
  createdAt: number;
};

const adminUser: User = {
  username: "admin",
  email: "admin@campushub.demo",
  nickname: "CampusHub Admin",
  avatar: "https://images.unsplash.com/photo-1613683746628-a54a60277611?auto=format&fit=crop&w=160&h=160&q=85",
  tradingAreas: ["Central Campus"],
  exchangePreferences: { ...defaultExchangePreferences },
};

const samplePeople: { id: string; name: string; email: string; avatar: string; role: "member" }[] = [
  { id: "mayachen", name: "Maya Chen", email: "maya.chen@campushub.edu", avatar: products[0].seller.avatar, role: "member" },
  { id: "noahwilliams", name: "Noah Williams", email: "noah.williams@campushub.edu", avatar: products[1].seller.avatar, role: "member" },
  { id: "jordanbrooks", name: "Jordan Brooks", email: "jordan.brooks@campushub.edu", avatar: products[2].seller.avatar, role: "member" },
  { id: "elithompson", name: "Eli Thompson", email: "eli.thompson@campushub.edu", avatar: products[3].seller.avatar, role: "member" },
  { id: "sofiamartinez", name: "Sofia Martinez", email: "sofia.martinez@campushub.edu", avatar: products[4].seller.avatar, role: "member" },
  { id: "priyashah", name: "Priya Shah", email: "priya.shah@campushub.edu", avatar: products[5].seller.avatar, role: "member" },
  { id: "taylor", name: "Taylor Reed", email: "taylor.reed@campushub.edu", avatar: profileAvatars[3], role: "member" },
];

const REPORT_REASONS = ["Misleading Information", "Prohibited Item", "Inappropriate Content", "Suspected Fraud", "Other"];

const REMOVED_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='900' height='600'%3E%3Crect width='900' height='600' fill='%23eef1f5'/%3E%3Ctext x='450' y='300' font-family='sans-serif' font-size='28' fill='%2397a1af' text-anchor='middle'%3EImages removed by moderation%3C/text%3E%3C/svg%3E";

function createDemoBans(): BanRecord[] {
  const now = Date.now();
  return [
    { id: "PN-1001", userId: "elithompson", userName: "Eli Thompson", reason: "Repeated reports for misleading product descriptions.", adminId: "admin", adminName: "CampusHub Admin", createdAt: now - 86400000, expiresAt: now + 2 * 86400000, status: "Active" },
    { id: "PN-0992", userId: "taylor", userName: "Taylor Reed", reason: "Spam listings in multiple categories.", adminId: "admin", adminName: "CampusHub Admin", createdAt: now - 10 * 86400000, expiresAt: now - 7 * 86400000, status: "Expired" },
  ];
}

function createDemoReports(): ProductReport[] {
  const now = Date.now();
  return [
    { id: "RP-3012", productId: 2, productTitle: 'MacBook Air 13" M1', productImage: products[1].image, sellerId: "noahwilliams", sellerName: "Noah Williams", reporterId: "alice", reporterName: "Alice Carter", reason: "Suspected Fraud", details: "Price seems too low for the model; the battery health claim may be inaccurate.", status: "Pending", createdAt: now - 5 * 3600000 },
    { id: "RP-3011", productId: 4, productTitle: "Sony Wireless Headphones", productImage: products[3].image, sellerId: "elithompson", sellerName: "Eli Thompson", reporterId: "bob", reporterName: "Bob Rivera", reason: "Misleading Information", details: "Listed as 'Good' but the photos show heavy wear on the ear cushions.", status: "Pending", createdAt: now - 8 * 3600000 },
    { id: "RP-2998", productId: 6, productTitle: "Logitech Wireless Mouse", productImage: products[5].image, sellerId: "priyashah", sellerName: "Priya Shah", reporterId: "alexmorgan", reporterName: "Alex Morgan", reason: "Other", details: "Posted in the wrong category.", status: "Dismissed", createdAt: now - 3 * 86400000, resolvedAt: now - 2 * 86400000, resolvedBy: "CampusHub Admin", decision: "Not a violation. The seller was asked to recategorize.", actionTaken: "none" },
  ];
}

function createDemoAppeals(): Appeal[] {
  const now = Date.now();
  return [
    { id: "AP-2001", penaltyId: "PN-1001", userId: "elithompson", userName: "Eli Thompson", explanation: "I did not realize the description was misleading. I have updated the listing photos and would appreciate another chance.", status: "Pending Review", createdAt: now - 6 * 3600000 },
  ];
}

function createDemoAudit(): AuditRecord[] {
  const now = Date.now();
  return [
    { id: "AU-9005", type: "report-dismissed", actorId: "admin", actorName: "CampusHub Admin", targetLabel: "Logitech Wireless Mouse", reason: "Not a violation. The seller was asked to recategorize.", createdAt: now - 2 * 86400000 },
    { id: "AU-9004", type: "user-banned", actorId: "admin", actorName: "CampusHub Admin", targetLabel: "Eli Thompson", reason: "Repeated reports for misleading product descriptions. (3 days)", createdAt: now - 86400000 },
    { id: "AU-9003", type: "ban-expired", actorId: "system", actorName: "System", targetLabel: "Taylor Reed", reason: "Ban PN-0992 expired automatically.", createdAt: now - 7 * 86400000 },
    { id: "AU-9002", type: "user-banned", actorId: "admin", actorName: "CampusHub Admin", targetLabel: "Taylor Reed", reason: "Spam listings in multiple categories. (3 days)", createdAt: now - 10 * 86400000 },
  ];
}

const aliceUser: User = {
  username: "alice",
  email: "alice@campushub.demo",
  nickname: "Alice Carter",
  avatar: profileAvatars[1],
  tradingAreas: ["Central Campus", "University Village"],
  exchangePreferences: {
    enabled: true,
    categories: ["Electronics"],
    lookingFor: "Wireless headphones or a mechanical keyboard",
    description: "Happy to trade evenly or settle a small value difference in person.",
    matchNotifications: true,
  },
};

const bobUser: User = {
  username: "bob",
  email: "bob@campushub.demo",
  nickname: "Bob Rivera",
  avatar: profileAvatars[3],
  tradingAreas: ["North Campus", "Central Campus"],
  exchangePreferences: {
    enabled: true,
    categories: ["Electronics"],
    lookingFor: "A tablet for note-taking or a portable Bluetooth speaker",
    description: "Prefer items in good working condition with chargers included.",
    matchNotifications: true,
  },
};

const accountDefaults: Record<string, User> = { [demoUser.username]: demoUser, alice: aliceUser, bob: bobUser, admin: adminUser };
const demoAccounts = [aliceUser, bobUser, demoUser];

const makeDemoListing = (id: number, owner: User, title: string, category: string, price: number, condition: string, location: string, image: string, description: string, createdAt: number = Date.now()): Product => {
  const hoursAgo = Math.max(0, Math.round((Date.now() - createdAt) / 3600000));
  return {
  id,
  title,
  category,
  price,
  condition,
  location,
  posted: hoursAgo < 1 ? "Just now" : hoursAgo < 24 ? `${hoursAgo}h ago` : `${Math.round(hoursAgo / 24)}d ago`,
  createdAt,
  image,
  gallery: [image],
  alt: title,
  description,
  quantity: 1,
  ownerId: owner.username,
  status: "Active",
  seller: {
    name: owner.nickname,
    avatar: owner.avatar,
    year: "CampusHub member · Demo account",
    rating: "4.9",
    joined: "Prototype user",
    preferences: [owner.exchangePreferences.lookingFor],
    exchangeEnabled: owner.exchangePreferences.enabled,
    exchangeCategories: owner.exchangePreferences.categories,
    exchangeDescription: owner.exchangePreferences.description,
  },
  };
};

const demoListings: Product[] = [
  makeDemoListing(101, aliceUser, "10.2-inch Tablet with Case", "Electronics", 210, "Good", "Central Campus", "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=900&q=85", "Tablet with 64GB storage, a protective case, and charger. Great for reading and handwritten notes. Reset and ready for a new owner.", seedNow - 3 * 86400000),
  makeDemoListing(102, aliceUser, "Portable Bluetooth Speaker", "Electronics", 45, "Like new", "Central Campus", "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=85", "Compact water-resistant speaker with about 12 hours of battery life. Includes a USB-C charging cable.", seedNow - 3 * 86400000 - 3600000),
  makeDemoListing(103, bobUser, "Noise-Cancelling Over-Ear Headphones", "Electronics", 240, "Excellent", "North Campus", "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=85", "Premium wireless headphones with active noise cancellation, a hard travel case, and a 3.5mm cable.", seedNow - 2 * 86400000),
  makeDemoListing(104, bobUser, "Compact Mechanical Keyboard", "Electronics", 55, "Good", "Central Campus", "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=85", "75% layout mechanical keyboard with tactile switches and a detachable USB-C cable.", seedNow - 2 * 86400000 - 3600000),
];

// Prototype-only estimated positions (km) used to approximate distance between public areas.
const areaCoords: Record<string, [number, number]> = {
  "North Campus": [0, 3.2],
  "Central Campus": [0, 0],
  "West Campus": [-2.4, 0.6],
  "East Campus": [2.2, 0.4],
  "University Village": [1.2, -1.8],
  "Riverside Community": [4.5, -2.8],
  "College Park": [-3.8, -2.6],
  "Downtown Transit Hub": [1, -5.4],
};
const areaDistance = (from: string, to: string) => {
  const a = areaCoords[from];
  const b = areaCoords[to];
  if (!a || !b || from === to) return 0;
  return Math.max(0.1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 10) / 10);
};
const formatDistance = (km: number) => (km === 0 ? "Same area" : `${km.toFixed(1)} km`);
const distanceRanges: Record<string, number> = { "Any distance": Infinity, "Same area only": 0, "Within 2.5 km": 2.5, "Within 4 km": 4, "Within 6 km": 6 };

const readStored = <T,>(key: string, fallback: T): T => {
  try {
    const stored = window.localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
};
const totalValue = (items: { value: number }[]) => items.reduce((sum, item) => sum + item.value, 0);
const snapshotProduct = (product: Product): ExchangeItem => ({ productId: product.id, title: product.title, image: product.image, condition: product.condition, value: product.price, location: product.location });
const toExchangeCategory = (category: string) => ({ Textbooks: "Books", Electronics: "Electronics", Clothing: "Clothing", "Daily Essentials": "Other" } as Record<string, string>)[category] ?? "Other";
const formatDate = (timestamp: number) => new Date(timestamp).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const formatRemaining = (ms: number) => {
  if (ms <= 0) return "Expired";
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${minutes}m left`;
};
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

// ---------------------------------------------------------------------------
// 切片三联调：后端 DTO -> 现有 UI 数据结构
// ---------------------------------------------------------------------------

const API_PLACEHOLDER_IMAGE = products[0].image;

const API_CATEGORY_LABELS: Record<string, string> = {
  教材书籍: "Textbooks",
  电子数码: "Electronics",
  服饰: "Clothing",
  生活用品: "Daily Essentials",
  运动器材: "Sports Equipment",
  其他: "Other",
};

const API_CATEGORY_CODE_LABELS: Record<string, string> = {
  TEXTBOOK: "Textbooks",
  ELECTRONICS: "Electronics",
  CLOTHING: "Clothing",
  DAILY: "Daily Essentials",
  SPORTS: "Sports Equipment",
  OTHER: "Other",
};

const API_CATEGORY_CODES: Record<string, string> = {
  Textbooks: "TEXTBOOK",
  Electronics: "ELECTRONICS",
  Clothing: "CLOTHING",
  "Daily Essentials": "DAILY",
  "Sports Equipment": "SPORTS",
  Other: "OTHER",
};

const API_CONDITION_LABELS: Record<string, string> = {
  全新: "New",
  几乎全新: "Like New",
  轻微使用痕迹: "Good",
  明显使用痕迹: "Fair",
  有瑕疵: "Used",
};

const CONDITION_OPTIONS = ["New", "Like New", "Good", "Fair", "Used"];

const normalizeConditionOption = (condition?: string): string => {
  if (condition === "Like new" || condition === "Excellent") return "Like New";
  if (condition === "Poor") return "Used";
  return condition && CONDITION_OPTIONS.includes(condition) ? condition : "Like New";
};

const API_CONDITION_CODES: Record<string, string> = {
  New: "BRAND_NEW",
  "Like New": "LIKE_NEW",
  "Like new": "LIKE_NEW",
  Excellent: "LIKE_NEW",
  Good: "LIGHTLY_USED",
  Fair: "WELL_USED",
  Used: "DEFECTIVE",
  Poor: "DEFECTIVE",
};

const API_ZONE_LABELS: Record<string, string> = {
  CAMPUS_A: "Central Campus",
  CAMPUS_B: "North Campus",
  CAMPUS_C: "East Campus",
  COMMUNITY_A1: "University Village",
  COMMUNITY_A2: "Riverside Community",
  COMMUNITY_B1: "West Campus",
  COMMUNITY_C1: "College Park",
};

type ZoneLabelResolver = (zoneId?: number, fallbackName?: string) => string;

const makeZoneLabel = (zones: api.TradeZone[]): ZoneLabelResolver => {
  const byId = new Map(zones.map((zone) => [zone.id, API_ZONE_LABELS[zone.code] ?? zone.name]));
  return (zoneId, fallbackName) => {
    if (zoneId != null && byId.has(zoneId)) return byId.get(zoneId) as string;
    return fallbackName || "Central Campus";
  };
};

const apiUserToUi = (me: api.CurrentUser): User => ({
  id: me.id,
  role: me.role,
  avatarUrl: me.avatarUrl,
  status: me.status,
  restrictedUntil: me.restrictedUntil,
  username: me.username,
  email: me.email ?? "",
  nickname: me.nickname,
  avatar: me.avatarUrl || profileAvatars[Math.abs(me.id) % profileAvatars.length],
  tradingAreas: (me.tradeZones ?? []).map((zone) => API_ZONE_LABELS[zone.code] ?? zone.name).slice(0, 5),
  tradeZoneIds: (me.tradeZones ?? []).map((zone) => zone.id).slice(0, 5),
  exchangePreferences: { ...defaultExchangePreferences },
});

const relativePosted = (iso?: string) => {
  const timestamp = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(timestamp)) return "Just now";
  const hours = Math.max(0, Math.round((Date.now() - timestamp) / 3600000));
  if (hours < 1) return "Just now";
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
};

const apiItemStatusToUi = (status: api.ItemStatus): Product["status"] => {
  const labels: Record<api.ItemStatus, NonNullable<Product["status"]>> = {
    IN_SALE: "Active", SOLD: "Sold", RESERVED: "Reserved", SWAPPING: "Swapping",
    DRAFT: "Draft", OFF_SHELF: "Delisted", BANNED: "Removed",
  };
  return labels[status];
};

const apiItemToProduct = (item: api.ItemSummary, currentUser: User | null, zoneLabel: ZoneLabelResolver): Product => ({
  id: item.id,
  title: item.title,
  category: API_CATEGORY_LABELS[item.categoryName] ?? item.categoryName ?? "Other",
  price: Number(item.estimatedPrice ?? 0),
  condition: API_CONDITION_LABELS[item.conditionName] ?? item.conditionName ?? "Good",
  location: zoneLabel(item.tradeZoneId, item.tradeZoneName),
  posted: relativePosted(item.publishedAt),
  createdAt: item.publishedAt ? Date.parse(item.publishedAt) : Date.now(),
  image: item.coverImageUrl || API_PLACEHOLDER_IMAGE,
  gallery: [item.coverImageUrl || API_PLACEHOLDER_IMAGE],
  alt: item.title,
  description: "",
  quantity: item.status === "IN_SALE" ? 1 : 0,
  sellerId: item.sellerId,
  ownerId: currentUser?.id === item.sellerId ? currentUser.username : `seller-${item.sellerId}`,
  status: apiItemStatusToUi(item.status),
  apiStatus: item.status,
  tradeZoneId: item.tradeZoneId,
  seller: {
    name: item.sellerNickname,
    avatar: profileAvatars[Math.abs(item.sellerId) % profileAvatars.length],
    year: "CampusHub member",
    rating: "New seller",
    joined: "Verified student",
    preferences: [],
    exchangeEnabled: item.swapPreference === "ACCEPTING",
    exchangeCategories: [],
    exchangeDescription: "",
  },
});

const apiItemDetailToProduct = (detail: api.ItemDetail, currentUser: User | null, zoneLabel: ZoneLabelResolver): Product => {
  const base = apiItemToProduct(
    {
      id: detail.id,
      title: detail.title,
      coverImageUrl: detail.images?.[0]?.imageUrl || null,
      estimatedPrice: detail.estimatedPrice,
      currency: detail.currency,
      status: detail.status,
      swapPreference: detail.swapPreference,
      categoryId: detail.category.id,
      categoryName: detail.category.name,
      conditionId: detail.condition.id,
      conditionName: detail.condition.name,
      tradeZoneId: detail.tradeZone.id,
      tradeZoneName: detail.tradeZone.name,
      sellerId: detail.seller.id,
      sellerNickname: detail.seller.nickname,
      publishedAt: detail.publishedAt,
    },
    currentUser,
    zoneLabel,
  );
  const gallery = (detail.images ?? []).map((image) => image.imageUrl).filter(Boolean);
  return {
    ...base,
    description: detail.description ?? "",
    gallery: gallery.length ? gallery : base.gallery,
    image: gallery[0] || base.image,
    version: detail.version,
    seller: {
      ...base.seller,
      avatar: detail.seller.avatarUrl || base.seller.avatar,
    },
  };
};

const apiOrderStatusToUi = (status: api.OrderStatus): OrderStatus => {
  switch (status) {
    case "PENDING_PAYMENT":
      return "Awaiting Payment";
    case "PAID":
    case "DELIVERED":
      return "Awaiting Pickup";
    case "COMPLETED":
      return "Completed";
    case "TIMEOUT_CANCELLED":
      return "Expired";
    default:
      return "Cancelled";
  }
};

const apiOrderToUi = (detail: api.OrderDetail, currentUser: User, zoneLabel: ZoneLabelResolver): Order => {
  const isBuyer = detail.role === "BUYER";
  const buyerId = isBuyer ? currentUser.username : `buyer-${detail.buyer.id}`;
  const sellerId = isBuyer ? `seller-${detail.seller.id}` : currentUser.username;
  const location = zoneLabel(detail.tradeZone?.id, detail.tradeZone?.name);
  const createdAt = detail.createdAt ? Date.parse(detail.createdAt) : Date.now();
  const expiresAt = detail.expiresAt ? Date.parse(detail.expiresAt) : 0;
  return {
    id: String(detail.id),
    orderNo: detail.orderNo,
    buyerId,
    buyerName: detail.buyer.nickname,
    items: (detail.items ?? []).map((item) => ({
      productId: item.itemId,
      title: item.titleSnapshot,
      image: item.coverImageUrl || API_PLACEHOLDER_IMAGE,
      price: Number(item.priceSnapshot ?? 0),
      condition: item.conditionSnapshot || "",
      location,
      sellerName: detail.seller.nickname,
      sellerId,
      quantity: 1,
    })),
    total: Number(detail.estimatedTotal ?? 0),
    status: apiOrderStatusToUi(detail.status),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
    pickupLocation: detail.pickupPoint?.name ?? undefined,
    handedOver: detail.status === "DELIVERED" || detail.status === "COMPLETED",
    tradeZoneId: detail.tradeZone?.id,
    version: detail.version,
    remainingSeconds: detail.remainingSeconds,
  };
};

const apiBundleToPackage = (detail: api.SwapBundleDetail, ownerId: string): ExchangePackage => ({
  id: String(detail.id),
  ownerId,
  name: detail.title,
  productIds: (detail.items ?? []).map((item) => item.itemId),
  createdAt: detail.createdAt ? Date.parse(detail.createdAt) : Date.now(),
  updatedAt: detail.updatedAt ? Date.parse(detail.updatedAt) : Date.now(),
  version: detail.version,
  status: detail.status,
});

const apiProposalStatusToUi = (status: api.SwapProposalStatus): ExchangeStatus => {
  switch (status) {
    case "PENDING":
      return "Pending";
    case "ACCEPTED":
      return "Accepted";
    case "COMPLETED":
      return "Completed";
    case "REJECTED":
      return "Rejected";
    case "COUNTERED":
      return "Countered";
    case "EXPIRED":
      return "Expired";
    default:
      return "Cancelled";
  }
};

const apiProposalToUi = (detail: api.SwapProposalDetail, currentUser: User, zoneLabel: ZoneLabelResolver): ExchangeProposal => {
  const isProposer = detail.proposer.id === currentUser.id;
  const proposerId = isProposer ? currentUser.username : `seller-${detail.proposer.id}`;
  const targetId = detail.target.id === currentUser.id ? currentUser.username : `seller-${detail.target.id}`;
  const toExchangeItem = (
    itemId: number,
    snapshotTitle: string,
    snapshotPrice: string,
    summary?: api.ItemSummary | null,
  ): ExchangeItem => ({
    productId: itemId,
    title: summary?.title || snapshotTitle,
    image: summary?.coverImageUrl || API_PLACEHOLDER_IMAGE,
    condition: API_CONDITION_LABELS[summary?.conditionName ?? ""] ?? summary?.conditionName ?? "",
    value: Number(snapshotPrice ?? 0) || Number(summary?.estimatedPrice ?? 0),
    location: zoneLabel(summary?.tradeZoneId, summary?.tradeZoneName),
  });
  const offered = (detail.offerBundle?.items ?? []).map((item) =>
    toExchangeItem(item.itemId, item.item?.title ?? "Item", item.priceSnapshot, item.item),
  );
  const requested = (detail.wantItems ?? []).map((item) =>
    toExchangeItem(item.itemId, item.titleSnapshot, item.priceSnapshot, item.item),
  );
  const createdAt = detail.createdAt ? Date.parse(detail.createdAt) : Date.now();
  const expiresAt = detail.expiresAt ? Date.parse(detail.expiresAt) : 0;
  return {
    id: String(detail.id),
    myReviewed: detail.myReviewed,
    rootId: String(detail.parentProposalId ?? detail.id),
    version: (detail.counterDepth ?? 0) + 1,
    senderId: proposerId,
    senderName: detail.proposer.nickname,
    recipientId: targetId,
    recipientName: detail.target.nickname,
    offered,
    requested,
    message: detail.message ?? "",
    status: apiProposalStatusToUi(detail.status),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
    acceptedAt: detail.acceptedAt ? Date.parse(detail.acceptedAt) : undefined,
    completedAt: detail.completedAt ? Date.parse(detail.completedAt) : undefined,
    code: detail.swapCode?.code,
    codeStatus: detail.swapCode?.status,
    codeExpiresAt: detail.swapCode?.expiresAt ? Date.parse(detail.swapCode.expiresAt) : undefined,
    canAccept: detail.canAccept,
    canReject: detail.canReject,
    canCounter: detail.canCounter,
    canCancel: detail.canCancel,
    confirmedBy: [
      detail.proposerConfirmedAt ? proposerId : null,
      detail.targetConfirmedAt ? targetId : null,
    ].filter((value): value is string => Boolean(value)),
  };
};

const apiErrorText = (error: unknown, fallback: string) => {
  if (error instanceof api.ApiError) {
    return `${fallback}（${error.code || error.status}${error.message ? `：${error.message}` : ""}）`;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return `${fallback}：请求超时，后端未响应。`;
  }
  return `${fallback}：无法连接后端。`;
};

function AuthShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto grid min-h-[calc(100vh-77px)] max-w-[1180px] grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[.9fr_1.1fr] lg:gap-16 lg:px-10 lg:py-12">
      <section className="relative overflow-hidden rounded-[26px] bg-[#0e397f] p-10 text-white shadow-[0_18px_50px_rgba(21,58,112,.18)]">
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full border-[38px] border-white/[0.06]" />
        <div className="absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-[#438bf2]/15" />
        <div className="relative">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-[#bcd7ff]"><Icon name="swap" size={25} /></span>
          <p className="mt-9 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9fc4fa]">{eyebrow}</p>
          <h1 className="mt-3 text-[35px] font-bold leading-[1.15] tracking-[-1.1px]">{title}</h1>
          <p className="mt-4 max-w-[380px] text-[14px] leading-6 text-[#c9dcf7]">{description}</p>
          <div className="mt-10 space-y-4 border-t border-white/10 pt-7">
            {["Trade with students nearby", "Keep your campus exchanges organized", "Choose public, convenient meeting areas"].map((item) => (
              <div key={item} className="flex items-center gap-3 text-[12px] font-medium text-[#deebfc]">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[#3dc895]/20 text-[#67ddb0]"><Icon name="check" size={12} /></span>
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>
      {children}
    </main>
  );
}

function LoginPage({
  onLogin,
  onRegister,
  onDemoLogin,
  backendMode = false,
}: {
  onLogin: (identifier: string, password: string) => Promise<string | null>;
  onRegister: () => void;
  onDemoLogin: (username: string) => void;
  backendMode?: boolean;
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!identifier.trim() || !password) {
      setError(backendMode ? "Enter your username and password." : "Enter both your email or username and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      setError((await onLogin(identifier.trim(), password)) ?? "");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell eyebrow="Welcome back" title="Your next campus find is waiting." description="Log in to add items to your cart, propose exchanges, and manage your CampusHub profile.">
      <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-8 shadow-[0_10px_36px_rgba(27,47,81,.07)]">
        <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Account access</p>
        <h2 className="mt-2 text-[27px] font-bold tracking-[-0.6px] text-[#17233a]">Log in to CampusHub</h2>
        <p className="mt-2 text-[13px] text-[#778397]">{backendMode ? "Sign in with your CampusHub username." : "Use the demo account to explore the authenticated experience."}</p>

        {backendMode ? (
          <div className="mt-6 rounded-xl border border-[#bfe6d3] bg-[#f1fbf6] p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#19734f]"><Icon name="check" size={15} /> Backend mode</div>
            <p className="mt-2 text-[11px] leading-5 text-[#4f7f69]">Your account, listings, and activity are stored on the CampusHub server.</p>
          </div>
        ) : (<>
        <div className="mt-6 rounded-xl border border-[#cfe0fa] bg-[#f2f7ff] p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#175cd3]"><Icon name="sparkles" size={15} /> Demo account</div>
          <div className="mt-2 grid grid-cols-2 gap-3 text-[12px]">
            <p><span className="text-[#7c899c]">Email</span><br /><button type="button" onClick={() => setIdentifier("alex@campushub.edu")} className="mt-0.5 font-semibold text-[#263b59]">alex@campushub.edu</button></p>
            <p><span className="text-[#7c899c]">Password</span><br /><button type="button" onClick={() => setPassword("campus123")} className="mt-0.5 font-semibold text-[#263b59]">campus123</button></p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-dashed border-[#bcd0ee] bg-[#f8fbff] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#175cd3]">Exchange demo accounts</p>
          <p className="mb-3 mt-1 text-[11px] text-[#6f7e93]">Prototype shortcuts for Alice and Bob. No passwords are used.</p>
          <DemoAccountSwitcher onSwitch={onDemoLogin} />
          <div className="mt-3 border-t border-dashed border-[#bcd0ee] pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#9a650d]">Administrator · Prototype Demo Mode</p>
            <button type="button" onClick={() => onDemoLogin("admin")} className="flex items-center gap-2 rounded-xl border border-[#d9c9a4] bg-[#fffbf2] px-2.5 py-1.5 text-[11px] font-bold text-[#7a5a1c] transition hover:border-[#c9a95f]"><Icon name="user" size={14} /> CampusHub Admin</button>
          </div>
        </div>
        </>)}

        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            {backendMode ? "Username" : "Email or username"}
            <input value={identifier} onChange={(event) => { setIdentifier(event.target.value); setError(""); }} autoComplete="username" className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[13px] font-normal outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" placeholder={backendMode ? "Enter your username" : "alex@campushub.edu"} />
          </label>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            Password
            <input type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} autoComplete="current-password" className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[13px] font-normal outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" placeholder="Enter your password" />
          </label>
          {error && <div role="alert" className="rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] leading-5 text-[#b42332]">{error}</div>}
          <button type="submit" disabled={submitting} className="h-12 w-full rounded-xl bg-[#175cd3] text-[14px] font-bold text-white shadow-sm transition hover:bg-[#124eaf] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">{submitting ? "Logging in…" : "Log in"}</button>
        </form>
        <p className="mt-6 text-center text-[12px] text-[#738095]">New to CampusHub? <button onClick={onRegister} className="font-bold text-[#175cd3] hover:underline">Create an account</button></p>
      </section>
    </AuthShell>
  );
}

function RegisterPage({
  onRegister,
  onLogin,
  backendMode = false,
}: {
  onRegister: (form: { username: string; email: string; password: string; nickname: string }) => Promise<string | null>;
  onLogin: () => void;
  backendMode?: boolean;
}) {
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "", form: "" }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: Record<string, string> = {};
    if (!form.username.trim()) nextErrors.username = "Username is required.";
    else if (form.username.trim().length < 3) nextErrors.username = "Use at least 3 characters.";
    if (!/^[A-Za-z0-9_]+$/.test(form.username.trim())) nextErrors.username = "Use letters, digits and underscore only.";
    if (!form.email.trim()) nextErrors.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) nextErrors.email = "Enter a valid email address.";
    if (!form.password) nextErrors.password = "Password is required.";
    else if (form.password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (!form.confirm) nextErrors.confirm = "Confirm your password.";
    else if (form.password !== form.confirm) nextErrors.confirm = "Passwords do not match.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      const message = await onRegister({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        nickname: form.username.trim(),
      });
      if (message) setErrors({ form: message });
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass = (hasError: boolean) => `mt-2 h-11 w-full rounded-xl border bg-[#fbfcfe] px-3.5 text-[13px] font-normal outline-none transition focus:bg-white focus:ring-4 ${hasError ? "border-[#db5964] focus:border-[#db5964] focus:ring-[#db5964]/10" : "border-[#dce3ec] focus:border-[#175cd3] focus:ring-[#175cd3]/10"}`;

  return (
    <AuthShell eyebrow="Join the community" title="Make campus life lighter—and smarter." description={backendMode ? "Create a real backend account, then log in to exercise cart, order and swap flows." : "Create a mock account to save your profile, manage a cart, and propose student-to-student exchanges."}>
      <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-8 shadow-[0_10px_36px_rgba(27,47,81,.07)]">
        <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Create your account</p>
        <h2 className="mt-2 text-[27px] font-bold tracking-[-0.6px] text-[#17233a]">Get started</h2>
        <p className="mt-2 text-[13px] text-[#778397]">{backendMode ? "注册成功后会自动登录，并直接使用后端切片三接口。" : "All information stays in this local UI prototype."}</p>
        <form onSubmit={submit} className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4" noValidate>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            Username <span className="text-[#d14350]">*</span>
            <input value={form.username} onChange={(event) => update("username", event.target.value)} autoComplete="username" className={fieldClass(Boolean(errors.username))} placeholder="e.g. alexmorgan" aria-invalid={Boolean(errors.username)} />
            {errors.username && <span className="mt-1.5 block text-[11px] text-[#b42332]">{errors.username}</span>}
          </label>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            Email <span className="text-[#d14350]">*</span>
            <input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} autoComplete="email" className={fieldClass(Boolean(errors.email))} placeholder="you@university.edu" aria-invalid={Boolean(errors.email)} />
            {errors.email && <span className="mt-1.5 block text-[11px] text-[#b42332]">{errors.email}</span>}
          </label>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            Password <span className="text-[#d14350]">*</span>
            <input type="password" value={form.password} onChange={(event) => update("password", event.target.value)} autoComplete="new-password" className={fieldClass(Boolean(errors.password))} placeholder="At least 8 characters" aria-invalid={Boolean(errors.password)} />
            {errors.password && <span className="mt-1.5 block text-[11px] text-[#b42332]">{errors.password}</span>}
          </label>
          <label className="block text-[12px] font-semibold text-[#33445d]">
            Confirm password <span className="text-[#d14350]">*</span>
            <input type="password" value={form.confirm} onChange={(event) => update("confirm", event.target.value)} autoComplete="new-password" className={fieldClass(Boolean(errors.confirm))} placeholder="Repeat your password" aria-invalid={Boolean(errors.confirm)} />
            {errors.confirm && <span className="mt-1.5 block text-[11px] text-[#b42332]">{errors.confirm}</span>}
          </label>
          {errors.form && <div role="alert" className="col-span-2 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] leading-5 text-[#b42332]">{errors.form}</div>}
          <button type="submit" disabled={submitting} className="col-span-2 mt-1 h-12 rounded-xl bg-[#175cd3] text-[14px] font-bold text-white shadow-sm transition hover:bg-[#124eaf] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">{submitting ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="mt-5 text-center text-[12px] text-[#738095]">Already have an account? <button onClick={onLogin} className="font-bold text-[#175cd3] hover:underline">Log in</button></p>
      </section>
    </AuthShell>
  );
}

function ProfilePage({ user, onSave, onBack }: { user: User; onSave: (user: User) => void; onBack: () => void }) {
  const [nickname, setNickname] = useState(user.nickname);
  const [avatar, setAvatar] = useState(user.avatar);
  const [areas, setAreas] = useState(user.tradingAreas);
  const [exchange, setExchange] = useState(user.exchangePreferences);
  const [error, setError] = useState("");

  const toggleArea = (area: string) => {
    setError("");
    setAreas((current) => current.includes(area) ? current.filter((item) => item !== area) : current.length < 3 ? [...current, area] : current);
    if (!areas.includes(area) && areas.length >= 3) setError("Choose up to 3 preferred trading areas.");
  };

  const uploadAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file for your avatar.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatar(String(reader.result));
    reader.readAsDataURL(file);
  };

  const toggleExchangeCategory = (category: string) => {
    setError("");
    setExchange((current) => ({
      ...current,
      categories: current.categories.includes(category)
        ? current.categories.filter((item) => item !== category)
        : [...current.categories, category],
    }));
  };

  const save = () => {
    if (!nickname.trim()) {
      setError("Nickname cannot be empty.");
      return;
    }
    if (areas.length < 1 || areas.length > 3) {
      setError("Choose between 1 and 3 preferred trading areas.");
      return;
    }
    if (exchange.enabled && !exchange.categories.length) {
      setError("Choose at least one exchange category before making your status public.");
      return;
    }
    if (exchange.enabled && !exchange.lookingFor.trim()) {
      setError("Describe what you would like to exchange for.");
      return;
    }
    onSave({
      ...user,
      nickname: nickname.trim(),
      avatar,
      tradingAreas: areas,
      exchangePreferences: {
        ...exchange,
        lookingFor: exchange.lookingFor.trim(),
        description: exchange.description.trim(),
      },
    });
  };

  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] transition hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Back to Marketplace</button>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Account settings</p>
        <h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">My Profile</h1>
        <p className="mt-2 text-[13px] text-[#788598]">Manage how other students see you and where you prefer to meet for exchanges.</p>
      </div>
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[310px_1fr]">
        <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-6 shadow-[0_6px_26px_rgba(27,47,81,.05)]">
          <h2 className="text-[15px] font-bold text-[#223149]">Profile photo</h2>
          <p className="mt-1 text-[11px] leading-5 text-[#7e8a9c]">Choose a preset or upload an image from your device.</p>
          <img src={avatar} alt="Current profile avatar" className="mx-auto mt-6 h-28 w-28 rounded-full object-cover ring-8 ring-[#edf4ff]" />
          <label className="mt-5 flex h-10 cursor-pointer items-center justify-center rounded-xl border border-[#cbd7e7] text-[12px] font-bold text-[#315078] transition hover:border-[#175cd3] hover:bg-[#f5f8fd]">
            Upload photo
            <input type="file" accept="image/*" onChange={uploadAvatar} className="sr-only" />
          </label>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {profileAvatars.map((option) => (
              <button key={option} onClick={() => setAvatar(option)} className={`overflow-hidden rounded-full border-2 p-0.5 transition ${avatar === option ? "border-[#175cd3]" : "border-transparent hover:border-[#a9c5ed]"}`} aria-label="Choose this avatar">
                <img src={option} alt="" className="h-11 w-11 rounded-full object-cover" />
              </button>
            ))}
          </div>
          <div className="mt-6 border-t border-[#edf0f4] pt-5 text-[11px] leading-5 text-[#8290a3]">
            <p className="font-semibold text-[#46566e]">@{user.username}</p>
            <p>{user.email}</p>
          </div>
          <div className="mt-5 rounded-xl border border-[#dce5f2] bg-[#f7faff] p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-bold text-[#2a3b53]">Public profile preview</p>
              <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${exchange.enabled ? "bg-[#dff7ec] text-[#19734f]" : "bg-[#edf0f4] text-[#718096]"}`}>{exchange.enabled ? "Open to exchange" : "Not exchanging"}</span>
            </div>
            {exchange.enabled ? (
              <>
                <p className="mt-3 text-[11px] font-semibold leading-5 text-[#40536d]">{exchange.lookingFor || "Add what you are looking for."}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{exchange.categories.map((category) => <span key={category} className="rounded-full bg-white px-2 py-1 text-[9px] font-semibold text-[#41628d]">{category}</span>)}</div>
                {exchange.description && <p className="mt-2 text-[10px] leading-4 text-[#78869a]">{exchange.description}</p>}
              </>
            ) : <p className="mt-2 text-[10px] leading-4 text-[#8490a2]">Exchange preferences are hidden from other students.</p>}
          </div>
        </section>

        <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-7 shadow-[0_6px_26px_rgba(27,47,81,.05)]">
          <h2 className="text-[16px] font-bold text-[#223149]">Public profile</h2>
          <label className="mt-5 block text-[12px] font-semibold text-[#34455d]">
            Nickname
            <input value={nickname} onChange={(event) => { setNickname(event.target.value); setError(""); }} maxLength={30} className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[13px] font-normal outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            <span className="mt-1.5 block text-[10px] font-normal text-[#8b96a7]">This is the name shown to other CampusHub users.</span>
          </label>
          <div className="my-6 h-px bg-[#edf0f4]" />
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[13px] font-bold text-[#34455d]">Preferred trading areas</h3>
              <p className="mt-1 text-[11px] text-[#8490a2]">Select 1–3 public campus or nearby community areas.</p>
            </div>
            <span className="rounded-full bg-[#edf4ff] px-2.5 py-1 text-[10px] font-bold text-[#175cd3]">{areas.length} of 3 selected</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {tradingAreas.map((area) => {
              const selected = areas.includes(area);
              return (
                <button key={area} onClick={() => toggleArea(area)} className={`flex h-11 items-center gap-2.5 rounded-xl border px-3 text-left text-[11px] font-semibold transition ${selected ? "border-[#175cd3] bg-[#edf4ff] text-[#175cd3]" : "border-[#dfe5ed] text-[#57667b] hover:border-[#b6c9e5]"}`}>
                  <span className={`grid h-4 w-4 place-items-center rounded border ${selected ? "border-[#175cd3] bg-[#175cd3] text-white" : "border-[#b8c2d0]"}`}>{selected && <Icon name="check" size={10} />}</span>
                  {area}
                </button>
              );
            })}
          </div>
          <div className="mt-5 rounded-xl bg-[#f6f8fb] px-4 py-3 text-[11px] leading-5 text-[#6e7c91]">
            <span className="font-bold text-[#41536d]">Privacy note:</span> CampusHub does not request GPS location, precise addresses, or student identity verification.
          </div>
          <div className="my-6 h-px bg-[#edf0f4]" />
          <div className="flex items-start justify-between gap-6">
            <div>
              <h3 className="flex items-center gap-2 text-[13px] font-bold text-[#34455d]"><span className="text-[#175cd3]"><Icon name="swap" size={17} /></span> Exchange preferences</h3>
              <p className="mt-1 text-[11px] leading-5 text-[#8490a2]">Let other students know what you are open to trading for.</p>
              <button type="button" onClick={() => { setError(""); setExchange((current) => ({ ...current, categories: [], lookingFor: "", description: "" })); }} className="mt-2 text-[11px] font-bold text-[#a23c47] hover:underline">Clear exchange preferences</button>
            </div>
            <button type="button" role="switch" aria-checked={exchange.enabled} onClick={() => setExchange((current) => ({ ...current, enabled: !current.enabled }))} className={`relative h-7 w-12 shrink-0 rounded-full transition ${exchange.enabled ? "bg-[#175cd3]" : "bg-[#c9d1dc]"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition ${exchange.enabled ? "left-6" : "left-1"}`} />
              <span className="sr-only">Make exchange status public</span>
            </button>
          </div>
          <div className={`mt-5 space-y-5 ${exchange.enabled ? "" : "pointer-events-none opacity-45"}`} aria-disabled={!exchange.enabled}>
            <div>
              <p className="text-[12px] font-semibold text-[#34455d]">Exchange categories</p>
              <p className="mt-1 text-[10px] text-[#8995a6]">Select all categories you would consider.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {exchangeCategories.map((category) => {
                  const selected = exchange.categories.includes(category);
                  return <button type="button" key={category} onClick={() => toggleExchangeCategory(category)} className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-left text-[10px] font-semibold transition ${selected ? "border-[#175cd3] bg-[#edf4ff] text-[#175cd3]" : "border-[#dfe5ed] text-[#5d6b80] hover:border-[#b6c9e5]"}`}><span className={`grid h-4 w-4 place-items-center rounded border ${selected ? "border-[#175cd3] bg-[#175cd3] text-white" : "border-[#b8c2d0]"}`}>{selected && <Icon name="check" size={10} />}</span>{category}</button>;
                })}
              </div>
            </div>
            <label className="block text-[12px] font-semibold text-[#34455d]">
              What do you want to exchange for?
              <input value={exchange.lookingFor} onChange={(event) => setExchange((current) => ({ ...current, lookingFor: event.target.value }))} maxLength={100} placeholder="e.g. A mechanical keyboard or recent biology textbooks" className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[12px] font-normal outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
              <span className="mt-1.5 block text-right text-[9px] font-normal text-[#97a1af]">{exchange.lookingFor.length}/100</span>
            </label>
            <label className="block text-[12px] font-semibold text-[#34455d]">
              Custom exchange description
              <textarea value={exchange.description} onChange={(event) => setExchange((current) => ({ ...current, description: event.target.value }))} maxLength={240} rows={3} placeholder="Share condition preferences, flexibility, or other helpful details." className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
              <span className="mt-1 block text-right text-[9px] font-normal text-[#97a1af]">{exchange.description.length}/240</span>
            </label>
          </div>
          <div className="mt-5 flex items-center justify-between gap-5 rounded-xl border border-[#e2e8f0] bg-[#fafbfd] p-4">
            <div><p className="text-[11px] font-bold text-[#40516a]">Exchange match suggestions</p><p className="mt-1 text-[10px] leading-4 text-[#8490a2]">Get in-app suggestions when another student’s preferences may match yours.</p></div>
            <button type="button" role="switch" aria-checked={exchange.matchNotifications} onClick={() => setExchange((current) => ({ ...current, matchNotifications: !current.matchNotifications }))} className={`relative h-7 w-12 shrink-0 rounded-full transition ${exchange.matchNotifications ? "bg-[#175cd3]" : "bg-[#c9d1dc]"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition ${exchange.matchNotifications ? "left-6" : "left-1"}`} />
              <span className="sr-only">Exchange match suggestions</span>
            </button>
          </div>
          {error && <div role="alert" className="mt-4 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{error}</div>}
          <div className="mt-6 flex items-center justify-end gap-3">
            <button onClick={onBack} className="h-11 rounded-xl border border-[#d6dee9] px-5 text-[12px] font-bold text-[#5d6c80] transition hover:bg-[#f6f8fb]">Cancel</button>
            <button onClick={save} className="h-11 rounded-xl bg-[#175cd3] px-6 text-[12px] font-bold text-white transition hover:bg-[#124eaf]">Save Changes</button>
          </div>
        </section>
      </div>
    </main>
  );
}

function ListingFormPage({
  product,
  backendMode,
  onSubmit,
  onCancel,
}: {
  product?: Product;
  backendMode: boolean;
  onSubmit: (draft: ListingDraft) => void;
  onCancel: () => void;
}) {
  const occupied = product?.apiStatus === "RESERVED" || product?.apiStatus === "SWAPPING";
  const [draft, setDraft] = useState<ListingDraft>({
    title: product?.title ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "Textbooks",
    condition: normalizeConditionOption(product?.condition),
    price: product ? String(product.price) : "",
    quantity: product ? String(product.quantity) : "1",
    location: product?.location ?? "Central Campus",
    photos: product?.gallery ?? [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const update = (field: keyof ListingDraft, value: string | string[]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const addPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (draft.photos.length + files.length > 9) {
      setErrors((current) => ({ ...current, photos: `You can upload up to 9 photos. ${9 - draft.photos.length} slot${9 - draft.photos.length === 1 ? "" : "s"} remaining.` }));
      return;
    }
    const supported = ["image/jpeg", "image/png", "image/webp"];
    const invalidType = files.find((file) => !supported.includes(file.type));
    if (invalidType) {
      setErrors((current) => ({ ...current, photos: `${invalidType.name} is not supported. Use JPG, PNG, or WebP.` }));
      return;
    }
    const oversized = files.find((file) => file.size > 5 * 1024 * 1024);
    if (oversized) {
      setErrors((current) => ({ ...current, photos: `${oversized.name} is larger than 5 MB.` }));
      return;
    }
    const previews = await Promise.all(files.map((file) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("File read failed"));
      reader.readAsDataURL(file);
    })));
    update("photos", [...draft.photos, ...previews]);
  };

  const movePhoto = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.photos.length) return;
    const next = [...draft.photos];
    [next[index], next[target]] = [next[target], next[index]];
    update("photos", next);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!draft.title.trim()) nextErrors.title = "Product title is required.";
    if (!draft.description.trim()) nextErrors.description = "Product description is required.";
    if (!draft.price || Number(draft.price) <= 0) nextErrors.price = "Enter a selling price greater than 0.";
    if (!backendMode && (!draft.quantity || !Number.isInteger(Number(draft.quantity)) || Number(draft.quantity) < 1)) nextErrors.quantity = "Available quantity must be at least 1.";
    if (!draft.photos.length) nextErrors.photos = "Add at least one product photo.";
    setErrors(nextErrors);
    if (!Object.keys(nextErrors).length) onSubmit(draft);
  };

  const fieldClass = (invalid = false) => `mt-2 h-11 w-full rounded-xl border bg-[#fbfcfe] px-3.5 text-[13px] font-normal outline-none transition focus:bg-white focus:ring-4 ${invalid ? "border-[#db5964] focus:border-[#db5964] focus:ring-[#db5964]/10" : "border-[#dce3ec] focus:border-[#175cd3] focus:ring-[#175cd3]/10"}`;

  return (
    <main className="mx-auto max-w-[1120px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onCancel} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] transition hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Cancel and go back</button>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">{product ? "Manage listing" : "Sell on CampusHub"}</p>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">{product ? "Edit listing" : "Create a new listing"}</h1>
          <p className="mt-2 text-[13px] text-[#788598]">{product ? "Update the details students see in the marketplace." : "Share the details students need to buy or exchange your item."}</p>
        </div>
        {!backendMode && <div className="rounded-xl border border-[#dbe6f6] bg-[#f3f7fd] px-4 py-3 text-[11px] leading-5 text-[#59708f]"><span className="font-bold text-[#315078]">Prototype listing</span><br />Published to this browser only</div>}
        {occupied && <p className="text-sm text-[#59708f]">This item is occupied. You can still edit its description and photos.</p>}
      </div>

      <form onSubmit={submit} noValidate className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-7 shadow-[0_6px_26px_rgba(27,47,81,.05)]">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf4ff] text-[12px] font-bold text-[#175cd3]">1</span>
            <div><h2 className="text-[16px] font-bold text-[#223149]">Item details</h2><p className="mt-0.5 text-[11px] text-[#8591a3]">Describe what you are offering.</p></div>
          </div>
          <div className="space-y-5">
            <label className="block text-[12px] font-semibold text-[#34455d]">
              Product title <span className="text-[#d14350]">*</span>
              <input value={draft.title} disabled={occupied} onChange={(event) => update("title", event.target.value)} maxLength={80} className={fieldClass(Boolean(errors.title))} placeholder="e.g. Introduction to Psychology, 12th Edition" aria-invalid={Boolean(errors.title)} />
              <span className="mt-1.5 flex justify-between text-[10px] font-normal"><span className="text-[#b42332]">{errors.title}</span><span className="text-[#8b96a7]">{draft.title.length}/80</span></span>
            </label>
            <label className="block text-[12px] font-semibold text-[#34455d]">
              Description <span className="text-[#d14350]">*</span>
              <textarea value={draft.description} onChange={(event) => update("description", event.target.value)} rows={6} maxLength={1000} className={`mt-2 w-full resize-none rounded-xl border bg-[#fbfcfe] px-3.5 py-3 text-[13px] font-normal leading-6 outline-none transition focus:bg-white focus:ring-4 ${errors.description ? "border-[#db5964] focus:border-[#db5964] focus:ring-[#db5964]/10" : "border-[#dce3ec] focus:border-[#175cd3] focus:ring-[#175cd3]/10"}`} placeholder="Include useful details such as edition, size, age, accessories, or signs of wear." aria-invalid={Boolean(errors.description)} />
              <span className="mt-1.5 flex justify-between text-[10px] font-normal"><span className="text-[#b42332]">{errors.description}</span><span className="text-[#8b96a7]">{draft.description.length}/1000</span></span>
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-[12px] font-semibold text-[#34455d]">Category
                <select value={draft.category} disabled={occupied} onChange={(event) => update("category", event.target.value)} className={fieldClass()}>
                  {["Textbooks", "Electronics", "Clothing", "Daily Essentials", "Other"].map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="block text-[12px] font-semibold text-[#34455d]">Condition
                <select value={draft.condition} disabled={occupied} onChange={(event) => update("condition", event.target.value)} className={fieldClass()}>
                  {CONDITION_OPTIONS.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="block text-[12px] font-semibold text-[#34455d]">Estimated selling price
                <div className="relative"><span className="absolute bottom-0 left-3.5 top-2 grid place-items-center text-[13px] text-[#738096]">￥</span><input type="number" min="0.01" step="0.01" value={draft.price} disabled={occupied} onChange={(event) => update("price", event.target.value)} className={`${fieldClass(Boolean(errors.price))} pl-8`} placeholder="0.00" /></div>
                {errors.price && <span className="mt-1.5 block text-[10px] font-normal text-[#b42332]">{errors.price}</span>}
              </label>
              {!backendMode && <label className="block text-[12px] font-semibold text-[#34455d]">Available quantity
                <input type="number" min="1" step="1" value={draft.quantity} onChange={(event) => update("quantity", event.target.value)} className={fieldClass(Boolean(errors.quantity))} />
                {errors.quantity && <span className="mt-1.5 block text-[10px] font-normal text-[#b42332]">{errors.quantity}</span>}
              </label>}
            </div>
            <label className="block text-[12px] font-semibold text-[#34455d]">Trading location
              <select value={draft.location} disabled={occupied} onChange={(event) => update("location", event.target.value)} className={fieldClass()}>
                {tradingAreas.map((item) => <option key={item}>{item}</option>)}
              </select>
              <span className="mt-1.5 block text-[10px] font-normal text-[#8b96a7]">Choose a public campus or nearby community area.</span>
            </label>
          </div>
        </section>

        <aside className="sticky top-[100px] space-y-5">
          <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-6 shadow-[0_6px_26px_rgba(27,47,81,.05)]">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf4ff] text-[12px] font-bold text-[#175cd3]">2</span>
              <div><h2 className="text-[15px] font-bold text-[#223149]">Product photos</h2><p className="mt-0.5 text-[10px] text-[#8591a3]">{draft.photos.length} of 9 uploaded</p></div>
            </div>
            <label className="mt-5 grid min-h-[112px] cursor-pointer place-items-center rounded-xl border border-dashed border-[#b9c9de] bg-[#f8fafd] p-4 text-center transition hover:border-[#175cd3] hover:bg-[#f2f7ff]">
              <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={addPhotos} className="sr-only" />
              <span><span className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-[#e8f1ff] text-[#175cd3]"><Icon name="sparkles" size={17} /></span><span className="mt-2 block text-[11px] font-bold text-[#315078]">Choose product photos</span><span className="mt-1 block text-[9px] text-[#8995a7]">JPG, PNG, WebP · 5 MB each</span></span>
            </label>
            {errors.photos && <div role="alert" className="mt-3 rounded-lg bg-[#fff2f3] px-3 py-2.5 text-[10px] leading-4 text-[#b42332]">{errors.photos}</div>}
            {draft.photos.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {draft.photos.map((photo, index) => (
                  <div key={`${photo.slice(0, 30)}-${index}`} className="group relative aspect-square overflow-hidden rounded-lg border border-[#dfe5ed] bg-[#eef2f6]">
                    <img src={photo} alt={`Listing preview ${index + 1}`} className="h-full w-full object-cover" />
                    {index === 0 && <span className="absolute left-1 top-1 rounded bg-[#175cd3] px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wide text-white">Cover</span>}
                    <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                      <div className="flex gap-0.5">
                        <button type="button" onClick={() => movePhoto(index, -1)} disabled={index === 0} className="grid h-5 w-5 place-items-center rounded bg-white/95 text-[#33465f] shadow disabled:opacity-30" aria-label="Move photo left"><span className="rotate-180"><Icon name="arrow" size={10} /></span></button>
                        <button type="button" onClick={() => movePhoto(index, 1)} disabled={index === draft.photos.length - 1} className="grid h-5 w-5 place-items-center rounded bg-white/95 text-[#33465f] shadow disabled:opacity-30" aria-label="Move photo right"><Icon name="arrow" size={10} /></button>
                      </div>
                      <button type="button" onClick={() => update("photos", draft.photos.filter((_, photoIndex) => photoIndex !== index))} className="grid h-5 w-5 place-items-center rounded bg-[#a53642] text-[12px] font-bold text-white shadow" aria-label="Remove photo">×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[9px] leading-4 text-[#8793a5]">The first photo is your cover. Use the arrows to reorder photos.</p>
          </section>
          <section className="rounded-[18px] border border-[#dce5f1] bg-[#f4f8fd] p-5">
            <h3 className="text-[12px] font-bold text-[#30445f]">Ready to publish?</h3>
            <p className="mt-1 text-[10px] leading-4 text-[#718097]">Your active listing will appear immediately in the public marketplace.</p>
            <button type="submit" className="mt-4 h-11 w-full rounded-xl bg-[#175cd3] text-[12px] font-bold text-white shadow-sm transition hover:bg-[#124eaf]">{product ? "Save Changes" : "Publish Listing"}</button>
            <button type="button" onClick={onCancel} className="mt-2 h-10 w-full rounded-xl text-[11px] font-bold text-[#66758a] transition hover:bg-white">Cancel</button>
          </section>
        </aside>
      </form>
    </main>
  );
}

function MyListingsPage({
  listings,
  pageControls,
  onView,
  onEdit,
  onToggleStatus,
  onCreate,
  onBack,
}: {
  listings: Product[];
  pageControls?: React.ReactNode;
  onView: (id: number) => void;
  onEdit: (id: number) => void;
  onToggleStatus: (product: Product) => void;
  onCreate: () => void;
  onBack: () => void;
}) {
  const activeCount = listings.filter((item) => (item.status ?? "Active") === "Active").length;
  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] transition hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Back to Marketplace</button>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Seller workspace</p>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">My Listings</h1>
          <p className="mt-2 text-[13px] text-[#788598]">{pageControls ? `${listings.length} listings on this page` : `${activeCount} active · ${listings.length - activeCount} delisted`}</p>
        </div>
        <button onClick={onCreate} className="flex h-11 items-center gap-2 rounded-xl bg-[#175cd3] px-5 text-[12px] font-bold text-white shadow-sm transition hover:bg-[#124eaf]"><span className="text-lg leading-none">+</span> Create Listing</button>
      </div>
      {listings.length ? (
        <div className="space-y-3">
          {listings.map((product) => (
            <article key={product.id} className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-[0_4px_18px_rgba(27,47,81,.04)] sm:grid-cols-[112px_minmax(0,1fr)] lg:grid-cols-[112px_minmax(0,1fr)_130px_180px] lg:gap-5">
              <div className="relative h-[88px] overflow-hidden rounded-xl bg-[#edf1f5]">
                <img src={product.image} alt={product.alt} className={`h-full w-full object-cover ${product.status === "Delisted" || product.status === "Removed" ? "grayscale opacity-60" : ""}`} />
                <span className={`absolute left-2 top-2 rounded-full px-2 py-1 text-[8px] font-bold ${product.status === "Removed" ? "bg-[#fdeaec] text-[#a83c47]" : product.status === "Delisted" ? "bg-[#eef0f3] text-[#667184]" : "bg-[#e4f6ed] text-[#247453]"}`}>{product.status ?? "Active"}</span>
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-bold text-[#223149]">{product.title}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#7b8799]">
                  <span>{product.condition}</span><span>{product.quantity} available</span><span className="flex items-center gap-1"><Icon name="location" size={12} />{product.location}</span>
                </div>
                <button onClick={() => onView(product.id)} className="mt-3 text-[10px] font-bold text-[#175cd3] hover:underline">View Details</button>
              </div>
              <p className="text-[20px] font-bold text-[#175cd3] lg:text-right">{formatCny(product.price)}</p>
              {product.status !== "Sold" && <div className="grid grid-cols-2 gap-2">
                <button disabled={product.status === "Removed"} onClick={() => onEdit(product.id)} className="h-9 rounded-lg border border-[#cdd8e7] text-[10px] font-bold text-[#405775] transition hover:border-[#175cd3] hover:text-[#175cd3]">Edit</button>
                <button disabled={!!product.status && !["Active", "Delisted"].includes(product.status)} onClick={() => onToggleStatus(product)} className={`h-9 rounded-lg text-[10px] font-bold transition ${product.status === "Delisted" ? "bg-[#eaf2ff] text-[#175cd3] hover:bg-[#dceaff]" : "border border-[#e4c5c9] text-[#a03b46] hover:bg-[#fff3f4]"}`}>{product.status === "Delisted" ? "Relist" : "Delist"}</button>
              </div>}
            </article>
          ))}
        </div>
      ) : (
        <section className="grid min-h-[360px] place-items-center rounded-[22px] border border-dashed border-[#cbd5e2] bg-white text-center">
          <div><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="sparkles" size={21} /></span><h2 className="mt-4 text-[16px] font-bold text-[#25354c]">You have no listings yet</h2><p className="mt-1 text-[12px] text-[#7d899b]">Publish your first item for students nearby.</p><button onClick={onCreate} className="mt-5 rounded-xl bg-[#175cd3] px-5 py-2.5 text-[11px] font-bold text-white">Create Listing</button></div>
        </section>
      )}
      {pageControls}
    </main>
  );
}

function CartPage({
  lines,
  getStock,
  onQuantity,
  onRemove,
  onContinue,
  onCheckout,
}: {
  lines: { product: Product; quantity: number }[];
  getStock: (id: number) => number;
  onQuantity: (id: number, quantity: number) => void;
  onRemove: (id: number) => void;
  onContinue: () => void;
  onCheckout: () => void;
}) {
  const groups = Array.from(lines.reduce((map, line) => {
    const key = line.product.seller.name;
    map.set(key, [...(map.get(key) ?? []), line]);
    return map;
  }, new Map<string, typeof lines>()));
  const total = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const hasStockIssue = lines.some((line) => line.quantity > getStock(line.product.id) || getStock(line.product.id) < 1);

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Your selections</p><h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">Shopping Cart</h1><p className="mt-2 text-[13px] text-[#788598]">{lines.reduce((sum, line) => sum + line.quantity, 0)} items from {groups.length} seller{groups.length === 1 ? "" : "s"}</p></div>
        <button onClick={onContinue} className="flex items-center gap-2 text-[12px] font-bold text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Continue Shopping</button>
      </div>
      {!lines.length ? (
        <section className="grid min-h-[430px] place-items-center rounded-[22px] border border-dashed border-[#cbd5e2] bg-white text-center">
          <div><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="cart" size={25} /></span><h2 className="mt-5 text-[18px] font-bold text-[#25354c]">Your cart is ready for a great find</h2><p className="mt-2 text-[12px] text-[#7d899b]">Browse the marketplace and add something you need.</p><button onClick={onContinue} className="mt-6 rounded-xl bg-[#175cd3] px-6 py-3 text-[12px] font-bold text-white">Explore Marketplace</button></div>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="space-y-4">
            {groups.map(([seller, sellerLines]) => (
              <article key={seller} className="overflow-hidden rounded-[20px] border border-[#e1e7ef] bg-white shadow-[0_5px_22px_rgba(27,47,81,.04)]">
                <div className="flex items-center justify-between border-b border-[#edf0f4] bg-[#fafbfd] px-5 py-3.5"><p className="text-[11px] text-[#7b8799]">Sold by <span className="font-bold text-[#34455d]">{seller}</span></p><span className="text-[10px] font-semibold text-[#65758b]">{sellerLines[0].product.location}</span></div>
                {sellerLines.map(({ product, quantity }, index) => {
                  const stock = getStock(product.id);
                  return (
                    <div key={product.id} className={`grid grid-cols-[72px_minmax(0,1fr)] items-center gap-3 p-4 sm:grid-cols-[96px_minmax(0,1fr)_110px_90px] sm:gap-4 sm:p-5 ${index ? "border-t border-[#edf0f4]" : ""}`}>
                      <img src={product.image} alt={product.alt} className="h-16 w-[72px] rounded-xl object-cover sm:h-[82px] sm:w-24" />
                      <div className="min-w-0"><h3 className="truncate text-[14px] font-bold text-[#24344b]">{product.title}</h3><p className="mt-1.5 text-[10px] text-[#7c899b]">{product.condition} · {product.location} · {formatCny(product.price)} each</p><button onClick={() => onRemove(product.id)} className="mt-3 text-[10px] font-bold text-[#a63e49] hover:underline">Remove</button></div>
                      <div>
                        <div className="flex h-9 items-center rounded-lg border border-[#d9e1eb]">
                          <button onClick={() => onQuantity(product.id, quantity - 1)} className="h-full w-8 text-[#53647a]" aria-label="Decrease quantity">−</button>
                          <span className="grid h-full flex-1 place-items-center border-x border-[#e2e7ee] text-[11px] font-bold">{quantity}</span>
                          <button onClick={() => onQuantity(product.id, quantity + 1)} disabled={quantity >= stock} className="h-full w-8 text-[#53647a] disabled:cursor-not-allowed disabled:opacity-30" aria-label="Increase quantity">+</button>
                        </div>
                        <p className={`mt-1.5 text-center text-[9px] ${stock < quantity ? "font-bold text-[#b42332]" : "text-[#8b96a6]"}`}>{stock < 1 ? "Unavailable" : `${stock} available`}</p>
                      </div>
                      <p className="text-right text-[16px] font-bold text-[#175cd3]">{formatCny((product.price * quantity))}</p>
                    </div>
                  );
                })}
              </article>
            ))}
          </section>
          <aside className="sticky top-[100px] rounded-[20px] border border-[#e1e7ef] bg-white p-6 shadow-[0_8px_28px_rgba(27,47,81,.06)]">
            <h2 className="text-[16px] font-bold text-[#24344b]">Order summary</h2>
            <div className="mt-5 space-y-3 border-b border-[#edf0f4] pb-5 text-[11px]"><div className="flex justify-between text-[#718095]"><span>Subtotal</span><span className="font-semibold text-[#36475e]">{formatCny(total)}</span></div><div className="flex justify-between text-[#718095]"><span>Marketplace fee</span><span className="font-semibold text-[#27805f]">Free</span></div></div>
            <div className="mt-5 flex items-end justify-between"><span className="text-[12px] font-bold text-[#34455d]">Total</span><span className="text-[25px] font-bold text-[#175cd3]">{formatCny(total)}</span></div>
            {hasStockIssue && <div className="mt-4 rounded-lg bg-[#fff2f3] px-3 py-2.5 text-[10px] leading-4 text-[#b42332]">Adjust or remove unavailable items before checkout.</div>}
            <button onClick={onCheckout} disabled={hasStockIssue} className="mt-5 h-12 w-full rounded-xl bg-[#175cd3] text-[12px] font-bold text-white transition hover:bg-[#124eaf] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">Proceed to Checkout</button>
            <p className="mt-3 text-center text-[9px] leading-4 text-[#8995a7]">No payment is collected in this prototype.</p>
          </aside>
        </div>
      )}
    </main>
  );
}

function CheckoutPage({ lines, onBack, onSubmit, submitting = false }: { lines: { product: Product; quantity: number }[]; onBack: () => void; onSubmit: () => void; submitting?: boolean }) {
  const total = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Back to Cart</button>
      <div className="mb-7"><p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Final review</p><h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">Checkout</h1><p className="mt-2 text-[13px] text-[#788598]">Review the mock order before reserving these items.</p></div>
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_310px]">
        <section className="overflow-hidden rounded-[20px] border border-[#e1e7ef] bg-white">
          <div className="border-b border-[#edf0f4] px-6 py-4"><h2 className="text-[15px] font-bold text-[#26364d]">Products and pickup areas</h2></div>
          {lines.map(({ product, quantity }) => (
            <div key={product.id} className="grid grid-cols-[70px_1fr_auto] items-center gap-4 border-b border-[#edf0f4] px-6 py-4 last:border-0">
              <img src={product.image} alt="" className="h-16 w-[70px] rounded-lg object-cover" />
              <div><p className="text-[12px] font-bold text-[#304158]">{product.title} <span className="font-normal text-[#8190a3]">× {quantity}</span></p><p className="mt-1 text-[10px] text-[#78869a]">Seller: {product.seller.name}</p><p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#58708f]"><Icon name="location" size={12} />{product.location}</p></div>
              <p className="text-[14px] font-bold text-[#175cd3]">{formatCny((product.price * quantity))}</p>
            </div>
          ))}
        </section>
        <aside className="rounded-[20px] border border-[#e1e7ef] bg-white p-6 shadow-[0_8px_28px_rgba(27,47,81,.06)]">
          <h2 className="text-[15px] font-bold text-[#26364d]">Reservation total</h2><p className="mt-5 text-[10px] leading-5 text-[#748297]">Submitting creates a mock order and reserves inventory for 30 minutes. No real payment will occur.</p>
          <div className="my-5 h-px bg-[#edf0f4]" /><div className="flex items-end justify-between"><span className="text-[11px] font-bold">Total</span><span className="text-[24px] font-bold text-[#175cd3]">{formatCny(total)}</span></div>
          <button onClick={onSubmit} disabled={submitting} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#175cd3] text-[12px] font-bold text-white hover:bg-[#124eaf] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">{submitting ? <><Spinner /> Reserving…</> : "Submit Order"}</button>
        </aside>
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    "Awaiting Payment": "bg-[#fff5df] text-[#9a650d]",
    "Awaiting Pickup": "bg-[#eaf2ff] text-[#175cd3]",
    Completed: "bg-[#e5f7ef] text-[#247453]",
    Cancelled: "bg-[#f1f2f4] text-[#667184]",
    Expired: "bg-[#fff0f1] text-[#a23c47]",
  };
  return <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${styles[status]}`}>{status}</span>;
}

function OrdersPage({ orders, user, onView, onBack }: { orders: Order[]; user: User; onView: (id: string) => void; onBack: () => void }) {
  const [scope, setScope] = useState<"purchases" | "sales">("purchases");
  const relevant = scope === "purchases" ? orders.filter((order) => order.buyerId === user.username) : orders.filter((order) => order.items.some((item) => item.sellerId === user.username));
  const statuses: OrderStatus[] = ["Awaiting Payment", "Awaiting Pickup", "Completed", "Cancelled", "Expired"];
  return (
    <main className="mx-auto max-w-[1120px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Back to Marketplace</button>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Purchase history</p><h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">My Orders</h1></div><div className="flex rounded-xl bg-[#e9eef5] p-1"><button onClick={() => setScope("purchases")} className={`rounded-lg px-4 py-2 text-[10px] font-bold ${scope === "purchases" ? "bg-white text-[#175cd3] shadow-sm" : "text-[#65748a]"}`}>My Purchases</button><button onClick={() => setScope("sales")} className={`rounded-lg px-4 py-2 text-[10px] font-bold ${scope === "sales" ? "bg-white text-[#175cd3] shadow-sm" : "text-[#65748a]"}`}>Incoming Sales</button></div></div>
      {!relevant.length ? <div className="grid min-h-[340px] place-items-center rounded-[22px] border border-dashed border-[#cbd5e2] bg-white text-center"><div><Icon name="cart" size={28} /><h2 className="mt-4 font-bold">No orders here yet</h2><p className="mt-1 text-[11px] text-[#7d899b]">Your {scope === "purchases" ? "purchases" : "incoming sales"} will appear here.</p></div></div> :
        <div className="space-y-7">{statuses.map((status) => {
          const sectionOrders = relevant.filter((order) => order.status === status);
          if (!sectionOrders.length) return null;
          return <section key={status}><div className="mb-3 flex items-center gap-2"><StatusBadge status={status} /><span className="text-[10px] text-[#8490a2]">{sectionOrders.length} order{sectionOrders.length > 1 ? "s" : ""}</span></div><div className="space-y-3">{sectionOrders.map((order) => (
            <article key={order.id} className="grid grid-cols-1 items-center gap-3 rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-[0_4px_18px_rgba(27,47,81,.04)] lg:grid-cols-[1fr_170px_130px] lg:gap-5">
              <div className="flex items-center gap-4"><div className="flex -space-x-3">{order.items.slice(0, 3).map((item) => <img key={item.productId} src={item.image} alt="" className="h-14 w-14 rounded-xl border-2 border-white object-cover" />)}</div><div><p className="text-[11px] font-bold text-[#26374f]">{order.id}</p><p className="mt-1 max-w-[390px] truncate text-[10px] text-[#768397]">{order.items.map((item) => `${item.title} × ${item.quantity}`).join(", ")}</p><p className="mt-1 text-[9px] text-[#929cab]">{scope === "purchases" ? `Seller: ${Array.from(new Set(order.items.map((item) => item.sellerName))).join(", ")}` : `Buyer: ${order.buyerName}`}{order.pickupLocation ? ` · ${order.pickupLocation}` : ""}</p></div></div>
              <p className="text-[17px] font-bold text-[#175cd3] lg:text-right">{formatCny(order.total)}</p>
              <button onClick={() => onView(order.id)} className="h-9 rounded-lg border border-[#cbd7e7] text-[10px] font-bold text-[#365477] hover:border-[#175cd3] hover:text-[#175cd3]">Order Details</button>
            </article>
          ))}</div></section>;
        })}</div>}
    </main>
  );
}

function OrderDetailsPage({
  order,
  user,
  now,
  onBack,
  onPay,
  onCancel,
  onExpire,
  onPickup,
  onHandover,
  onConfirmReceipt,
  reviewTargets,
  onReview,
  pickupOptions,
  backendReview,
  backendMode = false,
}: {
  backendMode?: boolean;
  order: Order; user: User; now: number; onBack: () => void; onPay: () => void; onCancel: () => void; onExpire: () => void; onPickup: (pickupPointId: number, location: string) => void; onHandover: () => void; onConfirmReceipt: () => void; pickupOptions?: { id: number; name: string }[];
  backendReview?: React.ReactNode;
  reviewTargets: { id: string; name: string; reviewed: boolean }[];
  onReview: (target: { id: string; name: string }) => void;
}) {
  const [pickup, setPickup] = useState(order.pickupLocation ?? "");
  useEffect(() => { setPickup(order.pickupLocation ?? ""); }, [order.id, order.pickupLocation]);
  const isBuyer = order.buyerId === user.username;
  const isSeller = order.items.some((item) => item.sellerId === user.username);
  const seconds = Math.max(0, Math.floor((order.expiresAt - now) / 1000));
  const timer = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const area = order.items[0]?.location ?? "Central Campus";
  const locations = pickupOptions?.length
    ? pickupOptions.map((option) => option.name)
    : backendMode ? [] : pickupLocations[area] ?? [`${area} Community Center`, `${area} Public Library Entrance`, `${area} Transit Stop`];
  const progress = order.status === "Completed" ? 4 : order.status === "Awaiting Pickup" ? (order.handedOver ? 3 : 2) : order.status === "Awaiting Payment" ? 1 : 0;
  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Back to My Orders</button>
      <div className="rounded-[22px] border border-[#e1e7ef] bg-white p-7 shadow-[0_7px_28px_rgba(27,47,81,.05)]">
        <div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8591a3]">Order {order.id}</p><h1 className="mt-2 text-[27px] font-bold text-[#1e2e45]">Order Details</h1><p className="mt-1 text-[11px] text-[#8290a3]">{isBuyer ? `Seller: ${Array.from(new Set(order.items.map((item) => item.sellerName))).join(", ")}` : `Buyer: ${order.buyerName}`}</p></div><StatusBadge status={order.status} /></div>
        {!["Cancelled", "Expired"].includes(order.status) && <div className="mt-8 grid grid-cols-4">{["Order placed", "Payment reserved", "Handed over", "Completed"].map((label, index) => <div key={label} className="relative text-center"><div className={`absolute left-0 right-0 top-3 h-0.5 ${index <= progress ? "bg-[#175cd3]" : "bg-[#dfe5ed]"} ${index === 0 ? "left-1/2" : ""} ${index === 3 ? "right-1/2" : ""}`} /><span className={`relative mx-auto grid h-6 w-6 place-items-center rounded-full text-[9px] font-bold ${index <= progress ? "bg-[#175cd3] text-white" : "bg-[#e9edf3] text-[#8490a2]"}`}>{index < progress ? <Icon name="check" size={11} /> : index + 1}</span><p className="mt-2 text-[9px] font-semibold text-[#647389]">{label}</p></div>)}</div>}
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-[20px] border border-[#e1e7ef] bg-white">{order.items.map((item) => <div key={item.productId} className="grid grid-cols-[72px_1fr_auto] items-center gap-4 border-b border-[#edf0f4] p-5 last:border-0"><img src={item.image} alt="" className="h-16 w-[72px] rounded-lg object-cover" /><div><h2 className="text-[12px] font-bold text-[#2a3b53]">{item.title} × {item.quantity}</h2><p className="mt-1 text-[10px] text-[#7c899b]">{item.condition} · {item.location}</p><p className="mt-1 text-[9px] text-[#8995a6]">{isBuyer ? `Seller: ${item.sellerName}` : `Buyer: ${order.buyerName}`}</p></div><p className="text-[14px] font-bold text-[#175cd3]">{formatCny((item.price * item.quantity))}</p></div>)}</section>
        <aside className="space-y-4">
          {order.status === "Awaiting Payment" && isBuyer && <section className="rounded-[18px] border border-[#f0d9aa] bg-[#fffbf2] p-5"><p className="text-[10px] font-bold uppercase tracking-wide text-[#9a650d]">Payment reservation</p><p className="mt-2 text-[27px] font-bold tabular-nums text-[#5b4826]">{timer}</p><p className="mt-1 text-[9px] leading-4 text-[#8a7650]">Demo countdown. Inventory releases when time expires.</p><button onClick={onPay} className="mt-4 h-10 w-full rounded-xl bg-[#175cd3] text-[11px] font-bold text-white">Simulate Payment</button><div className="mt-2 grid grid-cols-2 gap-2"><button onClick={onCancel} className="h-9 rounded-lg border border-[#dfc7c9] text-[9px] font-bold text-[#a23c47]">Cancel Order</button>{!backendMode && <button onClick={onExpire} className="h-9 rounded-lg border border-[#d9dfe8] text-[9px] font-bold text-[#65748a]">Expire Now</button>}</div></section>}
          {order.status === "Awaiting Pickup" && <section className="rounded-[18px] border border-[#dce5f1] bg-white p-5"><h2 className="text-[12px] font-bold text-[#2d405a]">Public pickup location</h2><p className="mt-1 text-[9px] leading-4 text-[#7b899c]">Choose a public meeting point in {area}. No GPS or home address is requested.</p>{isBuyer && !order.handedOver ? <><select value={pickup} onChange={(event) => setPickup(event.target.value)} className="mt-3 h-10 w-full rounded-lg border border-[#d7e0eb] bg-white px-3 text-[10px] outline-none focus:border-[#175cd3]"><option value="">Select a location</option>{locations.map((location) => <option key={location}>{location}</option>)}</select><button disabled={!pickup} onClick={() => onPickup(pickupOptions?.find((option) => option.name === pickup)?.id ?? -1, pickup)} className="mt-2 h-9 w-full rounded-lg bg-[#175cd3] text-[10px] font-bold text-white disabled:bg-[#aeb9c8]">Save Pickup Location</button></> : <p className="mt-3 rounded-lg bg-[#f1f6fd] px-3 py-2.5 text-[10px] font-bold text-[#315078]">{order.pickupLocation ?? "Buyer has not selected a location yet."}</p>}</section>}
          {order.status === "Awaiting Pickup" && isSeller && !order.handedOver && <button onClick={onHandover} className="h-11 w-full rounded-xl bg-[#175cd3] text-[11px] font-bold text-white">Mark as Handed Over</button>}
          {order.status === "Awaiting Pickup" && isBuyer && <button onClick={onConfirmReceipt} disabled={!order.handedOver} className="h-11 w-full rounded-xl bg-[#22805f] text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">{order.handedOver ? "Confirm Receipt" : "Waiting for Seller Handover"}</button>}
          <section className="rounded-[18px] border border-[#e1e7ef] bg-white p-5"><div className="flex justify-between text-[11px]"><span className="font-semibold text-[#6d7b8f]">Order total</span><span className="text-[20px] font-bold text-[#175cd3]">{formatCny(order.total)}</span></div></section>
          {backendReview}
          {order.status === "Completed" && reviewTargets.length > 0 && (
            <section className="rounded-[18px] border border-[#e1e7ef] bg-white p-5">
              <h2 className="text-[12px] font-bold text-[#2d405a]">Transaction reviews</h2>
              <p className="mt-1 text-[9px] leading-4 text-[#7b899c]">Only participants of this completed order can review each other, once per transaction.</p>
              {reviewTargets.map((target) => (
                <div key={target.id} className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#edf0f4] bg-[#fafbfd] px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-[#34455d]">{target.name}</p>
                  {target.reviewed
                    ? <span className="flex items-center gap-1 text-[10px] font-bold text-[#19734f]"><Icon name="check" size={12} /> Reviewed</span>
                    : <button onClick={() => onReview(target)} className="h-9 rounded-lg bg-[#175cd3] px-3 text-[10px] font-bold text-white hover:bg-[#124eaf]">Leave a Review</button>}
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

const exchangeInput = "mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[12px] font-normal outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10";
const exchangeCard = "rounded-[22px] border border-[#e1e7ef] bg-white p-6 shadow-[0_6px_26px_rgba(27,47,81,.05)]";
const primaryBtn = "flex h-11 items-center justify-center gap-2 rounded-xl bg-[#175cd3] px-6 text-[12px] font-bold text-white transition hover:bg-[#124eaf] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]";
const secondaryBtn = "flex h-11 items-center justify-center gap-2 rounded-xl border border-[#d6dee9] px-5 text-[12px] font-bold text-[#5d6c80] transition hover:bg-[#f6f8fb] disabled:cursor-not-allowed disabled:opacity-60";

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />;
}

function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button onClick={onClick} className="mb-6 flex items-center gap-2 text-[12px] font-semibold text-[#68768b] transition hover:text-[#175cd3]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> {label}</button>;
}

function PageTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return <div className="mb-7"><p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">{eyebrow}</p><h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">{title}</h1><p className="mt-2 max-w-[640px] text-[13px] text-[#788598]">{text}</p></div>;
}

function ErrorBox({ message }: { message: string }) {
  return message ? <div role="alert" className="mt-4 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] leading-5 text-[#b42332]">{message}</div> : null;
}

function SuccessBox({ message }: { message: string }) {
  return message ? <div role="status" className="mb-5 flex items-center gap-2 rounded-lg border border-[#bfe6d3] bg-[#f1fbf6] px-3.5 py-3 text-[12px] font-semibold text-[#19734f]"><Icon name="check" size={14} /> {message}</div> : null;
}

function ExchangeStatusBadge({ status }: { status: ExchangeStatus }) {
  const styles: Record<ExchangeStatus, string> = {
    Pending: "bg-[#fff4db] text-[#9a650d]",
    Accepted: "bg-[#e5f0ff] text-[#175cd3]",
    Completed: "bg-[#dff7ec] text-[#19734f]",
    Rejected: "bg-[#fdeaec] text-[#a83c47]",
    Countered: "bg-[#efeafc] text-[#6a47b8]",
    Expired: "bg-[#edf0f4] text-[#6d7b8f]",
    Cancelled: "bg-[#edf0f4] text-[#6d7b8f]",
  };
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${styles[status]}`}>{status}</span>;
}

function ExchangeItemList({ items, title }: { items: ExchangeItem[]; title?: string }) {
  return (
    <div>
      {title && <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">{title}</p>}
      <div className="mt-2 space-y-2">
        {items.map((item) => (
          <div key={item.productId} className="flex items-center gap-3 rounded-xl border border-[#e8ecf2] bg-[#fafbfd] p-2.5">
            <img src={item.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-bold text-[#2a3b53]">{item.title}</p><p className="text-[10px] text-[#7c899b]">{item.condition} · {item.location}</p></div>
            <p className="text-[12px] font-bold text-[#175cd3]">{formatCny(item.value)}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 flex justify-between text-[11px] font-semibold text-[#5d6b80]"><span>Estimated total</span><span className="text-[#175cd3]">{formatCny(totalValue(items))}</span></p>
    </div>
  );
}

function ProductPicker({ products, selectedIds, max = 5, reasonFor, onToggle, onError }: { products: Product[]; selectedIds: number[]; max?: number; reasonFor: (product: Product) => string; onToggle: (id: number) => void; onError: (message: string) => void }) {
  if (!products.length) return <p className="mt-3 rounded-xl border border-dashed border-[#ccd5e2] px-4 py-6 text-center text-[12px] text-[#7c8799]">No products available to choose from.</p>;
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {products.map((product) => {
        const selected = selectedIds.includes(product.id);
        const reason = reasonFor(product);
        const disabled = Boolean(reason) && !selected;
        return (
          <button key={product.id} type="button" aria-pressed={selected} disabled={disabled} onClick={() => {
            if (!selected && selectedIds.length >= max) { onError(`You can select up to ${max} products. Remove one before adding another.`); return; }
            onToggle(product.id);
          }} className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${selected ? "border-[#175cd3] bg-[#edf4ff]" : "border-[#dfe5ed] hover:border-[#b6c9e5]"} ${disabled ? "cursor-not-allowed opacity-55 hover:border-[#dfe5ed]" : ""}`}>
            <img src={product.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold text-[#2a3b53]">{product.title}</span><span className="block text-[10px] text-[#7c899b]">{product.condition} · {formatCny(product.price)}</span>{reason && <span className="block text-[10px] font-semibold text-[#b25a1b]">{reason}</span>}</span>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${selected ? "border-[#175cd3] bg-[#175cd3] text-white" : "border-[#b8c2d0]"}`}>{selected && <Icon name="check" size={11} />}</span>
          </button>
        );
      })}
    </div>
  );
}

function DemoAccountSwitcher({ currentId, onSwitch }: { currentId?: string; onSwitch: (username: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {demoAccounts.map((account) => (
        <button key={account.username} type="button" onClick={() => onSwitch(account.username)} disabled={currentId === account.username} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${currentId === account.username ? "border-[#175cd3] bg-[#edf4ff] text-[#175cd3]" : "border-[#d6dee9] bg-white text-[#40516a] hover:border-[#175cd3]"}`}>
          <img src={account.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
          {account.nickname.split(" ")[0]}{currentId === account.username && " (current)"}
        </button>
      ))}
    </div>
  );
}

function Stars({ value, size = 14, onSelect }: { value: number; size?: number; onSelect?: (value: number) => void }) {
  const [hover, setHover] = useState(0);
  const active = hover || value;
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= active;
        const icon = (
          <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className={filled ? "text-[#e8a33d]" : "text-[#c9d2de]"} aria-hidden="true">
            <path d="m12 2.5 2.95 6 6.55.95-4.75 4.6 1.1 6.5L12 17.6l-5.85 3.05 1.1-6.5L2.5 9.45l6.55-.95Z" />
          </svg>
        );
        return onSelect ? (
          <button key={star} type="button" aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`} onMouseEnter={() => setHover(star)} onMouseLeave={() => setHover(0)} onFocus={() => setHover(star)} onBlur={() => setHover(0)} onClick={() => onSelect(star)} className="transition hover:scale-110">{icon}</button>
        ) : <span key={star} aria-hidden="true">{icon}</span>;
      })}
    </div>
  );
}

function BadgeRow({ badges, max = 4 }: { badges: ReputationBadge[]; max?: number }) {
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.slice(0, max).map((badge) => (
        <span key={badge.id} title={badge.hint} className="flex items-center gap-1 rounded-full border border-[#cfe0f5] bg-[#f4f8ff] px-2.5 py-1 text-[9px] font-bold text-[#31578c]"><Icon name="check" size={10} />{badge.label}</span>
      ))}
    </div>
  );
}

function ReputationSummary({ reputation }: { reputation: Reputation }) {
  if (!reputation.count) {
    return (
      <div className="rounded-xl border border-dashed border-[#ccd5e2] bg-[#fafbfd] px-4 py-6 text-center">
        <p className="text-[13px] font-semibold text-[#34455d]">No reviews yet</p>
        <p className="mt-1 text-[11px] text-[#7c8799]">Reputation builds after completed orders and exchanges are reviewed.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
      <div>
        <div className="flex items-end gap-3">
          <p className="text-[38px] font-bold leading-none text-[#17233a]">{reputation.avg.toFixed(1)}</p>
          <div className="pb-1"><Stars value={Math.round(reputation.avg)} size={15} /><p className="mt-1 text-[10px] text-[#8490a2]">{reputation.count} review{reputation.count === 1 ? "" : "s"}</p></div>
        </div>
        {reputation.topTags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{reputation.topTags.map((tag) => <span key={tag} className="rounded-full bg-[#edf4ff] px-2 py-1 text-[9px] font-semibold text-[#41628d]">{tag}</span>)}</div>}
        <div className="mt-3"><BadgeRow badges={reputation.badges} /></div>
      </div>
      <div className="space-y-1.5 self-center">
        {reputation.distribution.map((row) => (
          <div key={row.star} className="flex items-center gap-2 text-[10px] text-[#647389]">
            <span className="w-5 shrink-0 font-semibold">{row.star}★</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#edf0f4]"><div className="h-full rounded-full bg-[#e8a33d]" style={{ width: `${reputation.count ? Math.round((row.count / reputation.count) * 100) : 0}%` }} /></div>
            <span className="w-5 text-right">{row.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewCard({ review, perspective, onOpenTransaction }: { review: Review; perspective: "received" | "given"; onOpenTransaction: () => void }) {
  const name = perspective === "received" ? review.reviewerName : review.recipientName;
  const avatar = perspective === "received" ? review.reviewerAvatar : review.recipientAvatar;
  return (
    <article className={`${exchangeCard} !p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src={avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
          <div>
            <p className="text-[12px] font-bold text-[#2a3b53]">{perspective === "received" ? `From ${name}` : `To ${name}`}</p>
            <p className="text-[10px] text-[#8490a2]">{formatDate(review.createdAt)}</p>
          </div>
        </div>
        <Stars value={review.rating} size={15} />
      </div>
      {review.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{review.tags.map((tag) => <span key={tag} className="rounded-full bg-[#edf4ff] px-2 py-1 text-[9px] font-semibold text-[#41628d]">{tag}</span>)}</div>}
      {review.feedback && <p className="mt-3 text-[12px] leading-5 text-[#4c5b72]">{review.feedback}</p>}
      <div className="mt-4 flex items-center justify-between border-t border-[#edf0f4] pt-3">
        <p className="text-[10px] text-[#8490a2]">{review.transactionType === "order" ? "Order" : "Exchange"} {review.transactionId}</p>
        <button onClick={onOpenTransaction} className="text-[10px] font-bold text-[#175cd3] hover:underline">View transaction</button>
      </div>
    </article>
  );
}

type ReviewContext = {
  transactionType: "order" | "exchange";
  transactionId: string;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyAvatar: string;
  title: string;
  totalLabel: string;
  items: { image: string; title: string; detail: string }[];
};

function ReviewFormPage({ context, onSubmit, onBack }: {
  context: ReviewContext;
  onSubmit: (rating: number, tags: string[], feedback: string) => Promise<string>;
  onBack: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const toggleTag = (tag: string) => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!rating) { setError("Select a star rating before submitting."); return; }
    setError("");
    setSubmitting(true);
    const result = await onSubmit(rating, tags, feedback);
    if (result) { setError(result); setSubmitting(false); }
  };
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Transaction" onClick={onBack} />
      <PageTitle eyebrow={`${context.transactionType === "order" ? "Order" : "Exchange"} review`} title="Leave a Review" text="Your review is public and linked to this completed transaction. Each participant can review the other only once." />
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[290px_1fr]">
        <aside className={exchangeCard}>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8994a6]">Transaction summary</p>
          <h2 className="mt-2 text-[15px] font-bold text-[#25364e]">{context.title}</h2>
          <div className="mt-4 space-y-2">
            {context.items.map((item) => (
              <div key={`${item.title}-${item.detail}`} className="flex items-center gap-3 rounded-xl border border-[#e8ecf2] bg-[#fafbfd] p-2.5">
                <img src={item.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-[#2a3b53]">{item.title}</p><p className="text-[10px] text-[#7c899b]">{item.detail}</p></div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] font-bold text-[#175cd3]">{context.totalLabel}</p>
          <div className="mt-4 flex items-center gap-2 border-t border-[#edf0f4] pt-4">
            <img src={context.counterpartyAvatar} alt="" className="h-9 w-9 rounded-full object-cover" />
            <div><p className="text-[10px] text-[#8994a6]">You are reviewing</p><p className="text-[12px] font-bold text-[#3a4c65]">{context.counterpartyName}</p></div>
          </div>
        </aside>
        <form onSubmit={submit} className={exchangeCard} noValidate>
          <h2 className="text-[15px] font-bold text-[#223149]">Your rating <span className="text-[#d14350]">*</span></h2>
          <div className="mt-3 flex items-center gap-3">
            <Stars value={rating} size={30} onSelect={(value) => { setRating(value); setError(""); }} />
            <span className="text-[12px] font-semibold text-[#5d6b80]">{rating ? `${rating} of 5` : "Tap a star"}</span>
          </div>
          <div className="mt-6">
            <p className="text-[12px] font-semibold text-[#34455d]">Review tags <span className="font-normal text-[#8b96a7]">(optional, select any)</span></p>
            <div className="mt-3 flex flex-wrap gap-2">
              {REVIEW_TAGS.map((tag) => {
                const selected = tags.includes(tag);
                return <button type="button" key={tag} onClick={() => toggleTag(tag)} aria-pressed={selected} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${selected ? "border-[#175cd3] bg-[#edf4ff] text-[#175cd3]" : "border-[#dfe5ed] text-[#5d6b80] hover:border-[#b6c9e5]"}`}>{tag}</button>;
              })}
            </div>
          </div>
          <label className="mt-6 block text-[12px] font-semibold text-[#34455d]">Written feedback <span className="font-normal text-[#8b96a7]">(optional)</span>
            <textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={500} rows={4} placeholder="Share details that would help other students." className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            <span className="mt-1 block text-right text-[9px] font-normal text-[#97a1af]">{feedback.length}/500</span>
          </label>
          <ErrorBox message={error} />
          <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onBack} disabled={submitting} className={secondaryBtn}>Cancel</button><button type="submit" disabled={submitting} className={primaryBtn}>{submitting ? <><Spinner /> Submitting…</> : "Submit Review"}</button></div>
        </form>
      </div>
    </main>
  );
}

function MyReviewsPage({ user, reviews, onOpenTransaction, onBack }: {
  user: User;
  reviews: Review[];
  onOpenTransaction: (type: "order" | "exchange", id: string) => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<"received" | "given">("received");
  const received = reviews.filter((review) => review.recipientId === user.username);
  const given = reviews.filter((review) => review.reviewerId === user.username);
  const reputation = computeReputation(reviews, user.username);
  const list = (tab === "received" ? received : given).slice().sort((a, b) => b.createdAt - a.createdAt);
  const tabs: { id: typeof tab; label: string; count: number }[] = [
    { id: "received", label: "Reviews Received", count: received.length },
    { id: "given", label: "Reviews Given", count: given.length },
  ];
  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Marketplace" onClick={onBack} />
      <PageTitle eyebrow="Reputation" title="My Reviews" text="Reviews are linked to completed orders and exchanges. Each participant can review the other once per transaction." />
      {tab === "received" && (
        <section className={`${exchangeCard} mb-6`}>
          <h2 className="mb-4 text-[13px] font-bold text-[#34455d]">Your public reputation</h2>
          <ReputationSummary reputation={reputation} />
          {reputation.badges.length > 0 && <p className="mt-3 text-[9px] leading-4 text-[#97a1af]">Badges are earned automatically from reviews on completed transactions: Reliable Seller (4.5+ average, 3+ reviews) · Punctual Trader (2+ Punctual tags) · Accurate Description (2+ tags) · Friendly Community Member (2+ Friendly tags).</p>}
        </section>
      )}
      <div role="tablist" className="mb-5 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={`rounded-xl px-4 py-2.5 text-[12px] font-bold transition ${tab === item.id ? "bg-[#175cd3] text-white" : "border border-[#dfe5ed] bg-white text-[#56657a] hover:border-[#b6c9e5]"}`}>{item.label} <span className={`ml-1 text-[10px] ${tab === item.id ? "text-white/80" : "text-[#9aa4b3]"}`}>{item.count}</span></button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white px-6 text-center">
          <div>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="star" size={22} /></span>
            <h2 className="mt-4 text-[15px] font-bold text-[#2a3b53]">{tab === "received" ? "No reviews received yet" : "No reviews given yet"}</h2>
            <p className="mt-1 max-w-[380px] text-[12px] text-[#7c8799]">{tab === "received" ? "Complete orders and exchanges to build your reputation." : "Open a completed order or exchange and leave a review for the other participant."}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">{list.map((review) => <ReviewCard key={review.id} review={review} perspective={tab} onOpenTransaction={() => onOpenTransaction(review.transactionType, review.transactionId)} />)}</div>
      )}
    </main>
  );
}

type AdminPage = "dashboard" | "users" | "reports" | "products" | "penalties" | "appeals" | "audit";

const ADMIN_PAGE_LABELS: Record<AdminPage, string> = {
  dashboard: "Dashboard",
  users: "User Management",
  reports: "Product Reports",
  products: "Product Management",
  penalties: "Penalty Records",
  appeals: "Appeal Management",
  audit: "Audit History",
};

const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  "product-removed": "Product Removed",
  "images-removed": "Images Removed",
  "report-resolved": "Report Resolved",
  "report-dismissed": "Report Dismissed",
  "user-banned": "User Banned",
  "user-unbanned": "User Unbanned",
  "ban-expired": "Ban Expired",
  "appeal-approved": "Appeal Approved",
  "appeal-rejected": "Appeal Rejected",
};

function AuditBadge({ type }: { type: AuditType }) {
  const styles: Record<AuditType, string> = {
    "product-removed": "bg-[#fdeaec] text-[#a83c47]",
    "images-removed": "bg-[#fff4db] text-[#9a650d]",
    "report-resolved": "bg-[#dff7ec] text-[#19734f]",
    "report-dismissed": "bg-[#edf0f4] text-[#6d7b8f]",
    "user-banned": "bg-[#fdeaec] text-[#a83c47]",
    "user-unbanned": "bg-[#dff7ec] text-[#19734f]",
    "ban-expired": "bg-[#e5f0ff] text-[#175cd3]",
    "appeal-approved": "bg-[#dff7ec] text-[#19734f]",
    "appeal-rejected": "bg-[#fdeaec] text-[#a83c47]",
  };
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold ${styles[type]}`}>{AUDIT_TYPE_LABELS[type]}</span>;
}

function BanStatusBadge({ status }: { status: BanStatus }) {
  const styles: Record<BanStatus, string> = { Active: "bg-[#fdeaec] text-[#a83c47]", Expired: "bg-[#edf0f4] text-[#6d7b8f]", Lifted: "bg-[#dff7ec] text-[#19734f]" };
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold ${styles[status]}`}>{status}</span>;
}

function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const styles: Record<ReportStatus, string> = { Pending: "bg-[#fff4db] text-[#9a650d]", Resolved: "bg-[#dff7ec] text-[#19734f]", Dismissed: "bg-[#edf0f4] text-[#6d7b8f]" };
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold ${styles[status]}`}>{status}</span>;
}

function AppealStatusBadge({ status }: { status: AppealStatus }) {
  const styles: Record<AppealStatus, string> = { "Pending Review": "bg-[#fff4db] text-[#9a650d]", Approved: "bg-[#dff7ec] text-[#19734f]", Rejected: "bg-[#fdeaec] text-[#a83c47]" };
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold ${styles[status]}`}>{status}</span>;
}

function AdminShell({ page, counts, onNavigate, onExit, onSwitch, children, backendMode = false }: {
  backendMode?: boolean;
  page: AdminPage;
  counts: { pendingReports: number; pendingAppeals: number; activeBans: number };
  onNavigate: (page: AdminPage) => void;
  onExit: () => void;
  onSwitch: (username: string) => void;
  children: React.ReactNode;
}) {
  const items: { id: AdminPage; icon: IconName; badge?: number }[] = [
    { id: "dashboard", icon: "home" },
    { id: "users", icon: "user" },
    { id: "reports", icon: "menu", badge: counts.pendingReports },
    { id: "products", icon: "shirt" },
    { id: "penalties", icon: "book" },
    { id: "appeals", icon: "swap", badge: counts.pendingAppeals },
    { id: "audit", icon: "sparkles" },
  ];
  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#175cd3]">Administration</p>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.8px] text-[#17233a]">{ADMIN_PAGE_LABELS[page]}</h1>
        </div>
        <div className="flex items-center gap-2">
          {!backendMode && <span className="rounded-full border border-[#f0d9aa] bg-[#fffbf2] px-3 py-1.5 text-[10px] font-bold text-[#9a650d]">Prototype Demo Mode</span>}
          <button onClick={onExit} className="h-9 rounded-lg border border-[#d6dee9] bg-white px-3 text-[10px] font-bold text-[#5d6c80] hover:bg-[#f6f8fb]">Exit to Marketplace</button>
        </div>
      </div>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-[100px]">
          <nav className="rounded-[18px] border border-[#e1e7ef] bg-white p-3 shadow-[0_5px_22px_rgba(27,47,81,.05)]">
            {items.map((item) => (
              <button key={item.id} onClick={() => onNavigate(item.id)} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold transition ${page === item.id ? "bg-[#eaf2ff] text-[#175cd3]" : "text-[#46566e] hover:bg-[#f6f8fb]"}`}>
                <Icon name={item.icon} size={16} />
                <span className="flex-1">{ADMIN_PAGE_LABELS[item.id]}</span>
                {item.badge ? <span className="rounded-full bg-[#175cd3] px-1.5 py-0.5 text-[9px] font-bold text-white">{item.badge}</span> : null}
              </button>
            ))}
          </nav>
          {!backendMode && <div className="rounded-[18px] border border-dashed border-[#bcd0ee] bg-[#f5f9ff] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#175cd3]">Switch to user mode</p>
            <p className="mb-3 mt-1 text-[10px] leading-4 text-[#6f7e93]">Jump into a demo user account to see the member experience.</p>
            <DemoAccountSwitcher onSwitch={onSwitch} />
          </div>}
        </aside>
        <section className="min-w-0">{children}</section>
      </div>
    </main>
  );
}

function AdminDashboardPage({ userCount, activeListings, pendingReports, bannedCount, pendingAppeals, audit, onNavigate }: {
  userCount: number;
  activeListings: number;
  pendingReports: number;
  bannedCount: number;
  pendingAppeals: number;
  audit: AuditRecord[];
  onNavigate: (page: AdminPage) => void;
}) {
  const cards = [
    { label: "Total users", value: userCount, page: "users" as AdminPage, hint: "Registered and sample accounts" },
    { label: "Active listings", value: activeListings, page: "products" as AdminPage, hint: "Visible in the marketplace" },
    { label: "Pending reports", value: pendingReports, page: "reports" as AdminPage, hint: "Awaiting moderation" },
    { label: "Banned users", value: bannedCount, page: "penalties" as AdminPage, hint: "Currently suspended" },
    { label: "Pending appeals", value: pendingAppeals, page: "appeals" as AdminPage, hint: "Awaiting review" },
    { label: "Moderation actions", value: audit.length, page: "audit" as AdminPage, hint: "Recorded in audit log" },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
        {cards.map((card) => (
          <button key={card.label} onClick={() => onNavigate(card.page)} className="rounded-[18px] border border-[#e1e7ef] bg-white p-5 text-left shadow-[0_5px_22px_rgba(27,47,81,.05)] transition hover:-translate-y-0.5 hover:border-[#b6c9e5]">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">{card.label}</p>
            <p className="mt-2 text-[30px] font-bold text-[#17233a]">{card.value}</p>
            <p className="mt-1 text-[10px] text-[#97a1af]">{card.hint}</p>
          </button>
        ))}
      </div>
      <section className={exchangeCard}>
        <h2 className="text-[15px] font-bold text-[#223149]">Recent moderation activity</h2>
        {audit.length === 0 ? <p className="mt-3 text-[11px] text-[#8490a2]">No moderation actions yet.</p> : (
          <ul className="mt-4 space-y-2.5">
            {audit.slice(0, 8).map((record) => (
              <li key={record.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#edf0f4] bg-[#fafbfd] px-3.5 py-2.5 text-[11px]">
                <AuditBadge type={record.type} />
                <span className="min-w-0 flex-1 text-[#34455d]"><span className="font-bold">{record.actorName}</span> · {record.targetLabel} — <span className="text-[#7c899b]">{record.reason}</span></span>
                <span className="shrink-0 text-[9px] text-[#97a1af]">{formatDate(record.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

type AdminDirectoryEntry = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: "member" | "admin";
  listings: number;
  orders: number;
  exchanges: number;
  reportsMade: number;
  reportsReceived: number;
};

function AdminUsersPage({ directory, bans, appeals, onBan, onUnban, onExpireBan }: {
  directory: AdminDirectoryEntry[];
  bans: BanRecord[];
  appeals: Appeal[];
  onBan: (target: { id: string; name: string }, reason: string, days: number) => void;
  onUnban: (banId: string) => void;
  onExpireBan: (banId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "banned">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [banTarget, setBanTarget] = useState<AdminDirectoryEntry | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDays, setBanDays] = useState(3);
  const [banError, setBanError] = useState("");
  const [confirmUnbanId, setConfirmUnbanId] = useState<string | null>(null);

  const activeBanOf = (id: string) => bans.find((ban) => ban.userId === id && ban.status === "Active") ?? null;
  const filtered = directory.filter((entry) => {
    const text = `${entry.name} ${entry.email} ${entry.id}`.toLowerCase();
    const banned = Boolean(activeBanOf(entry.id));
    return text.includes(query.toLowerCase()) && (filter === "all" || (filter === "banned" ? banned : !banned));
  });

  const openBan = (entry: AdminDirectoryEntry) => { setBanTarget(entry); setBanReason(""); setBanDays(3); setBanError(""); };
  const confirmBan = () => {
    if (!banTarget) return;
    if (!banReason.trim()) { setBanError("A reason is required to ban this user."); return; }
    const days = Math.max(1, Math.min(30, Math.round(banDays) || 3));
    onBan({ id: banTarget.id, name: banTarget.name }, banReason.trim(), days);
    setBanTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#748096]"><Icon name="search" size={16} /></span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by username or email" className="h-10 w-full rounded-xl border border-[#dfe5ed] bg-white pl-10 pr-3 text-[12px] outline-none focus:border-[#175cd3]" aria-label="Search users" />
        </div>
        <div className="flex gap-2">{(["all", "active", "banned"] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-xl px-3.5 py-2 text-[11px] font-bold capitalize transition ${filter === item ? "bg-[#175cd3] text-white" : "border border-[#dfe5ed] bg-white text-[#56657a] hover:border-[#b6c9e5]"}`}>{item === "all" ? "All users" : item}</button>)}</div>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No users match your search.</p></div>
      ) : filtered.map((entry) => {
        const ban = activeBanOf(entry.id);
        const history = bans.filter((item) => item.userId === entry.id);
        const entryAppeals = appeals.filter((item) => item.userId === entry.id);
        const expanded = selectedId === entry.id;
        return (
          <article key={entry.id} className="rounded-[18px] border border-[#e1e7ef] bg-white p-4 shadow-[0_4px_16px_rgba(27,47,81,.04)]">
            <div className="flex flex-wrap items-center gap-4">
              <img src={entry.avatar} alt="" className="h-11 w-11 rounded-full object-cover" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-[#22314a]">{entry.name}{entry.role === "admin" && <span className="rounded-full bg-[#e5f0ff] px-2 py-0.5 text-[8px] font-bold text-[#175cd3]">ADMIN</span>}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#8490a2]">@{entry.id} · {entry.email}</p>
              </div>
              <div className="hidden gap-4 text-center sm:flex">
                <div><p className="text-[14px] font-bold text-[#22314a]">{entry.listings}</p><p className="text-[8px] uppercase tracking-wide text-[#97a1af]">listings</p></div>
                <div><p className="text-[14px] font-bold text-[#22314a]">{entry.orders}</p><p className="text-[8px] uppercase tracking-wide text-[#97a1af]">orders</p></div>
                <div><p className="text-[14px] font-bold text-[#22314a]">{entry.exchanges}</p><p className="text-[8px] uppercase tracking-wide text-[#97a1af]">exchanges</p></div>
              </div>
              {ban ? <span className="rounded-full bg-[#fdeaec] px-2.5 py-1 text-[9px] font-bold text-[#a83c47]">Banned · until {formatDate(ban.expiresAt)}</span> : <span className="rounded-full bg-[#dff7ec] px-2.5 py-1 text-[9px] font-bold text-[#19734f]">Active</span>}
              <div className="flex gap-2">
                <button onClick={() => setSelectedId(expanded ? null : entry.id)} className="h-9 rounded-lg border border-[#cfd9e8] px-3 text-[10px] font-bold text-[#315078] hover:border-[#175cd3]">{expanded ? "Hide" : "Details"}</button>
                {entry.role !== "admin" && (ban
                  ? (confirmUnbanId === ban.id
                    ? <span className="flex items-center gap-1.5"><button onClick={() => setConfirmUnbanId(null)} className="h-9 rounded-lg border border-[#d6dee9] px-3 text-[10px] font-bold text-[#5d6c80]">Keep ban</button><button onClick={() => { onUnban(ban.id); setConfirmUnbanId(null); }} className="h-9 rounded-lg bg-[#22805f] px-3 text-[10px] font-bold text-white">Confirm unban</button></span>
                    : <button onClick={() => setConfirmUnbanId(ban.id)} className="h-9 rounded-lg bg-[#22805f] px-3 text-[10px] font-bold text-white">Unban</button>)
                  : <button onClick={() => openBan(entry)} className="h-9 rounded-lg border border-[#e0c8cb] px-3 text-[10px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Ban user</button>)}
              </div>
            </div>
            {expanded && (
              <div className="mt-4 grid gap-4 border-t border-[#edf0f4] pt-4 md:grid-cols-3">
                <div className="rounded-xl bg-[#f7faff] p-3.5 text-[10px] leading-5 text-[#5d6b80]">
                  <p className="text-[11px] font-bold text-[#2a3b53]">Activity summary</p>
                  <p className="mt-2">{entry.listings} listings · {entry.orders} orders · {entry.exchanges} exchanges</p>
                  <p>{entry.reportsMade} reports made · {entry.reportsReceived} reports received</p>
                </div>
                <div className="rounded-xl bg-[#fafbfd] p-3.5">
                  <p className="text-[11px] font-bold text-[#2a3b53]">Ban history ({history.length})</p>
                  {history.length === 0 ? <p className="mt-2 text-[10px] text-[#8490a2]">No penalties on record.</p> : (
                    <ul className="mt-2 space-y-2">{history.map((item) => (
                      <li key={item.id} className="rounded-lg border border-[#edf0f4] bg-white p-2.5 text-[10px]">
                        <div className="flex items-center justify-between gap-2"><span className="font-bold text-[#34455d]">{item.id}</span><BanStatusBadge status={item.status} /></div>
                        <p className="mt-1 text-[#7c899b]">{item.reason}</p>
                        <p className="mt-1 text-[9px] text-[#97a1af]">{formatDate(item.createdAt)} → {formatDate(item.expiresAt)}{item.liftedBy ? ` · lifted by ${item.liftedBy}` : ""}</p>
                        {item.status === "Active" && <button onClick={() => onExpireBan(item.id)} className="mt-1.5 rounded-md border border-[#d9c9a4] bg-[#fffbf2] px-2 py-1 text-[9px] font-bold text-[#7a5a1c]">Simulate expiration (demo)</button>}
                      </li>
                    ))}</ul>
                  )}
                </div>
                <div className="rounded-xl bg-[#fafbfd] p-3.5">
                  <p className="text-[11px] font-bold text-[#2a3b53]">Appeals ({entryAppeals.length})</p>
                  {entryAppeals.length === 0 ? <p className="mt-2 text-[10px] text-[#8490a2]">No appeals submitted.</p> : (
                    <ul className="mt-2 space-y-2">{entryAppeals.map((item) => (
                      <li key={item.id} className="rounded-lg border border-[#edf0f4] bg-white p-2.5 text-[10px]">
                        <div className="flex items-center justify-between gap-2"><span className="font-bold text-[#34455d]">{item.id} → {item.penaltyId}</span><AppealStatusBadge status={item.status} /></div>
                        <p className="mt-1 text-[#7c899b]">{item.explanation}</p>
                        {item.decisionReason && <p className="mt-1 text-[9px] text-[#97a1af]">Decision: {item.decisionReason}</p>}
                      </li>
                    ))}</ul>
                  )}
                </div>
              </div>
            )}
          </article>
        );
      })}
      {banTarget && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setBanTarget(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="ban-title" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[440px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#fff0f1] text-[#ad3e49]"><span className="text-xl font-bold">!</span></span>
            <h2 id="ban-title" className="mt-4 text-[19px] font-bold text-[#202f46]">Ban {banTarget.name}?</h2>
            <p className="mt-1 text-[11px] leading-5 text-[#6f7d91]">Banned users cannot log in, publish listings, create purchase orders, or initiate exchanges. This is recorded in the audit log.</p>
            <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Reason for ban <span className="text-[#d14350]">*</span>
              <textarea value={banReason} onChange={(event) => { setBanReason(event.target.value); setBanError(""); }} rows={3} maxLength={200} placeholder="e.g. Repeated fraudulent listings" className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#34455d]">Duration (days)
              <input type="number" min={1} max={30} value={banDays} onChange={(event) => setBanDays(Number(event.target.value))} className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[13px] outline-none focus:border-[#175cd3]" />
            </label>
            <p className="mt-3 rounded-lg bg-[#f1f6fd] px-3 py-2.5 text-[10px] font-semibold text-[#315078]">Starts now · Expires {formatDate(Date.now() + (Math.max(1, Math.round(banDays) || 3)) * 86400000)}</p>
            {banError && <div role="alert" className="mt-3 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{banError}</div>}
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setBanTarget(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Cancel</button>
              <button onClick={confirmBan} className="h-10 rounded-xl bg-[#a83c47] px-5 text-[11px] font-bold text-white hover:bg-[#8f303a]">Confirm Ban</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminReportsPage({ reports, onResolve, onViewProduct }: {
  reports: ProductReport[];
  onResolve: (reportId: string, action: "dismiss" | "remove" | "images", decision: string) => string;
  onViewProduct: (id: number) => void;
}) {
  const [statusFilter, setStatusFilter] = useState("Pending");
  const [query, setQuery] = useState("");
  const [actionModal, setActionModal] = useState<{ report: ProductReport; action: "dismiss" | "remove" | "images" } | null>(null);
  const [decision, setDecision] = useState("");
  const [error, setError] = useState("");

  const filtered = reports.filter((report) => {
    const text = `${report.productTitle} ${report.sellerName} ${report.reporterName} ${report.reason} ${report.id}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (statusFilter === "All statuses" || report.status === statusFilter);
  });
  const actionLabels = { dismiss: "Dismiss report", remove: "Remove listing", images: "Remove images" } as const;

  const confirmAction = () => {
    if (!actionModal) return;
    const result = onResolve(actionModal.report.id, actionModal.action, decision);
    if (result) { setError(result); return; }
    setActionModal(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#748096]"><Icon name="search" size={16} /></span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search reports, products, or people" className="h-10 w-full rounded-xl border border-[#dfe5ed] bg-white pl-10 pr-3 text-[12px] outline-none focus:border-[#175cd3]" aria-label="Search reports" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]" aria-label="Filter by status">
          {["Pending", "Resolved", "Dismissed", "All statuses"].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No reports here. New user reports appear in this queue.</p></div>
      ) : filtered.map((report) => (
        <article key={report.id} className="rounded-[18px] border border-[#e1e7ef] bg-white p-5 shadow-[0_4px_16px_rgba(27,47,81,.04)]">
          <div className="flex flex-wrap items-start gap-4">
            <img src={report.productImage} alt="" className="h-16 w-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] font-bold text-[#22314a]">{report.productTitle}</p>
                <span className="rounded-full bg-[#fdeaec] px-2 py-0.5 text-[8px] font-bold text-[#a83c47]">{report.reason}</span>
                <ReportStatusBadge status={report.status} />
              </div>
              <p className="mt-1 text-[10px] text-[#8490a2]">{report.id} · Seller: {report.sellerName} · Reported by {report.reporterName} · {formatDate(report.createdAt)}</p>
              {report.details && <p className="mt-2 rounded-lg bg-[#fafbfd] px-3 py-2 text-[11px] leading-5 text-[#4c5b72]">“{report.details}”</p>}
              {report.decision && <p className="mt-2 rounded-lg bg-[#f1fbf6] px-3 py-2 text-[10px] leading-4 text-[#19734f]">Decision by {report.resolvedBy}: {report.decision}{report.actionTaken && report.actionTaken !== "none" ? ` (${report.actionTaken === "removed" ? "listing removed" : "images removed"})` : ""}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => onViewProduct(report.productId)} className="h-9 rounded-lg border border-[#cfd9e8] px-3 text-[10px] font-bold text-[#315078] hover:border-[#175cd3]">View product</button>
              {report.status === "Pending" && (
                <>
                  <button onClick={() => { setActionModal({ report, action: "remove" }); setDecision(""); setError(""); }} className="h-9 rounded-lg bg-[#a83c47] px-3 text-[10px] font-bold text-white">Remove listing</button>
                  <button onClick={() => { setActionModal({ report, action: "images" }); setDecision(""); setError(""); }} className="h-9 rounded-lg border border-[#d9c9a4] px-3 text-[10px] font-bold text-[#7a5a1c] hover:bg-[#fffbf2]">Remove images</button>
                  <button onClick={() => { setActionModal({ report, action: "dismiss" }); setDecision(""); setError(""); }} className="h-9 rounded-lg border border-[#d6dee9] px-3 text-[10px] font-bold text-[#5d6c80] hover:bg-[#f6f8fb]">Dismiss</button>
                </>
              )}
            </div>
          </div>
        </article>
      ))}
      {actionModal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setActionModal(null)}>
          <section role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[440px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <h2 className="text-[19px] font-bold text-[#202f46]">{actionLabels[actionModal.action]}</h2>
            <p className="mt-1 text-[11px] leading-5 text-[#6f7d91]">
              {actionModal.action === "dismiss" && "The report is marked Dismissed and the listing stays public. The decision is recorded."}
              {actionModal.action === "remove" && "The listing disappears from the marketplace immediately and can no longer be purchased or exchanged. The owner is notified."}
              {actionModal.action === "images" && "The listing stays active but its photos are replaced with a moderation placeholder. The owner is notified."}
            </p>
            <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Decision reason <span className="text-[#d14350]">*</span>
              <textarea value={decision} onChange={(event) => { setDecision(event.target.value); setError(""); }} rows={3} maxLength={200} placeholder="Recorded in the audit log" className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            </label>
            {error && <div role="alert" className="mt-3 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{error}</div>}
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setActionModal(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Cancel</button>
              <button onClick={confirmAction} className={`h-10 rounded-xl px-5 text-[11px] font-bold text-white ${actionModal.action === "remove" ? "bg-[#a83c47] hover:bg-[#8f303a]" : "bg-[#175cd3] hover:bg-[#124eaf]"}`}>Confirm</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminProductsPage({ products, reports, onRemove, onView }: {
  products: Product[];
  reports: ProductReport[];
  onRemove: (productId: number, reason: string) => string;
  onView: (id: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [removeTarget, setRemoveTarget] = useState<Product | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const filtered = products.filter((product) => {
    const status = product.status ?? "Active";
    const text = `${product.title} ${product.seller.name} ${product.category} #${product.id}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (statusFilter === "All statuses" || status === statusFilter);
  });
  const statusStyle = (status: string) => status === "Removed" ? "bg-[#fdeaec] text-[#a83c47]" : status === "Delisted" ? "bg-[#edf0f4] text-[#667184]" : "bg-[#dff7ec] text-[#19734f]";

  const confirmRemove = () => {
    if (!removeTarget) return;
    const result = onRemove(removeTarget.id, reason);
    if (result) { setError(result); return; }
    setRemoveTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#748096]"><Icon name="search" size={16} /></span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search listings or sellers" className="h-10 w-full rounded-xl border border-[#dfe5ed] bg-white pl-10 pr-3 text-[12px] outline-none focus:border-[#175cd3]" aria-label="Search listings" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]" aria-label="Filter by status">
          {["All statuses", "Active", "Delisted", "Removed"].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No listings match your search.</p></div>
      ) : filtered.map((product) => {
        const status = product.status ?? "Active";
        const reportCount = reports.filter((report) => report.productId === product.id).length;
        return (
          <article key={product.id} className="flex flex-wrap items-center gap-4 rounded-[18px] border border-[#e1e7ef] bg-white p-4 shadow-[0_4px_16px_rgba(27,47,81,.04)]">
            <img src={product.image} alt="" className={`h-14 w-14 rounded-xl object-cover ${status === "Removed" ? "opacity-50 grayscale" : ""}`} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-[#22314a]">{product.title}{reportCount > 0 && <span className="rounded-full bg-[#fff4db] px-2 py-0.5 text-[8px] font-bold text-[#9a650d]">{reportCount} report{reportCount === 1 ? "" : "s"}</span>}</p>
              <p className="mt-0.5 text-[10px] text-[#8490a2]">#{product.id} · {product.seller.name} · {product.category} · {formatCny(product.price)}</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${statusStyle(status)}`}>{status}</span>
            <div className="flex gap-2">
              <button onClick={() => onView(product.id)} className="h-9 rounded-lg border border-[#cfd9e8] px-3 text-[10px] font-bold text-[#315078] hover:border-[#175cd3]">View</button>
              {status !== "Removed" && <button onClick={() => { setRemoveTarget(product); setReason(""); setError(""); }} className="h-9 rounded-lg border border-[#e0c8cb] px-3 text-[10px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Remove</button>}
            </div>
          </article>
        );
      })}
      {removeTarget && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setRemoveTarget(null)}>
          <section role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[440px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <h2 className="text-[19px] font-bold text-[#202f46]">Remove this listing?</h2>
            <p className="mt-1 text-[11px] leading-5 text-[#6f7d91]"><span className="font-semibold text-[#394a62]">{removeTarget.title}</span> disappears from the marketplace and can no longer be purchased or exchanged. The owner is notified and the action is recorded.</p>
            <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Reason for removal <span className="text-[#d14350]">*</span>
              <textarea value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} rows={3} maxLength={200} placeholder="e.g. Prohibited item under campus policy" className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            </label>
            {error && <div role="alert" className="mt-3 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{error}</div>}
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setRemoveTarget(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Cancel</button>
              <button onClick={confirmRemove} className="h-10 rounded-xl bg-[#a83c47] px-5 text-[11px] font-bold text-white hover:bg-[#8f303a]">Remove Listing</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminPenaltiesPage({ bans, appeals, onExpireBan }: { bans: BanRecord[]; appeals: Appeal[]; onExpireBan: (banId: string) => void }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const filtered = bans.filter((ban) => {
    const text = `${ban.id} ${ban.userName} ${ban.reason} ${ban.adminName}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (statusFilter === "All statuses" || ban.status === statusFilter);
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#748096]"><Icon name="search" size={16} /></span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search penalties" className="h-10 w-full rounded-xl border border-[#dfe5ed] bg-white pl-10 pr-3 text-[12px] outline-none focus:border-[#175cd3]" aria-label="Search penalties" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]" aria-label="Filter by status">
          {["All statuses", "Active", "Expired", "Lifted"].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No penalty records. Historical records are kept even after bans expire.</p></div>
      ) : filtered.map((ban) => {
        const linkedAppeals = appeals.filter((appeal) => appeal.penaltyId === ban.id);
        return (
          <article key={ban.id} className="rounded-[18px] border border-[#e1e7ef] bg-white p-5 shadow-[0_4px_16px_rgba(27,47,81,.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] font-bold text-[#22314a]">{ban.id} · {ban.userName}</p>
              <BanStatusBadge status={ban.status} />
            </div>
            <p className="mt-2 rounded-lg bg-[#fafbfd] px-3 py-2 text-[11px] leading-5 text-[#4c5b72]">{ban.reason}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[10px] text-[#7c899b] sm:grid-cols-4">
              <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Administrator</p><p className="mt-0.5 font-semibold text-[#34455d]">{ban.adminName}</p></div>
              <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Start</p><p className="mt-0.5 font-semibold text-[#34455d]">{formatDate(ban.createdAt)}</p></div>
              <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Expiration</p><p className="mt-0.5 font-semibold text-[#34455d]">{formatDate(ban.expiresAt)}</p></div>
              <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Appeals</p><p className="mt-0.5 font-semibold text-[#34455d]">{linkedAppeals.length}{linkedAppeals.some((appeal) => appeal.status === "Pending Review") ? " (1 pending)" : ""}</p></div>
            </div>
            {ban.relatedReportId && <p className="mt-2 text-[10px] text-[#8490a2]">Related report: {ban.relatedReportId}</p>}
            {ban.liftReason && <p className="mt-2 rounded-lg bg-[#f1fbf6] px-3 py-2 text-[10px] leading-4 text-[#19734f]">Lifted by {ban.liftedBy}: {ban.liftReason}</p>}
            {ban.status === "Active" && <button onClick={() => onExpireBan(ban.id)} className="mt-3 rounded-lg border border-[#d9c9a4] bg-[#fffbf2] px-3 py-1.5 text-[10px] font-bold text-[#7a5a1c]">Simulate expiration (demo)</button>}
          </article>
        );
      })}
    </div>
  );
}

function AdminAppealsPage({ appeals, bans, onDecide }: {
  appeals: Appeal[];
  bans: BanRecord[];
  onDecide: (appealId: string, approved: boolean, reason: string) => string;
}) {
  const [statusFilter, setStatusFilter] = useState("Pending Review");
  const [decisionModal, setDecisionModal] = useState<{ appeal: Appeal; approved: boolean } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const filtered = appeals.filter((appeal) => statusFilter === "All statuses" || appeal.status === statusFilter);

  const confirmDecision = () => {
    if (!decisionModal) return;
    const result = onDecide(decisionModal.appeal.id, decisionModal.approved, reason);
    if (result) { setError(result); return; }
    setDecisionModal(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]" aria-label="Filter by status">
          {["Pending Review", "Approved", "Rejected", "All statuses"].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No appeals here. Appeals from penalized users appear in this queue.</p></div>
      ) : filtered.map((appeal) => {
        const ban = bans.find((item) => item.id === appeal.penaltyId);
        return (
          <article key={appeal.id} className="rounded-[18px] border border-[#e1e7ef] bg-white p-5 shadow-[0_4px_16px_rgba(27,47,81,.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] font-bold text-[#22314a]">{appeal.id} · {appeal.userName}</p>
              <AppealStatusBadge status={appeal.status} />
            </div>
            <p className="mt-1 text-[10px] text-[#8490a2]">Appeal against penalty {appeal.penaltyId} · Submitted {formatDate(appeal.createdAt)}</p>
            {ban && <p className="mt-2 rounded-lg bg-[#fafbfd] px-3 py-2 text-[10px] leading-4 text-[#7c899b]"><span className="font-bold text-[#34455d]">Original penalty:</span> {ban.reason} ({formatDate(ban.createdAt)} → {formatDate(ban.expiresAt)}, {ban.status.toLowerCase()})</p>}
            <p className="mt-2 rounded-lg bg-[#f7faff] px-3 py-2.5 text-[11px] leading-5 text-[#4c5b72]">“{appeal.explanation}”</p>
            {appeal.decisionReason && <p className="mt-2 rounded-lg bg-[#f1fbf6] px-3 py-2 text-[10px] leading-4 text-[#19734f]">Decision by {appeal.decidedBy}: {appeal.decisionReason}</p>}
            {appeal.status === "Pending Review" && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => { setDecisionModal({ appeal, approved: true }); setReason(""); setError(""); }} className="h-9 rounded-lg bg-[#22805f] px-4 text-[10px] font-bold text-white">Approve & lift restriction</button>
                <button onClick={() => { setDecisionModal({ appeal, approved: false }); setReason(""); setError(""); }} className="h-9 rounded-lg border border-[#e0c8cb] px-4 text-[10px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Reject appeal</button>
              </div>
            )}
          </article>
        );
      })}
      {decisionModal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setDecisionModal(null)}>
          <section role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[440px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <h2 className="text-[19px] font-bold text-[#202f46]">{decisionModal.approved ? "Approve this appeal?" : "Reject this appeal?"}</h2>
            <p className="mt-1 text-[11px] leading-5 text-[#6f7d91]">{decisionModal.approved ? "The active restriction is lifted immediately and the user is notified. The decision is recorded in the audit log." : "The penalty remains in place until it expires or is lifted manually. The user is notified."}</p>
            <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Decision reason <span className="text-[#d14350]">*</span>
              <textarea value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} rows={3} maxLength={200} placeholder="Visible to the user and recorded" className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
            </label>
            {error && <div role="alert" className="mt-3 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{error}</div>}
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setDecisionModal(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Cancel</button>
              <button onClick={confirmDecision} className={`h-10 rounded-xl px-5 text-[11px] font-bold text-white ${decisionModal.approved ? "bg-[#22805f] hover:bg-[#1c6b50]" : "bg-[#a83c47] hover:bg-[#8f303a]"}`}>Confirm Decision</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminAuditPage({ audit }: { audit: AuditRecord[] }) {
  const [typeFilter, setTypeFilter] = useState("All actions");
  const [query, setQuery] = useState("");
  const filtered = audit.filter((record) => {
    const text = `${record.actorName} ${record.targetLabel} ${record.reason} ${record.id}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (typeFilter === "All actions" || record.type === typeFilter);
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#748096]"><Icon name="search" size={16} /></span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search audit history" className="h-10 w-full rounded-xl border border-[#dfe5ed] bg-white pl-10 pr-3 text-[12px] outline-none focus:border-[#175cd3]" aria-label="Search audit history" />
        </div>
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]" aria-label="Filter by action type">
          <option>All actions</option>
          {Object.entries(AUDIT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center"><p className="text-[12px] text-[#7c8799]">No audit records match.</p></div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((record) => (
            <li key={record.id} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#e1e7ef] bg-white px-4 py-3 text-[11px] shadow-[0_3px_12px_rgba(27,47,81,.03)]">
              <AuditBadge type={record.type} />
              <span className="min-w-0 flex-1 text-[#34455d]"><span className="font-bold">{record.actorName}</span> · {record.targetLabel} — <span className="text-[#7c899b]">{record.reason}</span></span>
              <span className="shrink-0 text-[9px] text-[#97a1af]">{record.id} · {formatDate(record.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MyAppealsPage({ user, bans, appeals, onSubmit, onBack }: {
  user: User;
  bans: BanRecord[];
  appeals: Appeal[];
  onSubmit: (penaltyId: string, explanation: string) => string;
  onBack: () => void;
}) {
  const mine = bans.filter((ban) => ban.userId === user.username);
  const myAppeals = appeals.filter((appeal) => appeal.userId === user.username);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = (penaltyId: string) => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    window.setTimeout(() => {
      const result = onSubmit(penaltyId, drafts[penaltyId] ?? "");
      if (result) { setError(result); setSubmitting(false); }
    }, 500);
  };

  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Marketplace" onClick={onBack} />
      <PageTitle eyebrow="Account standing" title="My Appeals" text="Review penalties on your account, read the moderation reason, and submit an appeal while a penalty is active." />
      {mine.length === 0 ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white px-6 text-center">
          <div>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#dff7ec] text-[#19734f]"><Icon name="check" size={22} /></span>
            <h2 className="mt-4 text-[15px] font-bold text-[#2a3b53]">Your account is in good standing</h2>
            <p className="mt-1 text-[12px] text-[#7c8799]">No penalties or appeals are attached to your account.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {mine.map((ban) => {
            const appeal = myAppeals.find((item) => item.penaltyId === ban.id);
            const canAppeal = ban.status === "Active" && (!appeal || appeal.status !== "Pending Review");
            return (
              <article key={ban.id} className={exchangeCard}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[14px] font-bold text-[#22314a]">Penalty {ban.id}</p>
                  <BanStatusBadge status={ban.status} />
                </div>
                <p className="mt-3 rounded-lg bg-[#fff5f5] px-3.5 py-2.5 text-[11px] leading-5 text-[#a4232f]"><span className="font-bold">Moderation reason:</span> {ban.reason}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-[10px] text-[#7c899b] sm:grid-cols-3">
                  <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Administrator</p><p className="mt-0.5 font-semibold text-[#34455d]">{ban.adminName}</p></div>
                  <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Start</p><p className="mt-0.5 font-semibold text-[#34455d]">{formatDate(ban.createdAt)}</p></div>
                  <div><p className="font-bold uppercase tracking-wide text-[#97a1af]">Expiration</p><p className="mt-0.5 font-semibold text-[#34455d]">{formatDate(ban.expiresAt)}</p></div>
                </div>
                {ban.liftReason && <p className="mt-3 rounded-lg bg-[#f1fbf6] px-3 py-2 text-[10px] leading-4 text-[#19734f]">Restriction lifted by {ban.liftedBy}: {ban.liftReason}</p>}
                {appeal && (
                  <div className="mt-4 rounded-xl border border-[#e1e7ef] bg-[#fafbfd] p-3.5">
                    <div className="flex items-center justify-between gap-2"><p className="text-[11px] font-bold text-[#2a3b53]">Your appeal ({appeal.id})</p><AppealStatusBadge status={appeal.status} /></div>
                    <p className="mt-2 text-[11px] leading-5 text-[#4c5b72]">“{appeal.explanation}”</p>
                    {appeal.decisionReason && <p className="mt-2 text-[10px] leading-4 text-[#19734f]">Decision by {appeal.decidedBy}: {appeal.decisionReason}</p>}
                  </div>
                )}
                {canAppeal && (
                  <div className="mt-4">
                    <label className="block text-[12px] font-semibold text-[#34455d]">Appeal explanation <span className="text-[#d14350]">*</span>
                      <textarea value={drafts[ban.id] ?? ""} onChange={(event) => { setError(""); setDrafts((current) => ({ ...current, [ban.id]: event.target.value })); }} rows={3} maxLength={400} placeholder="Explain why this penalty should be reviewed." className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
                    </label>
                    <div className="mt-3 flex justify-end"><button disabled={submitting} onClick={() => submit(ban.id)} className={primaryBtn}>{submitting ? <><Spinner /> Submitting…</> : "Submit Appeal"}</button></div>
                  </div>
                )}
                {ban.status !== "Active" && !appeal && <p className="mt-3 text-[10px] text-[#8490a2]">This penalty is no longer active, so it cannot be appealed.</p>}
              </article>
            );
          })}
          <ErrorBox message={error} />
        </div>
      )}
    </main>
  );
}

function ReportProductModal({ product, onSubmit, onClose, backendMode }: {
  product: Product;
  onSubmit: (reason: string, details: string) => string | Promise<string>;
  backendMode: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState(backendMode ? "FAKE_INFO" : REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    const result = await onSubmit(reason, details);
    if (result) { setError(result); setSubmitting(false); }
  };
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="report-title" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[460px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
        <h2 id="report-title" className="text-[19px] font-bold text-[#202f46]">Report this product</h2>
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#edf0f4] bg-[#fafbfd] p-3">
          <img src={product.image} alt="" className="h-11 w-11 rounded-lg object-cover" />
          <div className="min-w-0"><p className="truncate text-[12px] font-bold text-[#2a3b53]">{product.title}</p><p className="text-[10px] text-[#7c899b]">Seller: {product.seller.name}</p></div>
        </div>
        <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Reason <span className="text-[#d14350]">*</span>
          <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 text-[12px] outline-none focus:border-[#175cd3]">
            {backendMode ? Object.entries(api.reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>) : REPORT_REASONS.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Additional details <span className="font-normal text-[#8b96a7]">(optional)</span>
          <textarea value={details} onChange={(event) => setDetails(event.target.value)} rows={3} maxLength={backendMode ? 500 : 300} placeholder="Anything the moderation team should know." className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
        </label>
        {error && <div role="alert" className="mt-3 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-3 text-[12px] text-[#b42332]">{error}</div>}
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} disabled={submitting} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Cancel</button>
          <button onClick={submit} disabled={submitting} className="flex h-10 items-center gap-2 rounded-xl bg-[#a83c47] px-5 text-[11px] font-bold text-white hover:bg-[#8f303a] disabled:opacity-60">{submitting ? <><Spinner /> Submitting…</> : "Submit Report"}</button>
        </div>
      </section>
    </div>
  );
}

function ExchangePackagesPage({ packages, ownedProducts, reasonFor, onSave, onDelete, onCreateListing, onContinue, onBack }: {
  packages: ExchangePackage[];
  ownedProducts: Product[];
  reasonFor: (product: Product) => string;
  onSave: (draft: { id?: string; name: string; productIds: number[] }) => Promise<string>;
  onDelete: (id: string) => Promise<void> | void;
  onCreateListing: () => void;
  onContinue: (() => void) | null;
  onBack: () => void;
}) {
  const [editing, setEditing] = useState<{ id?: string; name: string; productIds: number[] } | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setLoading(false), 450); return () => window.clearTimeout(timer); }, []);
  const selected = editing ? editing.productIds.flatMap((id) => ownedProducts.filter((product) => product.id === id)) : [];
  const toggle = (id: number) => { setError(""); setEditing((current) => current ? { ...current, productIds: current.productIds.includes(id) ? current.productIds.filter((item) => item !== id) : [...current.productIds, id] } : current); };
  const save = async () => {
    if (!editing) return;
    const result = await onSave(editing);
    if (result) { setError(result); return; }
    setSuccess(editing.id ? "Package updated." : "Package created.");
    setEditing(null);
    setError("");
  };

  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Marketplace" onClick={onBack} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle eyebrow="Exchange tools" title="Exchange Packages" text="Bundle 1–5 of your own active listings into a package you can offer in exchange proposals." />
        {!editing && <button onClick={() => { setEditing({ name: "", productIds: [] }); setSuccess(""); setError(""); }} className={primaryBtn}>Create Package</button>}
      </div>
      <SuccessBox message={success} />
      {editing && (
        <section className={`${exchangeCard} mb-6`}>
          <h2 className="text-[16px] font-bold text-[#223149]">{editing.id ? "Edit package" : "New package"}</h2>
          <label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Package name<input value={editing.name} maxLength={40} onChange={(event) => { setError(""); setEditing({ ...editing, name: event.target.value }); }} placeholder="e.g. Tablet + speaker bundle" className={exchangeInput} /></label>
          <div className="mt-5 flex items-center justify-between"><p className="text-[12px] font-semibold text-[#34455d]">Choose from your listings</p><span className="rounded-full bg-[#edf4ff] px-2.5 py-1 text-[10px] font-bold text-[#175cd3]">{editing.productIds.length} of 5 selected</span></div>
          {ownedProducts.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#ccd5e2] px-4 py-8 text-center"><p className="text-[13px] font-semibold text-[#34455d]">You have no listings yet</p><p className="mt-1 text-[11px] text-[#7c8799]">Publish an item first, then add it to a package.</p><button onClick={onCreateListing} className="mt-4 h-10 rounded-xl bg-[#175cd3] px-5 text-[11px] font-bold text-white">Create a Listing</button></div>
          ) : <ProductPicker products={ownedProducts} selectedIds={editing.productIds} reasonFor={reasonFor} onToggle={toggle} onError={setError} />}
          {selected.length > 0 && (
            <div className="mt-5 rounded-xl border border-[#dce5f2] bg-[#f7faff] p-4">
              <p className="text-[11px] font-bold text-[#2a3b53]">Package contents</p>
              <div className="mt-3 space-y-2">{selected.map((product) => <div key={product.id} className="flex items-center gap-3 rounded-lg bg-white p-2"><img src={product.image} alt="" className="h-10 w-10 rounded-md object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-[#2a3b53]">{product.title}</p><p className="text-[10px] text-[#7c899b]">{product.condition} · {formatCny(product.price)}</p></div><button type="button" onClick={() => toggle(product.id)} className="rounded-lg border border-[#e0c8cb] px-2.5 py-1.5 text-[10px] font-bold text-[#a23c47] hover:bg-[#fff5f5]" aria-label={`Remove ${product.title}`}>Remove</button></div>)}</div>
              <p className="mt-3 flex justify-between text-[12px] font-bold text-[#34455d]"><span>Total estimated value</span><span className="text-[#175cd3]">{formatCny(selected.reduce((sum, product) => sum + product.price, 0))}</span></p>
            </div>
          )}
          <ErrorBox message={error} />
          <div className="mt-6 flex justify-end gap-3"><button onClick={() => { setEditing(null); setError(""); }} className={secondaryBtn}>Cancel</button><button onClick={save} className={primaryBtn}>Save Package</button></div>
        </section>
      )}
      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading packages">{[0, 1].map((item) => <div key={item} className="h-44 animate-pulse rounded-[22px] border border-[#e1e7ef] bg-white" />)}</div>
      ) : packages.length === 0 && !editing ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white px-6 text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="swap" size={22} /></span><h2 className="mt-4 text-[15px] font-bold text-[#2a3b53]">No exchange packages yet</h2><p className="mt-1 text-[12px] text-[#7c8799]">Create a package to start proposing exchanges.</p></div></div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {packages.map((pkg) => {
            const items = pkg.productIds.flatMap((id) => ownedProducts.filter((product) => product.id === id));
            const stale = pkg.productIds.length !== items.length || items.some((product) => reasonFor(product));
            return (
              <article key={pkg.id} className={exchangeCard}>
                <div className="flex items-start justify-between gap-3"><div><h2 className="text-[15px] font-bold text-[#223149]">{pkg.name}</h2><p className="mt-1 text-[10px] text-[#8490a2]">{items.length} {items.length === 1 ? "product" : "products"} · Updated {formatDate(pkg.updatedAt)}</p></div><span className="text-[18px] font-bold text-[#175cd3]">{formatCny(items.reduce((sum, product) => sum + product.price, 0))}</span></div>
                <div className="mt-4 space-y-2">{items.map((product) => <div key={product.id} className="flex items-center gap-3"><img src={product.image} alt="" className="h-10 w-10 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-[#2a3b53]">{product.title}</p><p className="text-[10px] text-[#7c899b]">{product.condition} · {formatCny(product.price)}</p></div>{reasonFor(product) && <span className="rounded-full bg-[#fff0e0] px-2 py-1 text-[9px] font-bold text-[#b25a1b]">{reasonFor(product)}</span>}</div>)}</div>
                {stale && <p className="mt-3 rounded-lg bg-[#fff8ec] px-3 py-2 text-[10px] leading-4 text-[#8a5a14]">Some products are unavailable. Edit this package before using it.</p>}
                {deleteId === pkg.id ? (
                  <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-[#fff5f5] p-3"><p className="text-[11px] font-semibold text-[#a23c47]">Delete this package?</p><div className="flex gap-2"><button onClick={() => setDeleteId(null)} className="h-9 rounded-lg border border-[#d6dee9] bg-white px-3 text-[10px] font-bold text-[#5d6c80]">Keep</button><button onClick={() => { onDelete(pkg.id); setDeleteId(null); setSuccess("Package deleted."); }} className="h-9 rounded-lg bg-[#a83c47] px-3 text-[10px] font-bold text-white">Delete</button></div></div>
                ) : (
                  <div className="mt-5 flex gap-2"><button onClick={() => { setEditing({ id: pkg.id, name: pkg.name, productIds: pkg.productIds }); setSuccess(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="h-9 flex-1 rounded-lg border border-[#cfd9e8] text-[11px] font-bold text-[#315078] hover:border-[#175cd3]">Edit</button><button onClick={() => setDeleteId(pkg.id)} className="h-9 flex-1 rounded-lg border border-[#e0c8cb] text-[11px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Delete</button></div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {onContinue && packages.length > 0 && <div className="mt-8 flex justify-end"><button onClick={onContinue} className={primaryBtn}>Continue to Proposal <Icon name="arrow" size={15} /></button></div>}
    </main>
  );
}

function ExchangeProposalPage({ product, user, packages, ownedProducts, reasonFor, onSubmit, onBack, onManagePackages }: {
  product: Product;
  user: User;
  packages: ExchangePackage[];
  ownedProducts: Product[];
  reasonFor: (product: Product) => string;
  onSubmit: (packageId: string, message: string) => Promise<string>;
  onBack: () => void;
  onManagePackages: () => void;
}) {
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isOwn = product.ownerId === user.username;
  const closed = product.seller.exchangeEnabled === false;
  const selectedPackage = packages.find((pkg) => pkg.id === packageId);
  const items = selectedPackage ? selectedPackage.productIds.flatMap((id) => ownedProducts.filter((candidate) => candidate.id === id)) : [];
  const blocked = items.find((item) => reasonFor(item));
  const offerTotal = items.reduce((sum, item) => sum + item.price, 0);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    const result = await onSubmit(packageId, message);
    if (result) { setError(result); setSubmitting(false); }
  };

  return (
    <main className="mx-auto max-w-[960px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Product" onClick={onBack} />
      <PageTitle eyebrow="Exchange proposal" title="Propose an Exchange" text="Offer one of your packages for this item. The owner has 72 hours to respond. No money changes hands in this prototype." />
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[290px_1fr]">
        <aside className={exchangeCard}>
          <img src={product.image} alt={product.alt} className="h-44 w-full rounded-xl object-cover" />
          <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.1em] text-[#8994a6]">Requested product</p>
          <h2 className="mt-2 text-[15px] font-bold leading-5 text-[#25364e]">{product.title}</h2>
          <p className="mt-2 text-[12px] text-[#738096]">{product.condition} · {product.location}</p>
          <p className="mt-2 text-[16px] font-bold text-[#175cd3]">Est. {formatCny(product.price)}</p>
          <div className="mt-4 flex items-center gap-2 border-t border-[#edf0f4] pt-4"><img src={product.seller.avatar} alt="" className="h-9 w-9 rounded-full object-cover" /><div><p className="text-[10px] text-[#8994a6]">Owner</p><p className="text-[12px] font-bold text-[#3a4c65]">{product.seller.name}</p></div></div>
          {product.seller.exchangeEnabled !== false && <p className="mt-3 text-[10px] leading-4 text-[#6f7e93]">Interested in: {(product.seller.exchangeCategories ?? []).join(", ") || "Anything"}</p>}
        </aside>
        <form onSubmit={submit} className={exchangeCard} noValidate>
          {isOwn ? (
            <div className="py-6 text-center"><h2 className="text-[16px] font-bold text-[#223149]">This is your own listing</h2><p className="mt-2 text-[12px] text-[#7c8799]">You cannot exchange with yourself. Browse another student’s item instead.</p><button type="button" onClick={onBack} className={`${secondaryBtn} mx-auto mt-5`}>Go Back</button></div>
          ) : closed ? (
            <div className="py-6 text-center"><h2 className="text-[16px] font-bold text-[#223149]">Exchanges are turned off</h2><p className="mt-2 text-[12px] text-[#7c8799]">{product.seller.name} is not accepting exchange proposals right now.</p></div>
          ) : packages.length === 0 ? (
            <div className="py-6 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="swap" size={22} /></span><h2 className="mt-4 text-[16px] font-bold text-[#223149]">Create a package first</h2><p className="mx-auto mt-2 max-w-[360px] text-[12px] leading-5 text-[#7c8799]">Proposals offer a package of 1–5 of your active listings. Build one, then come back to send this proposal.</p><button type="button" onClick={onManagePackages} className={`${primaryBtn} mx-auto mt-5`}>Create Exchange Package</button></div>
          ) : (
            <>
              {!product.ownerId && <div className="mb-5 rounded-xl border border-[#f0d9aa] bg-[#fffbf2] px-4 py-3 text-[11px] leading-5 text-[#8a6a2c]">This is a sample seller profile. Proposals to sample sellers stay pending. Switch to the Alice and Bob demo accounts for a full two-account exchange.</div>}
              <label className="block text-[12px] font-semibold text-[#34455d]">Your exchange package
                <select value={packageId} onChange={(event) => { setPackageId(event.target.value); setError(""); }} className={exchangeInput}>{packages.map((pkg) => <option key={pkg.id} value={pkg.id}>{pkg.name} ({pkg.productIds.length} {pkg.productIds.length === 1 ? "item" : "items"})</option>)}</select>
              </label>
              <div className="mt-4 space-y-2">{items.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-xl border border-[#e8ecf2] bg-[#fafbfd] p-2.5"><img src={item.image} alt="" className="h-12 w-12 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-[12px] font-bold text-[#2a3b53]">{item.title}</p><p className="text-[10px] text-[#7c899b]">{item.condition}</p>{reasonFor(item) && <p className="text-[10px] font-semibold text-[#b25a1b]">{reasonFor(item)}</p>}</div><p className="text-[12px] font-bold text-[#175cd3]">{formatCny(item.price)}</p></div>)}</div>
              <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-[#f2f6fc] p-3 text-[11px]"><div><p className="text-[#7c899b]">Your offer</p><p className="mt-0.5 text-[15px] font-bold text-[#175cd3]">{formatCny(offerTotal)}</p></div><div><p className="text-[#7c899b]">Requested</p><p className="mt-0.5 text-[15px] font-bold text-[#175cd3]">{formatCny(product.price)}</p></div></div>
              {blocked && <p className="mt-3 text-[11px] font-semibold text-[#b25a1b]">{blocked.title} is {reasonFor(blocked).toLowerCase()}. Edit this package or pick another.</p>}
              <label className="mt-5 block text-[12px] font-semibold text-[#34455d]">Message <span className="font-normal text-[#8b96a7]">(optional)</span>
                <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={300} rows={4} placeholder={`Hi ${product.seller.name.split(" ")[0]}, I would love to trade for this.`} className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" />
                <span className="mt-1 block text-right text-[9px] font-normal text-[#97a1af]">{message.length}/300</span>
              </label>
              <button type="button" onClick={onManagePackages} className="mt-2 text-[11px] font-bold text-[#175cd3] hover:underline">Manage my packages</button>
              <ErrorBox message={error} />
              <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onBack} className={secondaryBtn} disabled={submitting}>Cancel</button><button type="submit" disabled={submitting || Boolean(blocked)} className={primaryBtn}>{submitting ? <><Spinner /> Sending…</> : <><Icon name="swap" size={16} /> Send Proposal</>}</button></div>
            </>
          )}
        </form>
      </div>
    </main>
  );
}

function CounterofferPage({ proposal, ownedProducts, theirProducts, reasonFor, busy, onSubmit, onBack }: {
  proposal: ExchangeProposal;
  ownedProducts: Product[];
  theirProducts: Product[];
  reasonFor: (product: Product) => string;
  busy: boolean;
  onSubmit: (giveIds: number[], askIds: number[], message: string) => Promise<string>;
  onBack: () => void;
}) {
  const [giveIds, setGiveIds] = useState(proposal.requested.map((item) => item.productId));
  const [askIds, setAskIds] = useState(proposal.offered.map((item) => item.productId));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const flip = (setter: React.Dispatch<React.SetStateAction<number[]>>) => (id: number) => { setError(""); setter((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); };
  const sum = (ids: number[], list: Product[]) => list.filter((product) => ids.includes(product.id)).reduce((total, product) => total + product.price, 0);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await onSubmit(giveIds, askIds, message);
    if (result) setError(result);
  };
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Exchange Details" onClick={onBack} />
      <PageTitle eyebrow={`Counteroffer · version ${proposal.version + 1}`} title="Make a Counteroffer" text={`Revise the terms for ${proposal.senderName}. Sending creates a new proposal version and invalidates the current one. The package is still accepted or rejected as a whole.`} />
      <form onSubmit={submit} noValidate className="space-y-6">
        <section className={exchangeCard}>
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-bold text-[#223149]">What you will give</h2><span className="rounded-full bg-[#edf4ff] px-2.5 py-1 text-[10px] font-bold text-[#175cd3]">{giveIds.length} of 5 · ${sum(giveIds, ownedProducts)}</span></div>
          <ProductPicker products={ownedProducts} selectedIds={giveIds} reasonFor={reasonFor} onToggle={flip(setGiveIds)} onError={setError} />
        </section>
        <section className={exchangeCard}>
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-bold text-[#223149]">What you ask for from {proposal.senderName}</h2><span className="rounded-full bg-[#edf4ff] px-2.5 py-1 text-[10px] font-bold text-[#175cd3]">{askIds.length} of 5 · ${sum(askIds, theirProducts)}</span></div>
          <ProductPicker products={theirProducts} selectedIds={askIds} reasonFor={reasonFor} onToggle={flip(setAskIds)} onError={setError} />
        </section>
        <section className={exchangeCard}>
          <label className="block text-[12px] font-semibold text-[#34455d]">Message <span className="font-normal text-[#8b96a7]">(optional)</span><textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={300} rows={3} placeholder="Explain what you changed and why." className="mt-2 w-full resize-none rounded-xl border border-[#dce3ec] bg-[#fbfcfe] px-3.5 py-3 text-[12px] font-normal leading-5 outline-none focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10" /></label>
          <ErrorBox message={error} />
          <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onBack} disabled={busy} className={secondaryBtn}>Cancel</button><button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner /> Sending…</> : "Send Counteroffer"}</button></div>
        </section>
      </form>
    </main>
  );
}

function ProposalCard({ proposal, user, now, onOpen }: { proposal: ExchangeProposal; user: User; now: number; onOpen: () => void }) {
  const sent = proposal.senderId === user.username;
  const other = sent ? proposal.recipientName : proposal.senderName;
  return (
    <article className={`${exchangeCard} !p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">{proposal.id} · Version {proposal.version}</p><p className="mt-1 text-[13px] font-bold text-[#223149]">{sent ? "To" : "From"} {other}</p></div>
        <ExchangeStatusBadge status={proposal.status} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">{sent ? "You offer" : "They offer"}</p><div className="mt-2 flex -space-x-2">{proposal.offered.map((item) => <img key={item.productId} src={item.image} alt={item.title} title={item.title} className="h-10 w-10 rounded-lg border-2 border-white object-cover" />)}</div><p className="mt-2 text-[11px] text-[#5d6b80]">{proposal.offered.map((item) => item.title).join(", ")}</p><p className="mt-1 text-[11px] font-bold text-[#175cd3]">Est. {formatCny(totalValue(proposal.offered))}</p></div>
        <div><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">{sent ? "You requested" : "They requested"}</p><div className="mt-2 flex -space-x-2">{proposal.requested.map((item) => <img key={item.productId} src={item.image} alt={item.title} title={item.title} className="h-10 w-10 rounded-lg border-2 border-white object-cover" />)}</div><p className="mt-2 text-[11px] text-[#5d6b80]">{proposal.requested.map((item) => item.title).join(", ")}</p><p className="mt-1 text-[11px] font-bold text-[#175cd3]">Est. {formatCny(totalValue(proposal.requested))}</p></div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f4] pt-4">
        <div className="text-[10px] leading-4 text-[#8490a2]">Created {formatDate(proposal.createdAt)}<br />{proposal.status === "Pending" ? <span className="font-semibold text-[#9a650d]">Expires {formatDate(proposal.expiresAt)} · {formatRemaining(proposal.expiresAt - now)}</span> : proposal.status === "Expired" ? `Expired ${formatDate(proposal.expiresAt)}` : `Offer window ended ${formatDate(proposal.expiresAt)}`}</div>
        <button onClick={onOpen} className="h-9 rounded-lg bg-[#175cd3] px-4 text-[11px] font-bold text-white hover:bg-[#124eaf]">{proposal.status === "Pending" && !sent ? "Review Proposal" : "View Details"}</button>
      </div>
    </article>
  );
}

function ExchangeCenterPage({ user, proposals, notifications, now, onOpen, onMarkRead, onPackages, onReset, onSwitch, onBack, backendMode = false }: {
  user: User;
  proposals: ExchangeProposal[];
  notifications: ExchangeNotification[];
  now: number;
  onOpen: (id: string) => void;
  onMarkRead: () => void;
  onPackages: () => void;
  onReset: () => void;
  onSwitch: (username: string) => void;
  onBack: () => void;
  backendMode?: boolean;
}) {
  const [tab, setTab] = useState<"sent" | "received" | "ongoing" | "completed">("sent");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [loading, setLoading] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setLoading(false), 450); return () => window.clearTimeout(timer); }, []);
  const mine = proposals.filter((proposal) => proposal.senderId === user.username || proposal.recipientId === user.username);
  const open = (proposal: ExchangeProposal) => proposal.status !== "Accepted" && proposal.status !== "Completed";
  const groups = {
    sent: mine.filter((proposal) => proposal.senderId === user.username && open(proposal)),
    received: mine.filter((proposal) => proposal.recipientId === user.username && open(proposal)),
    ongoing: mine.filter((proposal) => proposal.status === "Accepted"),
    completed: mine.filter((proposal) => proposal.status === "Completed"),
  };
  const tabs: { id: typeof tab; label: string }[] = [{ id: "sent", label: "Sent Proposals" }, { id: "received", label: "Received Proposals" }, { id: "ongoing", label: "Ongoing Exchanges" }, { id: "completed", label: "Completed Exchanges" }];
  const filterable = tab === "sent" || tab === "received";
  const list = groups[tab].filter((proposal) => !filterable || statusFilter === "All statuses" || proposal.status === statusFilter).sort((a, b) => b.createdAt - a.createdAt);
  const unread = notifications.filter((note) => !note.read).length;
  const emptyText = { sent: "Proposals you send will appear here.", received: "Proposals from other students will appear here.", ongoing: "Accepted exchanges that are reserved and awaiting completion appear here.", completed: "Exchanges confirmed by both participants appear here." }[tab];

  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to Marketplace" onClick={onBack} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle eyebrow="Exchange center" title="My Exchanges" text="Track proposals, reservations, meeting plans, and completed exchanges." />
        <div className="flex gap-2"><button onClick={onPackages} className={secondaryBtn}>My Packages</button></div>
      </div>
      {backendMode ? (
        <section className="mb-6 rounded-2xl border border-[#bfe6d3] bg-[#f1fbf6] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#19734f]">Backend slice 3</p>
          <p className="mt-1 text-[11px] text-[#4f7f69]">Signed in as {user.nickname}. Packages and proposals are loaded from the backend; switch accounts by logging out and logging in with another registered account.</p>
        </section>
      ) : (
      <section className="mb-6 rounded-2xl border border-dashed border-[#bcd0ee] bg-[#f5f9ff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#175cd3]">Prototype demo accounts</p><p className="mt-1 text-[11px] text-[#6f7e93]">Signed in as {user.nickname}. Switch accounts to play both sides. No passwords are used.</p></div><div className="flex flex-wrap items-center gap-3"><DemoAccountSwitcher currentId={user.username} onSwitch={onSwitch} /><button onClick={onReset} className="h-9 rounded-lg border border-[#d6dee9] bg-white px-3 text-[10px] font-bold text-[#5d6c80] hover:bg-[#f6f8fb]">Reset exchange demo data</button></div></div>
      </section>
      )}
      {!backendMode && <section className={`${exchangeCard} mb-6 !p-5`}>
        <div className="flex items-center justify-between"><h2 className="text-[13px] font-bold text-[#34455d]">Notifications {unread > 0 && <span className="ml-1 rounded-full bg-[#175cd3] px-2 py-0.5 text-[10px] text-white">{unread} new</span>}</h2>{unread > 0 && <button onClick={onMarkRead} className="text-[11px] font-bold text-[#175cd3] hover:underline">Mark all as read</button>}</div>
        {notifications.length === 0 ? <p className="mt-3 text-[11px] text-[#8490a2]">No notifications yet. Status changes appear here.</p> : <ul className="mt-3 space-y-2">{notifications.slice(0, 5).map((note) => <li key={note.id}><button onClick={() => note.proposalId && onOpen(note.proposalId)} className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-[11px] transition hover:bg-[#f1f6fd] ${note.read ? "text-[#7c899b]" : "bg-[#f5f9ff] font-semibold text-[#2a3b53]"}`}><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${note.read ? "bg-[#cfd6e0]" : "bg-[#175cd3]"}`} /><span className="flex-1">{note.message}</span><span className="shrink-0 text-[9px] font-normal text-[#97a1af]">{formatDate(note.createdAt)}</span></button></li>)}</ul>}
      </section>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex flex-wrap gap-2">{tabs.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => { setTab(item.id); setStatusFilter("All statuses"); }} className={`rounded-xl px-4 py-2.5 text-[12px] font-bold transition ${tab === item.id ? "bg-[#175cd3] text-white" : "border border-[#dfe5ed] bg-white text-[#56657a] hover:border-[#b6c9e5]"}`}>{item.label} <span className={`ml-1 text-[10px] ${tab === item.id ? "text-white/80" : "text-[#9aa4b3]"}`}>{groups[item.id].length}</span></button>)}</div>
        {filterable && <label className="flex items-center gap-2 text-[11px] text-[#718096]">Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]"><option>All statuses</option>{["Pending", "Rejected", "Countered", "Expired", "Cancelled"].map((status) => <option key={status}>{status}</option>)}</select></label>}
      </div>
      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading exchanges">{[0, 1].map((item) => <div key={item} className="h-48 animate-pulse rounded-[22px] border border-[#e1e7ef] bg-white" />)}</div>
      ) : list.length === 0 ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white px-6 text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="swap" size={22} /></span><h2 className="mt-4 text-[15px] font-bold text-[#2a3b53]">Nothing here yet</h2><p className="mt-1 text-[12px] text-[#7c8799]">{filterable && statusFilter !== "All statuses" ? `No proposals with status “${statusFilter}”.` : emptyText}</p>{filterable && statusFilter !== "All statuses" && <button onClick={() => setStatusFilter("All statuses")} className="mt-3 text-[12px] font-bold text-[#175cd3]">Clear status filter</button>}</div></div>
      ) : (
        <div className="space-y-4">{list.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} user={user} now={now} onOpen={() => onOpen(proposal.id)} />)}</div>
      )}
    </main>
  );
}

function ExchangeDetailsPage({ proposal, thread, user, now, busy, backendMode, onBack, onOpen, onAccept, onReject, onCounter, onWithdraw, onExpireNow, onSaveLocation, onConfirm, onCancelExchange, onVerifyCode, reviewTarget, onReview }: {
  proposal: ExchangeProposal;
  thread: ExchangeProposal[];
  user: User;
  now: number;
  busy: boolean;
  backendMode: boolean;
  onBack: () => void;
  onOpen: (id: string) => void;
  onAccept: () => void;
  onReject: () => void;
  onCounter: () => void;
  onWithdraw: () => void;
  onExpireNow: () => void;
  onSaveLocation: (location: string) => void;
  onConfirm: () => void;
  onCancelExchange: () => void;
  onVerifyCode: () => void;
  reviewTarget: { id: string; name: string; reviewed: boolean } | null;
  onReview: () => void;
}) {
  const isSender = proposal.senderId === user.username;
  const isRecipient = proposal.recipientId === user.username;
  const [confirmReject, setConfirmReject] = useState(false);
  const [location, setLocation] = useState(proposal.meetingLocation ?? "");
  const [loading, setLoading] = useState(!backendMode);
  useEffect(() => { const timer = window.setTimeout(() => setLoading(false), 400); return () => window.clearTimeout(timer); }, []);
  const areas = Array.from(new Set([...proposal.offered, ...proposal.requested].map((item) => item.location)));
  const locations = areas.flatMap((area) => pickupLocations[area] ?? []);
  const iConfirmed = proposal.confirmedBy.includes(user.username);
  const codeVerified = proposal.codeStatus === "VERIFIED";
  const codeExpired = proposal.codeStatus === "EXPIRED" || Boolean(!codeVerified && proposal.codeExpiresAt && now >= proposal.codeExpiresAt);
  const canVerify = proposal.status === "Accepted" && Boolean(proposal.code) && !codeVerified && !codeExpired;
  const participants = [{ id: proposal.senderId, name: proposal.senderName }, { id: proposal.recipientId, name: proposal.recipientName }];
  if (loading) {
    return (
      <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
        <BackLink label="Back to My Exchanges" onClick={onBack} />
        <div className="space-y-4" aria-busy="true" aria-label="Loading exchange details">{[0, 1].map((item) => <div key={item} className="h-56 animate-pulse rounded-[22px] border border-[#e1e7ef] bg-white" />)}</div>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back to My Exchanges" onClick={onBack} />
      <div className={`${exchangeCard} mb-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8591a3]">Exchange {proposal.id} · Version {proposal.version}</p><h1 className="mt-2 text-[27px] font-bold text-[#1e2e45]">Exchange Details</h1><p className="mt-1 text-[11px] text-[#8290a3]">{proposal.senderName} proposed to {proposal.recipientName} on {formatDate(proposal.createdAt)}</p></div><ExchangeStatusBadge status={proposal.status} /></div>
        {proposal.status === "Pending" && <p className="mt-4 rounded-lg bg-[#fff8ec] px-3.5 py-2.5 text-[11px] font-semibold text-[#8a5a14]">Expires {formatDate(proposal.expiresAt)} · {formatRemaining(proposal.expiresAt - now)}</p>}
        {proposal.failureReason && <p role="alert" className="mt-4 rounded-lg border border-[#f2c7cb] bg-[#fff5f5] px-3.5 py-2.5 text-[11px] leading-5 text-[#b42332]">{proposal.failureReason}</p>}
        {proposal.status === "Rejected" && <p className="mt-4 rounded-lg bg-[#fdf1f2] px-3.5 py-2.5 text-[11px] text-[#a83c47]">{proposal.recipientName} rejected this proposal.</p>}
        {proposal.status === "Expired" && <p className="mt-4 rounded-lg bg-[#f1f3f6] px-3.5 py-2.5 text-[11px] text-[#5d6c80]">This proposal has expired. The reserved items have been released.</p>}
        {proposal.status === "Countered" && <p className="mt-4 rounded-lg bg-[#f4f0fd] px-3.5 py-2.5 text-[11px] text-[#5f40a8]">This version is no longer valid because a counteroffer replaced it.{proposal.supersededBy && <> <button onClick={() => onOpen(proposal.supersededBy!)} className="font-bold underline">View the current version</button></>}</p>}
      </div>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-6">
          <section className={exchangeCard}>
            <div className="grid gap-6 md:grid-cols-2">
              <div><div className="mb-3 flex items-center gap-2"><h2 className="text-[13px] font-bold text-[#2a3b53]">{proposal.senderName} offers</h2></div><ExchangeItemList items={proposal.offered} /></div>
              <div><h2 className="mb-3 text-[13px] font-bold text-[#2a3b53]">{proposal.recipientName} gives</h2><ExchangeItemList items={proposal.requested} /></div>
            </div>
            <p className="mt-5 rounded-xl bg-[#f2f6fc] px-4 py-3 text-[11px] text-[#55708f]">Value difference: <span className="font-bold text-[#175cd3]">{formatCny(Math.abs(totalValue(proposal.offered) - totalValue(proposal.requested)))}</span> (estimates only; the package is accepted or rejected as a whole).</p>
            {proposal.message && <div className="mt-4 rounded-xl border border-[#e8ecf2] bg-[#fafbfd] px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8490a2]">Message from {proposal.senderName}</p><p className="mt-1 text-[12px] leading-5 text-[#4c5b72]">{proposal.message}</p></div>}
          </section>
          {proposal.status === "Accepted" && (
            <section className={exchangeCard}>
              <h2 className="text-[15px] font-bold text-[#223149]">Meetup and confirmation</h2>
              <p className="mt-1 text-[11px] text-[#7c8799]">All {proposal.offered.length + proposal.requested.length} products are reserved. {backendMode
                ? "Arrange a public meetup, verify the exchange code, then each participant confirms."
                : "Choose a public location, then both participants confirm independently."}</p>
              {!backendMode && <><label className="mt-4 block text-[12px] font-semibold text-[#34455d]">Public meeting location
                <select value={location} onChange={(event) => setLocation(event.target.value)} disabled={proposal.confirmedBy.length > 0} className={exchangeInput}><option value="">Select a public location</option>{locations.map((item) => <option key={item}>{item}</option>)}</select>
              </label>
              {proposal.confirmedBy.length > 0 && <p className="mt-2 text-[10px] text-[#8490a2]">Location is locked once a participant has confirmed.</p>}
              <button disabled={!location || location === proposal.meetingLocation || proposal.confirmedBy.length > 0 || busy} onClick={() => onSaveLocation(location)} className={`${primaryBtn} mt-3 !h-10 w-full sm:w-auto`}>Save Meeting Location</button>
              {proposal.meetingLocation && <p className="mt-3 rounded-lg bg-[#f1f6fd] px-3 py-2.5 text-[11px] font-bold text-[#315078]">Meeting at: {proposal.meetingLocation}</p>}</>}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">{participants.map((person) => { const done = proposal.confirmedBy.includes(person.id); return <div key={person.id} className={`rounded-xl border p-3 text-[11px] ${done ? "border-[#bfe6d3] bg-[#f1fbf6] text-[#19734f]" : "border-[#e1e7ef] bg-[#fafbfd] text-[#7c8799]"}`}><p className="font-bold">{person.name}{person.id === user.username && " (you)"}</p><p className="mt-0.5">{done ? "Confirmed exchange" : "Awaiting confirmation"}</p></div>; })}</div>
              <button disabled={iConfirmed || busy || (backendMode && !codeVerified)} onClick={onConfirm} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#22805f] text-[12px] font-bold text-white transition hover:bg-[#1c6b50] disabled:cursor-not-allowed disabled:bg-[#aeb9c8]">{busy ? <><Spinner /> Saving…</> : iConfirmed ? "You confirmed. Waiting for the other participant" : "Confirm Exchange Completed"}</button>
              {!backendMode && <button disabled={busy} onClick={onCancelExchange} className="mt-2 h-10 w-full rounded-xl border border-[#e0c8cb] text-[11px] font-bold text-[#a23c47] hover:bg-[#fff5f5] disabled:opacity-60">Cancel Exchange and Release Items</button>}
            </section>
          )}
          {proposal.status === "Completed" && <section className="rounded-[22px] border border-[#bfe6d3] bg-[#f1fbf6] p-6 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#dff7ec] text-[#19734f]"><Icon name="check" size={22} /></span><h2 className="mt-3 text-[16px] font-bold text-[#19734f]">Exchange completed</h2><p className="mt-1 text-[12px] text-[#4f7f69]">Both participants confirmed on {proposal.completedAt ? formatDate(proposal.completedAt) : "—"}{proposal.meetingLocation ? ` at ${proposal.meetingLocation}` : ""}.</p>{reviewTarget && (reviewTarget.reviewed
  ? <p className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded-full bg-[#dff7ec] px-3 py-1.5 text-[11px] font-bold text-[#19734f]"><Icon name="check" size={13} /> You reviewed this exchange</p>
  : <button onClick={onReview} className="mt-4 h-10 rounded-xl bg-[#175cd3] px-5 text-[11px] font-bold text-white hover:bg-[#124eaf]">Leave a Review for {reviewTarget.name}</button>)}</section>}
        </div>
        <aside className="space-y-4">
          {(proposal.status === "Accepted" || proposal.status === "Completed") && proposal.code && <section className="rounded-[18px] border border-[#cfe0fa] bg-[#f2f7ff] p-5 text-center"><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#175cd3]">Exchange code</p><p className="mt-2 font-mono text-[26px] font-bold tracking-[0.12em] text-[#123f84]">{proposal.code}</p><p className="mt-1 text-[10px] leading-4 text-[#6f7e93]">{codeVerified ? "Code verified. Both participants can now confirm." : codeExpired ? "This exchange code has expired." : "Show this code at the meetup, then verify it once to unlock confirmation."}</p>{canVerify && <button disabled={busy} onClick={onVerifyCode} className={`${primaryBtn} mt-3 w-full !h-10`}>{busy ? <><Spinner /> Verifying…</> : "Verify Exchange Code"}</button>}</section>}
          {proposal.status === "Pending" && isRecipient && (!backendMode || proposal.canAccept || proposal.canCounter || proposal.canReject) && (
            <section className="rounded-[18px] border border-[#dce5f1] bg-white p-5">
              <h2 className="text-[13px] font-bold text-[#2d405a]">Respond to this proposal</h2>
              <p className="mt-1 text-[10px] leading-4 text-[#7b899c]">Accepting reserves every product on both sides. Packages cannot be partially accepted.</p>
              <button disabled={busy || (backendMode && !proposal.canAccept)} onClick={onAccept} className={`${primaryBtn} mt-4 w-full`}>{busy ? <><Spinner /> Working…</> : "Accept Complete Package"}</button>
              <button disabled={busy || (backendMode && !proposal.canCounter)} onClick={onCounter} className={`${secondaryBtn} mt-2 w-full`}>Make a Counteroffer</button>
              {confirmReject ? <div className="mt-2 rounded-xl bg-[#fff5f5] p-3"><p className="text-[11px] font-semibold text-[#a23c47]">Reject this proposal?</p><div className="mt-2 grid grid-cols-2 gap-2"><button onClick={() => setConfirmReject(false)} className="h-9 rounded-lg border border-[#d6dee9] bg-white text-[10px] font-bold text-[#5d6c80]">Keep</button><button disabled={busy} onClick={() => { setConfirmReject(false); onReject(); }} className="h-9 rounded-lg bg-[#a83c47] text-[10px] font-bold text-white">Reject</button></div></div> : <button disabled={busy || (backendMode && !proposal.canReject)} onClick={() => setConfirmReject(true)} className="mt-2 h-10 w-full rounded-xl border border-[#e0c8cb] text-[11px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Reject Proposal</button>}
            </section>
          )}
          {proposal.status === "Pending" && isSender && (!backendMode || proposal.canCancel) && <section className="rounded-[18px] border border-[#dce5f1] bg-white p-5"><h2 className="text-[13px] font-bold text-[#2d405a]">Waiting for {proposal.recipientName}</h2><p className="mt-1 text-[10px] leading-4 text-[#7b899c]">You can withdraw this proposal while it is pending.</p><button disabled={busy} onClick={onWithdraw} className="mt-3 h-10 w-full rounded-xl border border-[#e0c8cb] text-[11px] font-bold text-[#a23c47] hover:bg-[#fff5f5]">Withdraw Proposal</button></section>}
          {!backendMode && proposal.status === "Pending" && <section className="rounded-[18px] border border-dashed border-[#d9c9a4] bg-[#fffbf2] p-5"><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#9a650d]">Prototype testing</p><p className="mt-1 text-[10px] leading-4 text-[#8a7650]">Proposals expire automatically after 72 hours. Use this to skip the wait.</p><button disabled={busy} onClick={onExpireNow} className="mt-3 h-9 w-full rounded-lg border border-[#d9c9a4] bg-white text-[10px] font-bold text-[#7a5a1c] hover:bg-[#fff6e0]">Simulate 72-hour Expiration</button></section>}
          {thread.length > 1 && <section className="rounded-[18px] border border-[#e1e7ef] bg-white p-5"><h2 className="text-[12px] font-bold text-[#2d405a]">Version history</h2><ul className="mt-3 space-y-2">{thread.map((version) => <li key={version.id}><button onClick={() => onOpen(version.id)} disabled={version.id === proposal.id} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[10px] ${version.id === proposal.id ? "bg-[#edf4ff] font-bold text-[#175cd3]" : "hover:bg-[#f6f8fb]"}`}><span>v{version.version} · {version.senderName}</span><ExchangeStatusBadge status={version.status} /></button></li>)}</ul></section>}
        </aside>
      </div>
    </main>
  );
}

function SellerProfilePage({ seller, sellerId, listings, isOwn, reviews, onOpen, onBack }: { seller: Product["seller"]; sellerId: string; listings: Product[]; isOwn: boolean; reviews: Review[]; onOpen: (id: number) => void; onBack: () => void }) {
  const enabled = seller.exchangeEnabled !== false;
  const reputation = computeReputation(reviews, sellerId);
  return (
    <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
      <BackLink label="Back" onClick={onBack} />
      <section className={exchangeCard}>
        <div className="flex flex-wrap items-center gap-5"><img src={seller.avatar} alt={seller.name} className="h-20 w-20 rounded-full object-cover ring-8 ring-[#edf4ff]" /><div className="flex-1"><h1 className="text-[26px] font-bold text-[#17233a]">{seller.name}{isOwn && <span className="ml-2 text-[12px] font-semibold text-[#8490a2]">(you)</span>}</h1><p className="mt-1 text-[12px] text-[#748197]">{seller.year}</p>{reputation.count > 0 ? <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#c47b16]"><Stars value={Math.round(reputation.avg)} size={12} /> {reputation.avg.toFixed(1)} <span className="font-normal text-[#8a96a8]">({reputation.count} review{reputation.count === 1 ? "" : "s"})</span></p> : <p className="mt-1 text-[11px] font-semibold text-[#c47b16]">★ {seller.rating} <span className="font-normal text-[#8a96a8]">· {seller.joined}</span></p>}</div><span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${enabled ? "bg-[#dff7ec] text-[#19734f]" : "bg-[#edf0f4] text-[#718096]"}`}>{enabled ? "Open to exchange" : "Not exchanging"}</span></div>
        <div className="my-5 h-px bg-[#edf0f4]" />
        <h2 className="text-[13px] font-bold text-[#2a3b53]">Exchange preferences</h2>
        {enabled ? <><div className="mt-3 flex flex-wrap gap-2">{(seller.exchangeCategories ?? []).map((category) => <span key={category} className="rounded-full border border-[#cfe0f5] bg-[#f4f8ff] px-2.5 py-1.5 text-[10px] font-semibold text-[#41628d]">{category}</span>)}</div><p className="mt-3 text-[12px] font-semibold text-[#40536d]">Looking for: {seller.preferences.join(", ")}</p>{seller.exchangeDescription && <p className="mt-1 text-[12px] leading-5 text-[#68788e]">{seller.exchangeDescription}</p>}</> : <p className="mt-2 text-[12px] text-[#7c899b]">This student is not accepting exchange proposals right now.</p>}
      </section>
      <div className="mt-6">
        <h2 className="mb-3 text-[13px] font-bold text-[#2a3b53]">Reputation</h2>
        <section className={exchangeCard}><ReputationSummary reputation={reputation} /></section>
      </div>
      {reputation.recent.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-[13px] font-bold text-[#2a3b53]">Recent public reviews</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {reputation.recent.map((review) => (
              <article key={review.id} className={`${exchangeCard} !p-4`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><img src={review.reviewerAvatar} alt="" className="h-7 w-7 rounded-full object-cover" /><span className="text-[11px] font-bold text-[#2a3b53]">{review.reviewerName}</span></div>
                  <Stars value={review.rating} size={12} />
                </div>
                {review.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{review.tags.map((tag) => <span key={tag} className="rounded-full bg-[#edf4ff] px-1.5 py-0.5 text-[8px] font-semibold text-[#41628d]">{tag}</span>)}</div>}
                {review.feedback && <p className="mt-2 text-[10px] leading-4 text-[#68788e]">{review.feedback}</p>}
                <p className="mt-2 text-[9px] text-[#97a1af]">{formatDate(review.createdAt)}</p>
              </article>
            ))}
          </div>
        </div>
      )}
      <h2 className="mb-4 mt-8 text-[17px] font-bold text-[#1b2940]">Active listings</h2>
      {listings.length === 0 ? <div className="rounded-2xl border border-dashed border-[#ccd5e2] bg-white px-6 py-10 text-center text-[12px] text-[#7c8799]">No active listings right now.</div> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{listings.map((product) => <button key={product.id} onClick={() => onOpen(product.id)} className="overflow-hidden rounded-2xl border border-[#e2e7ef] bg-white text-left transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(31,48,77,.11)]"><img src={product.image} alt={product.alt} className="h-40 w-full object-cover" /><div className="p-4"><p className="text-[13px] font-semibold text-[#1d293d]">{product.title}</p><p className="mt-1 text-[16px] font-bold text-[#175cd3]">{formatCny(product.price)}</p><p className="mt-1 text-[10px] text-[#7b8799]">{product.location}</p></div></button>)}</div>}
    </main>
  );
}

function ProductDetails({
  product,
  activeImage,
  setActiveImage,
  inCart,
  onAddToCart,
  onExchange,
  onBack,
  matchedItems,
  isOwn,
  distanceLabel,
  reputation,
  canReport,
  onReport,
  onViewSeller,
}: {
  product: Product;
  activeImage: number;
  setActiveImage: (index: number) => void;
  inCart: boolean;
  onAddToCart: () => void;
  onExchange: () => void;
  onBack: () => void;
  matchedItems: Product[];
  isOwn: boolean;
  distanceLabel: string;
  reputation: Reputation | null;
  canReport: boolean;
  onReport: () => void;
  onViewSeller: () => void;
}) {
  const exchangeEnabled = product.seller.exchangeEnabled !== false;
  const removed = product.status === "Removed";
  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-16 pt-7 sm:px-6 lg:px-10">
      <div className="mb-6 flex items-center gap-2 text-[12px] font-medium text-[#7a879b]">
        <button onClick={onBack} className="transition hover:text-[#175cd3]">Marketplace</button>
        <Icon name="chevron" size={13} />
        <span>{product.category}</span>
        <Icon name="chevron" size={13} />
        <span className="max-w-[320px] truncate text-[#34425a]">{product.title}</span>
      </div>

      <div className="grid grid-cols-1 gap-9 lg:grid-cols-[minmax(0,1.15fr)_minmax(390px,.85fr)]">
        <section>
          <div className="overflow-hidden rounded-[22px] border border-[#e1e7ef] bg-white shadow-[0_8px_30px_rgba(27,47,81,.06)]">
            <div className="relative h-[300px] bg-[#eef2f6] sm:h-[490px]">
              <img
                key={product.gallery[activeImage]}
                src={product.gallery[activeImage]}
                alt={`${product.title} view ${activeImage + 1}`}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-5 top-5 rounded-full border border-white/60 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-[#315078] shadow-sm backdrop-blur">
                {activeImage + 1} / {product.gallery.length}
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4">
            {product.gallery.map((image, index) => (
              <button
                key={image}
                onClick={() => setActiveImage(index)}
                className={`relative h-[102px] overflow-hidden rounded-xl border-2 bg-[#edf1f5] transition ${activeImage === index ? "border-[#175cd3] shadow-[0_0_0_3px_rgba(23,92,211,.12)]" : "border-transparent opacity-75 hover:opacity-100"}`}
                aria-label={`Show image ${index + 1}`}
              >
                <img src={image} alt="" className="h-full w-full object-cover" />
                {activeImage === index && <span className="absolute bottom-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-[#175cd3] text-white"><Icon name="check" size={12} /></span>}
              </button>
            ))}
          </div>
        </section>

        <aside>
          <div className="rounded-[22px] border border-[#e1e7ef] bg-white p-7 shadow-[0_8px_30px_rgba(27,47,81,.06)]">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#edf4ff] px-3 py-1.5 text-[11px] font-bold text-[#175cd3]">{product.category}</span>
              <span className="text-[12px] text-[#8691a2]">Listed {product.posted}</span>
            </div>
            <h1 className="mt-5 text-[30px] font-bold leading-[1.2] tracking-[-0.8px] text-[#17233a]">{product.title}</h1>
            <p className="mt-4 text-[34px] font-bold tracking-[-1px] text-[#175cd3]">{formatCny(product.price)}</p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#e8ecf2] bg-[#fafbfd] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8994a6]">Condition</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#26364e]"><span className="grid h-4 w-4 place-items-center rounded-full bg-[#dff7ec] text-[#198754]"><Icon name="check" size={10} /></span>{product.condition}</p>
              </div>
              <div className="rounded-xl border border-[#e8ecf2] bg-[#fafbfd] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8994a6]">Available</p>
                <p className="mt-1.5 text-[13px] font-semibold text-[#26364e]">{product.quantity} {product.quantity === 1 ? "item" : "items"} in stock</p>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-xl bg-[#f2f6fc] p-4">
              <span className="mt-0.5 text-[#175cd3]"><Icon name="location" size={19} /></span>
              <div>
                <p className="text-[12px] font-bold text-[#293951]">Campus pickup</p>
                <p className="mt-0.5 text-[12px] text-[#6f7e93]">{product.location} · {distanceLabel} · Exact meeting point arranged after purchase</p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {matchedItems.length > 0 && !isOwn && (
                <div className="rounded-xl border border-[#bcd5f7] bg-[#f1f7ff] p-4">
                  <div className="flex items-start gap-3"><span className="mt-0.5 text-[#175cd3]"><Icon name="sparkles" size={18} /></span><div><p className="text-[11px] font-bold text-[#284d7c]">Potential exchange match</p><p className="mt-1 text-[11px] leading-5 text-[#607794]">This seller may be interested in something you own.</p><p className="mt-1 text-[10px] leading-4 text-[#7a8fa8]">Matching items: {matchedItems.map((item) => item.title).join(", ")}</p></div></div>
                  <button onClick={onExchange} className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#175cd3] text-[11px] font-bold text-white hover:bg-[#124eaf]"><Icon name="swap" size={15} /> Propose an Exchange</button>
                </div>
              )}
              {removed && <div role="alert" className="rounded-xl border border-[#f2c7cb] bg-[#fff5f5] px-4 py-3 text-[12px] font-semibold leading-5 text-[#b42332]">This listing was removed by moderation and can no longer be purchased or exchanged.</div>}
              <button onClick={onAddToCart} disabled={removed} className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-bold text-white shadow-sm transition ${inCart ? "bg-[#123f84]" : "bg-[#175cd3] hover:bg-[#124eaf]"} disabled:cursor-not-allowed disabled:bg-[#aeb9c8]`}>
                {inCart ? <Icon name="check" size={18} /> : <Icon name="cart" size={19} />}
                {removed ? "Removed by Moderation" : inCart ? "Added to Cart" : "Add to Cart"}
              </button>
              <button onClick={onExchange} disabled={!exchangeEnabled || isOwn || removed} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#bfcde1] bg-white text-[14px] font-bold text-[#244c86] transition hover:border-[#175cd3] hover:bg-[#f4f8ff] disabled:cursor-not-allowed disabled:border-[#dde3eb] disabled:bg-[#f5f6f8] disabled:text-[#9aa5b4]">
                <Icon name="swap" size={19} /> {removed ? "Removed by Moderation" : isOwn ? "This Is Your Listing" : exchangeEnabled ? "Propose Exchange" : "Seller Not Exchanging"}
              </button>
              <button onClick={onBack} className="flex h-11 w-full items-center justify-center gap-2 text-[13px] font-semibold text-[#67758a] transition hover:text-[#175cd3]">
                <span className="rotate-180"><Icon name="arrow" size={17} /></span> Back to Marketplace
              </button>
              {canReport && (
                <button onClick={onReport} className="flex h-8 w-full items-center justify-center gap-1.5 text-[11px] font-semibold text-[#97a1af] transition hover:text-[#a23c47]">
                  <span className="grid h-4 w-4 place-items-center rounded-full border border-current text-[9px] font-bold">!</span> Report this product
                </button>
              )}
            </div>

            <div className="mt-3 flex items-center justify-center gap-2 border-t border-[#edf0f4] pt-5 text-[11px] text-[#8390a3]">
              <span className="text-[#27906b]"><Icon name="check" size={14} /></span>
              Campus-only listings · Meet safely in a public place
            </div>
          </div>
        </aside>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,.65fr)]">
        <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-7 shadow-[0_5px_24px_rgba(27,47,81,.04)]">
          <div className="mb-5 flex items-center gap-3">
            <span className="h-6 w-1 rounded-full bg-[#175cd3]" />
            <h2 className="text-[19px] font-bold text-[#1b2940]">About this item</h2>
          </div>
          <p className="max-w-[780px] text-[14px] leading-7 text-[#5d6b80]">{product.description}</p>
          <div className="mt-6 flex gap-2">
            <span className="rounded-lg bg-[#f2f5f9] px-3 py-1.5 text-[11px] font-semibold text-[#56657a]">{product.condition}</span>
            <span className="rounded-lg bg-[#f2f5f9] px-3 py-1.5 text-[11px] font-semibold text-[#56657a]">{product.category}</span>
            <span className="rounded-lg bg-[#f2f5f9] px-3 py-1.5 text-[11px] font-semibold text-[#56657a]">Campus pickup</span>
          </div>
        </section>

        <section className="rounded-[22px] border border-[#e1e7ef] bg-white p-6 shadow-[0_5px_24px_rgba(27,47,81,.04)]">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8490a2]">Meet the seller</p>
          <div className="mt-4 flex items-center gap-3.5">
            <img src={product.seller.avatar} alt={product.seller.name} className="h-14 w-14 rounded-full object-cover ring-4 ring-[#edf4ff]" />
            <div>
              <h2 className="text-[15px] font-bold text-[#1c2b42]">{product.seller.name}</h2>
              <p className="mt-0.5 text-[11px] text-[#748197]">{product.seller.year}</p>
              {reputation && reputation.count > 0 ? (
                <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#c47b16]"><Stars value={Math.round(reputation.avg)} size={12} /> {reputation.avg.toFixed(1)} <span className="font-normal text-[#8a96a8]">({reputation.count} review{reputation.count === 1 ? "" : "s"})</span></p>
              ) : (
                <p className="mt-1 text-[11px] font-semibold text-[#c47b16]">★ {product.seller.rating} <span className="font-normal text-[#8a96a8]">· {product.seller.joined}</span></p>
              )}
              {reputation && reputation.badges.length > 0 && <div className="mt-1.5"><BadgeRow badges={reputation.badges} max={2} /></div>}
              <button onClick={onViewSeller} className="mt-1.5 text-[11px] font-bold text-[#175cd3] hover:underline">View seller profile</button>
            </div>
          </div>
          <div className="my-5 h-px bg-[#edf0f4]" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[12px] font-bold text-[#2a3b53]"><span className="text-[#175cd3]"><Icon name="swap" size={16} /></span>Exchange status</div>
            <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${exchangeEnabled ? "bg-[#dff7ec] text-[#19734f]" : "bg-[#edf0f4] text-[#718096]"}`}>{exchangeEnabled ? "Open to exchange" : "Not exchanging"}</span>
          </div>
          {exchangeEnabled ? <><p className="mt-3 text-[10px] font-bold uppercase tracking-[0.09em] text-[#8490a2]">Interested in</p><div className="mt-2 flex flex-wrap gap-2">{(product.seller.exchangeCategories ?? []).map((category) => <span key={category} className="rounded-full border border-[#cfe0f5] bg-[#f4f8ff] px-2.5 py-1.5 text-[10px] font-semibold text-[#41628d]">{category}</span>)}</div><p className="mt-3 text-[11px] leading-5 text-[#68788e]">{product.seller.exchangeDescription ?? `Open to exchanging for ${product.seller.preferences.join(", ")}.`}</p><div className="mt-3 flex flex-wrap gap-2">{product.seller.preferences.map((preference) => <span key={preference} className="rounded-full border border-[#dce5f2] bg-white px-2.5 py-1.5 text-[10px] font-medium text-[#60738d]">{preference}</span>)}</div></> : <p className="mt-3 text-[11px] leading-5 text-[#7c899b]">{product.seller.name} is not accepting exchange proposals for this listing right now.</p>}
        </section>
      </div>
    </main>
  );
}

export default function App() {
  // 切片三联调状态：apiReady 为 true 时，登录/商品/购物车/订单/交换均走后端。
  const [apiReady, setApiReady] = useState(false);
  const [apiFailed, setApiFailed] = useState(false);
  const [apiZones, setApiZones] = useState<api.TradeZone[]>([]);
  const [apiCategories, setApiCategories] = useState<api.Category[]>([]);
  const [apiConditions, setApiConditions] = useState<api.ItemCondition[]>([]);
  const [apiListings, setApiListings] = useState<Product[]>([]);
  const [pickupPointOptions, setPickupPointOptions] = useState<Record<number, { id: number; name: string }[]>>({});
  const orderKeys = useRef<Record<string, string>>({});
  const [activeCategory, setActiveCategory] = useState("All items");
  const [campus, setCampus] = useState("All campuses");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("Newest first");
  const [favorites, setFavorites] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem("campushub-cart") ?? "[]");
      return Array.isArray(stored) ? stored.filter((item) => item && typeof item.productId === "number" && typeof item.quantity === "number") : [];
    } catch {
      return [];
    }
  });
  const [notice, setNotice] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [view, setView] = useState<AppView>("marketplace");
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = window.localStorage.getItem("campushub-user");
      const saved: User | null = stored ? JSON.parse(stored) : null;
      return saved && !saved.id ? withExchangePreferences(saved) : null;
    } catch {
      return null;
    }
  });
  const sessionId = useRef(user?.id);
  useEffect(() => { sessionId.current = user?.id; }, [user?.id]);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [userListings, setUserListings] = useState<Product[]>(() => {
    try {
      const stored = window.localStorage.getItem("campushub-listings");
      const parsed: Product[] = stored ? JSON.parse(stored) : [];
      return [...demoListings.filter((demo) => !parsed.some((item) => item.id === demo.id)), ...parsed];
    } catch {
      return demoListings;
    }
  });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [confirmDelist, setConfirmDelist] = useState<Product | null>(null);
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const stored = window.localStorage.getItem("campushub-orders");
      return stored ? JSON.parse(stored) : createDemoOrders();
    } catch {
      return createDemoOrders();
    }
  });
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [confirmPaymentId, setConfirmPaymentId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const orderLock = useRef(false);
  const [accounts, setAccounts] = useState<Record<string, User>>(() => {
    const merged = { ...accountDefaults };
    Object.entries(readStored<Record<string, User>>("campushub-accounts", {})).forEach(([key, value]) => { merged[key] = withExchangePreferences(value); });
    return merged;
  });
  const [packages, setPackages] = useState<ExchangePackage[]>(() => readStored("campushub-exchange-packages", []));
  const [proposals, setProposals] = useState<ExchangeProposal[]>(() => {
    const stored = readStored<ExchangeProposal[]>("campushub-exchanges-v2", []);
    return [...createDemoExchanges().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [reviews, setReviews] = useState<Review[]>(() => {
    const stored = readStored<Review[]>("campushub-reviews", []);
    return [...createDemoReviews().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [adminPage, setAdminPage] = useState<AdminPage>("dashboard");
  const [bans, setBans] = useState<BanRecord[]>(() => {
    const stored = readStored<BanRecord[]>("campushub-bans", []);
    return [...createDemoBans().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [reports, setReports] = useState<ProductReport[]>(() => {
    const stored = readStored<ProductReport[]>("campushub-reports", []);
    return [...createDemoReports().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [appeals, setAppeals] = useState<Appeal[]>(() => {
    const stored = readStored<Appeal[]>("campushub-appeals", []);
    return [...createDemoAppeals().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [auditLog, setAuditLog] = useState<AuditRecord[]>(() => {
    const stored = readStored<AuditRecord[]>("campushub-audit", []);
    return [...createDemoAudit().filter((demo) => !stored.some((item) => item.id === demo.id)), ...stored];
  });
  const [productMod, setProductMod] = useState<{ removedIds: number[]; imagesStrippedIds: number[] }>(() => readStored("campushub-product-moderation", { removedIds: [], imagesStrippedIds: [] }));
  const [reportingProduct, setReportingProduct] = useState<Product | null>(null);
  const [notifications, setNotifications] = useState<ExchangeNotification[]>(() => readStored("campushub-exchange-notifications", []));
  const [selectedExchangeId, setSelectedExchangeId] = useState<string | null>(null);
  const [submittedExchangeReviews, setSubmittedExchangeReviews] = useState<Record<string, boolean>>({});
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const [packagesFromProposal, setPackagesFromProposal] = useState(false);
  const [refArea, setRefArea] = useState("Central Campus");
  const [maxDistance, setMaxDistance] = useState("Any distance");
  const [viewedSellerName, setViewedSellerName] = useState<string | null>(null);

  // 浏览器历史：将内存中的页面状态同步到 URL hash，支持浏览器前进/后退。
  const firstHistorySync = useRef(true);
  const navigationHash = useMemo(() => buildNavigationHash({
    view,
    productId: selectedProductId,
    orderId: selectedOrderId,
    exchangeId: selectedExchangeId,
    adminPage,
    sellerName: viewedSellerName,
    reviewTarget,
  }), [view, selectedProductId, selectedOrderId, selectedExchangeId, adminPage, viewedSellerName, reviewTarget]);

  useEffect(() => {
    const applyLocation = () => {
      const parsed = parseNavigationHash(window.location.hash);
      setView(parsed.view ?? "marketplace");
      setSelectedProductId(parsed.productId ?? null);
      setSelectedOrderId(parsed.orderId ?? null);
      setSelectedExchangeId(parsed.exchangeId ?? null);
      if (parsed.adminPage) setAdminPage(parsed.adminPage);
      setViewedSellerName(parsed.sellerName ?? null);
      setReviewTarget(parsed.reviewTarget ?? null);
    };

    const parsed = parseNavigationHash(window.location.hash);
    const initialHash = buildNavigationHash({
      view: parsed.view ?? "marketplace",
      productId: parsed.productId ?? null,
      orderId: parsed.orderId ?? null,
      exchangeId: parsed.exchangeId ?? null,
      adminPage: parsed.adminPage ?? "dashboard",
      sellerName: parsed.sellerName ?? null,
      reviewTarget: parsed.reviewTarget ?? null,
    });
    window.history.replaceState({ view: parsed.view ?? "marketplace" }, "", initialHash);
    // 新标签页直接打开应用时，额外压入一条同地址记录，
    // 避免第一次点浏览器后退就离开/关闭页面。
    if (window.history.length <= 1) {
      window.history.pushState({ campusHubGuard: true }, "", initialHash);
    }
    applyLocation();
    window.addEventListener("popstate", applyLocation);
    window.addEventListener("hashchange", applyLocation);
    return () => {
      window.removeEventListener("popstate", applyLocation);
      window.removeEventListener("hashchange", applyLocation);
    };
  }, []);

  useEffect(() => {
    if (firstHistorySync.current) {
      firstHistorySync.current = false;
      return;
    }
    if (window.location.hash !== navigationHash) {
      window.history.pushState({ view }, "", navigationHash);
    }
  }, [navigationHash]);

  const isAdmin = apiReady ? user?.role === "ADMIN" : user?.username === adminUser.username;
  const zoneLabel = useMemo<ZoneLabelResolver>(() => makeZoneLabel(apiZones), [apiZones]);
  const allProducts = (apiReady ? apiListings : [...products, ...userListings]).map((product) => {
    if (apiReady) return product;
    const removed = productMod.removedIds.includes(product.id);
    const stripped = productMod.imagesStrippedIds.includes(product.id);
    if (!removed && !stripped) return product;
    return {
      ...product,
      status: removed ? "Removed" as const : product.status,
      image: stripped ? REMOVED_IMAGE : product.image,
      gallery: stripped ? [REMOVED_IMAGE] : product.gallery,
    };
  });
  const slugId = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const avatarFor = (id: string) => accounts[id]?.avatar ?? allProducts.find((product) => product.ownerId === id || slugId(product.seller.name) === id)?.seller.avatar ?? profileAvatars[0];

  const getAvailableStock = (productId: number) => {
    const product = allProducts.find((item) => item.id === productId);
    if (!product || product.status === "Delisted" || product.status === "Removed") return 0;
    if (apiReady) return product.quantity;
    const reservedOrSold = orders
      .filter((order) => order.status !== "Cancelled" && order.status !== "Expired")
      .flatMap((order) => order.items)
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + item.quantity, 0);
    const exchangeReserved = proposals
      .filter((proposal) => proposal.status === "Accepted" || proposal.status === "Completed")
      .flatMap((proposal) => [...proposal.offered, ...proposal.requested])
      .filter((item) => item.productId === productId).length;
    return Math.max(0, product.quantity - reservedOrSold - exchangeReserved);
  };

  const marketProducts = allProducts.map((product) => {
    if (apiReady) return { ...product, quantity: getAvailableStock(product.id) };
    const account = product.ownerId ? accounts[product.ownerId] : undefined;
    const prefs = account?.exchangePreferences;
    const seller = account && prefs ? {
      ...product.seller,
      name: account.nickname,
      avatar: account.avatar,
      preferences: prefs.lookingFor ? [prefs.lookingFor] : ["Open to offers"],
      exchangeEnabled: prefs.enabled,
      exchangeCategories: prefs.categories,
      exchangeDescription: prefs.description || prefs.lookingFor,
    } : product.seller;
    return { ...product, seller, quantity: getAvailableStock(product.id) };
  });
  const productDetail = useRemote(() => api.items.detail(selectedProductId!),
    apiReady && selectedProductId ? `${user?.id ?? "guest"}:${selectedProductId}` : null);
  // List refreshes can replace cached items with summaries that omit the description and gallery.
  const selectedProduct = productDetail.data
    ? apiItemDetailToProduct(productDetail.data, user, zoneLabel)
    : marketProducts.find((product) => product.id === selectedProductId) ?? null;
  const editingProduct = allProducts.find((product) => product.id === editingProductId);
  const myListings = user ? allProducts.filter((product) => product.ownerId === user.username) : [];
  const cartLines = cart.flatMap((item) => {
    const product = allProducts.find((candidate) => candidate.id === item.productId);
    return product ? [{ product, quantity: item.quantity }] : [];
  });
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? null;
  const orderDetail = useRemote(() => api.orders.detail(Number(selectedOrderId)), apiReady && user?.id && view === "order-details" && /^\d+$/.test(selectedOrderId ?? "") ? `${user.id}:${selectedOrderId}` : null);

  useEffect(() => {
    if (!orderDetail.data || !user?.id) return;
    const mapped = apiOrderToUi(orderDetail.data, user, zoneLabel);
    setOrders((current) => [...current.filter((order) => order.id !== mapped.id), mapped]);
  }, [orderDetail.data, user, zoneLabel]);

  // -------------------------------------------------------------------------
  // 切片三联调：数据拉取与状态同步
  // -------------------------------------------------------------------------

  const upsertApiProducts = (summaries: (api.ItemSummary | null | undefined)[]) => {
    const valid = summaries.filter((item): item is api.ItemSummary => Boolean(item));
    if (!valid.length) return;
    setApiListings((current) => {
      const byId = new Map(current.map((product) => [product.id, product]));
      valid.forEach((item) => byId.set(item.id, apiItemToProduct(item, user, zoneLabel)));
      return [...byId.values()];
    });
  };

  const refreshListings = async (currentUser: User | null = user) => {
    if (!apiReady) return;
    refreshMarket((value) => value + 1);
    if (!currentUser?.id) return;
    const own = await api.items.mine(0, 100);
    if (sessionId.current !== currentUser.id) return;
    setApiListings((previous) => {
      const byId = new Map(previous.map((item) => [item.id, item]));
      own.items.forEach((item) => byId.set(item.id, apiItemToProduct(item, currentUser, zoneLabel)));
      return [...byId.values()];
    });
  };

  const refreshCart = async () => {
    if (!apiReady || !user) return;
    const view = await api.cart.get();
    if (sessionId.current !== user.id) return;
    const entries = (view.groups ?? []).flatMap((group) => group.items ?? []);
    upsertApiProducts(entries.map((entry) => entry.item));
    const nextCart: CartItem[] = entries.map((entry) => ({ productId: entry.itemId, quantity: entry.quantity, cartItemId: entry.id }));
    setCart(nextCart);
  };

  const refreshOrders = async () => {
    if (!apiReady || !user?.id || !/^\d+$/.test(selectedOrderId ?? "")) return;
    const detail = await api.orders.detail(Number(selectedOrderId));
    if (sessionId.current !== user.id) return;
    const mapped = apiOrderToUi(detail, user, zoneLabel);
    setOrders((current) => [...current.filter((order) => order.id !== mapped.id), mapped]);
  };

  const refreshPackages = async () => {
    if (!apiReady || !user) return;
    const page = await api.swap.listBundles(0, 100);
    const details = await Promise.all(page.items.map((summary) => api.swap.getBundle(summary.id).catch(() => null)));
    if (sessionId.current !== user.id) return;
    const valid = details.filter((detail): detail is api.SwapBundleDetail => Boolean(detail));
    setPackages(valid.map((detail) => apiBundleToPackage(detail, user.username)));
    upsertApiProducts(valid.flatMap((detail) => (detail.items ?? []).map((item) => item.item)));
  };

  const refreshProposals = async () => {
    if (!apiReady || !user) return;
    const page = await api.swap.listProposals(0, 100);
    const details = await Promise.all(page.items.map((summary) => api.swap.getProposal(summary.id).catch(() => null)));
    if (sessionId.current !== user.id) return;
    const valid = details.filter((detail): detail is api.SwapProposalDetail => Boolean(detail));
    setProposals((current) => valid.map((detail) => {
      const mapped = apiProposalToUi(detail, user, zoneLabel);
      return { ...mapped, meetingLocation: current.find((item) => item.id === mapped.id)?.meetingLocation };
    }));
    upsertApiProducts(valid.flatMap((detail) => [
      ...(detail.offerBundle?.items ?? []).map((item) => item.item),
      ...(detail.wantItems ?? []).map((item) => item.item),
    ]));
  };

  const refreshSlice3 = async () => {
    await Promise.all([refreshCart(), refreshPackages(), refreshProposals()]);
  };

  useEffect(() => {
    const expired = () => {
      setUser(null);
      setView("login");
      showNotice("Your session expired. Please log in again.");
    };
    window.addEventListener(api.SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(api.SESSION_EXPIRED_EVENT, expired);
  }, []);

  const handleApiError = (error: unknown, fallback: string) => {
    if (error instanceof api.ApiError && error.status === 401) {
      api.setToken(null);
      setUser(null);
      showNotice("登录态已失效，请重新登录。");
      return;
    }
    showNotice(apiErrorText(error, fallback));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [zones, categories, conditions] = await Promise.all([
          api.dictionary.tradeZones(),
          api.dictionary.categories(),
          api.dictionary.itemConditions(),
        ]);
        if (cancelled) return;
        if (!Array.isArray(zones) || !Array.isArray(categories) || !Array.isArray(conditions)) throw new Error("Invalid CampusHub dictionary response");
        setApiZones(zones);
        setApiCategories(categories);
        setApiConditions(conditions);
        setUser(null);
        setCart([]);
        setOrders([]);
        setPackages([]);
        setProposals([]);
        setApiReady(true);
        setApiFailed(false);
        if (api.getToken()) {
          try {
            const me = await api.auth.me();
            if (!cancelled) setUser(apiUserToUi(me));
          } catch (error) {
            if (!cancelled && (!(error instanceof api.ApiError) || error.status !== 401)) {
              showNotice("Could not restore your account session. Please log in again.");
            }
          }
        }
      } catch {
        if (!cancelled) {
          setApiReady(false);
          setApiFailed(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!apiReady || !user?.id) return;
    Promise.all([refreshListings(user), refreshSlice3()]).catch((error) => handleApiError(error, "加载切片三数据失败"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady, user?.id]);

  useEffect(() => {
    if (!apiReady || !user?.id || !pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    performProtectedAction(action, user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady, user?.id, pendingAction]);

  useEffect(() => {
    if (!productDetail.data) return;
    const mapped = apiItemDetailToProduct(productDetail.data, user, zoneLabel);
    setApiListings((current) => [
      ...current.filter((product) => product.id !== mapped.id),
      mapped,
    ]);
    // The detail request is keyed by product ID and viewer identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productDetail.data]);

  useEffect(() => {
    if (!apiReady || !selectedOrder?.tradeZoneId) return;
    const zoneId = selectedOrder.tradeZoneId;
    if (pickupPointOptions[zoneId]) return;
    api.dictionary.pickupPoints(zoneId)
      .then((points) => setPickupPointOptions((current) => ({ ...current, [zoneId]: points.map((point) => ({ id: point.id, name: point.name })) })))
      .catch(() => { /* 取货点加载失败时回退静态名称 */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady, selectedOrder?.tradeZoneId]);

  const ownedProducts = user ? marketProducts.filter((product) => product.ownerId === user.username) : [];
  const blockReason = (product: Product) => product.status === "Sold" ? "Sold" : product.status === "Removed" ? "Removed by moderation" : product.status === "Delisted" ? "Delisted" : (!apiReady && product.quantity < 1) ? "Reserved or unavailable" : "";
  const myPackages = user ? packages.filter((pkg) => pkg.ownerId === user.username) : [];
  const myNotifications = user ? notifications.filter((note) => note.userId === user.username) : [];
  const [notificationRevision, refreshNotifications] = useState(0);
  const unread = useRemote(() => api.notifications.unreadCount(), apiReady && user?.id ? `${user.id}:${notificationRevision}` : null, 30000);
  const unreadCount = apiReady ? (unread.data?.unreadCount ?? 0) : myNotifications.filter((note) => !note.read).length;
  const selectedExchange = proposals.find((proposal) => proposal.id === selectedExchangeId) ?? null;
  const viewedSeller = viewedSellerName ? marketProducts.find((product) => product.seller.name === viewedSellerName) ?? null : null;
  const matchedItems = selectedProduct && user && user.exchangePreferences.matchNotifications && selectedProduct.ownerId !== user.username && selectedProduct.seller.exchangeEnabled !== false
    ? ownedProducts.filter((product) => !blockReason(product) && (selectedProduct.seller.exchangeCategories ?? []).includes(toExchangeCategory(product.category)))
    : [];
  const selectedDistance = selectedProduct ? areaDistance(refArea, selectedProduct.location) : 0;
  const distanceLabel = selectedDistance === 0 ? `Same area as ${refArea}` : `${formatDistance(selectedDistance)} from ${refArea}`;
  const selectedSellerId = selectedProduct ? (selectedProduct.ownerId ?? slugId(selectedProduct.seller.name)) : null;
  const selectedSellerReputation = !apiReady && selectedSellerId ? computeReputation(reviews, selectedSellerId) : null;

  const [marketRevision, refreshMarket] = useState(0);
  const [listingPosition, setListingPosition] = useState<{ owner: number; page: number } | null>(null);
  const listingPage = listingPosition && listingPosition.owner === user?.id ? listingPosition.page : 0;
  const listingResults = useRemote(() => api.items.mine(listingPage, 20),
    apiReady && user?.id && view === "my-listings" ? `${user.id}:${listingPage}:${marketRevision}` : null);

  useEffect(() => {
    if (listingResults.data) upsertApiProducts(listingResults.data.items);
    // The snapshot changes when the authenticated seller, page, or inventory changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingResults.data]);
  const [marketPosition, setMarketPosition] = useState({ filter: "", page: 0 });
  const categoryId = apiCategories.find((category) => (API_CATEGORY_LABELS[category.name] ?? category.name) === activeCategory)?.id;
  const tradeZoneId = apiZones.find((zone) => zoneLabel(zone.id, zone.name) === campus)?.id;
  const distanceMode = sort === "Nearest distance" || maxDistance !== "Any distance";
  const marketFilter = JSON.stringify([categoryId, tradeZoneId, query.trim(), sort, refArea, maxDistance]);
  const marketPage = marketPosition.filter === marketFilter ? marketPosition.page : 0;
  const market = useRemote(async () => {
    const filters = {
      keyword: query.trim(), categoryId, tradeZoneId,
      sort: sort === "Price: low to high" ? "estimated_price,asc" : sort === "Price: high to low" ? "estimated_price,desc" : undefined,
    };
    const pageSize = 20;
    if (!distanceMode) return api.items.list(marketPage, pageSize, filters);
    // The API has no distance predicate. Apply the existing campus distance model to the matching catalogue.
    const first = await api.items.list(0, 100, filters);
    const rows = [...first.items];
    for (let page = 1; page * first.size < first.total; page += 1) {
      rows.push(...(await api.items.list(page, first.size, filters)).items);
    }
    const distance = (item: api.ItemSummary) => areaDistance(refArea, zoneLabel(item.tradeZoneId, item.tradeZoneName));
    const matching = rows.filter((item) => distance(item) <= (distanceRanges[maxDistance] ?? Infinity));
    if (sort === "Nearest distance") matching.sort((a, b) => distance(a) - distance(b));
    return { items: matching.slice(marketPage * pageSize, (marketPage + 1) * pageSize), total: matching.length, page: marketPage, size: pageSize };
  }, apiReady ? `${marketFilter}:${marketPage}:${marketRevision}` : null);

  useEffect(() => {
    if (!market.data) return;
    upsertApiProducts(market.data.items);
  }, [market.data, user?.id]);

  const visibleProducts = useMemo(() => {
    if (apiReady) return (market.data?.items ?? []).filter((item) => item.status === "IN_SALE").map((item) => apiItemToProduct(item, user, zoneLabel));
    let result = marketProducts.filter((product) => {
      if (product.status === "Delisted" || product.status === "Removed") return false;
      const matchesCategory = activeCategory === "All items" || product.category === activeCategory;
      const matchesCampus = campus === "All campuses" || product.location === campus;
      const matchesSearch = product.title.toLowerCase().includes(query.toLowerCase());
      const matchesDistance = areaDistance(refArea, product.location) <= (distanceRanges[maxDistance] ?? Infinity);
      return matchesCategory && matchesCampus && matchesSearch && matchesDistance;
    });
    if (sort === "Newest first") result = [...result].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    if (sort === "Nearest distance") result = [...result].sort((a, b) => areaDistance(refArea, a.location) - areaDistance(refArea, b.location));
    if (sort === "Price: low to high") result = [...result].sort((a, b) => a.price - b.price);
    if (sort === "Price: high to low") result = [...result].sort((a, b) => b.price - a.price);
    return result;
  }, [apiReady, market.data, marketProducts, user, zoneLabel, activeCategory, campus, query, sort, refArea, maxDistance]);

  const categoryCounts: Record<string, number> = { "All items": 0 };
  marketProducts.forEach((product) => {
    if (product.status === "Delisted" || product.status === "Removed") return;
    categoryCounts["All items"] += 1;
    categoryCounts[product.category] = (categoryCounts[product.category] ?? 0) + 1;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      // 后端模式下订单状态由服务端定时任务推进，前端只负责倒计时展示。
      if (apiReady) return;
      setOrders((current) => {
        let changed = false;
        const next = current.map((order) => {
          if (order.status === "Awaiting Payment" && order.expiresAt <= timestamp) {
            changed = true;
            return { ...order, status: "Expired" as OrderStatus };
          }
          return order;
        });
        if (changed) {
          try {
            window.localStorage.setItem("campushub-orders", JSON.stringify(next));
          } catch {
            // Keep the in-memory prototype state when storage is unavailable.
          }
        }
        return changed ? next : current;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [apiReady]);

  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-exchange-packages", JSON.stringify(packages)); } catch { /* session only */ } }, [apiReady, packages]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-exchanges-v2", JSON.stringify(proposals)); } catch { /* session only */ } }, [apiReady, proposals]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-exchange-notifications", JSON.stringify(notifications)); } catch { /* session only */ } }, [apiReady, notifications]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-reviews", JSON.stringify(reviews)); } catch { /* session only */ } }, [apiReady, reviews]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-bans", JSON.stringify(bans)); } catch { /* session only */ } }, [apiReady, bans]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-reports", JSON.stringify(reports)); } catch { /* session only */ } }, [apiReady, reports]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-appeals", JSON.stringify(appeals)); } catch { /* session only */ } }, [apiReady, appeals]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-audit", JSON.stringify(auditLog)); } catch { /* session only */ } }, [apiReady, auditLog]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-product-moderation", JSON.stringify(productMod)); } catch { /* session only */ } }, [apiReady, productMod]);

  useEffect(() => {
    if (apiReady) return;
    const expiring = bans.filter((ban) => ban.status === "Active" && ban.expiresAt <= now);
    if (!expiring.length) return;
    const ids = new Set(expiring.map((ban) => ban.id));
    setBans((current) => current.map((ban) => ids.has(ban.id) ? { ...ban, status: "Expired" as BanStatus } : ban));
    setAuditLog((current) => [...expiring.map((ban) => ({ id: newId("AU"), type: "ban-expired" as AuditType, actorId: "system", actorName: "System", targetLabel: ban.userName, reason: `Ban ${ban.id} expired automatically.`, createdAt: Date.now() })), ...current].slice(0, 120));
    expiring.forEach((ban) => addNotes([{ userId: ban.userId, message: `Your suspension (${ban.id}) has expired. Full access restored.` }]));
  }, [apiReady, now, bans]);
  useEffect(() => { if (apiReady) return; try { window.localStorage.setItem("campushub-accounts", JSON.stringify(accounts)); } catch { /* session only */ } }, [apiReady, accounts]);
  useEffect(() => { if (!apiReady && user) setAccounts((current) => current[user.username] === user ? current : { ...current, [user.username]: user }); }, [apiReady, user]);
  useEffect(() => { if (user?.tradingAreas[0]) setRefArea(user.tradingAreas[0]); }, [user?.username]);
  useEffect(() => {
    if (apiReady) return;
    const expired = proposals.filter((proposal) => proposal.status === "Pending" && proposal.expiresAt <= now);
    if (!expired.length) return;
    const ids = new Set(expired.map((proposal) => proposal.id));
    setProposals((current) => current.map((proposal) => ids.has(proposal.id) ? { ...proposal, status: "Expired" as ExchangeStatus } : proposal));
    setNotifications((current) => [...expired.flatMap((proposal, index) => [
      { id: newId(`NA${index}`), userId: proposal.senderId, message: `Your proposal for ${proposal.requested[0]?.title} expired after 72 hours.`, proposalId: proposal.id, createdAt: Date.now(), read: false },
      { id: newId(`NB${index}`), userId: proposal.recipientId, message: `The proposal from ${proposal.senderName} expired.`, proposalId: proposal.id, createdAt: Date.now(), read: false },
    ]), ...current]);
  }, [apiReady, now, proposals]);

  useEffect(() => {
    if (apiReady || !user || !selectedProduct || !user.exchangePreferences.matchNotifications || !matchedItems.length) return;
    const marker = `(#${selectedProduct.id})`;
    const message = `Potential exchange match on "${selectedProduct.title}" ${marker}: ${selectedProduct.seller.name} may be interested in ${matchedItems.map((item) => item.title).join(", ")}.`;
    setNotifications((current) => current.some((note) => note.userId === user.username && note.message.includes(marker)) ? current : [{ id: newId("NM"), userId: user.username, message, createdAt: Date.now(), read: false }, ...current]);
  }, [apiReady, selectedProductId, user?.username, matchedItems.length]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2600);
  };

  const persistCart = (nextCart: CartItem[]) => {
    setCart(nextCart);
    if (apiReady) return;
    try {
      window.localStorage.setItem("campushub-cart", JSON.stringify(nextCart));
    } catch {
      // Keep the cart available for the current session.
    }
  };

  const persistOrders = (nextOrders: Order[]) => {
    setOrders(nextOrders);
    if (apiReady) return;
    try {
      window.localStorage.setItem("campushub-orders", JSON.stringify(nextOrders));
    } catch {
      showNotice("Order changes are saved for this session only.");
    }
  };

  const buy = (id: number, title: string) => {
    if (activeBanFor(user?.username)) {
      showNotice("Suspended accounts cannot create orders.");
      return;
    }
    if (apiReady && user) {
      void api.cart.add(id)
        .then(() => refreshCart())
        .then(() => showNotice(`${title} was added to your cart.`))
        .catch((error) => handleApiError(error, "加入购物车失败"));
      return;
    }
    const stock = getAvailableStock(id);
    const existing = cart.find((item) => item.productId === id);
    if (stock < 1 || (existing?.quantity ?? 0) >= stock) {
      showNotice(stock < 1 ? `${title} is currently unavailable.` : `Only ${stock} available. Your cart already has the maximum quantity.`);
      return;
    }
    const next = existing
      ? cart.map((item) => item.productId === id ? { ...item, quantity: item.quantity + 1 } : item)
      : [...cart, { productId: id, quantity: 1 }];
    persistCart(next);
    showNotice(existing ? `${title} quantity was updated.` : `${title} was added to your cart.`);
  };

  const performProtectedAction = (action: PendingAction, actor: User | null = user) => {
    if (action.type === "sell") {
      setEditingProductId(null);
      setSelectedProductId(null);
      setView("listing-form");
      return;
    }
    if (action.type === "checkout") {
      setView("checkout");
      return;
    }
    if (action.type === "view-cart") {
      setView("cart");
      return;
    }
    if (action.type === "exchanges") {
      setView("exchanges");
      return;
    }
    if (action.type === "packages") {
      setView("packages");
      return;
    }
    if (!("productId" in action)) return;
    const product = marketProducts.find((item) => item.id === action.productId);
    if (!product) return;
    if (action.type === "cart") buy(product.id, product.title);
    else {
      if (activeBanFor(actor?.username)) {
        showNotice("Suspended accounts cannot initiate exchanges.");
        return;
      }
      if (product.ownerId && product.ownerId === actor?.username) {
        showNotice("You cannot propose an exchange with yourself.");
        return;
      }
      if (product.seller.exchangeEnabled === false) {
        showNotice(`${product.seller.name} is not accepting exchanges right now.`);
        return;
      }
      setSelectedProductId(product.id);
      setView("exchange-proposal");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const requestProtectedAction = (type: "cart" | "exchange", productId: number) => {
    if (user) {
      performProtectedAction({ type, productId });
      return;
    }
    setPendingAction({ type, productId });
    setView("login");
    setAccountMenuOpen(false);
    showNotice("Log in to continue with this action.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const requestCreateListing = () => {
    if (user && activeBanFor(user.username)) {
      showNotice("Suspended accounts cannot publish listings.");
      return;
    }
    if (user) {
      setEditingProductId(null);
      setSelectedProductId(null);
      setView("listing-form");
    } else {
      setPendingAction({ type: "sell" });
      setView("login");
      showNotice("Log in to publish a listing.");
    }
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openCart = () => {
    setView("cart");
    setSelectedProductId(null);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const removeCartItem = (productId: number) => {
    if (apiReady && user) {
      const entry = cart.find((item) => item.productId === productId);
      if (!entry?.cartItemId) return;
      void api.cart.remove(entry.cartItemId)
        .then(() => refreshCart())
        .then(() => showNotice("Item removed from your cart."))
        .catch((error) => handleApiError(error, "移除购物车条目失败"));
      return;
    }
    persistCart(cart.filter((item) => item.productId !== productId));
    showNotice("Item removed from your cart.");
  };

  const updateCartQuantity = (productId: number, quantity: number) => {
    if (quantity < 1) {
      removeCartItem(productId);
      return;
    }
    if (apiReady && user) {
      const entry = cart.find((item) => item.productId === productId);
      if (!entry?.cartItemId) return;
      void api.cart.update(entry.cartItemId)
        .then(() => refreshCart())
        .then(() => showNotice(quantity > 1 ? "后端购物车数量固定为 1，已刷新条目有效性。" : "Cart item refreshed."))
        .catch((error) => handleApiError(error, "更新购物车失败"));
      return;
    }
    const stock = getAvailableStock(productId);
    if (quantity > stock) {
      showNotice(`Only ${stock} item${stock === 1 ? "" : "s"} available.`);
      return;
    }
    persistCart(cart.map((item) => item.productId === productId ? { ...item, quantity } : item));
  };

  const startCheckout = () => {
    if (!cart.length) {
      showNotice("Your cart is empty.");
      return;
    }
    if (!user) {
      setPendingAction({ type: "checkout" });
      setView("login");
      showNotice("Log in to continue to checkout.");
      return;
    }
    if (activeBanFor(user.username)) {
      showNotice("Suspended accounts cannot create orders.");
      return;
    }
    const unavailable = cart.find((item) => item.quantity > getAvailableStock(item.productId));
    if (unavailable) {
      showNotice("One or more cart items no longer have enough stock.");
      return;
    }
    setView("checkout");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitOrder = async () => {
    if (orderLock.current || !user || !cart.length) return;
    if (activeBanFor(user.username)) {
      showNotice("Suspended accounts cannot create orders.");
      return;
    }
    const unavailable = cart.find((item) => item.quantity > getAvailableStock(item.productId));
    if (unavailable) {
      showNotice("Stock changed while reviewing your order. Please return to your cart.");
      setView("cart");
      return;
    }
    if (apiReady) {
      const cartItemIds = cart.map((item) => item.cartItemId).filter((value): value is number => typeof value === "number");
      const tradeZoneId = cartLines[0]?.product.tradeZoneId ?? apiZones[0]?.id;
      if (!cartItemIds.length || !tradeZoneId) {
        showNotice("后端购物车缺少 cartItemId 或交易区域，请重新加入购物车后再试。");
        return;
      }
      const signature = cartItemIds.slice().sort((a, b) => a - b).join(",");
      if (!orderKeys.current[signature]) orderKeys.current[signature] = api.newIdempotencyKey();
      orderLock.current = true;
      setOrderSubmitting(true);
      try {
        const userZoneIds = user.tradeZoneIds ?? [];
        if (!userZoneIds.includes(tradeZoneId)) {
          const me = await api.user.setTradeZones([tradeZoneId, ...userZoneIds].slice(0, 5));
          setUser(apiUserToUi(me));
        }
        const result = await api.orders.submit({ cartItemIds, tradeZoneId }, orderKeys.current[signature]);
        delete orderKeys.current[signature];
        const first = result.orders[0];
        if (result.split) {
          setSelectedOrderId(null);
          setView("orders");
        } else if (first) {
          setSelectedOrderId(String(first.id));
          setView("order-details");
        }
        // Checkout already committed. A refresh failure must not invite a second submission.
        try {
          await refreshCart();
        } catch {
          showNotice("Order created. Cart refresh failed. Check My Orders before retrying.");
          return;
        }
        showNotice(result.split ? `已按卖家拆成 ${result.orderCount} 笔订单，并立即占用库存。` : "Order created. Inventory is reserved for 30 minutes.");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        handleApiError(error, "提交订单失败");
      } finally {
        setOrderSubmitting(false);
        orderLock.current = false;
      }
      return;
    }
    orderLock.current = true;
    setOrderSubmitting(true);
    const timestamp = Date.now();
    const items: OrderItem[] = cart.flatMap((cartItem) => {
      const product = allProducts.find((item) => item.id === cartItem.productId);
      if (!product) return [];
      return [{
        productId: product.id,
        title: product.title,
        image: product.image,
        price: product.price,
        condition: product.condition,
        location: product.location,
        sellerName: product.seller.name,
        sellerId: product.ownerId ?? product.seller.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
        quantity: cartItem.quantity,
      }];
    });
    const order: Order = {
      id: `CH-${String(timestamp).slice(-6)}`,
      buyerId: user.username,
      buyerName: user.nickname,
      items,
      total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      status: "Awaiting Payment",
      createdAt: timestamp,
      expiresAt: timestamp + 30 * 60 * 1000,
      handedOver: false,
    };
    persistOrders([order, ...orders]);
    persistCart([]);
    setSelectedOrderId(order.id);
    setView("order-details");
    setNow(timestamp);
    setOrderSubmitting(false);
    orderLock.current = false;
    showNotice("Order created. Inventory is reserved for 30 minutes.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateOrder = (orderId: string, updater: (order: Order) => Order) => {
    persistOrders(orders.map((order) => order.id === orderId ? updater(order) : order));
  };

  const completePayment = async () => {
    const order = orders.find((item) => item.id === confirmPaymentId);
    if (!order || order.status !== "Awaiting Payment" || order.buyerId !== user?.username) {
      setConfirmPaymentId(null);
      return;
    }
    if (apiReady && user) {
      try {
        await api.orders.pay(Number(order.id), api.newIdempotencyKey());
        await refreshOrders();
        setConfirmPaymentId(null);
        showNotice("Simulated payment successful. No real money was charged.");
      } catch (error) {
        handleApiError(error, "模拟付款失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, status: "Awaiting Pickup" }));
    setConfirmPaymentId(null);
    showNotice("Simulated payment successful. No real money was charged.");
  };

  const cancelOrder = async (order: Order) => {
    if (order.status !== "Awaiting Payment" || order.buyerId !== user?.username) return;
    if (apiReady && user) {
      try {
        await api.orders.cancel(Number(order.id), api.newIdempotencyKey());
        await refreshOrders();
        showNotice("Order cancelled. Reserved inventory was released.");
      } catch (error) {
        handleApiError(error, "取消订单失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, status: "Cancelled" }));
    showNotice("Order cancelled. Reserved inventory was released.");
  };

  const expireOrder = async (order: Order) => {
    if (order.status !== "Awaiting Payment" || order.buyerId !== user?.username) return;
    if (apiReady && user) {
      try {
        const detail = await api.orders.detail(Number(order.id));
        setOrders((current) => current.map((item) => item.id === String(detail.id) ? apiOrderToUi(detail, user, zoneLabel) : item));
        showNotice("订单超时由后端定时任务处理，已刷新最新状态。");
      } catch (error) {
        handleApiError(error, "刷新订单失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, status: "Expired", expiresAt: Date.now() }));
    showNotice("Demo timer expired. Reserved inventory was released.");
  };

  const savePickup = async (order: Order, pickupPointId: number, location: string) => {
    if (order.status !== "Awaiting Pickup" || order.buyerId !== user?.username) return;
    if (apiReady && user) {
      if (pickupPointId < 0) {
        showNotice("取货点尚未加载完成，请稍后重试。");
        return;
      }
      try {
        const version = order.version ?? (await api.orders.detail(Number(order.id))).version;
        await api.orders.selectPickupPoint(Number(order.id), { pickupPointId, version }, api.newIdempotencyKey());
        await refreshOrders();
        showNotice("Public pickup location saved.");
      } catch (error) {
        handleApiError(error, "保存取货点失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, pickupLocation: location }));
    showNotice("Public pickup location saved.");
  };

  const markHandedOver = async (order: Order) => {
    if (order.status !== "Awaiting Pickup" || !order.items.some((item) => item.sellerId === user?.username)) return;
    if (apiReady && user) {
      try {
        await api.orders.deliver(Number(order.id), api.newIdempotencyKey());
        await refreshOrders();
        showNotice("Order marked as handed over. The buyer can now confirm receipt.");
      } catch (error) {
        handleApiError(error, "标记交付失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, handedOver: true }));
    showNotice("Order marked as handed over. The buyer can now confirm receipt.");
  };

  const confirmReceipt = async (order: Order) => {
    if (order.status !== "Awaiting Pickup" || !order.handedOver || order.buyerId !== user?.username) return;
    if (apiReady && user) {
      try {
        await api.orders.confirmReceipt(Number(order.id), api.newIdempotencyKey());
        await refreshOrders();
        showNotice("Receipt confirmed. Order completed successfully.");
      } catch (error) {
        handleApiError(error, "确认收货失败");
      }
      return;
    }
    updateOrder(order.id, (current) => ({ ...current, status: "Completed" }));
    showNotice("Receipt confirmed. Order completed successfully.");
  };

  const persistListings = (nextListings: Product[]) => {
    setUserListings(nextListings);
    try {
      window.localStorage.setItem("campushub-listings", JSON.stringify(nextListings));
    } catch {
      showNotice("Changes are saved for this session, but the photos are too large for browser storage.");
    }
  };

  const handleListingSubmit = (draft: ListingDraft) => {
    if (!user) {
      setView("login");
      return;
    }
    if (activeBanFor(user.username)) {
      showNotice("Suspended accounts cannot publish listings.");
      return;
    }
    if (apiReady) {
      void (async () => {
        const categoryId = apiCategories.find((category) => category.code === (API_CATEGORY_CODES[draft.category] ?? "OTHER"))?.id;
        const conditionId = apiConditions.find((condition) => condition.code === (API_CONDITION_CODES[draft.condition] ?? "LIKE_NEW"))?.id;
        const zone = apiZones.find((candidate) => (API_ZONE_LABELS[candidate.code] ?? candidate.name) === draft.location) ?? apiZones[0];
        if (!categoryId || !conditionId || !zone) {
          showNotice("无法匹配后端分类/成色/交易区域，请刷新后重试。");
          return;
        }
        try {
          const occupied = editingProduct?.apiStatus === "RESERVED" || editingProduct?.apiStatus === "SWAPPING";
          const userZoneIds = user.tradeZoneIds ?? [];
          if (!occupied && !userZoneIds.includes(zone.id)) {
            const me = await api.user.setTradeZones([zone.id, ...userZoneIds].slice(0, 5));
            setUser(apiUserToUi(me));
          }
          const imageUrls: string[] = [];
          for (let index = 0; index < draft.photos.length; index += 1) {
            const photo = draft.photos[index];
            if (photo.startsWith("/static/") || photo.startsWith("http")) {
              imageUrls.push(photo);
              continue;
            }
            const blob = await (await fetch(photo)).blob();
            const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
            const uploaded = await api.items.uploadImage(new File([blob], `photo-${Date.now()}-${index}.${ext}`, { type: blob.type || "image/png" }));
            imageUrls.push(uploaded.imageUrl);
          }
          const payload: api.ItemWritePayload = {
            title: draft.title.trim(),
            description: draft.description.trim(),
            categoryId,
            conditionId,
            tradeZoneId: zone.id,
            estimatedPrice: Number(draft.price).toFixed(2),
            imageUrls,
            swapPreference: user.exchangePreferences.enabled ? "ACCEPTING" : "NOT_ACCEPTING",
          };
          const detail = editingProduct
            ? await api.items.update(
                editingProduct.id,
                {
                  ...(occupied ? { description: payload.description, imageUrls } : payload),
                  version: editingProduct.version ?? (await api.items.detail(editingProduct.id)).version,
                },
                api.newIdempotencyKey(),
              )
            : await api.items.create(payload, api.newIdempotencyKey());
          await refreshListings(user);
          setSelectedProductId(detail.id);
          productDetail.reload();
          setEditingProductId(null);
          setActiveImage(0);
          setView("marketplace");
          showNotice(editingProduct ? "Your listing changes have been saved to the backend." : "Your listing was published to the backend.");
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error) {
          showNotice(apiErrorText(error, editingProduct ? "保存商品失败" : "发布商品失败"));
        }
      })();
      return;
    }
    const normalizedCondition = draft.condition === "Like New" ? "Like new" : draft.condition;
    if (editingProduct) {
      if (editingProduct.ownerId !== user.username) {
        showNotice("You can only edit your own listings.");
        return;
      }
      const updated: Product = {
        ...editingProduct,
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        condition: normalizedCondition,
        price: Number(draft.price),
        quantity: Number(draft.quantity),
        location: draft.location,
        image: draft.photos[0],
        gallery: draft.photos,
        alt: draft.title.trim(),
      };
      persistListings(userListings.map((item) => item.id === updated.id ? updated : item));
      setSelectedProductId(updated.id);
      setEditingProductId(null);
      setActiveImage(0);
      setView("marketplace");
      showNotice("Your listing changes have been saved.");
    } else {
      const id = Math.max(...allProducts.map((item) => item.id), 0) + 1;
      const created: Product = {
        id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        condition: normalizedCondition,
        price: Number(draft.price),
        quantity: Number(draft.quantity),
        location: draft.location,
        posted: "Just now",
        createdAt: Date.now(),
        image: draft.photos[0],
        gallery: draft.photos,
        alt: draft.title.trim(),
        ownerId: user.username,
        status: "Active",
        seller: {
          name: user.nickname,
          avatar: user.avatar,
          year: "CampusHub member",
          rating: "New seller",
          joined: "Listing owner",
          preferences: user.exchangePreferences.lookingFor ? [user.exchangePreferences.lookingFor] : ["Open to offers"],
          exchangeEnabled: user.exchangePreferences.enabled,
          exchangeCategories: user.exchangePreferences.categories,
          exchangeDescription: user.exchangePreferences.description || user.exchangePreferences.lookingFor,
        },
      };
      persistListings([...userListings, created]);
      Object.values(accounts).forEach((account) => {
        const prefs = account.exchangePreferences;
        if (account.username !== user.username && prefs.enabled && prefs.matchNotifications && prefs.categories.includes(toExchangeCategory(created.category))) {
          addNotes([{ userId: account.username, message: `New listing matching your exchange preferences: ${created.title} (${toExchangeCategory(created.category)}).` }]);
        }
      });
      setSelectedProductId(created.id);
      setActiveImage(0);
      setView("marketplace");
      showNotice("Your listing was published successfully.");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openListingEditor = (id: number) => {
    const listing = allProducts.find((item) => item.id === id);
    if (!user || !listing || listing.ownerId !== user.username) {
      showNotice("You can only edit your own listings.");
      return;
    }
    const showEditor = () => {
      setEditingProductId(id);
      setView("listing-form");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    if (!apiReady) {
      showEditor();
      return;
    }
    void api.items.detail(id).then((detail) => {
      if (sessionId.current !== user.id) return;
      if (detail.status === "SOLD" || detail.status === "BANNED") {
        showNotice("This item can no longer be edited.");
        return;
      }
      const current = apiItemDetailToProduct(detail, user, zoneLabel);
      setApiListings((items) => [...items.filter((item) => item.id !== id), current]);
      showEditor();
    }).catch((error) => handleApiError(error, "无法加载商品编辑资料"));
  };

  const toggleListingStatus = (product: Product) => {
    if (!user || product.ownerId !== user.username) {
      showNotice("You can only manage your own listings.");
      return;
    }
    if (product.status === "Removed") {
      showNotice("This listing was removed by an administrator and cannot be relisted.");
      return;
    }
    if (product.status !== "Delisted") {
      setConfirmDelist(product);
      return;
    }
    if (apiReady) {
      void api.items.relist(product.id)
        .then(() => refreshListings(user))
        .then(() => showNotice(`${product.title} is active again.`))
        .catch((error) => handleApiError(error, "重新上架失败"));
      return;
    }
    persistListings(userListings.map((item) => item.id === product.id ? { ...item, status: "Active" } : item));
    showNotice(`${product.title} is active again.`);
  };

  const completeDelist = () => {
    if (!confirmDelist || !user || confirmDelist.ownerId !== user.username) return;
    if (apiReady) {
      const product = confirmDelist;
      setConfirmDelist(null);
      void api.items.offShelf(product.id)
        .then(() => refreshListings(user))
        .then(() => showNotice(`${product.title} was delisted.`))
        .catch((error) => handleApiError(error, "下架商品失败"));
      return;
    }
    persistListings(userListings.map((item) => item.id === confirmDelist.id ? { ...item, status: "Delisted" } : item));
    showNotice(`${confirmDelist.title} was delisted.`);
    setConfirmDelist(null);
  };

  const saveSession = (nextUser: User) => {
    setUser(nextUser);
    if (nextUser.id) return;
    try {
      window.localStorage.setItem("campushub-user", JSON.stringify(nextUser));
    } catch {
      // The UI session still works if browser storage is unavailable.
    }
  };

  const finishAuthentication = (nextUser: User, message: string) => {
    saveSession(nextUser);
    setView("marketplace");
    if (pendingAction && !apiReady) {
      performProtectedAction(pendingAction, nextUser);
      setPendingAction(null);
    } else if (!pendingAction) {
      showNotice(message);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogin = async (identifier: string, password: string): Promise<string | null> => {
    if (apiReady) {
      let loginToken: string | undefined;
      try {
        const result = await api.auth.login(identifier, password);
        loginToken = result.accessToken;
        api.setToken(loginToken);
        const me = await api.auth.me();
        const nextUser = apiUserToUi(me);
        finishAuthentication(nextUser, `Welcome back, ${nextUser.nickname}.`);
        return null;
      } catch (error) {
        if (loginToken && loginToken === api.getToken()) api.setToken(null);
        if (error instanceof api.ApiError) {
          if (error.code === "AUTH_INVALID_CREDENTIALS" || (!loginToken && error.status === 401)) return "Incorrect username or password.";
          if (error.status === 401) return "Your session expired. Please log in again.";
          if (error.status < 500) return error.message;
        }
        return "Cannot connect to the CampusHub server. Try again shortly.";
      }
    }
    const normalized = identifier.toLowerCase();
    const validIdentifier = normalized === demoUser.email || normalized === demoUser.username;
    if (!validIdentifier || password !== "campus123") return "Those credentials do not match our demo account. Check the details below and try again.";
    if (activeBanFor(demoUser.username)) return "This account is suspended. Contact support or submit an appeal.";
    finishAuthentication(accounts[demoUser.username] ?? demoUser, `Welcome back, ${demoUser.nickname}.`);
    return null;
  };

  const handleRegistration = async (form: { username: string; email: string; password: string; nickname: string }): Promise<string | null> => {
    if (apiReady) {
      try {
        await api.auth.register(form);
        const result = await api.auth.login(form.username, form.password);
        api.setToken(result.accessToken);
        const me = await api.auth.me();
        const nextUser = apiUserToUi(me);
        finishAuthentication(nextUser, `Welcome to CampusHub, ${nextUser.nickname}.`);
        setSelectedProductId(null);
        return null;
      } catch (error) {
        return apiErrorText(error, "注册失败");
      }
    }
    const newUser: User = {
      username: form.username,
      email: form.email,
      nickname: form.nickname,
      avatar: profileAvatars[1],
      tradingAreas: ["Central Campus"],
      exchangePreferences: defaultExchangePreferences,
    };
    finishAuthentication(newUser, `Welcome to CampusHub, ${newUser.nickname}.`);
    setSelectedProductId(null);
    return null;
  };

  const handleProfileSave = (updatedUser: User) => {
    saveSession(updatedUser);
    const nextListings = userListings.map((listing) => listing.ownerId === updatedUser.username ? {
      ...listing,
      seller: {
        ...listing.seller,
        name: updatedUser.nickname,
        avatar: updatedUser.avatar,
        preferences: updatedUser.exchangePreferences.lookingFor ? [updatedUser.exchangePreferences.lookingFor] : ["Open to offers"],
        exchangeEnabled: updatedUser.exchangePreferences.enabled,
        exchangeCategories: updatedUser.exchangePreferences.categories,
        exchangeDescription: updatedUser.exchangePreferences.description || updatedUser.exchangePreferences.lookingFor,
      },
    } : listing);
    if (nextListings.some((listing, index) => listing !== userListings[index])) persistListings(nextListings);
    showNotice("Your profile changes have been saved.");
  };

  const updateProposal = (id: string, patch: Partial<ExchangeProposal>) => setProposals((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  const addNotes = (entries: { userId: string; message: string; proposalId?: string }[]) => setNotifications((current) => [...entries.map((entry, index) => ({ ...entry, id: newId(`N${index}`), createdAt: Date.now(), read: false })), ...current].slice(0, 80));

  const orderReviewTargets = (order: Order): { id: string; name: string; reviewed: boolean }[] => {
    // 订单评价接口属切片四；后端模式下不展示，避免提交到本地演示数据。
    if (apiReady || !user || order.status !== "Completed") return [];
    const targets: { id: string; name: string }[] = [];
    if (order.buyerId === user.username) {
      const sellers = new Map<string, string>();
      order.items.forEach((item) => { if (item.sellerId !== user.username) sellers.set(item.sellerId, item.sellerName); });
      sellers.forEach((name, id) => targets.push({ id, name }));
    } else if (order.items.some((item) => item.sellerId === user.username) && order.buyerId !== user.username) {
      targets.push({ id: order.buyerId, name: order.buyerName });
    }
    return targets.map((target) => ({
      ...target,
      reviewed: reviews.some((review) => review.transactionType === "order" && review.transactionId === order.id && review.reviewerId === user.username && review.recipientId === target.id),
    }));
  };

  const exchangeReviewTarget = (proposal: ExchangeProposal): { id: string; name: string; reviewed: boolean } | null => {
    if (!user || proposal.status !== "Completed" || ![proposal.senderId, proposal.recipientId].includes(user.username)) return null;
    const otherId = proposal.senderId === user.username ? proposal.recipientId : proposal.senderId;
    const otherName = proposal.senderId === user.username ? proposal.recipientName : proposal.senderName;
    return {
      id: otherId,
      name: otherName,
      reviewed: apiReady ? Boolean(proposal.myReviewed || submittedExchangeReviews[`${user.id}:${proposal.id}`]) : reviews.some((review) => review.transactionType === "exchange" && review.transactionId === proposal.id && review.reviewerId === user.username && review.recipientId === otherId),
    };
  };

  const openReview = (transactionType: "order" | "exchange", transactionId: string, target: { id: string; name: string }) => {
    setReviewTarget({ transactionType, transactionId, counterpartyId: target.id, counterpartyName: target.name });
    setView("review-form");
    window.scrollTo({ top: 0 });
  };

  const reviewContext = useMemo<ReviewContext | null>(() => {
    if (!reviewTarget) return null;
    const base = { ...reviewTarget, counterpartyAvatar: avatarFor(reviewTarget.counterpartyId) };
    if (reviewTarget.transactionType === "order") {
      const order = orders.find((item) => item.id === reviewTarget.transactionId);
      if (!order) return null;
      return {
        ...base,
        title: `Order ${order.id} · ${order.status}`,
        totalLabel: `Order total ${formatCny(order.total)}`,
        items: order.items.map((item) => ({ image: item.image, title: item.title, detail: `${item.condition} · × ${item.quantity}` })),
      };
    }
    const exchange = proposals.find((item) => item.id === reviewTarget.transactionId);
    if (!exchange) return null;
    return {
      ...base,
      title: `Exchange ${exchange.id} · ${exchange.status}`,
      totalLabel: `Est. ${formatCny(totalValue(exchange.offered))} offered ↔ ${formatCny(totalValue(exchange.requested))} requested`,
      items: [
        ...exchange.offered.map((item) => ({ image: item.image, title: item.title, detail: `Offered · est. ${formatCny(item.value)}` })),
        ...exchange.requested.map((item) => ({ image: item.image, title: item.title, detail: `Requested · est. ${formatCny(item.value)}` })),
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewTarget, orders, proposals, accounts]);

  const submitReview = async (rating: number, tags: string[], feedback: string): Promise<string> => {
    if (!user || !reviewTarget) return "This review is no longer available. Go back and try again.";
    if (reviewTarget.counterpartyId === user.username) return "You cannot review yourself.";
    if (!rating) return "Select a star rating before submitting.";
    if (apiReady && reviewTarget.transactionType === "order") {
      setReviewTarget(null);
      setView("order-details");
      return "";
    }
    const duplicate = reviews.some((review) => review.transactionType === reviewTarget.transactionType && review.transactionId === reviewTarget.transactionId && review.reviewerId === user.username);
    if (!apiReady && duplicate) return "You have already submitted a review for this transaction.";
    if (apiReady && reviewTarget.transactionType === "exchange") {
      const content = [tags.join(", "), feedback.trim()].filter(Boolean).join(" — ");
      try {
        await api.swap.createReview(Number(reviewTarget.transactionId), { rating, content }, api.newIdempotencyKey());
        await refreshProposals();
        setSubmittedExchangeReviews((current) => ({ ...current, [`${user.id}:${reviewTarget.transactionId}`]: true }));
        setReviewTarget(null);
        setView("exchange-details");
        window.scrollTo({ top: 0 });
        showNotice("Review submitted to the backend. Thank you for your feedback.");
        return "";
      } catch (error) {
        if (error instanceof api.ApiError && error.code === "REVIEW_ALREADY_SUBMITTED") {
          setSubmittedExchangeReviews((current) => ({ ...current, [`${user.id}:${reviewTarget.transactionId}`]: true }));
        }
        return apiErrorText(error, "提交交换评价失败");
      }
    }
    const review: Review = {
      id: newId("RV"),
      transactionType: reviewTarget.transactionType,
      transactionId: reviewTarget.transactionId,
      reviewerId: user.username,
      reviewerName: user.nickname,
      reviewerAvatar: user.avatar,
      recipientId: reviewTarget.counterpartyId,
      recipientName: reviewTarget.counterpartyName,
      recipientAvatar: avatarFor(reviewTarget.counterpartyId),
      rating,
      tags,
      feedback: feedback.trim(),
      createdAt: Date.now(),
    };
    setReviews((current) => [review, ...current]);
    addNotes([{ userId: reviewTarget.counterpartyId, message: `${user.nickname} left you a ${rating}-star review for ${reviewTarget.transactionType === "order" ? "order" : "exchange"} ${reviewTarget.transactionId}.` }]);
    setReviewTarget(null);
    setView(reviewTarget.transactionType === "order" ? "order-details" : "exchange-details");
    window.scrollTo({ top: 0 });
    showNotice("Review submitted. Thank you for your feedback.");
    return "";
  };

  const activeBanFor = (userId?: string | null): BanRecord | null => {
    if (apiReady || !userId) return null;
    return bans.find((ban) => ban.userId === userId && ban.status === "Active" && ban.expiresAt > Date.now()) ?? null;
  };
  const currentBan = activeBanFor(user?.username);

  const addAudit = (type: AuditType, targetLabel: string, reason: string, actor: "admin" | "system" = "admin") => {
    setAuditLog((current) => [{ id: newId("AU"), type, actorId: actor === "system" ? "system" : adminUser.username, actorName: actor === "system" ? "System" : (user?.nickname ?? adminUser.nickname), targetLabel, reason, createdAt: Date.now() }, ...current].slice(0, 120));
  };

  const banUserAccount = (target: { id: string; name: string }, reason: string, days: number) => {
    if (!isAdmin || target.id === adminUser.username) { showNotice("This account cannot be banned."); return; }
    const timestamp = Date.now();
    const ban: BanRecord = { id: newId("PN"), userId: target.id, userName: target.name, reason, adminId: adminUser.username, adminName: user?.nickname ?? adminUser.nickname, createdAt: timestamp, expiresAt: timestamp + days * 86400000, status: "Active" };
    setBans((current) => [ban, ...current]);
    addAudit("user-banned", target.name, `${reason} (${days} day${days === 1 ? "" : "s"})`);
    addNotes([{ userId: target.id, message: `Your account has been suspended until ${formatDate(ban.expiresAt)}. Reason: ${reason}. You can submit an appeal from My Appeals.` }]);
    showNotice(`${target.name} was banned for ${days} day${days === 1 ? "" : "s"}.`);
  };

  const unbanUserAccount = (banId: string) => {
    const ban = bans.find((item) => item.id === banId);
    if (!isAdmin || !ban || ban.status !== "Active") return;
    setBans((current) => current.map((item) => item.id === banId ? { ...item, status: "Lifted" as BanStatus, liftedAt: Date.now(), liftedBy: user?.nickname ?? adminUser.nickname, liftReason: "Manual unban by administrator." } : item));
    addAudit("user-unbanned", ban.userName, "Manual unban by administrator.");
    addNotes([{ userId: ban.userId, message: "Your suspension was lifted by an administrator. Full access restored." }]);
    showNotice(`${ban.userName} was unbanned.`);
  };

  const expireBanNow = (banId: string) => {
    const ban = bans.find((item) => item.id === banId);
    if (!ban || ban.status !== "Active") return;
    setBans((current) => current.map((item) => item.id === banId ? { ...item, status: "Expired" as BanStatus, expiresAt: Date.now() } : item));
    addAudit("ban-expired", ban.userName, `Ban ${ban.id} expired (simulated).`, "system");
    addNotes([{ userId: ban.userId, message: `Your suspension (${ban.id}) has expired. Full access restored.` }]);
    showNotice("Ban expiration simulated.");
  };

  const removeListing = (productId: number, reason: string) => {
    const product = allProducts.find((item) => item.id === productId);
    if (!product) return;
    setProductMod((current) => ({ ...current, removedIds: current.removedIds.includes(productId) ? current.removedIds : [...current.removedIds, productId] }));
    addAudit("product-removed", product.title, reason);
    if (product.ownerId) addNotes([{ userId: product.ownerId, message: `Your listing "${product.title}" was removed by an administrator. Reason: ${reason}` }]);
  };

  const resolveReport = (reportId: string, action: "dismiss" | "remove" | "images", decision: string): string => {
    if (!isAdmin) return "Administrator access required.";
    const report = reports.find((item) => item.id === reportId);
    if (!report || report.status !== "Pending") return "This report was already handled.";
    if (!decision.trim()) return "Enter a decision reason.";
    const timestamp = Date.now();
    setReports((current) => current.map((item) => item.id === reportId ? { ...item, status: action === "dismiss" ? "Dismissed" as ReportStatus : "Resolved" as ReportStatus, resolvedAt: timestamp, resolvedBy: user?.nickname ?? adminUser.nickname, decision: decision.trim(), actionTaken: action === "dismiss" ? "none" as const : action === "remove" ? "removed" as const : "images-removed" as const } : item));
    if (action === "remove") removeListing(report.productId, decision.trim());
    if (action === "images") {
      setProductMod((current) => ({ ...current, imagesStrippedIds: current.imagesStrippedIds.includes(report.productId) ? current.imagesStrippedIds : [...current.imagesStrippedIds, report.productId] }));
      addAudit("images-removed", report.productTitle, decision.trim());
      const product = allProducts.find((item) => item.id === report.productId);
      if (product?.ownerId) addNotes([{ userId: product.ownerId, message: `Images on your listing "${product.title}" were removed by moderation. Reason: ${decision.trim()}` }]);
    }
    addAudit(action === "dismiss" ? "report-dismissed" : "report-resolved", report.productTitle, decision.trim());
    showNotice(action === "dismiss" ? "Report dismissed." : "Report resolved.");
    return "";
  };

  const removeProductByAdmin = (productId: number, reason: string): string => {
    if (!isAdmin) return "Administrator access required.";
    if (!reason.trim()) return "Enter a reason for removal.";
    removeListing(productId, reason.trim());
    showNotice("Listing removed from the marketplace.");
    return "";
  };

  const decideAppeal = (appealId: string, approved: boolean, reason: string): string => {
    if (!isAdmin) return "Administrator access required.";
    const appeal = appeals.find((item) => item.id === appealId);
    if (!appeal || appeal.status !== "Pending Review") return "This appeal was already decided.";
    if (!reason.trim()) return "Enter a decision reason.";
    const timestamp = Date.now();
    setAppeals((current) => current.map((item) => item.id === appealId ? { ...item, status: approved ? "Approved" as AppealStatus : "Rejected" as AppealStatus, decidedAt: timestamp, decidedBy: user?.nickname ?? adminUser.nickname, decisionReason: reason.trim() } : item));
    if (approved) {
      const ban = bans.find((item) => item.id === appeal.penaltyId);
      if (ban?.status === "Active") {
        setBans((current) => current.map((item) => item.id === ban.id ? { ...item, status: "Lifted" as BanStatus, liftedAt: timestamp, liftedBy: user?.nickname ?? adminUser.nickname, liftReason: `Appeal approved: ${reason.trim()}` } : item));
      }
    }
    addAudit(approved ? "appeal-approved" : "appeal-rejected", appeal.userName, reason.trim());
    addNotes([{ userId: appeal.userId, message: approved ? `Your appeal against ${appeal.penaltyId} was approved. The restriction has been lifted.` : `Your appeal against ${appeal.penaltyId} was rejected. Reason: ${reason.trim()}` }]);
    showNotice(approved ? "Appeal approved. Restriction lifted." : "Appeal rejected.");
    return "";
  };

  const submitAppeal = (penaltyId: string, explanation: string): string => {
    if (!user) return "Log in to submit an appeal.";
    const ban = bans.find((item) => item.id === penaltyId);
    if (!ban || ban.userId !== user.username) return "That penalty could not be found.";
    if (ban.status !== "Active") return "Appeals are only accepted while the penalty is active.";
    if (!explanation.trim()) return "Explain why this penalty should be reviewed.";
    if (appeals.some((item) => item.penaltyId === penaltyId && item.userId === user.username && item.status === "Pending Review")) return "You already have a pending appeal for this penalty.";
    setAppeals((current) => [{ id: newId("AP"), penaltyId, userId: user.username, userName: user.nickname, explanation: explanation.trim(), status: "Pending Review", createdAt: Date.now() }, ...current]);
    showNotice("Appeal submitted. An administrator will review it.");
    return "";
  };

  const reportKey = useRef<{ signature: string; key: string }>(null);
  const submitProductReport = async (reason: string, details: string): Promise<string> => {
    if (apiReady && user?.id && reportingProduct) {
      const body = { reason: reason as api.ReportReason, detail: details.trim() || undefined };
      const signature = JSON.stringify([user.id, reportingProduct.id, body]);
      if (reportKey.current?.signature !== signature) reportKey.current = { signature, key: api.newIdempotencyKey() };
      try {
        await api.reports.create(reportingProduct.id, body, reportKey.current.key);
        reportKey.current = null;
        setReportingProduct(null);
        setView("my-reports");
        showNotice("Report submitted.");
        return "";
      } catch (error) { return apiErrorText(error, "Could not submit the report"); }
    }
    if (apiReady) return "Please log in to report a product.";
    if (!user || !reportingProduct) return "Log in to report a product.";
    if (reportingProduct.ownerId === user.username) return "You cannot report your own listing.";
    if (reports.some((item) => item.productId === reportingProduct.id && item.reporterId === user.username && item.status === "Pending")) return "You already have a pending report for this product.";
    const report: ProductReport = { id: newId("RP"), productId: reportingProduct.id, productTitle: reportingProduct.title, productImage: reportingProduct.image, sellerId: reportingProduct.ownerId ?? slugId(reportingProduct.seller.name), sellerName: reportingProduct.seller.name, reporterId: user.username, reporterName: user.nickname, reason, details: details.trim(), status: "Pending", createdAt: Date.now() };
    setReports((current) => [report, ...current]);
    setReportingProduct(null);
    showNotice("Report submitted. Our moderation team will review it.");
    return "";
  };

  const adminDirectory = useMemo<AdminDirectoryEntry[]>(() => {
    const people: { id: string; name: string; email: string; avatar: string; role: "member" | "admin" }[] = [
      { id: adminUser.username, name: adminUser.nickname, email: adminUser.email, avatar: adminUser.avatar, role: "admin" },
      ...Object.values(accounts).filter((account) => account.username !== adminUser.username).map((account) => ({ id: account.username, name: account.nickname, email: account.email, avatar: account.avatar, role: "member" as const })),
      ...samplePeople,
    ];
    return people.map((person) => ({
      ...person,
      listings: allProducts.filter((product) => product.ownerId === person.id || (!product.ownerId && slugId(product.seller.name) === person.id)).length,
      orders: orders.filter((order) => order.buyerId === person.id || order.items.some((item) => item.sellerId === person.id)).length,
      exchanges: proposals.filter((proposal) => proposal.senderId === person.id || proposal.recipientId === person.id).length,
      reportsMade: reports.filter((report) => report.reporterId === person.id).length,
      reportsReceived: reports.filter((report) => report.sellerId === person.id).length,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, userListings, orders, proposals, reports, productMod]);

  const pendingReportCount = reports.filter((report) => report.status === "Pending").length;
  const pendingAppealCount = appeals.filter((appeal) => appeal.status === "Pending Review").length;
  const activeBanCount = bans.filter((ban) => ban.status === "Active" && ban.expiresAt > now).length;
  const activeListingCount = marketProducts.filter((product) => (product.status ?? "Active") === "Active").length;

  const runSimulated = (action: () => void | Promise<void>) => {
    if (exchangeBusy) return;
    setExchangeBusy(true);
    Promise.resolve()
      .then(action)
      .catch((error) => handleApiError(error, "交换操作失败"))
      .finally(() => setExchangeBusy(false));
  };
  const openExchangeDetails = (id: string) => {
    setSelectedExchangeId(id);
    setView("exchange-details");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const validateExchangeItems = (ids: number[], ownerId: string, ownerName: string) => {
    if (!ids.length) return "Select at least one product.";
    if (ids.length > 5) return "A package can contain up to 5 products.";
    if (new Set(ids).size !== ids.length) return "Each product can only be added once.";
    for (const id of ids) {
      const product = marketProducts.find((item) => item.id === id);
      if (!product) return "One of the selected products no longer exists.";
      if (product.ownerId !== ownerId) return `${product.title} is not owned by ${ownerName}. Only the owner’s products can be included.`;
      // 后端模式由服务端最终校验占用/状态；本地快照可能把 SWAPPING 误判为不可用。
      if (apiReady) continue;
      if (product.status === "Delisted") return `${product.title} is delisted and cannot be exchanged.`;
      if (product.quantity < 1) return `${product.title} is reserved or unavailable.`;
    }
    return "";
  };

  const savePackage = async (draft: { id?: string; name: string; productIds: number[] }): Promise<string> => {
    if (!user) return "Log in to manage exchange packages.";
    const name = draft.name.trim();
    if (!name) return "Give your package a name.";
    if (myPackages.some((pkg) => pkg.id !== draft.id && pkg.name.toLowerCase() === name.toLowerCase())) return "You already have a package with this name.";
    const problem = validateExchangeItems(draft.productIds, user.username, user.nickname);
    if (problem) return problem;
    if (apiReady) {
      const tradeZoneId = draft.productIds
        .map((id) => marketProducts.find((product) => product.id === id)?.tradeZoneId)
        .find((value): value is number => typeof value === "number") ?? apiZones[0]?.id;
      if (!tradeZoneId) return "无法确定交换包的交易区域。";
      try {
        if (draft.id) {
          const pkg = myPackages.find((item) => item.id === draft.id);
          if (!pkg?.version) return "缺少交换包版本，请刷新后重试。";
          await api.swap.updateBundle(Number(draft.id), { itemIds: draft.productIds, title: name, version: pkg.version }, api.newIdempotencyKey());
        } else {
          await api.swap.createBundle({ itemIds: draft.productIds, title: name, tradeZoneId }, api.newIdempotencyKey());
        }
        await refreshPackages();
        return "";
      } catch (error) {
        return apiErrorText(error, "保存交换包失败");
      }
    }
    const timestamp = Date.now();
    if (draft.id) {
      if (!myPackages.some((pkg) => pkg.id === draft.id)) return "That package could not be found.";
      setPackages((current) => current.map((pkg) => pkg.id === draft.id ? { ...pkg, name, productIds: draft.productIds, updatedAt: timestamp } : pkg));
    } else {
      setPackages((current) => [{ id: newId("PK"), ownerId: user.username, name, productIds: draft.productIds, createdAt: timestamp, updatedAt: timestamp }, ...current]);
    }
    return "";
  };

  const deleteExchangePackage = async (id: string) => {
    if (apiReady && user) {
      try {
        await api.swap.deleteBundle(Number(id));
        await refreshPackages();
        showNotice("Package deleted.");
      } catch (error) {
        handleApiError(error, "删除交换包失败");
      }
      return;
    }
    setPackages((current) => current.filter((pkg) => !(pkg.id === id && pkg.ownerId === user?.username)));
    showNotice("Package deleted.");
  };

  const submitProposal = async (packageId: string, message: string): Promise<string> => {
    if (!user || !selectedProduct) return "Log in to propose an exchange.";
    if (activeBanFor(user.username)) return "Suspended accounts cannot initiate exchanges.";
    const product = selectedProduct;
    const recipientId = product.ownerId ?? product.seller.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (recipientId === user.username) return "You cannot propose an exchange with yourself.";
    if (product.seller.exchangeEnabled === false) return `${product.seller.name} is not accepting exchanges right now.`;
    if (blockReason(product)) return `${product.title} is reserved or unavailable.`;
    const pkg = myPackages.find((item) => item.id === packageId);
    if (!pkg) return "Select one of your exchange packages.";
    const problem = validateExchangeItems(pkg.productIds, user.username, user.nickname);
    if (problem) return problem;
    if (proposals.some((item) => item.status === "Pending" && item.senderId === user.username && item.requested.some((requested) => requested.productId === product.id))) return "You already have a pending proposal for this product.";
    if (apiReady) {
      const tradeZoneId = product.tradeZoneId ?? apiZones[0]?.id;
      if (!tradeZoneId) return "无法确定交换提议的交易区域。";
      try {
        const detail = await api.swap.createProposal(
          { proposerBundleId: Number(packageId), targetItemIds: [product.id], tradeZoneId, message: message.trim() },
          api.newIdempotencyKey(),
        );
        await refreshProposals();
        openExchangeDetails(String(detail.id));
        showNotice("Exchange proposal sent. It expires in 72 hours.");
        return "";
      } catch (error) {
        return apiErrorText(error, "发起交换提议失败");
      }
    }
    const timestamp = Date.now();
    const id = newId("EX");
    const proposal: ExchangeProposal = {
      id,
      rootId: id,
      version: 1,
      senderId: user.username,
      senderName: user.nickname,
      recipientId,
      recipientName: product.seller.name,
      offered: pkg.productIds.flatMap((productId) => marketProducts.filter((item) => item.id === productId).map(snapshotProduct)),
      requested: [snapshotProduct(product)],
      message: message.trim(),
      status: "Pending",
      createdAt: timestamp,
      expiresAt: timestamp + EXCHANGE_TTL,
      confirmedBy: [],
    };
    setProposals((current) => [proposal, ...current]);
    addNotes([{ userId: recipientId, message: `${user.nickname} proposed an exchange for ${product.title}.`, proposalId: id }]);
    openExchangeDetails(id);
    showNotice("Exchange proposal sent. It expires in 72 hours.");
    return "";
  };

  const acceptProposal = (id: string) => runSimulated(async () => {
    if (apiReady) {
      try {
        await api.swap.acceptProposal(Number(id), api.newIdempotencyKey());
        await Promise.all([refreshProposals(), refreshPackages()]);
        showNotice("Exchange accepted. All products on both sides are reserved.");
      } catch (error) {
        handleApiError(error, "接受交换提议失败");
      }
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.recipientId !== user.username) return;
    if (proposal.status !== "Pending") { showNotice("This proposal is no longer active."); return; }
    if (proposal.expiresAt <= Date.now()) { updateProposal(id, { status: "Expired" }); showNotice("This proposal has already expired."); return; }
    const problem = [
      ...proposal.offered.map((item) => ({ item, owner: proposal.senderId })),
      ...proposal.requested.map((item) => ({ item, owner: proposal.recipientId })),
    ].find(({ item, owner }) => {
      const product = marketProducts.find((candidate) => candidate.id === item.productId);
      return !product || product.ownerId !== owner || Boolean(blockReason(product));
    });
    if (problem) {
      const reason = `${problem.item.title} is no longer available, so the entire exchange was cancelled. No items were reserved.`;
      updateProposal(id, { status: "Cancelled", failureReason: reason });
      addNotes([{ userId: proposal.senderId, message: `Exchange ${id} was cancelled: ${problem.item.title} is unavailable.`, proposalId: id }, { userId: proposal.recipientId, message: `Exchange ${id} was cancelled: ${problem.item.title} is unavailable.`, proposalId: id }]);
      showNotice("Reservation failed. The whole exchange was cancelled.");
      return;
    }
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do { code = `XCH-${Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("")}`; } while (proposals.some((item) => item.code === code));
    const reserved = new Set([...proposal.offered, ...proposal.requested].map((item) => item.productId));
    const conflicts = proposals.filter((item) => item.id !== id && item.status === "Pending" && [...item.offered, ...item.requested].some((entry) => reserved.has(entry.productId)));
    setProposals((current) => current.map((item) => item.id === id
      ? { ...item, status: "Accepted" as ExchangeStatus, acceptedAt: Date.now(), code }
      : conflicts.some((conflict) => conflict.id === item.id)
        ? { ...item, status: "Cancelled" as ExchangeStatus, failureReason: "A product in this proposal was reserved by another accepted exchange." }
        : item));
    addNotes([
      { userId: proposal.senderId, message: `${user.nickname} accepted your proposal. Items are reserved. Exchange code: ${code}.`, proposalId: id },
      ...conflicts.flatMap((item) => [{ userId: item.senderId, message: `Proposal ${item.id} was cancelled because an item was reserved elsewhere.`, proposalId: item.id }, { userId: item.recipientId, message: `Proposal ${item.id} was cancelled because an item was reserved elsewhere.`, proposalId: item.id }]),
    ]);
    showNotice("Exchange accepted. All products on both sides are reserved.");
  });

  const rejectProposal = (id: string) => runSimulated(async () => {
    if (apiReady) {
      try {
        await api.swap.rejectProposal(Number(id), api.newIdempotencyKey());
        await Promise.all([refreshProposals(), refreshPackages()]);
        showNotice("Proposal rejected.");
      } catch (error) {
        handleApiError(error, "拒绝交换提议失败");
      }
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.recipientId !== user.username || proposal.status !== "Pending") return;
    updateProposal(id, { status: "Rejected" });
    addNotes([{ userId: proposal.senderId, message: `${user.nickname} rejected your proposal for ${proposal.requested[0]?.title}.`, proposalId: id }]);
    showNotice("Proposal rejected.");
  });

  const withdrawProposal = (id: string) => runSimulated(async () => {
    if (apiReady) {
      try {
        await api.swap.cancelProposal(Number(id), api.newIdempotencyKey());
        await Promise.all([refreshProposals(), refreshPackages()]);
        showNotice("Proposal withdrawn.");
      } catch (error) {
        handleApiError(error, "撤回交换提议失败");
      }
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.senderId !== user.username || proposal.status !== "Pending") return;
    updateProposal(id, { status: "Cancelled", failureReason: "This proposal was withdrawn by the sender." });
    addNotes([{ userId: proposal.recipientId, message: `${user.nickname} withdrew their proposal.`, proposalId: id }]);
    showNotice("Proposal withdrawn.");
  });

  const expireProposalNow = (id: string) => {
    if (apiReady) {
      runSimulated(async () => {
        await refreshProposals();
        showNotice("交换提议过期由后端 72 小时定时任务处理，已刷新最新状态。");
      });
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || proposal.status !== "Pending") return;
    updateProposal(id, { status: "Expired", expiresAt: Date.now() });
    addNotes([{ userId: proposal.senderId, message: `Your proposal for ${proposal.requested[0]?.title} expired (simulated).`, proposalId: id }, { userId: proposal.recipientId, message: `The proposal from ${proposal.senderName} expired (simulated).`, proposalId: id }]);
    showNotice("Proposal expired. Nothing was reserved.");
  };

  const submitCounteroffer = async (giveIds: number[], askIds: number[], message: string): Promise<string> => {
    const previous = selectedExchange;
    if (!user || !previous || previous.recipientId !== user.username) return "Only the recipient can make a counteroffer.";
    if (previous.status !== "Pending" || previous.expiresAt <= Date.now()) return "This proposal is no longer active.";
    const giveProblem = validateExchangeItems(giveIds, user.username, user.nickname);
    if (giveProblem) return giveProblem;
    const askProblem = validateExchangeItems(askIds, previous.senderId, previous.senderName);
    if (askProblem) return askProblem;
    if (apiReady) {
      try {
        const existingBundle = myPackages.find((pkg) =>
          pkg.status !== "IN_SWAP" && pkg.status !== "COMPLETED" &&
          pkg.productIds.length === giveIds.length && giveIds.every((id) => pkg.productIds.includes(id)),
        );
        let bundleId = existingBundle ? Number(existingBundle.id) : NaN;
        if (!Number.isFinite(bundleId)) {
          const tradeZoneId = giveIds
            .map((id) => marketProducts.find((product) => product.id === id)?.tradeZoneId)
            .find((value): value is number => typeof value === "number") ?? apiZones[0]?.id;
          if (!tradeZoneId) return "无法确定反提案交换包的交易区域。";
          const created = await api.swap.createBundle(
            { itemIds: giveIds, title: `Counter ${newId("PK")}`, tradeZoneId },
            api.newIdempotencyKey(),
          );
          bundleId = created.id;
        }
        const detail = await api.swap.counterProposal(
          Number(previous.id),
          { targetBundleId: bundleId, targetItemIds: askIds, message: message.trim() },
          api.newIdempotencyKey(),
        );
        await Promise.all([refreshProposals(), refreshPackages()]);
        openExchangeDetails(String(detail.id));
        showNotice("Counteroffer sent. The previous version is now invalid.");
        return "";
      } catch (error) {
        return apiErrorText(error, "发送反提案失败");
      }
    }
    runSimulated(() => {
      const timestamp = Date.now();
      const id = newId("EX");
      const next: ExchangeProposal = {
        id,
        rootId: previous.rootId,
        version: previous.version + 1,
        previousId: previous.id,
        senderId: user.username,
        senderName: user.nickname,
        recipientId: previous.senderId,
        recipientName: previous.senderName,
        offered: giveIds.flatMap((productId) => marketProducts.filter((item) => item.id === productId).map(snapshotProduct)),
        requested: askIds.flatMap((productId) => marketProducts.filter((item) => item.id === productId).map(snapshotProduct)),
        message: message.trim(),
        status: "Pending",
        createdAt: timestamp,
        expiresAt: timestamp + EXCHANGE_TTL,
        confirmedBy: [],
      };
      setProposals((current) => [next, ...current.map((item) => item.id === previous.id ? { ...item, status: "Countered" as ExchangeStatus, supersededBy: id } : item)]);
      addNotes([{ userId: previous.senderId, message: `${user.nickname} sent a counteroffer (version ${next.version}). Your earlier proposal is no longer valid.`, proposalId: id }]);
      openExchangeDetails(id);
      showNotice("Counteroffer sent. The previous version is now invalid.");
    });
    return "";
  };

  const saveMeetingLocation = (id: string, location: string) => {
    if (apiReady) {
      showNotice("The exchange API provides a trading area. Arrange a meeting point with the other participant.");
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.status !== "Accepted" || proposal.confirmedBy.length > 0) return;
    updateProposal(id, { meetingLocation: location });
    const other = user.username === proposal.senderId ? proposal.recipientId : proposal.senderId;
    addNotes([{ userId: other, message: `${user.nickname} chose ${location} as the meeting location.`, proposalId: id }]);
    showNotice("Meeting location saved.");
  };

  const confirmExchange = (id: string) => runSimulated(async () => {
    if (apiReady) {
      try {
        const detail = await api.swap.confirm(Number(id), api.newIdempotencyKey());
        await Promise.all([refreshProposals(), refreshPackages()]);
        showNotice(apiProposalStatusToUi(detail.status) === "Completed"
          ? "Both participants confirmed. Exchange completed."
          : "Your confirmation was recorded. Waiting for the other participant.");
      } catch (error) {
        handleApiError(error, "确认交换失败");
      }
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.status !== "Accepted" || ![proposal.senderId, proposal.recipientId].includes(user.username)) return;
    if (!proposal.meetingLocation) { showNotice("Choose and save a public meeting location first."); return; }
    if (proposal.confirmedBy.includes(user.username)) return;
    const confirmedBy = [...proposal.confirmedBy, user.username];
    const other = user.username === proposal.senderId ? proposal.recipientId : proposal.senderId;
    if (confirmedBy.length === 2) {
      updateProposal(id, { confirmedBy, status: "Completed", completedAt: Date.now() });
      addNotes([{ userId: other, message: `Exchange ${id} is complete. Both participants confirmed.`, proposalId: id }, { userId: user.username, message: `Exchange ${id} is complete. Both participants confirmed.`, proposalId: id }]);
      showNotice("Both participants confirmed. Exchange completed.");
    } else {
      updateProposal(id, { confirmedBy });
      addNotes([{ userId: other, message: `${user.nickname} confirmed the exchange. Your confirmation completes it.`, proposalId: id }]);
      showNotice("Your confirmation was recorded. Waiting for the other participant.");
    }
  });

  const verifyExchangeCode = (id: string) => runSimulated(async () => {
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal?.code) return;
    if (!apiReady) {
      updateProposal(id, { codeStatus: "VERIFIED" });
      showNotice("Exchange code verified (demo).");
      return;
    }
    try {
      await api.swap.verifySwapCode(Number(id), proposal.code, api.newIdempotencyKey());
      await refreshProposals();
      showNotice("Exchange code verified. Both participants can now confirm.");
    } catch (error) {
      handleApiError(error, "核销交换码失败");
    }
  });

  const cancelExchange = (id: string) => runSimulated(() => {
    if (apiReady) {
      showNotice("后端切片三未提供已接受交换的取消接口；可等待交换完成或由管理员处理。");
      return;
    }
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal || !user || proposal.status !== "Accepted" || ![proposal.senderId, proposal.recipientId].includes(user.username)) return;
    updateProposal(id, { status: "Cancelled", failureReason: `${user.nickname} cancelled this exchange. Reserved products were released.` });
    addNotes([{ userId: user.username === proposal.senderId ? proposal.recipientId : proposal.senderId, message: `${user.nickname} cancelled exchange ${id}. Items were released.`, proposalId: id }]);
    showNotice("Exchange cancelled. Reserved products were released.");
  });

  const openExchanges = () => {
    if (!user) {
      setPendingAction({ type: "exchanges" });
      setView("login");
      showNotice("Log in to view your exchanges.");
    } else {
      setView("exchanges");
      setSelectedProductId(null);
    }
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openPackages = (fromProposal = false) => {
    if (!user) {
      setPendingAction({ type: "packages" });
      setView("login");
      showNotice("Log in to manage exchange packages.");
    } else {
      setPackagesFromProposal(fromProposal);
      setView("packages");
    }
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const markNotificationsRead = () => setNotifications((current) => current.map((note) => note.userId === user?.username ? { ...note, read: true } : note));
  const resetExchangeDemo = () => {
    setPackages([]);
    setProposals([]);
    setNotifications([]);
    setSelectedExchangeId(null);
    showNotice("Exchange demo data was reset.");
  };

  const handleLogout = () => {
    if (apiReady) {
      void api.auth.logout().catch(() => { /* 无状态令牌，退出失败不阻塞本地清理 */ });
      api.setToken(null);
      setOrders([]);
      setPackages([]);
      setProposals([]);
      setApiListings((current) => current.filter((product) => product.ownerId?.startsWith("seller-")));
    }
    setUser(null);
    persistCart([]);
    setPendingAction(null);
    setAccountMenuOpen(false);
    setSelectedProductId(null);
    setView("marketplace");
    try {
      window.localStorage.removeItem("campushub-user");
      window.localStorage.removeItem("campushub-token");
    } catch {
      // Ignore unavailable browser storage in the prototype.
    }
    showNotice("You have been logged out.");
  };

  const switchAccount = (username: string) => {
    if (apiReady) {
      showNotice("后端模式不支持演示账号切换，请退出后使用注册账号登录。");
      return;
    }
    const next = accounts[username];
    if (!next || next.username === user?.username) return;
    if (username === adminUser.username) {
      saveSession(next);
      setAccountMenuOpen(false);
      setAdminPage("dashboard");
      setView("admin");
      window.scrollTo({ top: 0 });
      showNotice("Signed in as CampusHub Admin (Prototype Demo Mode).");
      return;
    }
    if (!user || view === "login") {
      finishAuthentication(next, `Signed in as ${next.nickname} (demo account).`);
      return;
    }
    saveSession(next);
    setSelectedExchangeId(null);
    setAccountMenuOpen(false);
    setReviewTarget(null);
    if (view === "admin") setView("marketplace");
    else if (["exchange-details", "counteroffer", "exchange-proposal", "packages", "exchanges", "review-form"].includes(view)) setView("exchanges");
    const ban = activeBanFor(username);
    showNotice(ban ? `This account is suspended until ${formatDate(ban.expiresAt)}. Most actions are disabled; you can appeal from My Appeals.` : `Switched to ${next.nickname}.`);
  };

  const toggleFavorite = (id: number) => {
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const openProduct = (id: number) => {
    setView("marketplace");
    setSelectedProductId(id);
    setActiveImage(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const backToMarketplace = () => {
    setView("marketplace");
    setSelectedProductId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!apiReady && (!apiFailed || api.getToken())) {
    return (
      <main className="mx-auto max-w-[680px] px-4 py-12">
        <RequestState loading={!apiFailed} error={apiFailed ? "CampusHub could not connect to the server. Reload to try again." : undefined} retry={() => window.location.reload()} />
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-[#14213d]">
      <header className="sticky top-0 z-40 border-b border-[#e6ebf2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[76px] max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-8 lg:px-10 lg:py-0">
          <button className="flex shrink-0 items-center gap-2.5" onClick={backToMarketplace}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#175cd3] text-white shadow-[0_5px_14px_rgba(23,92,211,.24)]">
              <Icon name="swap" size={21} />
            </span>
            <span className="text-[21px] font-bold tracking-[-0.5px]">Campus<span className="text-[#175cd3]">Hub</span></span>
          </button>
          <span
            title={apiReady ? "已连接后端 /api/v1（认证 + 商品 + 切片三）" : "后端未连接，使用本地演示数据"}
            className={`hidden shrink-0 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] sm:inline ${apiReady ? "border-[#bfe6d3] bg-[#f1fbf6] text-[#19734f]" : "border-[#dfe5ed] bg-[#f7f9fc] text-[#8490a2]"}`}
          >
            {apiReady ? "Backend API" : "Demo data"}
          </span>

          <div className="relative order-3 w-full lg:order-none lg:max-w-[560px] lg:flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[#748096]"><Icon name="search" size={19} /></span>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelectedProductId(null);
                setView("marketplace");
              }}
              className="h-11 w-full rounded-xl border border-[#dfe5ee] bg-[#f8fafc] pl-11 pr-4 text-[14px] outline-none transition focus:border-[#175cd3] focus:bg-white focus:ring-4 focus:ring-[#175cd3]/10"
              placeholder="Search textbooks, electronics, clothing..."
              aria-label="Search products"
            />
          </div>

          <nav className="ml-auto flex items-center gap-1 text-[14px] font-medium">
            {apiReady && user?.id && <button onClick={() => setView("notifications")} className="rounded-lg px-3 py-2 font-bold text-[#175cd3] hover:bg-[#f4f7fb]">Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}</button>}
            {isAdmin && <button onClick={() => { setView("admin"); window.scrollTo({ top: 0 }); }} className="hidden rounded-lg px-4 py-2.5 font-bold text-[#175cd3] transition hover:bg-[#f4f7fb] sm:block">Admin Dashboard</button>}
            {!isAdmin && (<>
            <button onClick={requestCreateListing} className="hidden rounded-lg px-4 py-2.5 text-[#3d4a60] transition hover:bg-[#f4f7fb] hover:text-[#175cd3] sm:block">Sell an item</button>
            <button onClick={openExchanges} className="relative hidden rounded-lg px-4 py-2.5 text-[#3d4a60] transition hover:bg-[#f4f7fb] hover:text-[#175cd3] md:block">My exchanges{!apiReady && unreadCount > 0 && <span className="ml-1.5 inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#175cd3] px-1 text-[10px] font-bold text-white">{unreadCount}</span>}</button>
            <button onClick={openCart} className="relative grid h-11 w-11 place-items-center rounded-xl text-[#26344d] transition hover:bg-[#f2f6fc]" aria-label="Shopping cart">
              <Icon name="cart" size={22} />
              {cart.length > 0 && <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#175cd3] px-1 text-[10px] font-bold text-white">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}
            </button>
            </>)}
            {user ? (
              <div className="relative ml-2">
                <button
                  onClick={() => setAccountMenuOpen((open) => !open)}
                  className="flex h-11 items-center gap-2.5 rounded-xl border border-[#dce4ef] bg-white pl-1.5 pr-3 text-left transition hover:border-[#b9cbe5] hover:bg-[#f8faff]"
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                >
                  <img src={user.avatar} alt="" className="h-8 w-8 rounded-lg object-cover" />
                  <span className="max-w-[105px] truncate text-[12px] font-bold text-[#2e3d54]">{user.nickname}</span>
                  <span className={`text-[#7d899b] transition ${accountMenuOpen ? "-rotate-90" : "rotate-90"}`}><Icon name="chevron" size={14} /></span>
                </button>
                {accountMenuOpen && (
                  <div role="menu" className="absolute right-0 top-[50px] w-64 overflow-hidden rounded-xl border border-[#dfe5ed] bg-white p-1.5 shadow-[0_14px_36px_rgba(30,48,78,.16)]">
                    <div className="border-b border-[#edf0f4] px-3 py-2.5">
                      <p className="truncate text-[11px] font-bold text-[#33435a]">@{user.username}</p>
                      <p className="mt-0.5 truncate text-[10px] text-[#8994a5]">{user.email}</p>
                    </div>
                    {isAdmin && <button role="menuitem" onClick={() => { setView("admin"); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#175cd3] transition hover:bg-[#f1f6fd]"><Icon name="home" size={16} /> Admin Dashboard</button>}
                    {!isAdmin && (<>
                    <button role="menuitem" onClick={() => { setView("profile"); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="user" size={16} /> My Profile</button>
                    <button role="menuitem" onClick={() => { setView("my-listings"); setSelectedProductId(null); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="sparkles" size={16} /> My Listings</button>
                    <button role="menuitem" onClick={() => { setView("orders"); setSelectedProductId(null); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="cart" size={16} /> My Orders</button>
                    <button role="menuitem" onClick={() => { setView("reviews"); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="star" size={16} /> My Reviews</button>
                    <button role="menuitem" onClick={() => openExchanges()} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="swap" size={16} /> My Exchanges{unreadCount > 0 && <span className="ml-auto rounded-full bg-[#175cd3] px-1.5 text-[10px] font-bold text-white">{unreadCount}</span>}</button>
                    <button role="menuitem" onClick={() => openPackages()} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#46566e] transition hover:bg-[#f1f6fd] hover:text-[#175cd3]"><Icon name="book" size={16} /> Exchange Packages</button>
                    </>)}
                    {!isAdmin && bans.some((ban) => ban.userId === user.username) && (
                      <button role="menuitem" onClick={() => { setView("my-appeals"); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#a23c47] transition hover:bg-[#fff3f4]"><Icon name="menu" size={16} /> My Appeals</button>
                    )}
                    {apiReady && user.id && <button role="menuitem" onClick={() => { setView("my-reports"); setAccountMenuOpen(false); }} className="w-full rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold hover:bg-[#f4f7fb]">My Reports</button>}
                    {apiReady ? (
                      <div className="mt-1 border-t border-[#edf0f4] px-3 py-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#19734f]">Backend session</p>
                        <p className="mt-1 text-[10px] leading-4 text-[#6f7e93]">Signed in to the CampusHub backend.</p>
                      </div>
                    ) : (
                    <div className="mt-1 border-t border-[#edf0f4] px-3 py-2.5"><p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8994a5]">Demo accounts (prototype)</p><DemoAccountSwitcher currentId={user.username} onSwitch={switchAccount} />{!isAdmin && <button onClick={() => switchAccount("admin")} className="mt-2 flex w-full items-center gap-2 rounded-xl border border-[#d9c9a4] bg-[#fffbf2] px-2.5 py-1.5 text-left text-[11px] font-bold text-[#7a5a1c] transition hover:border-[#c9a95f]"><Icon name="user" size={14} /> CampusHub Admin (demo mode)</button>}</div>
                    )}
                    <button role="menuitem" onClick={handleLogout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-semibold text-[#9f3540] transition hover:bg-[#fff3f4]"><span className="rotate-180"><Icon name="arrow" size={16} /></span> Log Out</button>
                  </div>
                )}
              </div>
            ) : (
              <button onClick={() => { setPendingAction(null); setView("login"); setAccountMenuOpen(false); window.scrollTo({ top: 0 }); }} className="ml-2 flex h-10 items-center gap-2 rounded-xl bg-[#175cd3] px-4 font-semibold text-white shadow-sm transition hover:bg-[#124eaf]">
                <Icon name="user" size={17} /> Log in
              </button>
            )}
          </nav>
        </div>
      </header>

      {!apiReady && apiFailed && (
        <div className="border-b border-[#f0d9aa] bg-[#fffbf2] px-4 py-2.5 text-center text-[12px] font-semibold text-[#8a6a2c]">
          无法连接后端，当前为本地演示模式；购物车、订单、交换不会写入数据库。请启动后端后刷新页面。
        </div>
      )}

      {apiReady && !isAdmin && user?.status === "RESTRICTED" && <div className="bg-[#fff3f4] px-4 py-3 text-center text-sm text-[#9f3540]">Trading restricted{user.restrictedUntil && ` until ${new Date(user.restrictedUntil).toLocaleString()}`}. <button className="font-bold underline" onClick={() => setView("my-appeals")}>View penalties</button></div>}
      {currentBan && !isAdmin && (
        <div className="border-b border-[#f2c7cb] bg-[#fff5f5] px-4 py-2.5 text-center text-[12px] font-semibold text-[#a4232f]">
          Your account is suspended until {formatDate(currentBan.expiresAt)}. Reason: {currentBan.reason}
          <button onClick={() => { setView("my-appeals"); window.scrollTo({ top: 0 }); }} className="ml-2 underline hover:text-[#7d1a24]">View & appeal</button>
        </div>
      )}

      <Suspense fallback={<main className="mx-auto max-w-[1180px] px-4 py-8"><RequestState loading /></main>}>
      {view === "login" ? (
        <LoginPage onLogin={handleLogin} onRegister={() => setView("register")} onDemoLogin={switchAccount} backendMode={apiReady} />
      ) : view === "register" ? (
        <RegisterPage onRegister={handleRegistration} onLogin={() => setView("login")} backendMode={apiReady} />
      ) : view === "profile" && apiReady && user?.id ? (
        <AccountBackend key={user.id} nickname={user.nickname} avatarUrl={user.avatarUrl} restricted={user.status === "RESTRICTED"} zones={apiZones} selectedZones={user.tradeZoneIds ?? []} onSaved={(me) => setUser(apiUserToUi(me))} onBack={backToMarketplace} />
      ) : view === "profile" && user ? (
        <ProfilePage key={user.username} user={user} onSave={handleProfileSave} onBack={backToMarketplace} />
      ) : view === "cart" ? (
        <CartPage
          lines={cartLines}
          getStock={getAvailableStock}
          onQuantity={updateCartQuantity}
          onRemove={removeCartItem}
          onContinue={backToMarketplace}
          onCheckout={startCheckout}
        />
      ) : view === "checkout" && user ? (
        <CheckoutPage lines={cartLines} onBack={() => setView("cart")} onSubmit={submitOrder} submitting={orderSubmitting} />
      ) : view === "orders" && apiReady && user?.id ? (
        <BackendOrders key={user.id} onBack={backToMarketplace} onOpen={(id) => { setSelectedOrderId(id); setView("order-details"); window.scrollTo({ top: 0 }); }} />
      ) : view === "orders" && user ? (
        <OrdersPage
          orders={orders}
          user={user}
          onView={(id) => { setSelectedOrderId(id); setView("order-details"); window.scrollTo({ top: 0 }); }}
          onBack={backToMarketplace}
        />
      ) : view === "order-details" && user && selectedOrder ? (
        <OrderDetailsPage
          order={selectedOrder}
          user={user}
          now={now}
          onBack={() => setView("orders")}
          onPay={() => setConfirmPaymentId(selectedOrder.id)}
          onCancel={() => cancelOrder(selectedOrder)}
          onExpire={() => expireOrder(selectedOrder)}
          onPickup={(pickupPointId, location) => savePickup(selectedOrder, pickupPointId, location)}
          onHandover={() => markHandedOver(selectedOrder)}
          onConfirmReceipt={() => confirmReceipt(selectedOrder)}
          backendMode={apiReady}
          backendReview={apiReady && selectedOrder.status === "Completed" && <OrderReviews key={`${user.id}:${selectedOrder.id}`} orderId={Number(selectedOrder.id)} />}
          reviewTargets={orderReviewTargets(selectedOrder)}
          onReview={(target) => openReview("order", selectedOrder.id, target)}
          pickupOptions={selectedOrder.tradeZoneId ? pickupPointOptions[selectedOrder.tradeZoneId] : undefined}
        />
      ) : view === "order-details" && apiReady && user?.id ? (
        <main className="mx-auto max-w-[1050px] px-4 py-8"><BackLink label="Back to My Orders" onClick={() => setView("orders")} /><RequestState loading={orderDetail.loading || Boolean(orderDetail.data && !selectedOrder)} error={orderDetail.error ?? (!orderDetail.loading && !orderDetail.data ? "Order unavailable." : undefined)} retry={orderDetail.reload} /></main>
      ) : view === "listing-form" && user ? (
        <ListingFormPage
          product={editingProduct}
          backendMode={apiReady}
          onSubmit={handleListingSubmit}
          onCancel={() => {
            setEditingProductId(null);
            setView(editingProduct ? "my-listings" : "marketplace");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ) : view === "my-listings" && user ? (
        <>
          {apiReady && !listingResults.data ? (
            <main className="mx-auto max-w-[1180px] px-4 py-8"><BackLink label="Back to Marketplace" onClick={backToMarketplace} /><RequestState loading={listingResults.loading} error={listingResults.error} retry={listingResults.reload} /></main>
          ) : (
            <MyListingsPage
              listings={apiReady ? listingResults.data?.items.map((item) => apiItemToProduct(item, user, zoneLabel)) ?? [] : myListings}
              pageControls={apiReady && listingResults.data && user.id ? <PageNav page={listingPage} total={listingResults.data.total} size={listingResults.data.size} setPage={(page) => setListingPosition({ owner: user.id!, page })} /> : undefined}
              onView={openProduct}
              onEdit={openListingEditor}
              onToggleStatus={toggleListingStatus}
              onCreate={requestCreateListing}
              onBack={backToMarketplace}
            />
          )}
        </>
      ) : view === "exchange-proposal" && user && selectedProduct ? (
        <ExchangeProposalPage
          key={selectedProduct.id}
          product={selectedProduct}
          user={user}
          packages={myPackages}
          ownedProducts={ownedProducts}
          reasonFor={blockReason}
          onSubmit={submitProposal}
          onBack={() => { setView("marketplace"); window.scrollTo({ top: 0 }); }}
          onManagePackages={() => openPackages(true)}
        />
      ) : view === "packages" && user ? (
        <ExchangePackagesPage
          packages={myPackages}
          ownedProducts={ownedProducts}
          reasonFor={blockReason}
          onSave={savePackage}
          onDelete={deleteExchangePackage}
          onCreateListing={requestCreateListing}
          onContinue={packagesFromProposal && selectedProduct ? () => { setView("exchange-proposal"); window.scrollTo({ top: 0 }); } : null}
          onBack={backToMarketplace}
        />
      ) : view === "exchanges" && user ? (
        <ExchangeCenterPage
          user={user}
          proposals={proposals}
          notifications={apiReady ? [] : myNotifications}
          now={now}
          onOpen={openExchangeDetails}
          onMarkRead={markNotificationsRead}
          onPackages={() => openPackages()}
          onReset={resetExchangeDemo}
          onSwitch={switchAccount}
          onBack={backToMarketplace}
          backendMode={apiReady}
        />
      ) : view === "exchange-details" && user && selectedExchange && [selectedExchange.senderId, selectedExchange.recipientId].includes(user.username) ? (
        <ExchangeDetailsPage
          key={selectedExchange.id}
          proposal={selectedExchange}
          thread={proposals.filter((item) => item.rootId === selectedExchange.rootId).sort((a, b) => a.version - b.version)}
          user={user}
          now={now}
          busy={exchangeBusy}
          backendMode={apiReady}
          onBack={() => { setView("exchanges"); window.scrollTo({ top: 0 }); }}
          onOpen={openExchangeDetails}
          onAccept={() => acceptProposal(selectedExchange.id)}
          onReject={() => rejectProposal(selectedExchange.id)}
          onCounter={() => { setView("counteroffer"); window.scrollTo({ top: 0 }); }}
          onWithdraw={() => withdrawProposal(selectedExchange.id)}
          onExpireNow={() => expireProposalNow(selectedExchange.id)}
          onSaveLocation={(location) => saveMeetingLocation(selectedExchange.id, location)}
          onConfirm={() => confirmExchange(selectedExchange.id)}
          onCancelExchange={() => cancelExchange(selectedExchange.id)}
          onVerifyCode={() => verifyExchangeCode(selectedExchange.id)}
          reviewTarget={exchangeReviewTarget(selectedExchange)}
          onReview={() => { const target = exchangeReviewTarget(selectedExchange); if (target) openReview("exchange", selectedExchange.id, target); }}
        />
      ) : view === "counteroffer" && user && selectedExchange && selectedExchange.recipientId === user.username && selectedExchange.status === "Pending" ? (
        <CounterofferPage
          key={selectedExchange.id}
          proposal={selectedExchange}
          ownedProducts={ownedProducts}
          theirProducts={marketProducts.filter((product) => product.ownerId === selectedExchange.senderId)}
          reasonFor={blockReason}
          busy={exchangeBusy}
          onSubmit={submitCounteroffer}
          onBack={() => { setView("exchange-details"); window.scrollTo({ top: 0 }); }}
        />
      ) : view === "admin" && apiReady && isAdmin ? (
        <AdminShell backendMode page={adminPage} counts={{ pendingReports: 0, pendingAppeals: 0, activeBans: 0 }} onNavigate={setAdminPage} onExit={backToMarketplace} onSwitch={switchAccount}>
          <Suspense fallback={<RequestState loading />}><AdminBackend key={user?.id} page={adminPage} onNavigate={setAdminPage} /></Suspense>
        </AdminShell>
      ) : view === "admin" && apiReady ? (
        <main className="mx-auto max-w-[1050px] px-4 py-8"><ErrorBox message="Administrator access is required." /></main>
      ) : view === "admin" && isAdmin ? (
        <AdminShell
          page={adminPage}
          counts={{ pendingReports: pendingReportCount, pendingAppeals: pendingAppealCount, activeBans: activeBanCount }}
          onNavigate={setAdminPage}
          onExit={backToMarketplace}
          onSwitch={switchAccount}
        >
          {adminPage === "dashboard" && <AdminDashboardPage userCount={adminDirectory.length} activeListings={activeListingCount} pendingReports={pendingReportCount} bannedCount={activeBanCount} pendingAppeals={pendingAppealCount} audit={auditLog} onNavigate={setAdminPage} />}
          {adminPage === "users" && <AdminUsersPage directory={adminDirectory} bans={bans} appeals={appeals} onBan={banUserAccount} onUnban={unbanUserAccount} onExpireBan={expireBanNow} />}
          {adminPage === "reports" && <AdminReportsPage reports={reports} onResolve={resolveReport} onViewProduct={(id) => { setSelectedProductId(id); setView("marketplace"); window.scrollTo({ top: 0 }); }} />}
          {adminPage === "products" && <AdminProductsPage products={allProducts} reports={reports} onRemove={removeProductByAdmin} onView={(id) => { setSelectedProductId(id); setView("marketplace"); window.scrollTo({ top: 0 }); }} />}
          {adminPage === "penalties" && <AdminPenaltiesPage bans={bans} appeals={appeals} onExpireBan={expireBanNow} />}
          {adminPage === "appeals" && <AdminAppealsPage appeals={appeals} bans={bans} onDecide={decideAppeal} />}
          {adminPage === "audit" && <AdminAuditPage audit={auditLog} />}
        </AdminShell>
      ) : view === "my-reports" && apiReady && user?.id ? (
        <MyReports key={user.id} onBack={backToMarketplace} />
      ) : view === "my-appeals" && apiReady && user?.id ? (
        <MyStanding key={user.id} onBack={backToMarketplace} />
      ) : view === "my-appeals" && user ? (
        <MyAppealsPage user={user} bans={bans} appeals={appeals} onSubmit={submitAppeal} onBack={backToMarketplace} />
      ) : view === "notifications" && apiReady && user?.id ? (
        <NotificationCenter key={user.id} onBack={backToMarketplace} onRead={() => refreshNotifications((value) => value + 1)} />
      ) : view === "reviews" && apiReady && user?.id ? (
        <ReceivedReviews key={user.id} onBack={backToMarketplace} />
      ) : view === "reviews" && user ? (
        <MyReviewsPage
          user={user}
          reviews={reviews}
          onOpenTransaction={(type, id) => {
            if (type === "order") {
              if (!orders.some((order) => order.id === id)) { showNotice("That order is no longer available."); return; }
              setSelectedOrderId(id);
              setView("order-details");
            } else {
              if (!proposals.some((proposal) => proposal.id === id)) { showNotice("That exchange is no longer available."); return; }
              openExchangeDetails(id);
            }
            window.scrollTo({ top: 0 });
          }}
          onBack={backToMarketplace}
        />
      ) : view === "review-form" && user && reviewContext ? (
        <ReviewFormPage
          context={reviewContext}
          onSubmit={submitReview}
          onBack={() => { setReviewTarget(null); setView(reviewContext.transactionType === "order" ? "order-details" : "exchange-details"); window.scrollTo({ top: 0 }); }}
        />
      ) : view === "seller-profile" && apiReady && viewedSellerName && /^\d+$/.test(viewedSellerName) ? (
        <PublicSeller key={viewedSellerName} sellerId={Number(viewedSellerName)} onBack={backToMarketplace} onItem={openProduct} />
      ) : view === "seller-profile" && viewedSeller ? (
        <SellerProfilePage
          seller={viewedSeller.seller}
          sellerId={viewedSeller.ownerId ?? slugId(viewedSeller.seller.name)}
          reviews={reviews}
          listings={marketProducts.filter((product) => product.seller.name === viewedSeller.seller.name && (product.status ?? "Active") === "Active" && product.quantity > 0)}
          isOwn={Boolean(user && viewedSeller.ownerId === user.username)}
          onOpen={openProduct}
          onBack={() => { setView("marketplace"); window.scrollTo({ top: 0 }); }}
        />
      ) : apiReady && selectedProductId && (productDetail.loading || productDetail.error || !selectedProduct) ? (
        <main className="mx-auto max-w-[1050px] px-4 py-8">
          <BackLink label="Back to Marketplace" onClick={backToMarketplace} />
          <RequestState loading={productDetail.loading || Boolean(productDetail.data && !selectedProduct)} error={productDetail.error ?? (!productDetail.loading && !productDetail.data ? "Item unavailable." : undefined)} retry={productDetail.reload} />
        </main>
      ) : selectedProduct ? (
        <>
        <ProductDetails
          product={selectedProduct}
          activeImage={activeImage}
          setActiveImage={setActiveImage}
          inCart={cart.some((item) => item.productId === selectedProduct.id)}
          onAddToCart={() => requestProtectedAction("cart", selectedProduct.id)}
          onExchange={() => requestProtectedAction("exchange", selectedProduct.id)}
          onBack={backToMarketplace}
          matchedItems={matchedItems}
          isOwn={Boolean(user && selectedProduct.ownerId === user.username)}
          distanceLabel={distanceLabel}
          reputation={selectedSellerReputation}
          canReport={Boolean(user && !isAdmin && selectedProduct.ownerId !== user.username && selectedProduct.status !== "Removed")}
          onReport={() => setReportingProduct(selectedProduct)}
          onViewSeller={() => { setViewedSellerName(apiReady && selectedProduct.sellerId ? String(selectedProduct.sellerId) : selectedProduct.seller.name); setView("seller-profile"); window.scrollTo({ top: 0 }); }}
        />
        {apiReady && user?.id && (isAdmin || selectedProduct.sellerId === user.id) && <div className="mx-auto max-w-[1440px] px-4 pb-8 sm:px-6 lg:px-10"><OccupationDetails key={selectedProduct.id} itemId={selectedProduct.id} /></div>}
        </>
      ) : (
      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 sm:px-6 lg:px-10">
        <section className="relative mb-8 overflow-hidden rounded-[24px] bg-[#0e397f] px-10 py-9 text-white shadow-[0_12px_36px_rgba(25,67,125,.13)]">
          <div className="absolute -right-16 -top-32 h-80 w-80 rounded-full border-[46px] border-white/[0.06]" />
          <div className="absolute right-48 top-4 h-36 w-36 rounded-full bg-[#4b93ff]/20 blur-2xl" />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
            <div>
              <div className="mb-3 flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-[#a9caff]">
                <span className="h-px w-7 bg-[#72a7f5]" /> Your campus marketplace
              </div>
              <h1 className="max-w-[620px] text-[34px] font-bold leading-[1.15] tracking-[-1.1px]">Good finds. Better prices.<br />Right here on campus.</h1>
              <p className="mt-3 text-[15px] text-[#d3e2f8]">Buy what you need or exchange what you have with students nearby.</p>
            </div>
            <div className="flex items-center gap-8 rounded-2xl border border-white/10 bg-white/[0.08] px-6 py-4 backdrop-blur-sm">
              <div><div className="text-2xl font-bold">{marketProducts.filter((product) => (product.status ?? "Active") === "Active").length}</div><div className="mt-0.5 text-xs text-[#bed4f4]">items listed</div></div>
              <div className="h-9 w-px bg-white/15" />
              <div><div className="text-2xl font-bold">{orders.filter((order) => order.status === "Completed").length + proposals.filter((proposal) => proposal.status === "Completed").length}</div><div className="mt-0.5 text-xs text-[#bed4f4]">transactions completed</div></div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[238px_minmax(0,1fr)]">
          <aside>
            <div className="sticky top-[100px] rounded-2xl border border-[#e3e8f0] bg-white p-4 shadow-[0_4px_18px_rgba(28,46,77,.04)]">
              <div className="mb-3 flex items-center justify-between px-2">
                <h2 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#6e7a8e]">Categories</h2>
                <Icon name="menu" size={16} />
              </div>
              <div className="space-y-1">
                {categories.map((category) => (
                  <button
                    key={category.name}
                    onClick={() => setActiveCategory(category.name)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition ${activeCategory === category.name ? "bg-[#eaf2ff] font-semibold text-[#175cd3]" : "text-[#46536a] hover:bg-[#f6f8fb]"}`}
                  >
                    <Icon name={category.icon} size={18} />
                    <span className="flex-1">{category.name}</span>
                    <span className={`text-[11px] ${activeCategory === category.name ? "text-[#175cd3]" : "text-[#9aa4b3]"}`}>{categoryCounts[category.name] ?? 0}</span>
                  </button>
                ))}
              </div>

              <div className="my-5 h-px bg-[#edf0f4]" />
              <h2 className="mb-3 px-2 text-[13px] font-bold uppercase tracking-[0.08em] text-[#6e7a8e]">Campus location</h2>
              <div className="space-y-2.5 px-2">
                {campuses.map((item) => (
                  <label key={item} className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#46536a]">
                    <input type="radio" name="campus" checked={campus === item} onChange={() => setCampus(item)} className="h-4 w-4 accent-[#175cd3]" />
                    <span className="flex-1">{item}</span>
                    {item !== "All campuses" && <span className="text-[10px] text-[#9aa4b3]">{formatDistance(areaDistance(refArea, item))}</span>}
                  </label>
                ))}
              </div>

              <div className="my-5 h-px bg-[#edf0f4]" />
              <h2 className="mb-3 px-2 text-[13px] font-bold uppercase tracking-[0.08em] text-[#6e7a8e]">Distance</h2>
              <div className="space-y-3 px-2">
                <label className="block text-[11px] font-semibold text-[#6e7a8e]">Measure from
                  <select value={refArea} onChange={(event) => setRefArea(event.target.value)} className="mt-1.5 h-9 w-full rounded-lg border border-[#dfe5ed] bg-white px-2 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]">{tradingAreas.map((area) => <option key={area}>{area}</option>)}</select>
                </label>
                <label className="block text-[11px] font-semibold text-[#6e7a8e]">Distance range
                  <select value={maxDistance} onChange={(event) => setMaxDistance(event.target.value)} className="mt-1.5 h-9 w-full rounded-lg border border-[#dfe5ed] bg-white px-2 text-[12px] font-medium text-[#334158] outline-none focus:border-[#175cd3]">{Object.keys(distanceRanges).map((range) => <option key={range}>{range}</option>)}</select>
                </label>
                <p className="text-[10px] leading-4 text-[#9aa4b3]">Estimated distances between public campus and community areas. No GPS or addresses are used.</p>
              </div>

              <div className="mt-6 rounded-xl bg-[#f1f6ff] p-4">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-[#175cd3] shadow-sm"><Icon name="swap" size={17} /></span>
                <p className="mt-3 text-[13px] font-semibold text-[#18345f]">Have something to trade?</p>
                <p className="mt-1 text-[11px] leading-5 text-[#6c7c95]">List it free and find your next great exchange.</p>
                <button onClick={requestCreateListing} className="mt-3 flex items-center gap-1.5 text-[12px] font-bold text-[#175cd3]">List an item <Icon name="arrow" size={14} /></button>
              </div>
            </div>
          </aside>

          <section>
            <div className="mb-5 flex items-end justify-between">
              <div>
                <p className="mb-1 text-[12px] font-semibold text-[#175cd3]">EXPLORE THE MARKETPLACE</p>
                <h2 className="text-[25px] font-bold tracking-[-0.5px] text-[#17233a]">{activeCategory === "All items" ? "Fresh finds near you" : activeCategory}</h2>
                <p className="mt-1 text-[13px] text-[#7c8799]">{apiReady ? market.data?.total ?? 0 : visibleProducts.length} items available for pickup on campus{(sort === "Nearest distance" || maxDistance !== "Any distance") && ` · measured from ${refArea}`}</p>
              </div>
              <label className="flex items-center gap-2 text-[12px] text-[#718096]">
                Sort by
                <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 rounded-xl border border-[#dfe5ed] bg-white px-3 pr-8 text-[13px] font-medium text-[#334158] outline-none focus:border-[#175cd3]">
                  <option>Newest first</option>
                  <option>Price: low to high</option>
                  <option>Price: high to low</option>
                  <option>Nearest distance</option>
                </select>
              </label>
            </div>

            {apiReady && (market.loading || market.error) ? <RequestState loading={market.loading} error={market.error} retry={market.reload} /> : visibleProducts.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleProducts.map((product) => (
                  <article
                    key={product.id}
                    onClick={() => openProduct(product.id)}
                    onKeyDown={(event) => {
                      if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) openProduct(product.id);
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`View details for ${product.title}`}
                    className="group cursor-pointer overflow-hidden rounded-2xl border border-[#e2e7ef] bg-white shadow-[0_3px_14px_rgba(31,48,77,.04)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(31,48,77,.11)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#175cd3]"
                  >
                    <div className="relative h-[196px] overflow-hidden bg-[#eef1f5]">
                      <img src={product.image} alt={product.alt} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.035]" />
                      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#315078] shadow-sm backdrop-blur">{product.condition}</span>
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleFavorite(product.id);
                        }}
                        className={`absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/95 shadow-sm transition hover:scale-105 ${favorites.includes(product.id) ? "text-[#e54866]" : "text-[#536177]"}`}
                        aria-label={`Favorite ${product.title}`}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill={favorites.includes(product.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
                      </button>
                    </div>
                    <div className="p-4">
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <h3 className="min-h-10 text-[15px] font-semibold leading-5 text-[#1d293d] transition group-hover:text-[#175cd3]">{product.title}</h3>
                        <p className="whitespace-nowrap text-[19px] font-bold tracking-[-0.3px] text-[#175cd3]">{formatCny(product.price)}</p>
                      </div>
                      <div className="flex items-center justify-between border-b border-[#edf0f4] pb-3 text-[11px] text-[#7b8799]">
                        <span className="flex items-center gap-1"><Icon name="location" size={14} />{product.location} · {formatDistance(areaDistance(refArea, product.location))}</span>
                        <span>{product.posted}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-[0.8fr_1.2fr] gap-2">
                        <button onClick={(event) => { event.stopPropagation(); requestProtectedAction("cart", product.id); }} className="h-9 rounded-lg bg-[#175cd3] text-[12px] font-bold text-white transition hover:bg-[#124eaf]">{cart.some((item) => item.productId === product.id) ? "In cart" : "Buy"}</button>
                        <button disabled={product.seller.exchangeEnabled === false || Boolean(product.ownerId && product.ownerId === user?.username)} onClick={(event) => { event.stopPropagation(); requestProtectedAction("exchange", product.id); }} className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#cfd9e8] text-[11px] font-semibold text-[#315078] transition hover:border-[#175cd3] hover:bg-[#f3f7fd] hover:text-[#175cd3] disabled:cursor-not-allowed disabled:border-[#e1e5eb] disabled:bg-[#f5f6f8] disabled:text-[#9aa5b4]"><Icon name="swap" size={14} /> {product.ownerId && product.ownerId === user?.username ? "Your item" : product.seller.exchangeEnabled === false ? "Not exchanging" : "Propose exchange"}</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid min-h-[420px] place-items-center rounded-2xl border border-dashed border-[#ccd5e2] bg-white text-center">
                <div>
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#edf4ff] text-[#175cd3]"><Icon name="search" size={22} /></span>
                  <h3 className="mt-4 font-semibold">No items found</h3>
                  <p className="mt-1 text-sm text-[#7c8799]">Try changing your search or filters.</p>
                  <button onClick={() => { setQuery(""); setCampus("All campuses"); setActiveCategory("All items"); setMaxDistance("Any distance"); }} className="mt-4 text-sm font-semibold text-[#175cd3]">Clear all filters</button>
                </div>
              </div>
            )}
            {apiReady && market.data && <PageNav page={marketPage} setPage={(page) => setMarketPosition({ filter: marketFilter, page })} total={market.data.total} size={market.data.size} />}
          </section>
        </div>
      </main>
      )}

      </Suspense>

      {confirmPaymentId && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setConfirmPaymentId(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="payment-title" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[440px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#eaf2ff] text-[#175cd3]"><Icon name="check" size={20} /></span>
            <h2 id="payment-title" className="mt-4 text-[19px] font-bold text-[#202f46]">Simulate payment?</h2>
            <p className="mt-2 text-[12px] leading-6 text-[#6f7d91]">This is a university project prototype. No real money will be charged, and no payment information is collected.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setConfirmPaymentId(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] hover:bg-[#f6f8fb]">Go Back</button>
              <button onClick={completePayment} className="h-10 rounded-xl bg-[#175cd3] px-5 text-[11px] font-bold text-white hover:bg-[#124eaf]">Confirm Simulation</button>
            </div>
          </section>
        </div>
      )}

      {confirmDelist && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101828]/45 px-6 backdrop-blur-[2px]" role="presentation" onMouseDown={() => setConfirmDelist(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="delist-title" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-[430px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_24px_70px_rgba(16,24,40,.24)]">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#fff0f1] text-[#ad3e49]"><span className="text-xl font-bold">!</span></span>
            <h2 id="delist-title" className="mt-4 text-[19px] font-bold text-[#202f46]">Delist this item?</h2>
            <p className="mt-2 text-[12px] leading-6 text-[#6f7d91]"><span className="font-semibold text-[#394a62]">{confirmDelist.title}</span> will disappear from public marketplace results. It will remain in My Listings, where you can relist it at any time.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setConfirmDelist(null)} className="h-10 rounded-xl border border-[#d5dde8] px-4 text-[11px] font-bold text-[#5f6e82] transition hover:bg-[#f6f8fb]">Keep Active</button>
              <button onClick={completeDelist} className="h-10 rounded-xl bg-[#a83c47] px-5 text-[11px] font-bold text-white transition hover:bg-[#8f303a]">Delist Item</button>
            </div>
          </section>
        </div>
      )}

      {reportingProduct && user && (
        <ReportProductModal backendMode={apiReady} product={reportingProduct} onSubmit={submitProductReport} onClose={() => setReportingProduct(null)} />
      )}

      {notice && (
        <div className="fixed bottom-7 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-[#14213d] px-5 py-3 text-[13px] font-medium text-white shadow-2xl">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#3dc895]"><Icon name="check" size={13} /></span>
          {notice}
        </div>
      )}
    </div>
  );
}
