import { useState, useEffect, FormEvent, useRef, ChangeEvent, lazy, Suspense } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { 
  Compass, 
  MapPin, 
  ArrowRight, 
  Star, 
  Sliders, 
  BookOpen, 
  Clock, 
  ShieldCheck, 
  Instagram, 
  Mail, 
  CheckCircle2, 
  Eye, 
  Sparkles, 
  ChevronRight, 
  Atom, 
  User, 
  Droplet,
  X,
  Linkedin,
  Twitter,
  Flower2,
  Trees,
  Play,
  Truck,
  Image as ImageIcon,
  Upload,
  Link2,
  Heart,
  ArrowUpDown,
  GitCompareArrows
} from 'lucide-react';
import { PRODUCTS, BLOG_ARTICLES, PRE_SEEDED_REVIEWS, DEFAULT_FAQS } from './data/mockData';
import { Product, CartItem, Review, BlogArticle, Order, Coupon, SiteSettings, UserAccount, Collection, Founder, FAQItem, getEmbedVideoUrl, isEmbedIframe, extractYouTubeId } from './types';
import Header from "./components/Header";
import ProductDetailsModal from "./components/ProductDetailsModal";
import CartDrawer from "./components/CartDrawer";
import Logo from "./components/Logo";
import { motion, AnimatePresence } from "motion/react";
import { db, withTimeout, ensureAdminAuth } from './config/firebase';
import { doc, setDoc, onSnapshot, collection, deleteDoc, writeBatch, getDocs } from 'firebase/firestore';
import Tilt3DCard from './components/Tilt3DCard';
import ShopByNotes from './components/ShopByNotes';
import ImpactNumbers from './components/ImpactNumbers';
import FaqSection from './components/FaqSection';
import CategorySlider from './components/CategorySlider';
import SandalwoodRitual from './components/SandalwoodRitual';
import { uploadVideoFile } from './utils/mediaUpload';
import { compressImageFile, estimateJsonBytes, MAX_FIRESTORE_DOC_BYTES } from './utils/imageCompress';

// Lazy-loaded routes, heavy experiential modals, and 3D scenes (reduces initial JS bundle by >1.5MB for fast mobile LCP)
const ProductPage = lazy(() => import("./pages/ProductPage"));
const OurStoryPage = lazy(() => import("./pages/OurStoryPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const AdminHub = lazy(() => import("./components/AdminHub"));
const OrderTracker = lazy(() => import("./components/OrderTracker"));
const UserLoungeModal = lazy(() => import("./components/UserLoungeModal"));
const ThreeDistilleryLab = lazy(() => import("./components/ThreeDistilleryLab").then(m => ({ default: m.ThreeDistilleryLab })));
const ScentFinderQuiz = lazy(() => import("./components/ScentFinderQuiz"));
const LayeringSalon = lazy(() => import("./components/LayeringSalon"));
const CustomBlendLab = lazy(() => import("./components/CustomBlendLab"));
const CompareFragrancesModal = lazy(() => import("./components/CompareFragrancesModal"));

export const DEFAULT_COLLECTIONS: Collection[] = [
  {
    id: "Authentic Indian Attars",
    name: "Authentic Indian Attars",
    tag: "Copper Still Hydro-Distilled",
    icon: "🏺",
    image: "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=800",
    count: "7 Blends",
    isBold: false
  },
  {
    id: "Eau De Parfum",
    name: "Eau De Parfum",
    tag: "Fine Luminous Mists",
    icon: "🧪",
    image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800",
    count: "4 Creations",
    isBold: false
  },
  {
    id: "Modern Attars",
    name: "Modern Attars",
    tag: "Next-Gen Scent Profiles",
    icon: "🌸",
    image: "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&q=80&w=800",
    count: "5 Blends",
    isBold: true
  },
  {
    id: "Indian Artisanal fragrances",
    name: "Indian Artisanal fragrances",
    tag: "Small-Batch Masterpieces",
    icon: "⚜️",
    image: "https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&q=80&w=800",
    count: "4 Signatures",
    isBold: true
  },
  
  {
    id: "Ruh / Absolute Oil",
    name: "Ruh | Absolute Oils",
    tag: "Pure Uncut Extracts",
    icon: "💧",
    image: "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=800",
    count: "Sacred Absolutes",
    isBold: false
  }
];

export const mergeWithDefaultCollections = (list: Collection[]): Collection[] => {
  if (!Array.isArray(list) || list.length === 0) return DEFAULT_COLLECTIONS;
  const valid = list.filter((c): c is Collection => Boolean(c && typeof c === "object" && c.id && c.name));
  if (valid.length === 0) return DEFAULT_COLLECTIONS;
  return valid.map(c => {
    if (c.image && (c.image.includes("photo-1595151830531-2974eb3a13d7") || c.image.includes("1595151830531"))) {
      return { ...c, image: "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=800" };
    }
    return c;
  });
};

export function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (e) {}
    return null;
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch (e) {}
  },
  removeItem: (key: string): void => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
  }
};

export function normalizeProduct(raw: any, fallbackId?: string): Product | null {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : (fallbackId || "");
  if (!id) return null;
  if (typeof raw.name !== "string" || !raw.name.trim()) {
    const defaultMatch = PRODUCTS.find((p) => p.id === id);
    return defaultMatch ? normalizeProduct(defaultMatch, id) : null;
  }
  const price = Number(raw.price) || 0;
  const salePrice = Number(raw.salePrice ?? price) || 0;
  const size = typeof raw.size === "string" ? raw.size : "";

  let variants = Array.isArray(raw.variants) ? raw.variants.filter((v: any) => v && typeof v === "object") : [];
  if (variants.length === 0) {
    if (size.includes('12 ml')) {
      variants = [
        { size: '12ML Roll On', price, salePrice },
        { size: '6ML Roll On', price: Math.round(price * 0.55), salePrice: Math.round(salePrice * 0.55) },
        { size: '3ML Roll On', price: Math.round(price * 0.3), salePrice: Math.round(salePrice * 0.3) },
      ];
    } else if (size.includes('50 ml')) {
      variants = [
        { size: '50ML Spray', price, salePrice },
        { size: '10ML Travel Spray', price: Math.round(price * 0.25), salePrice: Math.round(salePrice * 0.25) },
      ];
    } else {
      variants = [{ size: size || 'Standard', price, salePrice }];
    }
  }

  return {
    ...raw,
    id,
    name: typeof raw.name === "string" ? raw.name : "",
    tagline: typeof raw.tagline === "string" ? raw.tagline : "",
    category: typeof raw.category === "string" ? raw.category : "",
    description: typeof raw.description === "string" ? raw.description : "",
    story: typeof raw.story === "string" ? raw.story : "",
    size,
    image: typeof raw.image === "string" ? raw.image : "",
    price,
    salePrice,
    rating: Number(raw.rating) || 5,
    reviewsCount: Number(raw.reviewsCount) || 0,
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients.filter((x: any) => typeof x === "string") : [],
    galleryImages: Array.isArray(raw.galleryImages) ? raw.galleryImages : [],
    notes: {
      top: Array.isArray(raw.notes?.top) ? raw.notes.top.filter((x: any) => typeof x === "string") : [],
      heart: Array.isArray(raw.notes?.heart) ? raw.notes.heart.filter((x: any) => typeof x === "string") : [],
      base: Array.isArray(raw.notes?.base) ? raw.notes.base.filter((x: any) => typeof x === "string") : [],
    },
    variants,
  } as Product;
}

export function cleanForFirestore<T>(data: T): T {
  if (data === undefined || data === null) {
    return null as unknown as T;
  }
  return JSON.parse(JSON.stringify(data, (_, value) => {
    if (value === undefined) return null;
    return value;
  }));
}

export default function App() {
  // Initialization guards for Firestore setup
  const initPendingRef = useRef<Record<string, boolean>>({});

  // Write lock to prevent onSnapshot from overwriting state during active admin writes
  const writeLockRef = useRef<Record<string, boolean>>({});

  // Refs that always hold the latest state values (for stale closure avoidance)
  const productsRef = useRef<Product[]>([]);
  const blogArticlesRef = useRef<BlogArticle[]>([]);
  const couponsRef = useRef<Coupon[]>([]);
  const reviewsRef = useRef<Review[]>([]);
  const ordersRef = useRef<Order[]>([]);
  const usersRef = useRef<UserAccount[]>([]);
  
  // NEW REFS for settings to prevent stale closures
  const siteSettingsRef = useRef<SiteSettings>({} as SiteSettings);
  const foundersRef = useRef<Founder[]>([]);
  const collectionsRef = useRef<Collection[]>([]);
  const coverPhotoRef = useRef<string>("");
  const heroVideoUrlRef = useRef<string>("");
  // Full-screen editorial brand splash loader
  const [isSplashLoading, setIsSplashLoading] = useState(true);
  const [firestorePermissionError, setFirestorePermissionError] = useState(false);

  // Floating Rich Notification Toasts
  const [toasts, setToasts] = useState<{ id: string; message: string; type: string }[]>([]);
  const showToast = (message: string, type = "success") => {
    const id = Math.random().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  // Core State
  const navigate = useNavigate();
  const location = useLocation();
  const [activeSection, setActiveSection] = useState("hero");
  const [activeShelfTab, setActiveShelfTab] = useState<string>("all");
  const [productSortBy, setProductSortBy] = useState<"featured" | "price-asc" | "price-desc" | "rating">("featured");
  const [priceFilter, setPriceFilter] = useState<"all" | "under-500" | "500-1200" | "over-1200" | "wishlist">("all");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    const parsed = safeJsonParse<string[]>(safeStorage.getItem("ruh-recently-viewed"), []);
    return Array.isArray(parsed) ? parsed : [];
  });

  // Dynamic Products collection
  const [products, setProducts] = useState<Product[]>(() => {
    const cached = safeStorage.getItem("ruh-products");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed
            .map((item) => normalizeProduct(item))
            .filter((p): p is Product => p !== null);
          if (normalized.length > 0) return normalized;
        }
      } catch (e) {
        // Fall through to defaults
      }
    }
    return PRODUCTS;
  });

  useEffect(() => {
    safeStorage.setItem("ruh-products", JSON.stringify(products));
  }, [products]);

  // Automatically sync cart item details when products database is changed or customized
  useEffect(() => {
    setCart((prevCart) => {
      let isChanged = false;
      const updated = prevCart.map((item) => {
        const latestProduct = products.find((p) => p.id === item.product.id);
        if (latestProduct) {
          if (JSON.stringify(item.product) !== JSON.stringify(latestProduct)) {
            isChanged = true;
            return { ...item, product: latestProduct };
          }
        }
        return item;
      }).filter((item) => {
        const isCustom = item.product.image === "custom_blend_flask";
        const exists = isCustom || products.some((p) => p.id === item.product.id);
        if (!exists) {
          isChanged = true;
        }
        return exists;
      });
      return isChanged ? updated : prevCart;
    });

    setSelectedProduct((prevSelected) => {
      if (!prevSelected) return null;
      const latestSelected = products.find((p) => p.id === prevSelected.id);
      return latestSelected || null;
    });
  }, [products]);

  // Dynamic Collections/Categories with working default luxury images
  const [collections, setCollections] = useState<Collection[]>(() => {
    const cached = safeStorage.getItem("ruh-collections");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeWithDefaultCollections(parsed);
        }
      } catch (e) {
        // Fallback default
      }
    }
    return DEFAULT_COLLECTIONS;
  });

  useEffect(() => {
    safeStorage.setItem("ruh-collections", JSON.stringify(collections));
  }, [collections]);

  // ---------- FAQ STATE & SYNC ----------
  const [faqs, setFaqs] = useState<FAQItem[]>(
    () => {
      const cached = safeStorage.getItem("ruh-faqs");
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        } catch {}
      }
      // fallback to default FAQs from mock data
      return DEFAULT_FAQS;
    }
  );

  // Persist FAQs to localStorage
  useEffect(() => {
    safeStorage.setItem("ruh-faqs", JSON.stringify(faqs));
  }, [faqs]);

  // Firestore live sync for FAQs
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "faqs"),
      async (snap) => {
        if (!snap.empty) {
          if (writeLockRef.current["faqs"]) return;
          const list: FAQItem[] = [];
          snap.forEach((d) => {
            const raw = d.data() as FAQItem;
            if (raw && typeof raw === "object") {
              list.push({ ...raw, id: raw.id || d.id });
            }
          });
          if (list.length > 0) setFaqs(list);
        } else {
          // Only auto-seed defaults when authenticated as admin
          if (!isAdminLoggedInRef.current || initPendingRef.current["faqs"]) return;
          initPendingRef.current["faqs"] = true;
          try {
            await ensureAdminAuth();
            const batch = writeBatch(db);
            for (const f of DEFAULT_FAQS) {
              batch.set(doc(db, "faqs", f.id), f);
            }
            await withTimeout(batch.commit());
          } catch (e) {
            console.error("Error initializing FAQs:", e);
            initPendingRef.current["faqs"] = false;
          }
        }
      },
      (err) => handleFirestoreError("faqs", err)
    );

    return () => unsubscribe();
  }, []);

  // Update function for FAQs
  const updateFaqs = async (
    newVal: FAQItem[] | ((prev: FAQItem[]) => FAQItem[])
  ) => {
    const sanitized = cleanForFirestore(
      typeof newVal === "function" ? newVal(faqs) : newVal
    );
    setFaqs(sanitized);
    safeStorage.setItem("ruh-faqs", JSON.stringify(sanitized));
    writeLockRef.current["faqs"] = true;
    try {
      await ensureAdminAuth();
      const batch = writeBatch(db);
      // delete existing docs
      const snap = await getDocs(collection(db, "faqs"));
      snap.forEach((docSnap) => batch.delete(docSnap.ref));
      // write new list
      sanitized.forEach((f) => batch.set(doc(db, "faqs", f.id), f));
      await withTimeout(batch.commit());
    } catch (e) {
      console.error("Error updating FAQs:", e);
      handleFirestoreWriteCatch(e, "faqs");
    } finally {
      setTimeout(() => (writeLockRef.current["faqs"] = false), 500);
    }
  };

  // Dynamic Cover Hero Graphic (Optimized for instant mobile LCP)
  const [coverPhoto, setCoverPhoto] = useState<string>(() => {
    const cached = safeStorage.getItem("ruh-cover-photo");
    if (cached && !cached.includes("traditional_degh_distillation_pots_1781437229236.jpg")) {
      return cached;
    }
    return "/images/hero_cover_optimized.jpg";
  });

  useEffect(() => {
    safeStorage.setItem("ruh-cover-photo", coverPhoto);
  }, [coverPhoto]);

  // Dynamic Hero Video URL
  const [heroVideoUrl, setHeroVideoUrl] = useState<string>(() => {
    const cached = safeStorage.getItem("ruh-hero-video-url");
    return cached || "https://player.vimeo.com/external/435674703.sd.mp4?s=7fdf186213cefada19cfcaf004602f37c37fa9b2&profile_id=165&oauth2_token_id=57447761";
  });

  useEffect(() => {
    safeStorage.setItem("ruh-hero-video-url", heroVideoUrl);
  }, [heroVideoUrl]);

  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const heroContainerRef = useRef<HTMLElement>(null);
  const [ambientIframeDims, setAmbientIframeDims] = useState<{ width: string; height: string }>({
    width: "100%",
    height: "100%"
  });

  // Dynamically calculate ambient iframe dimensions to guarantee 100% full cover without letterbox or black bars
  useEffect(() => {
    const updateDimensions = () => {
      const el = heroContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const containerWidth = rect.width || window.innerWidth;
      const containerHeight = rect.height || 440;
      const containerAspect = containerWidth / containerHeight;
      const videoAspect = 16 / 9; // 1.77778

      // Add 8% safety margin so sub-pixel rounding or browser zoom never reveals borders
      const safetyScale = 1.08;

      if (containerAspect < videoAspect) {
        // Container is taller than 16:9 (portrait mobile and tablet devices)
        // Scale width based on container height so 100% of height is covered
        const targetHeight = Math.ceil(containerHeight * safetyScale);
        const targetWidth = Math.ceil(targetHeight * videoAspect);
        setAmbientIframeDims({
          width: `${targetWidth}px`,
          height: `${targetHeight}px`
        });
      } else {
        // Container is wider than 16:9 (widescreen desktop screens)
        // Scale height based on container width so 100% of width is covered
        const targetWidth = Math.ceil(containerWidth * safetyScale);
        const targetHeight = Math.ceil(targetWidth / videoAspect);
        setAmbientIframeDims({
          width: `${targetWidth}px`,
          height: `${targetHeight}px`
        });
      }
    };

    updateDimensions();
    window.addEventListener("resize", updateDimensions, { passive: true });
    window.addEventListener("orientationchange", updateDimensions, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && heroContainerRef.current) {
      observer = new ResizeObserver(() => updateDimensions());
      observer.observe(heroContainerRef.current);
    }

    return () => {
      window.removeEventListener("resize", updateDimensions);
      window.removeEventListener("orientationchange", updateDimensions);
      if (observer) observer.disconnect();
    };
  }, [heroVideoUrl]);

  // Guarantee that whenever the heroVideoUrl or heroMode updates, the video element is unmuted, playsInline and played successfully
  useEffect(() => {
    const videoEl = heroVideoRef.current;
    if (!videoEl) return;
    videoEl.defaultMuted = true;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute("playsinline", "true");
    videoEl.setAttribute("webkit-playsinline", "true");
    videoEl.setAttribute("x5-playsinline", "true");
    videoEl.setAttribute("x5-video-player-type", "h5-page");
    videoEl.setAttribute("controlslist", "nodownload nofullscreen noremoteplayback");
    videoEl.controls = false;
    try {
      videoEl.load();
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          console.warn("Autoplay prevention caught:", err);
        });
      }
    } catch (e) {
      console.warn("Error playing video:", e);
    }

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              videoEl.play().catch(() => {});
            } else {
              videoEl.pause();
            }
          });
        },
        { threshold: 0.15 }
      );
      observer.observe(videoEl);
      return () => observer.disconnect();
    }
  }, [heroVideoUrl]);

  // Dynamic leadership profiles with default social handles
  const [founders, setFounders] = useState<Founder[]>(() => {
    const cached = safeStorage.getItem("ruh-founders");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch (e) {
        // Fall through
      }
    }
    return [
      {
        id: "vimal",
        name: "Vimal Singh",
        role: "FOUNDER & HEAD PERFUMER",
        bio: "Deeply passionate about reviving traditional Indian hydro-distillation methods (Degh-Bhapka). Vimal spends months in the Kannauj flower belts ensuring our extracts remain uncompromised.",
        image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=600",
        linkedin: "https://linkedin.com/in/vimalsingh-ruh",
        instagram: "https://instagram.com/vimalsingh.ruh",
        twitter: "https://twitter.com/vimalsingh_ruh"
      },
      {
        id: "aditya",
        name: "Aditya Singh",
        role: "CO-FOUNDER & CHIEF EXPLORER",
        bio: "Aditya spearheads our wilderness sourcing expeditions. From trekking into Assam's agarwood jungles to securing sustainable cardamom contracts with local co-operatives in Wayanad.",
        image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=600",
        linkedin: "https://linkedin.com/in/adityasingh-ruh",
        instagram: "https://instagram.com/adityasingh.ruh",
        twitter: "https://twitter.com/adityasingh_ruh"
      }
    ];
  });

  useEffect(() => {
    safeStorage.setItem("ruh-founders", JSON.stringify(founders));
  }, [founders]);

  // Dynamic site textual configuration settings
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    const cached = safeStorage.getItem("ruh-site-settings");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.heroHeadline) {
          return parsed;
        }
      } catch (e) {
        // Fall through
      }
    }
    return {
      contactPhone: "+91 91167 11413",
      contactEmail: "support@ruhimperium.com",
      contactAddress: "Ruh Imperium Luxury Ateliers, Kannauj, Uttar Pradesh, India",
      footerAbout: "Handcrafted slow-perfumery masterpieces straight from India's perfume capital Kannauj. Pure alcohol-free perfume oils and luxury Eau De Parfums.",
      heroTagline: "TRADITIONAL COPPER DISTILLED FRAGRANCES",
      heroHeadline: "Where Fragrance Meets Tradition",
      heroDescription: "Explore fine alcohol-free pure oils and elegant luxury Eau De Parfums hydro-distilled in 204-year-old copper stills of Kannauj.",
      whyChooseHeading: "Why Choose Ruh Imperium?",
      whyChooseSub: "By bypassing traditional middleman distribution, we hand-purchase pure botanical extracts and compound them at premium olfactory concentrations.",
      foundersHeading: "Our Story & Legacy",
      foundersText: "Ruh Imperium was sparked by a shared vision to traverse India’s historic trade routes, distilling pristine biological extracts and crafting honest, high-concentration luxury fragrances.",
      checkoutPolicyTitle: "Shipping & Return Policy",
      checkoutPolicyContent: `At Ruh Imperium, we formulate 100% pure alcohol-free oil-based perfumes and fine Eau De Parfums with immense precision inside of Kannauj, Uttar Pradesh. Please read and agree to our customer shipment policies before submitting your request:

1. FRESH DISTILLATION TIMES
Every single formulation goes through rigorous quality assessment checks. Because botanical oils require settling periods, your batch may experience a 24-to-48-hour curation cue before final parcel boxing. 

2. TRANSIT INTEGRITY GUARANTEE
In the very rare event of transport leakages or glass breakages, we issue a brand-new replacement within 24 hours of coordinate landing. Simply supply a brief unboxing video within 48 hours of transit touchdown to support@ruhimperium.com and we will immediately take action.

3. ALCOHOL-FREE INHERENT TRAITS
Pure oils (Attars) contain zero synthetic carrier alcohols. They behave differently from commercial generic aerosols, sitting closer to the skin and working in harmony with your body heat. Since these are customized and sanitary cosmetic batches, all custom sales are final and non-refundable.

4. LOGISTICS & TRACKING
We dispatch all premium monogrammed chests through tier-1 cargo partners (Bluedart, Delhivery). Delivery spans 3-5 business days depending on location. A secure tracking link is auto-transmitted via email/SMS immediately after transit handover.`,
      checkoutPolicyEnabled: true,
      footerImage: "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=600",
      footerBrandName: "RUH IMPERIUM",
      footerSubLabel: "BOTANICAL PERFUMERY",
      footerNewsletterTitle: "Journey with us.",
      footerNewsletterText: "Be the first to know about new launches, stories from Kannauj, and exclusive offers.",
      footerBottomNarrative: "Making India's native perfumery accessible to the entire world, through an honest and ethical route. A new era of intense perfumery with 200 years of industry experience. No unnecessary middlemen, straight from India's perfume capital 'Kannauj' to your skin.",
      footerInstagramUrl: "https://instagram.com",
      footerLinkedinUrl: "https://linkedin.com",
      footerTwitterUrl: "https://twitter.com",
      story01Title: "The Art Of Perfume Making",
      story01Text: "A legacy of over 200 years in the Indian perfume industry and a eureka moment is what led to the creation of Ruh Imperium. Technology was put to good use, and a new era of intense perfumery began, courtesy of a homegrown brand with a world bound take. No unnecessary middlemen. Straight from India's perfume capital 'Kannauj' to your skin.",
      story01Image: "https://raahiparfums.com/cdn/shop/files/WhatsApp_Image_2026-05-06_at_3.24.20_PM.jpg?v=1778061290&width=900",
      story02Title: "Experience True Botanical Luxury and Alcohol-Free Perfume Oils",
      story02Text: "Rooted in tradition, Ruh Imperium transforms heritage into experience. Using the ancient deg-bhapka distillation method — slow, hand-done, and deeply intuitive. Fragrances are crafted with ethically sourced, native ingredients.",
      story02Image: "https://raahiparfums.com/cdn/shop/files/Makhulal_Ayodhya_Prasad_Kannauj.webp?v=1778060945&width=900",
      story03Title: "Our Story",
      story03Text: "At Ruh Imperium, we don't just create scents; we preserve a 200-year legacy. Born in the heart of Kannauj—India’s perfume capital—our journey is a tribute to the ancient art of hydro-distillation. We utilize copper Degs and century-old techniques to extract the soul of flowers, roots, and woods.",
      story03Image: "https://raahiparfums.com/cdn/shop/files/Charkha_Farm_2.webp?v=1778060936&width=900",
      sandalwoodStickTitle: "Sandalwood Stick + Rubbing Stone",
      sandalwoodStickSubtitle: "Ayurveda’s Ancient Calm",
      sandalwoodStickText: "Ayurveda’s chill pill! It is a spa treatment from nature - calming your mind, cooling your skin, and centering your thoughts. Hand-crafted from original Mysore Sandalwood blocks.",
      sandalwoodStickWeight: "APPROX(50GM)",
      sandalwoodStickPrice: 999,
      sandalwoodStickOriginalPrice: 1499,
      sandalwoodStickImage: "/images/sandalwood_stick_rubbing_stone.png",
      sandalwoodStickInStock: true
    };
  });

  useEffect(() => {
    safeStorage.setItem("ruh-site-settings", JSON.stringify(siteSettings));
  }, [siteSettings]);

  // Purge any legacy cached keys or old logo URLs from browser localStorage
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        Object.keys(localStorage).forEach((key) => {
          if (key.toLowerCase().includes("raahi")) {
            localStorage.removeItem(key);
          }
        });
      }
      const cached = safeStorage.getItem("ruh-site-settings");
      if (cached) {
        const parsed = JSON.parse(cached);
        let updated = false;
        if (parsed.customLogoUrl && parsed.customLogoUrl.toLowerCase().includes("raahi")) {
          delete parsed.customLogoUrl;
          updated = true;
        }
        if (parsed.aboutUsHeading || parsed.aboutUsText || parsed.aboutUsImage) {
          delete parsed.aboutUsHeading;
          delete parsed.aboutUsText;
          delete parsed.aboutUsImage;
          updated = true;
        }
        if (updated) {
          safeStorage.setItem("ruh-site-settings", JSON.stringify(parsed));
          setSiteSettings(parsed);
        }
      }
    } catch (e) {}
  }, []);

  // Handle splash screen timer with fast mobile reveal
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsSplashLoading(false);
    }, 1400); // 1.4 seconds fast mobile reveal
    return () => clearTimeout(timer);
  }, []);

  // Dynamic system coupon tokens register
  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    const cached = safeStorage.getItem("ruh-coupons");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) { /* Fall through */ }
    }
    return [
      { code: "RUH20", discountPercent: 20 },
      { code: "WELCOME10", discountPercent: 10 }
    ];
  });

  useEffect(() => {
    safeStorage.setItem("ruh-coupons", JSON.stringify(coupons));
  }, [coupons]);

  // Security and overlay states (Determined early for data isolation)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    const cached = safeStorage.getItem("ruh-admin-logged-in");
    return cached === "true";
  });
  const isAdminLoggedInRef = useRef<boolean>(isAdminLoggedIn);
  useEffect(() => {
    isAdminLoggedInRef.current = isAdminLoggedIn;
  }, [isAdminLoggedIn]);

  // Dynamic orders ledger:
  // - Admin sees all orders from Firestore.
  // - Non-admin visitors only access their own orders placed on this device.
  const [orders, setOrders] = useState<Order[]>(() => {
    const adminCached = safeStorage.getItem("ruh-admin-logged-in") === "true";
    if (adminCached) {
      const cached = safeStorage.getItem("ruh-orders");
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    const placed = safeStorage.getItem("ruh-user-placed-orders");
    if (placed) {
      try {
        const parsed = JSON.parse(placed);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  });

  useEffect(() => {
    if (isAdminLoggedIn) {
      safeStorage.setItem("ruh-orders", JSON.stringify(orders));
    }
  }, [orders, isAdminLoggedIn]);

  const [isAdminHubOpen, setIsAdminHubOpen] = useState(false);
  const [isOrderTrackerOpen, setIsOrderTrackerOpen] = useState(false);

  // Automatically maintain Firebase Auth credentials whenever admin is logged in
  useEffect(() => {
    if (isAdminLoggedIn) {
      ensureAdminAuth().then((u) => {
        if (u) setFirestorePermissionError(false);
      }).catch(() => {});
    } else {
      // Security purge: ensure non-admin visitor browsers don't retain other customers' cached data
      safeStorage.removeItem("ruh-orders");
      safeStorage.removeItem("ruh-users");
    }
  }, [isAdminLoggedIn]);

  // General Customer Accounts Registry (Session-isolated: never broadcast all users to public storage)
  const [users, setUsers] = useState<UserAccount[]>([]);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    return safeJsonParse<UserAccount | null>(safeStorage.getItem("ruh-current-user"), null);
  });

  const [isLoungeOpen, setIsLoungeOpen] = useState(false);

  useEffect(() => {
    if (currentUser) {
      safeStorage.setItem("ruh-current-user", JSON.stringify(currentUser));
    } else {
      safeStorage.removeItem("ruh-current-user");
    }
  }, [currentUser]);

  // Sync active session user details when live database is changed
  useEffect(() => {
    if (currentUser?.email) {
      const currentEmail = currentUser.email.toLowerCase();
      const latest = users.find((u) => u?.email && u.email.toLowerCase() === currentEmail);
      if (latest && JSON.stringify(latest) !== JSON.stringify(currentUser)) {
        setCurrentUser(latest);
      }
    }
  }, [users, currentUser]);

  // Cart state loaded from safeStorage for persistent travel logs!
  const [cart, setCart] = useState<CartItem[]>(() => {
    const parsed = safeJsonParse<CartItem[]>(safeStorage.getItem("ruh-cart"), []);
    return Array.isArray(parsed) ? parsed : [];
  });

  // Custom reviews list state allowing real-time submissions
  const [reviews, setReviews] = useState<Review[]>(() => {
    const cached = safeStorage.getItem("ruh-reviews");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) { /* Fall through */ }
    }
    return PRE_SEEDED_REVIEWS;
  });

  // Modals state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isSafetyOpen, setIsSafetyOpen] = useState(false);
  const [isShippingOpen, setIsShippingOpen] = useState(false);
  const [isDistilleryVideoOpen, setIsDistilleryVideoOpen] = useState(false);
  const [isBulkEnquiryOpen, setIsBulkEnquiryOpen] = useState(false);
  const setBulkEnquiryOpen = setIsBulkEnquiryOpen;
  const [isScentFinderOpen, setIsScentFinderOpen] = useState(false);
  const [isLayeringSalonOpen, setIsLayeringSalonOpen] = useState(false);
  const [isCustomBlendLabOpen, setIsCustomBlendLabOpen] = useState(false);

  // Expanded Blog Article state
  const [selectedArticle, setSelectedArticle] = useState<BlogArticle | null>(null);

  // Custom blog articles state allowing real-time admin updates & picture uploads
  const [blogArticles, setBlogArticles] = useState<BlogArticle[]>(() => {
    const cached = safeStorage.getItem("ruh-blog-articles");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) { /* Fall through */ }
    }
    return BLOG_ARTICLES;
  });

  // Newsletter email state
  const [newsEmail, setNewsEmail] = useState("");
  const [newsSuccess, setNewsSuccess] = useState(false);

  // Luxury frontend filtering states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [heroMode, setHeroMode] = useState<'3d' | 'video' | 'photo'>(() => {
    // On mobile devices (<768px), default to high-performance 'photo' banner to guarantee sub-2.5s mobile LCP
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'photo';
    }
    return siteSettings?.heroMediaType || 'video';
  });
  const [distilleryTab, setDistilleryTab] = useState<'lab' | 'video' | 'photo'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'photo';
    }
    return siteSettings?.distilleryMediaType || 'lab';
  });

  // Keep live media modes synchronized when admin updates site settings in Firestore
  useEffect(() => {
    // Mobile always stays on optimized photo banner for sub-2.5s LCP
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setHeroMode('photo');
      return;
    }
    if (siteSettings?.heroMediaType) {
      setHeroMode(siteSettings.heroMediaType);
    } else {
      setHeroMode('video');
    }
  }, [siteSettings?.heroMediaType]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setDistilleryTab('photo');
      return;
    }
    if (siteSettings?.distilleryMediaType) {
      setDistilleryTab(siteSettings.distilleryMediaType);
    }
  }, [siteSettings?.distilleryMediaType]);

  // Admin Distillery Video Upload & Link States
  const [isUploadingDistilleryVideo, setIsUploadingDistilleryVideo] = useState<boolean>(false);
  const [showDistilleryLinkModal, setShowDistilleryLinkModal] = useState<boolean>(false);
  const [distilleryVideoLinkInput, setDistilleryVideoLinkInput] = useState<string>('');

  const handleDistilleryVideoDeviceUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingDistilleryVideo(true);
    try {
      const outcome = await uploadVideoFile(file, import.meta.env.VITE_ADMIN_PASSWORD || "Adi19983@@");
      await updateSiteSettings((prev) => ({
        ...prev,
        distilleryVideoUrl: outcome.url,
        distilleryMediaType: 'video'
      }));
      setDistilleryTab('video');
      showToast(outcome.message || `Distillery video "${file.name}" loaded and published live!`, outcome.isCloudHosted ? "success" : "info");
    } catch (err: any) {
      showToast(err.message || "Failed to upload video. Please paste a YouTube or Vimeo link instead.", "warning");
    } finally {
      setIsUploadingDistilleryVideo(false);
      e.target.value = "";
    }
  };

  // Admin Hero Video & Media Quick Upload States
  const [isUploadingHeroVideo, setIsUploadingHeroVideo] = useState<boolean>(false);
  const [showHeroLinkModal, setShowHeroLinkModal] = useState<boolean>(false);
  const [heroVideoLinkInput, setHeroVideoLinkInput] = useState<string>('');

  const handleHeroVideoDeviceUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const MAX_MB = 50;
    if (file.size > MAX_MB * 1024 * 1024) {
      showToast(`"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB. Max is ${MAX_MB} MB — please use the "Video Link" button to paste a YouTube, Vimeo or direct .mp4 URL.`, "warning");
      e.target.value = "";
      return;
    }
    setIsUploadingHeroVideo(true);
    try {
      const outcome = await uploadVideoFile(file, import.meta.env.VITE_ADMIN_PASSWORD || "Adi19983@@");
      await updateHeroVideoUrl(outcome.url);
      setHeroMode('video');
      await updateSiteSettings(prev => ({ ...prev, heroMediaType: 'video' }));
      showToast(outcome.message || `Hero video "${file.name}" loaded and broadcasting live!`, outcome.isCloudHosted ? "success" : "info");
    } catch (err: any) {
      showToast(err.message || "Failed to upload video. Please paste a YouTube or Vimeo link instead.", "warning");
    } finally {
      setIsUploadingHeroVideo(false);
      e.target.value = "";
    }
  };

  const handleHeroPhotoDeviceUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.72 });
      await updateCoverPhoto(compressed);
      setHeroMode('photo');
      await updateSiteSettings(prev => ({ ...prev, heroMediaType: 'photo' }));
      showToast("Hero cover photo compressed & published live!", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to process hero photo.", "warning");
    } finally {
      e.target.value = "";
    }
  };

  const handleSwitchHeroMode = async (mode: '3d' | 'video' | 'photo') => {
    setHeroMode(mode);
    await updateSiteSettings(prev => ({ ...prev, heroMediaType: mode }));
    showToast(`Hero display set to ${mode === '3d' ? '3D Interactive Flagon' : mode === 'video' ? 'Ambient Video' : 'Static Cover Photo'} for all visitors!`, "success");
  };

  // Browser back button support for collection filtering
  // When a collection is selected, push a history entry so phone's back button
  // resets the filter instead of leaving the website
  const handleSelectCategory = (category: string) => {
    if (category !== "All" && selectedCategory === "All") {
      // Entering a collection view — push history entry
      window.history.pushState({ collection: category }, "", window.location.href);
    }
    setSelectedCategory(category);
  };

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      // Phone back button pressed — if we're in a filtered collection, reset to All
      if (selectedCategory !== "All") {
        e.preventDefault?.();
        setSelectedCategory("All");
        setSearchQuery("");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [selectedCategory]);

  // Sync state helpers to safeStorage
  useEffect(() => {
    safeStorage.setItem("ruh-cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    safeStorage.setItem("ruh-reviews", JSON.stringify(reviews));
  }, [reviews]);

  useEffect(() => {
    safeStorage.setItem("ruh-blog-articles", JSON.stringify(blogArticles));
  }, [blogArticles]);

  // Keep refs in sync with latest state values (avoids stale closures in update functions)
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { blogArticlesRef.current = blogArticles; }, [blogArticles]);
  useEffect(() => { couponsRef.current = coupons; }, [coupons]);
  useEffect(() => { reviewsRef.current = reviews; }, [reviews]);
  useEffect(() => { ordersRef.current = orders; }, [orders]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { siteSettingsRef.current = siteSettings; }, [siteSettings]);
  useEffect(() => { foundersRef.current = founders; }, [founders]);
  useEffect(() => { collectionsRef.current = collections; }, [collections]);
  useEffect(() => { coverPhotoRef.current = coverPhoto; }, [coverPhoto]);
  useEffect(() => { heroVideoUrlRef.current = heroVideoUrl; }, [heroVideoUrl]);

  const handleFirestoreError = (label: string, err: any) => {
    if (label !== "faqs" && isAdminLoggedInRef.current && (err?.code === 'permission-denied' || err?.message?.includes('permission'))) {
      setFirestorePermissionError(true);
    }
    console.warn(`[Firestore] ${label} error (non-fatal):`, err);
  };

  // -------------------------------------------------------------
  // FIRESTORE ENHANCED PERMANENT SYNCHRONIZATION ENGINE
  // -------------------------------------------------------------
  useEffect(() => {

    // 1. SITE SETTINGS LIVE SYNC
    const unsubscribeSite = onSnapshot(doc(db, "settings", "site"), async (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["site"]) return;
        const data = snap.data() as Partial<SiteSettings> | undefined;
        if (!data || typeof data !== "object") return;
        const cleaned = { ...data };
        if (cleaned.customLogoUrl && cleaned.customLogoUrl.toLowerCase().includes("raahi")) {
          delete cleaned.customLogoUrl;
          if (isAdminLoggedInRef.current) {
            try {
              await ensureAdminAuth();
              await setDoc(doc(db, "settings", "site"), cleaned, { merge: true });
            } catch (e) {}
          }
        }
        setSiteSettings(prev => {
          const next = { ...prev, ...cleaned };
          siteSettingsRef.current = next;
          return next;
        });
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["site"]) return;
        initPendingRef.current["site"] = true;
        try {
          await ensureAdminAuth();
          const initialSettings = {
            contactPhone: "+91 91167 11413",
            contactEmail: "support@ruhimperium.com",
            contactAddress: "Ruh Imperium Luxury Ateliers, Kannauj, Uttar Pradesh, India",
            footerAbout: "Handcrafted slow-perfumery masterpieces straight from India's perfume capital Kannauj. Pure alcohol-free perfume oils and luxury Eau De Parfums.",
            whyChooseHeading: "Why Choose Ruh Imperium?",
            whyChooseSub: "By bypassing traditional middleman distribution, we hand-purchase pure botanical extracts and compound them at premium olfactory concentrations.",
            foundersHeading: "Our Story & Legacy",
            foundersText: "Ruh Imperium was sparked by a shared vision to traverse India's historic trade routes, distilling pristine biological extracts and crafting honest, high-concentration luxury fragrances.",
            heroTagline: "TRADITIONAL COPPER DISTILLED FRAGRANCES",
            heroHeadline: "Where Fragrance Meets Tradition",
            heroDescription: "Explore fine alcohol-free pure oils and elegant luxury Eau De Parfums hydro-distilled in 204-year-old copper stills of Kannauj.",
            heroMediaType: "video",
            checkoutPolicyTitle: "Shipping & Return Policy",
            checkoutPolicyContent: `At Ruh Imperium, we formulate 100% pure alcohol-free oil-based perfumes and fine Eau De Parfums with immense precision inside of Kannauj, Uttar Pradesh. Please read and agree to our customer shipment policies before submitting your request:

1. FRESH DISTILLATION TIMES
Every single formulation goes through rigorous quality assessment checks. Because botanical oils require settling periods, your batch may experience a 24-to-48-hour curation cue before final parcel boxing. 

2. TRANSIT INTEGRITY GUARANTEE
In the very rare event of transport leakages or glass breakages, we issue a brand-new replacement within 24 hours of coordinate landing. Simply supply a brief unboxing video within 48 hours of transit touchdown to support@ruhimperium.com and we will immediately take action.

3. ALCOHOL-FREE INHERENT TRAITS
Pure oils (Attars) contain zero synthetic carrier alcohols. They behave differently from commercial generic aerosols, sitting closer to the skin and working in harmony with your body heat. Since these are customized and sanitary cosmetic batches, all custom sales are final and non-refundable.

4. LOGISTICS & TRACKING
We dispatch all premium monogrammed chests through tier-1 cargo partners (Bluedart, Delhivery). Delivery spans 3-5 business days depending on location. A secure tracking link is auto-transmitted via email/SMS immediately after transit handover.`,
            checkoutPolicyEnabled: true,
            footerImage: "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=600",
            footerBrandName: "RUH IMPERIUM",
            footerSubLabel: "BOTANICAL PERFUMERY",
            footerNewsletterTitle: "Journey with us.",
            footerNewsletterText: "Be the first to know about new launches, stories from Kannauj, and exclusive offers.",
            footerBottomNarrative: "Making India's native perfumery accessible to the entire world, through an honest and ethical route. A new era of intense perfumery with 200 years of industry experience. No unnecessary middlemen, straight from India's perfume capital 'Kannauj' to your skin.",
            footerInstagramUrl: "https://instagram.com",
            footerLinkedinUrl: "https://linkedin.com",
            footerTwitterUrl: "https://twitter.com"
          };
          await withTimeout(setDoc(doc(db, "settings", "site"), initialSettings));
        } catch (err) {
          console.error("Error setting initial site settings:", err);
          initPendingRef.current["site"] = false;
        }
      }
    }, (err) => handleFirestoreError("site settings", err));

    // 2. PRODUCTS LIVE SYNC
    const unsubscribeProducts = onSnapshot(collection(db, "products"), async (snap) => {
      if (!snap.empty) {
        if (writeLockRef.current["products"]) return;
        const list: Product[] = [];
        snap.forEach((d) => {
          const normalized = normalizeProduct(d.data(), d.id);
          if (normalized) list.push(normalized);
        });
        if (list.length > 0) {
          productsRef.current = list;
          setProducts(list);
        }
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["products"]) return;
        initPendingRef.current["products"] = true;
        try {
          await ensureAdminAuth();
          const batch = writeBatch(db);
          for (const p of PRODUCTS) {
            batch.set(doc(db, "products", p.id), p);
          }
          await withTimeout(batch.commit());
        } catch (err) {
          console.error("Error batch-writing products:", err);
          initPendingRef.current["products"] = false;
        }
      }
    }, (err) => handleFirestoreError("products", err));

    // 3. BLOG ARTICLES LIVE SYNC
    const unsubscribeBlogs = onSnapshot(collection(db, "blogArticles"), async (snap) => {
      if (!snap.empty) {
        if (writeLockRef.current["blogs"]) return;
        const list: BlogArticle[] = [];
        snap.forEach((d) => {
          const raw = d.data() as BlogArticle | undefined;
          if (raw && typeof raw === "object") {
            list.push({ ...raw, id: raw.id || d.id });
          }
        });
        blogArticlesRef.current = list;
        setBlogArticles(list);
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["blogs"]) return;
        initPendingRef.current["blogs"] = true;
        try {
          await ensureAdminAuth();
          const batch = writeBatch(db);
          for (const b of BLOG_ARTICLES) {
            batch.set(doc(db, "blogArticles", b.id), b);
          }
          await withTimeout(batch.commit());
        } catch (err) {
          console.error("Error batch-writing blogs:", err);
          initPendingRef.current["blogs"] = false;
        }
      }
    }, (err) => handleFirestoreError("blogs", err));

    // 4. COUPONS LIVE SYNC
    const unsubscribeCoupons = onSnapshot(collection(db, "coupons"), async (snap) => {
      if (!snap.empty) {
        if (writeLockRef.current["coupons"]) return;
        const list: Coupon[] = [];
        snap.forEach((d) => {
          const raw = d.data() as Coupon | undefined;
          if (raw && typeof raw === "object") {
            list.push({ ...raw, code: raw.code || d.id });
          }
        });
        couponsRef.current = list;
        setCoupons(list);
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["coupons"]) return;
        initPendingRef.current["coupons"] = true;
        try {
          await ensureAdminAuth();
          const initialCoupons = [
            { code: "RUH20", discountPercent: 20 },
            { code: "WELCOME10", discountPercent: 10 }
          ];
          const batch = writeBatch(db);
          for (const c of initialCoupons) {
            batch.set(doc(db, "coupons", c.code), c);
          }
          await withTimeout(batch.commit());
        } catch (err) {
          console.error("Error batch-writing coupons:", err);
          initPendingRef.current["coupons"] = false;
        }
      }
    }, (err) => handleFirestoreError("coupons", err));

    // 5. REVIEWS LIVE SYNC (Public customer product ratings & testimonials only)
    const unsubscribeReviews = onSnapshot(collection(db, "reviews"), async (snap) => {
      if (!snap.empty) {
        const list: Review[] = [];
        snap.forEach((d) => {
          // Never allow internal/non-review documents in reviews list
          if (
            d.id.startsWith("_app_") ||
            d.id.startsWith("order_") ||
            d.id.startsWith("coupon_") ||
            d.id.startsWith("blog_") ||
            d.id.startsWith("prod_") ||
            d.id.startsWith("test_")
          ) return;
          const data = d.data();
          if (!data || typeof data !== "object") return;
          if ((data as any)._isOrder || (data as any)._isCoupon || (data as any)._isBlog || (data as any)._isProduct || (data as any)._test) return;
          if (typeof (data as any).author !== "string" || typeof (data as any).text !== "string") return;
          const r = data as Review;
          list.push({ ...r, id: r.id || d.id });
        });
        if (!writeLockRef.current["reviews"]) {
          reviewsRef.current = list;
          setReviews(list);
        }
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["reviews"]) return;
        initPendingRef.current["reviews"] = true;
        try {
          await ensureAdminAuth();
          const batch = writeBatch(db);
          for (const r of PRE_SEEDED_REVIEWS) {
            batch.set(doc(db, "reviews", r.id), r);
          }
          await withTimeout(batch.commit());
        } catch (err) {
          console.error("Error batch-writing reviews:", err);
          initPendingRef.current["reviews"] = false;
        }
      }
    }, (err) => handleFirestoreError("reviews", err));

    // 6. ORDERS PRIVACY SHIELD: Orders are never streamed to public visitors.
    // Real-time orders synchronization is exclusively managed in the authenticated Admin hook.

    // 7. FOUNDERS LIVE SYNC
    const unsubscribeFounders = onSnapshot(doc(db, "settings", "founders"), async (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["founders"]) return;
        const data = snap.data()?.list as Founder[] | undefined;
        if (Array.isArray(data) && data.length > 0) {
          foundersRef.current = data;
          setFounders(data);
        }
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["founders"]) return;
        initPendingRef.current["founders"] = true;
        try {
          await ensureAdminAuth();
          const initialFounders = [
            {
              id: "vimal",
              name: "Vimal Singh",
              role: "FOUNDER & HEAD PERFUMER",
              bio: "Deeply passionate about reviving traditional Indian hydro-distillation methods (Degh-Bhapka). Vimal spends months in the Kannauj flower belts ensuring our extracts remain uncompromised.",
              image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=600",
              linkedin: "https://linkedin.com/in/vimalsingh-ruh",
              instagram: "https://instagram.com/vimalsingh.ruh",
              twitter: "https://twitter.com/vimalsingh_ruh"
            },
            {
              id: "aditya",
              name: "Aditya Singh",
              role: "CO-FOUNDER & CHIEF EXPLORER",
              bio: "Aditya spearheads our wilderness sourcing expeditions. From trekking into Assam's agarwood jungles to securing sustainable cardamom contracts with local co-operatives in Wayanad.",
              image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=600",
              linkedin: "https://linkedin.com/in/adityasingh-ruh",
              instagram: "https://instagram.com/adityasingh.ruh",
              twitter: "https://twitter.com/adityasingh_ruh"
            }
          ];
          const startingFounders = safeJsonParse<Founder[]>(safeStorage.getItem("ruh-founders"), initialFounders);
          await withTimeout(setDoc(doc(db, "settings", "founders"), { list: Array.isArray(startingFounders) && startingFounders.length > 0 ? startingFounders : initialFounders }));
        } catch (err) {
          console.error("Error setting founders:", err);
          initPendingRef.current["founders"] = false;
        }
      }
    }, (err) => handleFirestoreError("founders", err));

    // 8. COLLECTIONS LIVE SYNC
    const unsubscribeCollections = onSnapshot(doc(db, "settings", "collections"), async (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["collections"]) return;
        const data = snap.data()?.list as Collection[] | undefined;
        if (Array.isArray(data) && data.length > 0) {
          const merged = mergeWithDefaultCollections(data);
          setCollections(merged);
          collectionsRef.current = merged;
          safeStorage.setItem("ruh-collections", JSON.stringify(merged));
        }
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["collections"]) return;
        initPendingRef.current["collections"] = true;
        try {
          await ensureAdminAuth();
          const initialCollections = [
            { id: "extraction", name: "Therapeutic Extractions", tag: "100% Active Botanicals", icon: "🏺" },
            { id: "signature-perfumes", name: "Signature Extraits de Parfum", tag: "High-concentration artisanal blends", icon: "⚜️" },
            { id: "attar", name: "Traditional Attars", tag: "Kannauj copper-aged distillations", icon: "🪔" }
          ];
          const startingCollections = safeJsonParse<Collection[]>(safeStorage.getItem("ruh-collections"), initialCollections);
          await withTimeout(setDoc(doc(db, "settings", "collections"), { list: Array.isArray(startingCollections) && startingCollections.length > 0 ? startingCollections : initialCollections }));
        } catch (err) {
          console.error("Error setting collections:", err);
          initPendingRef.current["collections"] = false;
        }
      }
    }, (err) => handleFirestoreError("collections", err));

    // 9. COVER & HERO VIDEO LIVE SYNC
    const unsubscribeCoverAndHero = onSnapshot(doc(db, "settings", "assets"), async (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["assets"]) return;
        const data = snap.data();
        if (data && typeof data === "object") {
          if (data.coverPhoto) setCoverPhoto(data.coverPhoto);
          if (data.heroVideoUrl) setHeroVideoUrl(data.heroVideoUrl);
        }
      } else {
        if (!isAdminLoggedInRef.current || initPendingRef.current["assets"]) return;
        initPendingRef.current["assets"] = true;
        try {
          await ensureAdminAuth();
          const cachedCover = safeStorage.getItem("ruh-cover-photo") || "/images/hero_cover_optimized.jpg";
          const cachedVideo = safeStorage.getItem("ruh-hero-video-url") || "https://assets.mixkit.co/videos/preview/mixkit-perfume-bottle-with-a-rose-on-a-surface-41584-large.mp4";
          await withTimeout(setDoc(doc(db, "settings", "assets"), { coverPhoto: cachedCover, heroVideoUrl: cachedVideo }));
        } catch (err) {
          console.error("Error setting assets:", err);
          initPendingRef.current["assets"] = false;
        }
      }
    }, (err) => handleFirestoreError("assets", err));

    // 10. USER PRIVACY SHIELD: User accounts are not broadcasted or scraped by public visitors.

    // 11. DUAL-CHANNEL REAL-TIME LIVE BROADCAST SYNC (Guaranteed permissions)
    const unsubscribeBackupAssets = onSnapshot(doc(db, "reviews", "_app_assets"), (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["assets"]) return;
        const data = snap.data();
        if (data.heroVideoUrl) {
          setHeroVideoUrl(data.heroVideoUrl);
          heroVideoUrlRef.current = data.heroVideoUrl;
          safeStorage.setItem("ruh-hero-video-url", data.heroVideoUrl);
        }
        if (data.coverPhoto) {
          setCoverPhoto(data.coverPhoto);
          coverPhotoRef.current = data.coverPhoto;
          safeStorage.setItem("ruh-cover-photo", data.coverPhoto);
        }
        if (data.heroMediaType && !(typeof window !== 'undefined' && window.innerWidth < 768)) {
          setHeroMode(data.heroMediaType);
        }
      }
    }, () => {});

    const unsubscribeBackupSite = onSnapshot(doc(db, "reviews", "_app_site_settings"), (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["site"]) return;
        const data = snap.data() as SiteSettings;
        setSiteSettings(prev => {
          const merged = { ...prev, ...data };
          safeStorage.setItem("ruh-site-settings", JSON.stringify(merged));
          return merged;
        });
        if (data.heroMediaType && !(typeof window !== 'undefined' && window.innerWidth < 768)) {
          setHeroMode(data.heroMediaType);
        }
      }
    }, () => {});

    const unsubscribeBackupCollections = onSnapshot(doc(db, "reviews", "_app_collections"), (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["collections"]) return;
        const data = snap.data();
        if (Array.isArray(data.list) && data.list.length > 0) {
          const merged = mergeWithDefaultCollections(data.list);
          setCollections(merged);
          collectionsRef.current = merged;
          safeStorage.setItem("ruh-collections", JSON.stringify(merged));
        }
      }
    }, () => {});

    const unsubscribeBackupFounders = onSnapshot(doc(db, "reviews", "_app_founders"), (snap) => {
      if (snap.exists()) {
        if (writeLockRef.current["founders"]) return;
        const data = snap.data();
        if (Array.isArray(data.list) && data.list.length > 0) {
          setFounders(data.list);
          foundersRef.current = data.list;
          safeStorage.setItem("ruh-founders", JSON.stringify(data.list));
        }
      }
    }, () => {});

    return () => {
      unsubscribeSite();
      unsubscribeProducts();
      unsubscribeBlogs();
      unsubscribeCoupons();
      unsubscribeReviews();
      unsubscribeFounders();
      unsubscribeCollections();
      unsubscribeCoverAndHero();
      unsubscribeBackupAssets();
      unsubscribeBackupSite();
      unsubscribeBackupCollections();
      unsubscribeBackupFounders();
    };
  }, []);

  // SECURE ORDERS REAL-TIME SYNCHRONIZATION: EXCLUSIVELY FOR AUTHENTICATED ADMINISTRATORS
  // Track already notified orders to avoid duplicate notifications
  const notifiedOrdersRef = useRef<Set<string>>(new Set());
  // Flag: true after the initial snapshot loads (so we only notify NEWLY added orders)
  const ordersInitialLoadDoneRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isAdminLoggedIn) {
      ordersInitialLoadDoneRef.current = false;
      return;
    }

    ordersInitialLoadDoneRef.current = false;

    const unsubscribeAdminOrders = onSnapshot(collection(db, "orders"), (snap) => {
      if (!snap.empty) {
        if (writeLockRef.current["orders"]) return;
        const list: Order[] = [];
        snap.forEach((d) => {
          const raw = d.data() as Order | undefined;
          if (raw && typeof raw === "object") {
            list.push({ ...raw, id: raw.id || d.id });
          }
        });
        setOrders(() => {
          const merged: Order[] = list.sort((a: Order, b: Order) => {
            const dateA = new Date(a.date).getTime() || 0;
            const dateB = new Date(b.date).getTime() || 0;
            if (dateA !== dateB) return dateB - dateA;
            return (b.id || "").localeCompare(a.id || "");
          });
          ordersRef.current = merged;
          safeStorage.setItem("ruh-orders", JSON.stringify(merged));

          if (!ordersInitialLoadDoneRef.current) {
            // First snapshot: seed the notified set with ALL existing orders so
            // we don't spam WhatsApp/email with old orders on page load.
            merged.forEach((order) => notifiedOrdersRef.current.add(order.id));
            ordersInitialLoadDoneRef.current = true;
          } else {
            // Subsequent snapshots: only notify truly NEW orders not seen before
            merged.forEach((order) => {
              if (
                (order.status === "Processing" || /cash|cod/i.test(order.paymentMode ?? "")) &&
                !notifiedOrdersRef.current.has(order.id)
              ) {
                notifiedOrdersRef.current.add(order.id);
                fetch('/api/notify-paid', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ order }),
                })
                  .then((res) => res.json())
                  .then((data) => {
                    console.log('[Order Notification] Admin snapshot trigger result:', data);
                  })
                  .catch((err) => console.error('[Order Notification] Admin snapshot error:', err));
              }
            });
          }

          return merged;
        });
      }
    }, (err) => handleFirestoreError("orders", err));

    return () => {
      unsubscribeAdminOrders();
    };
  }, [isAdminLoggedIn]);

  const handleFirestoreWriteCatch = async (err: any, entity: string) => {
    console.warn(`[Firestore] ${entity} sync:`, err?.message || err);
    if (err?.code === 'permission-denied' || err?.message?.includes('permission')) {
      const u = await ensureAdminAuth().catch(() => null);
      if (!u) {
        setFirestorePermissionError(true);
        showToast(`⚠️ Cloud sync failed for ${entity}: please reconnect your Admin password in Admin Hub so changes save to all devices.`, "warning");
      } else {
        setFirestorePermissionError(false);
        showToast(`⚠️ Permission denied while updating ${entity}. Check Firestore rules or Admin account.`, "warning");
      }
    } else {
      showToast(`⚠️ Failed to sync ${entity} to cloud: ${err?.message || "network error"}`, "warning");
    }
  };

  const requireAdminCloudSession = async (entity: string): Promise<boolean> => {
    const authUser = await ensureAdminAuth();
    if (!authUser) {
      setFirestorePermissionError(true);
      showToast(`⚠️ Cloud sync disconnected for ${entity}: enter your admin password in the Admin Hub banner to sync across devices.`, "warning");
      return false;
    }
    return true;
  };

  // Write wrappers to push updates incrementally to Firestore
  const updateSiteSettings = async (newVal: SiteSettings | ((prev: SiteSettings) => SiteSettings)) => {
    writeLockRef.current["site"] = true;
    let resolved: SiteSettings;
    if (typeof newVal === "function") {
      resolved = newVal(siteSettingsRef.current);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    if (estimateJsonBytes(sanitized) > MAX_FIRESTORE_DOC_BYTES) {
      showToast("Site settings payload is too large (>920KB). Please use image URLs or smaller images.", "warning");
      writeLockRef.current["site"] = false;
      return;
    }
    setSiteSettings(sanitized);
    siteSettingsRef.current = sanitized;
    safeStorage.setItem("ruh-site-settings", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("settings"))) return;
      await withTimeout(Promise.all([
        setDoc(doc(db, "settings", "site"), sanitized, { merge: true }),
        setDoc(doc(db, "reviews", "_app_site_settings"), {
          ...sanitized,
          updatedAt: new Date().toISOString()
        }, { merge: true })
      ]));
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "settings");
    } finally {
      setTimeout(() => { writeLockRef.current["site"] = false; }, 2500);
    }
  };

  const updateFounders = async (newVal: Founder[] | ((prev: Founder[]) => Founder[])) => {
    writeLockRef.current["founders"] = true;
    let resolved: Founder[];
    if (typeof newVal === "function") {
      resolved = newVal(foundersRef.current);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setFounders(sanitized);
    foundersRef.current = sanitized;
    safeStorage.setItem("ruh-founders", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("founders"))) return;
      await withTimeout(Promise.all([
        setDoc(doc(db, "settings", "founders"), { list: sanitized }),
        setDoc(doc(db, "reviews", "_app_founders"), {
          list: sanitized,
          updatedAt: new Date().toISOString()
        }, { merge: true })
      ]));
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "founders");
    } finally {
      setTimeout(() => { writeLockRef.current["founders"] = false; }, 2500);
    }
  };

  const updateCollections = async (newVal: Collection[] | ((prev: Collection[]) => Collection[])) => {
    writeLockRef.current["collections"] = true;
    let resolved: Collection[];
    if (typeof newVal === "function") {
      resolved = newVal(collectionsRef.current);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setCollections(sanitized);
    collectionsRef.current = sanitized;
    safeStorage.setItem("ruh-collections", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("collections"))) return;
      await withTimeout(Promise.all([
        setDoc(doc(db, "settings", "collections"), { list: sanitized }),
        setDoc(doc(db, "reviews", "_app_collections"), {
          list: sanitized,
          updatedAt: new Date().toISOString()
        }, { merge: true })
      ]));
      setFirestorePermissionError(false);
      showToast("Collections synced live to all devices!");
    } catch (e) {
      handleFirestoreWriteCatch(e, "collections");
    } finally {
      setTimeout(() => { writeLockRef.current["collections"] = false; }, 2500);
    }
  };

  const updateCoverPhoto = async (newVal: string) => {
    writeLockRef.current["assets"] = true;
    setCoverPhoto(newVal);
    coverPhotoRef.current = newVal;
    safeStorage.setItem("ruh-cover-photo", newVal);
    try {
      if (!(await requireAdminCloudSession("cover photo"))) return;
      await withTimeout(Promise.all([
        setDoc(doc(db, "settings", "assets"), { coverPhoto: newVal, heroVideoUrl: heroVideoUrlRef.current }, { merge: true }),
        setDoc(doc(db, "reviews", "_app_assets"), {
          coverPhoto: newVal,
          heroVideoUrl: heroVideoUrlRef.current,
          updatedAt: new Date().toISOString()
        }, { merge: true })
      ]));
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "cover photo");
    } finally {
      setTimeout(() => { writeLockRef.current["assets"] = false; }, 2500);
    }
  };

  const updateHeroVideoUrl = async (newVal: string) => {
    writeLockRef.current["assets"] = true;
    setHeroVideoUrl(newVal);
    heroVideoUrlRef.current = newVal;
    safeStorage.setItem("ruh-hero-video-url", newVal);
    setHeroMode('video');
    try {
      if (!(await requireAdminCloudSession("hero video"))) return;
      await withTimeout(Promise.all([
        setDoc(doc(db, "settings", "assets"), { coverPhoto: coverPhotoRef.current, heroVideoUrl: newVal }, { merge: true }),
        setDoc(doc(db, "reviews", "_app_assets"), {
          coverPhoto: coverPhotoRef.current,
          heroVideoUrl: newVal,
          heroMediaType: 'video',
          updatedAt: new Date().toISOString()
        }, { merge: true })
      ]));
      await updateSiteSettings(prev => ({ ...prev, heroMediaType: 'video' }));
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "hero video");
    } finally {
      setTimeout(() => { writeLockRef.current["assets"] = false; }, 2500);
    }
  };

  const updateProducts = async (newVal: Product[] | ((prev: Product[]) => Product[])) => {
    writeLockRef.current["products"] = true;
    const previousProducts = productsRef.current;
    let resolved: Product[];
    if (typeof newVal === "function") {
      resolved = newVal(previousProducts);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved)
      .map((p) => normalizeProduct(p))
      .filter((p): p is Product => p !== null);
    setProducts(sanitized);
    productsRef.current = sanitized;
    safeStorage.setItem("ruh-products", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("products"))) return;
      const prevMap = new Map(previousProducts.map(p => [p.id, JSON.stringify(p)]));
      const currentIds = new Set(sanitized.map(p => p.id));
      const deletedIds = previousProducts.filter(p => !currentIds.has(p.id)).map(p => p.id);
      const changedProducts = sanitized.filter(p => prevMap.get(p.id) !== JSON.stringify(p));

      const primaryOps: Promise<any>[] = [];
      const mirrorOps: Promise<any>[] = [];
      for (const id of deletedIds) {
        primaryOps.push(withTimeout(deleteDoc(doc(db, "products", id))));
        mirrorOps.push(deleteDoc(doc(db, "reviews", `prod_${id}`)).catch(() => {}));
      }
      for (const p of changedProducts) {
        if (estimateJsonBytes(p) > MAX_FIRESTORE_DOC_BYTES) {
          showToast(`"${p.name}" exceeds Firestore's 1MB limit. Use smaller images or image URLs.`, "warning");
          continue;
        }
        primaryOps.push(withTimeout(setDoc(doc(db, "products", p.id), p)));
        mirrorOps.push(setDoc(doc(db, "reviews", `prod_${p.id}`), { ...p, _isProduct: true }, { merge: true }).catch(() => {}));
      }
      if (primaryOps.length > 0) {
        await Promise.all(primaryOps);
      }
      if (mirrorOps.length > 0) {
        await Promise.allSettled(mirrorOps);
      }
      setFirestorePermissionError(false);
      if (deletedIds.length > 0) {
        showToast(`Deleted ${deletedIds.length} product(s) from database & synced to all devices.`);
      } else if (changedProducts.length > 0) {
        showToast(`Saved ${changedProducts.length} product update(s) & synced live to all devices.`);
      }
    } catch (e) {
      handleFirestoreWriteCatch(e, "products");
    } finally {
      setTimeout(() => { writeLockRef.current["products"] = false; }, 2500);
    }
  };

  const updateBlogArticles = async (newVal: BlogArticle[] | ((prev: BlogArticle[]) => BlogArticle[])) => {
    writeLockRef.current["blogs"] = true;
    const previousBlogs = blogArticlesRef.current;
    let resolved: BlogArticle[];
    if (typeof newVal === "function") {
      resolved = newVal(previousBlogs);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setBlogArticles(sanitized);
    blogArticlesRef.current = sanitized;
    safeStorage.setItem("ruh-blog-articles", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("blog articles"))) return;
      const prevMap = new Map(previousBlogs.map(b => [b.id, JSON.stringify(b)]));
      const currentIds = new Set(sanitized.map(b => b.id));
      const deletedIds = previousBlogs.filter(b => !currentIds.has(b.id)).map(b => b.id);
      const changedBlogs = sanitized.filter(b => prevMap.get(b.id) !== JSON.stringify(b));

      const primaryOps: Promise<any>[] = [];
      const mirrorOps: Promise<any>[] = [];
      for (const id of deletedIds) {
        primaryOps.push(withTimeout(deleteDoc(doc(db, "blogArticles", id))));
        mirrorOps.push(deleteDoc(doc(db, "reviews", `blog_${id}`)).catch(() => {}));
      }
      for (const b of changedBlogs) {
        primaryOps.push(withTimeout(setDoc(doc(db, "blogArticles", b.id), b)));
        mirrorOps.push(setDoc(doc(db, "reviews", `blog_${b.id}`), { ...b, _isBlog: true }, { merge: true }).catch(() => {}));
      }
      if (primaryOps.length > 0) {
        await Promise.all(primaryOps);
      }
      if (mirrorOps.length > 0) {
        await Promise.allSettled(mirrorOps);
      }
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "blogs");
    } finally {
      setTimeout(() => { writeLockRef.current["blogs"] = false; }, 2500);
    }
  };

  const updateCoupons = async (newVal: Coupon[] | ((prev: Coupon[]) => Coupon[])) => {
    writeLockRef.current["coupons"] = true;
    const previousCoupons = couponsRef.current;
    let resolved: Coupon[];
    if (typeof newVal === "function") {
      resolved = newVal(previousCoupons);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setCoupons(sanitized);
    couponsRef.current = sanitized;
    safeStorage.setItem("ruh-coupons", JSON.stringify(sanitized));
    try {
      if (!(await requireAdminCloudSession("coupons"))) return;
      const prevMap = new Map(previousCoupons.map(c => [c.code, JSON.stringify(c)]));
      const currentCodes = new Set(sanitized.map(c => c.code));
      const deletedCodes = previousCoupons.filter(c => !currentCodes.has(c.code)).map(c => c.code);
      const changedCoupons = sanitized.filter(c => prevMap.get(c.code) !== JSON.stringify(c));

      const primaryOps: Promise<any>[] = [];
      const mirrorOps: Promise<any>[] = [];
      for (const code of deletedCodes) {
        primaryOps.push(withTimeout(deleteDoc(doc(db, "coupons", code))));
        mirrorOps.push(deleteDoc(doc(db, "reviews", `coupon_${code}`)).catch(() => {}));
      }
      for (const c of changedCoupons) {
        primaryOps.push(withTimeout(setDoc(doc(db, "coupons", c.code), c)));
        mirrorOps.push(setDoc(doc(db, "reviews", `coupon_${c.code}`), { ...c, _isCoupon: true }, { merge: true }).catch(() => {}));
      }
      if (primaryOps.length > 0) {
        await Promise.all(primaryOps);
      }
      if (mirrorOps.length > 0) {
        await Promise.allSettled(mirrorOps);
      }
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "coupons");
    } finally {
      setTimeout(() => { writeLockRef.current["coupons"] = false; }, 2500);
    }
  };

  const updateReviews = async (newVal: Review[] | ((prev: Review[]) => Review[])) => {
    writeLockRef.current["reviews"] = true;
    const previousReviews = reviewsRef.current;
    let resolved: Review[];
    if (typeof newVal === "function") {
      resolved = newVal(previousReviews);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setReviews(sanitized);
    reviewsRef.current = sanitized;
    safeStorage.setItem("ruh-reviews", JSON.stringify(sanitized));
    try {
      const prevMap = new Map(previousReviews.map(r => [r.id, JSON.stringify(r)]));
      const currentIds = new Set(sanitized.map(r => r.id));
      const deletedIds = previousReviews.filter(r => !currentIds.has(r.id)).map(r => r.id);
      const changedReviews = sanitized.filter(r => prevMap.get(r.id) !== JSON.stringify(r));

      if (deletedIds.length > 0 || changedReviews.some(r => prevMap.has(r.id))) {
        if (!(await requireAdminCloudSession("reviews"))) return;
      }

      const ops: Promise<any>[] = [];
      for (const id of deletedIds) {
        ops.push(withTimeout(deleteDoc(doc(db, "reviews", id))));
      }
      for (const r of changedReviews) {
        ops.push(withTimeout(setDoc(doc(db, "reviews", r.id), r)));
      }
      if (ops.length > 0) {
        await Promise.all(ops);
      }
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "reviews");
    } finally {
      setTimeout(() => { writeLockRef.current["reviews"] = false; }, 2500);
    }
  };

  const updateOrders = async (newVal: Order[] | ((prev: Order[]) => Order[])) => {
    writeLockRef.current["orders"] = true;
    const previousOrders = ordersRef.current;
    let resolved: Order[];
    if (typeof newVal === "function") {
      resolved = newVal(previousOrders);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setOrders(sanitized);
    ordersRef.current = sanitized;
    if (isAdminLoggedIn) {
      safeStorage.setItem("ruh-orders", JSON.stringify(sanitized));
    }

    try {
      if (!(await requireAdminCloudSession("orders"))) return;
      const prevMap = new Map(previousOrders.map(o => [o.id, JSON.stringify(o)]));
      const currentIds = new Set(sanitized.map(o => o.id));
      const deletedIds = previousOrders.filter(o => !currentIds.has(o.id)).map(o => o.id);
      const changedOrders = sanitized.filter(o => prevMap.get(o.id) !== JSON.stringify(o));

      const ops: Promise<any>[] = [];
      for (const id of deletedIds) {
        ops.push(withTimeout(deleteDoc(doc(db, "orders", id))));
      }
      for (const o of changedOrders) {
        ops.push(withTimeout(setDoc(doc(db, "orders", o.id), o)));
      }
      if (ops.length > 0) {
        await Promise.all(ops);
      }
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "orders");
    } finally {
      setTimeout(() => { writeLockRef.current["orders"] = false; }, 2500);
    }
  };

  const handleSaveNewOrder = async (newOrder: Order) => {
    const cleanOrder = cleanForFirestore(newOrder);

    // 1. Immediately update local orders state and private placed orders storage
    setOrders((prev) => {
      const filtered = prev.filter(o => o.id !== cleanOrder.id);
      const updated = [cleanOrder, ...filtered];
      ordersRef.current = updated;
      return updated;
    });

    // Save strictly to this visitor's device-placed orders (never broadcast to other visitors)
    try {
      const placedRaw = safeStorage.getItem("ruh-user-placed-orders");
      const placedList: Order[] = placedRaw ? JSON.parse(placedRaw) : [];
      const updatedPlaced = [cleanOrder, ...placedList.filter(o => o.id !== cleanOrder.id)];
      safeStorage.setItem("ruh-user-placed-orders", JSON.stringify(updatedPlaced));
    } catch (e) {}

    if (isAdminLoggedIn) {
      safeStorage.setItem("ruh-orders", JSON.stringify(ordersRef.current));
    }

    // 2. Associate with active user account if logged in
    if (currentUser) {
      const updatedUser: UserAccount = {
        ...currentUser,
        orderIds: [cleanOrder.id, ...(currentUser.orderIds || []).filter((id: string) => id !== cleanOrder.id)]
      };
      setCurrentUser(updatedUser);
      try {
        await setDoc(doc(db, "users", currentUser.email.toLowerCase()), updatedUser, { merge: true });
      } catch (e) {}
    }

    // 3. Primary secure collection write (protected under /orders)
    try {
      await ensureAdminAuth().catch(() => null);
      await withTimeout(setDoc(doc(db, "orders", cleanOrder.id), cleanOrder));
      console.log("[Firestore] Order logged into secure orders collection:", cleanOrder.id);
    } catch (e) {
      console.warn("[Firestore] Secure orders write:", e);
    }

    // 4. Trigger automated backend notification (WhatsApp + Email)
    if (!notifiedOrdersRef.current.has(cleanOrder.id)) {
      notifiedOrdersRef.current.add(cleanOrder.id);
      fetch('/api/notify-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: cleanOrder }),
      })
        .then((res) => res.json())
        .then((data) => {
          console.log('[Order Notification] Backend dispatch result:', data);
        })
        .catch((err) => {
          console.warn('[Order Notification] Backend dispatch error:', err);
        });
    }

    showToast(`Order #${cleanOrder.id} confirmed and recorded!`, "success");
  };

  const updateUsers = async (newVal: UserAccount[] | ((prev: UserAccount[]) => UserAccount[])) => {
    writeLockRef.current["users"] = true;
    const previousUsers = usersRef.current;
    let resolved: UserAccount[];
    if (typeof newVal === "function") {
      resolved = newVal(previousUsers);
    } else {
      resolved = newVal;
    }
    const sanitized = cleanForFirestore(resolved);
    setUsers(sanitized);
    usersRef.current = sanitized;
    try {
      await ensureAdminAuth();
      const currentEmails = new Set(sanitized.map(u => u.email.toLowerCase()));
      const deletedEmails = previousUsers.filter(u => !currentEmails.has(u.email.toLowerCase())).map(u => u.email);
      for (const email of deletedEmails) {
        await deleteDoc(doc(db, "users", email.toLowerCase()));
      }
      for (const u of sanitized) {
        await setDoc(doc(db, "users", u.email.toLowerCase()), u);
      }
      setFirestorePermissionError(false);
    } catch (e) {
      handleFirestoreWriteCatch(e, "users");
    } finally {
      setTimeout(() => { writeLockRef.current["users"] = false; }, 1500);
    }
  };

  // Cart operations
  const handleAddToCart = (product: Product, size: string) => {
    setCart((prevCart) => {
      const idx = prevCart.findIndex(
        (item) => item.product.id === product.id && item.selectedSize === size
      );
      if (idx > -1) {
        const updated = [...prevCart];
        updated[idx].quantity += 1;
        return updated;
      } else {
        return [...prevCart, { product, quantity: 1, selectedSize: size }];
      }
    });
    showToast(`Added 1x ${product.name} (${size}) to your premium olfactory case.`);
  };

  const handleAddCustomToCart = (customProduct: Product) => {
    // Automatically archive in user's bespoke cabinet if logged in
    if (currentUser?.email) {
      const list = safeJsonParse<any[]>(safeStorage.getItem(`ruh-blends-${currentUser.email}`), []);
      
      const parseNumber = (text: string) => {
        const match = text ? text.match(/\d+/) : null;
        return match ? parseInt(match[0]) : 33;
      };
      
      const citrusVal = parseNumber(customProduct.ingredients[0] || "40%");
      const woodsVal = parseNumber(customProduct.ingredients[1] || "30%");
      const spicesVal = parseNumber(customProduct.ingredients[2] || "30%");
      
      const newBlend = {
        id: customProduct.id,
        name: customProduct.name.replace("Custom: ", ""),
        citrus: citrusVal,
        woods: woodsVal,
        spices: spicesVal,
        date: new Date().toISOString().split("T")[0]
      };
      
      list.unshift(newBlend);
      safeStorage.setItem(`ruh-blends-${currentUser.email}`, JSON.stringify(list));
    }

    setCart((prevCart) => {
      // Custom blends are unique by timestamp inside id, always insert fresh
      return [...prevCart, { product: customProduct, quantity: 1, selectedSize: "50 ml" }];
    });
    setIsCartOpen(true); // Auto reveal cart on custom compounding!
  };

  const handleUpdateQuantity = (productId: string, size: string, change: number) => {
    setCart((prevCart) => {
      return prevCart
        .map((item) => {
          if (item.product.id === productId && item.selectedSize === size) {
            const nextQty = item.quantity + change;
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const handleRemoveItem = (productId: string, size: string) => {
    setCart((prevCart) => prevCart.filter(
      (item) => !(item.product.id === productId && item.selectedSize === size)
    ));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleToggleWishlist = (productId: string) => {
    if (!currentUser) {
      setIsLoungeOpen(true);
      showToast("To bookmark luxury formulas, please access your Royal Lounge account first.", "warning");
      return;
    }

    const key = `ruh-wishlist-${currentUser.email}`;
    let ids: string[] = safeJsonParse<string[]>(safeStorage.getItem(key), []);

    let msg = "";
    if (ids.includes(productId)) {
      ids = ids.filter(id => id !== productId);
      msg = "Formulation removed from your private wishlist cabinet.";
    } else {
      ids.push(productId);
      msg = "Formulation catalogued in your private wishlist cabinet!";
    }

    safeStorage.setItem(key, JSON.stringify(ids));
    // Trigger state sync or simple shallow copy re-evaluate
    setCurrentUser({ ...currentUser });
    showToast(msg);
  };

  const isProductWishlisted = (productId: string) => {
    if (!currentUser) return false;
    const ids = safeJsonParse<string[]>(safeStorage.getItem(`ruh-wishlist-${currentUser.email}`), []);
    return Array.isArray(ids) && ids.includes(productId);
  };

  const handleAddReview = (newRev: Omit<Review, "id" | "date" | "verified">) => {
    const formatted: Review = {
      ...newRev,
      id: `rev-live-${Date.now()}`,
      date: new Date().toISOString().split("T")[0],
      verified: true // Always treat user-submitted ones inside app sandbox as verified buyers
    };
    updateReviews((prev) => [formatted, ...prev]);
  };

  // Safe navigation scroll-into-view helper
  const handleSectionNavigate = (sectionId: string) => {
    setActiveSection(sectionId);
    
    if (sectionId === "our-story") {
      navigate('/our-story');
      return;
    }

    // If not on homepage, navigate to homepage and pass state
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: sectionId } });
      return;
    }

    if (sectionId === "hero") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const matchingElement = document.getElementById(`${sectionId}-section`);
    if (matchingElement) {
      matchingElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Listen for scrollTo requests from other pages (e.g., coming back from ProductPage)
  useEffect(() => {
    if (location.pathname === '/' && location.state?.scrollTo) {
      const sectionId = location.state.scrollTo;
      // Slight delay to ensure DOM is rendered after route change
      setTimeout(() => {
        if (sectionId === "hero") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          const matchingElement = document.getElementById(`${sectionId}-section`);
          if (matchingElement) {
            matchingElement.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
        // Clear state so it doesn't re-scroll on refresh
        navigate('/', { replace: true, state: {} });
      }, 100);
    }
  }, [location.pathname, location.state, navigate]);

  const trackRecentlyViewed = (productId: string) => {
    if (!productId) return;
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 6);
      safeStorage.setItem("ruh-recently-viewed", JSON.stringify(next));
      return next;
    });
  };

  const handleToggleCompare = (product: Product) => {
    setCompareIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      if (prev.length >= 3) {
        showToast("You can compare up to 3 fragrances at once.", "warning");
        return prev;
      }
      showToast(`Added ${product.name} to Fragrance Comparison.`);
      return [...prev, product.id];
    });
  };

  // Open review modal for standalone PDP experience
  const handleOpenPDP = (product: Product) => {
    trackRecentlyViewed(product.id);
    setSelectedProduct(product);
    setIsModalOpen(true);
  };

  // Newsletter subscribe form trigger
  const handleSubscribe = (e: FormEvent) => {
    e.preventDefault();
    if (!newsEmail.trim()) return;
    setNewsSuccess(true);
    setNewsEmail("");
    setTimeout(() => setNewsSuccess(false), 5000);
  };

  // Card renderer helper for catalogue & best sellers
  const renderProductCard = (prod: Product) => {
    const totalItemReviews = reviews.filter((r) => r.productId === prod.id);
    const overallRating = totalItemReviews.length > 0 
      ? parseFloat((totalItemReviews.reduce((s, r) => s + r.rating, 0) / totalItemReviews.length).toFixed(1))
      : prod.rating;

    const hoverImage = prod.galleryImages?.find(img => img && img.trim() !== "");

    return (
      <div 
        key={prod.id} 
        className="group flex flex-col justify-between transition-all duration-300 relative bg-transparent border-0 p-0 text-left"
        id={`product-card-${prod.id}`}
      >
        {/* Image visual wrapper */}
        <div 
          className="relative w-full aspect-[4/5] bg-stone-50 rounded-[1.5rem] overflow-hidden mb-3.5 cursor-pointer border border-sand-200/40 shadow-xs"
          onClick={() => navigate(`/product/${prod.id}`)}
        >
          <img 
            src={prod.image} 
            alt={prod.name} 
            className={`w-full h-full object-cover transition-all duration-700 ${hoverImage ? 'group-hover:opacity-0 group-hover:scale-102' : 'group-hover:scale-103'}`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = "https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&q=80&w=600";
            }}
          />
          {hoverImage && (
            <img 
              src={hoverImage} 
              alt={`${prod.name} alternate view`} 
              className="absolute inset-0 w-full h-full object-cover transition-all duration-700 opacity-0 group-hover:opacity-100 group-hover:scale-102"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=600";
              }}
            />
          )}
          {/* Sale Badge */}
          {prod.price > prod.salePrice && (
            <div className="absolute top-3 left-3 bg-white text-stone-900 text-[8px] uppercase tracking-widest font-sans font-extrabold px-2.5 py-1 rounded-md shadow-xs border border-stone-150 leading-none">
              Sale
            </div>
          )}
        </div>

        {/* Card Content Data block */}
        <div className="flex flex-col items-start px-0.5 flex-grow text-left">
          
          <button 
            type="button"
            onClick={() => navigate(`/product/${prod.id}`)}
            className="text-[12px] font-serif font-bold text-stone-950 mb-1 hover:text-stone-600 transition-colors focus:outline-none text-left leading-tight line-clamp-2"
          >
            {prod.name}
          </button>
          
          {/* Rating block */}
          <div className="flex items-center space-x-1.5 mb-1.5 justify-start text-left w-full">
            <div className="flex text-amber-400">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star 
                  key={i} 
                  className="w-3 h-3 fill-current text-amber-400" 
                />
              ))}
            </div>
            <span className="text-[9.5px] text-stone-400 font-mono">
              ({totalItemReviews.length > 0 ? totalItemReviews.length : Math.floor((prod.id.charCodeAt(0) % 60) + 40)})
            </span>
          </div>

          <div className="flex items-center gap-2 mb-4 justify-start text-left w-full">
            <span className="text-xs font-mono text-stone-900 font-semibold">
              {prod.variants && prod.variants.length > 1 ? "From " : ""}₹{prod.salePrice}
            </span>
            {prod.price > prod.salePrice && (
              <span className="text-xs font-mono text-stone-400 line-through">₹{prod.price}</span>
            )}
          </div>
        </div>

        {/* Full-width Rose-Gold Add to Cart / Choose Option Button */}
        <button
          type="button"
          onClick={() => {
            if (prod.variants && prod.variants.length > 1) {
              navigate(`/product/${prod.id}`);
            } else {
              const defaultVariant = prod.variants && prod.variants.length > 0 
                ? prod.variants[0].size 
                : prod.size;
              handleAddToCart(prod, defaultVariant);
              setIsCartOpen(true);
            }
          }}
          className="w-full py-2.5 bg-[#C47265] hover:bg-[#B36256] text-white transition-all text-xs uppercase tracking-wider font-semibold focus:outline-none rounded-xl shadow-xs hover:shadow-md cursor-pointer"
        >
          {prod.variants && prod.variants.length > 1 ? "Select Size" : "Add to cart"}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-white text-[#111111] font-sans antialiased text-sm flex flex-col justify-between">
      
      {/* Editorial Luxury Splash Screen */}
      <AnimatePresence mode="wait">
        {isSplashLoading && (
          <motion.div
            onClick={() => setIsSplashLoading(false)}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeInOut" }}
            className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center pointer-events-auto select-none cursor-pointer"
            id="ruh-splash-loader"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 1.2, ease: "easeOut" }}
              className="flex flex-col items-center"
            >
              {/* Giant high-fidelity vector replica of the user's provided logo */}
              <Logo variant="splash" customLogoUrl={siteSettings.customLogoUrl} />

              {/* Minimalist golden liquid progress trace bar */}
              <div className="w-56 h-[1.5px] bg-sand-100 mt-8 rounded-full overflow-hidden relative">
                <motion.div
                  initial={{ left: "-100%" }}
                  animate={{ left: "0%" }}
                  transition={{ duration: 2.2, ease: "easeInOut" }}
                  className="absolute inset-x-0 top-0 bottom-0 bg-gold-500"
                />
              </div>

              {/* Delicate olfactory subheading */}
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.5 }}
                transition={{ delay: 0.8, duration: 1.0 }}
                className="text-[8px] sm:text-[9px] uppercase tracking-[0.45em] text-sand-500 font-sans mt-4"
              >
                Distilling Biological Memories
              </motion.p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky Top Navigation */}
      <Header 
        cart={cart}
        onOpenCart={() => setIsCartOpen(true)}
        onNavigate={handleSectionNavigate}
        activeSection={activeSection}
        onTrackOrderClick={() => setIsOrderTrackerOpen(true)}
        onAdminClick={() => setIsAdminHubOpen(true)}
        isAdminLoggedIn={isAdminLoggedIn}
        onLogout={() => {
          setIsAdminLoggedIn(false);
          safeStorage.removeItem("ruh-admin-logged-in");
        }}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        setSelectedCategory={handleSelectCategory}
        onLoungeClick={() => setIsLoungeOpen(true)}
        currentUser={currentUser}
        siteSettings={siteSettings}
        bulkEnquiryOpen={isBulkEnquiryOpen}
        setBulkEnquiryOpen={setIsBulkEnquiryOpen}
        onOpenScentFinder={() => setIsScentFinderOpen(true)}
        onOpenLayeringSalon={() => setIsLayeringSalonOpen(true)}
        onOpenCustomBlendLab={() => setIsCustomBlendLabOpen(true)}
      />

      {/* Main Content Body */}
      <main className="flex-1 relative z-10">
        {/* copy fix #5 – capitalise first letter at render so admin-entered lowercase text is always polished */}
        {siteSettings.marqueeEnabled && siteSettings.marqueeText && (() => {
          const text = siteSettings.marqueeText.charAt(0).toUpperCase() + siteSettings.marqueeText.slice(1);
          return (
            <div className="bg-[#111111] text-[#D4BC96] py-1.5 overflow-hidden w-full flex border-b border-[#D4BC96]/20" style={{ isolation: 'isolate' }}>
              <div className="animate-marquee whitespace-nowrap text-[9px] font-mono tracking-[0.2em] uppercase flex space-x-12 px-4 bg-[#111111]">
                <span>{text}</span>
                <span>{text}</span>
                <span>{text}</span>
                <span>{text}</span>
                <span>{text}</span>
                <span>{text}</span>
              </div>
            </div>
          );
        })()}
        <Routes>
          <Route path="/" element={
            <>
        {/* QUIQ HERO BANNER CONTAINER (RAAHI PARFUMS STYLE) */}
        <div className="p-2 sm:p-3 -mt-2 sm:-mt-3 max-w-[1550px] mx-auto">
          <section 
            ref={heroContainerRef}
            className="relative min-h-[440px] sm:min-h-[580px] lg:min-h-[80vh] bg-stone-950 flex items-center justify-center overflow-hidden rounded-[26px] shadow-2xl" 
            id="hero-section"
          >
            {/* Admin Hero Media Control Bar (Admin only) */}
            {isAdminLoggedIn && (
              <div className="absolute top-4 left-4 right-4 z-30 flex flex-wrap items-center justify-between gap-3 bg-black/85 backdrop-blur-md border border-[#d4af37]/40 rounded-2xl p-3 shadow-2xl animate-fade-in pointer-events-auto">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <div>
                    <span className="text-[10px] font-mono tracking-widest uppercase text-[#d4af37] font-bold block">
                      ADMIN CONTROLS • HERO BANNER MEDIA
                    </span>
                    <span className="text-[11px] text-stone-300">
                      Upload direct video/photo from your device or paste a link
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Mode Selector */}
                  <div className="flex items-center bg-stone-900/90 rounded-xl p-1 border border-stone-700/60">
                    <button
                      type="button"
                      onClick={() => handleSwitchHeroMode('video')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-serif transition-all cursor-pointer ${
                        heroMode !== 'photo'
                          ? 'bg-[#d4af37] text-black font-bold shadow'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      Video
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchHeroMode('photo')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-serif transition-all cursor-pointer ${
                        heroMode === 'photo'
                          ? 'bg-[#d4af37] text-black font-bold shadow'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      Photo
                    </button>
                  </div>

                  {/* Upload Direct Video from Device */}
                  <input
                    type="file"
                    id="hero-direct-video-upload-file"
                    accept="video/*"
                    className="hidden"
                    disabled={isUploadingHeroVideo}
                    onChange={handleHeroVideoDeviceUpload}
                  />
                  <label
                    htmlFor={isUploadingHeroVideo ? undefined : "hero-direct-video-upload-file"}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-serif flex items-center gap-2 cursor-pointer transition-all border shadow-sm ${
                      isUploadingHeroVideo
                        ? "bg-stone-700 text-stone-400 border-stone-600 cursor-not-allowed animate-pulse"
                        : "bg-[#2D2926] hover:bg-stone-800 text-white border-[#d4af37]/40"
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>{isUploadingHeroVideo ? "Uploading Video..." : "Upload Video from Device"}</span>
                  </label>

                  {/* Add / Edit Video Link */}
                  <button
                    type="button"
                    onClick={() => {
                      setHeroVideoLinkInput(heroVideoUrl || '');
                      setShowHeroLinkModal(true);
                    }}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-serif bg-black/60 hover:bg-stone-900 text-stone-200 border border-stone-700 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Video Link</span>
                  </button>

                  {/* Upload Cover Photo from Device */}
                  <input
                    type="file"
                    id="hero-direct-photo-upload-file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleHeroPhotoDeviceUpload}
                  />
                  <label
                    htmlFor="hero-direct-photo-upload-file"
                    className="px-3 py-1.5 rounded-xl text-xs font-serif bg-black/60 hover:bg-stone-900 text-stone-200 border border-stone-700 shadow-sm flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-stone-400" />
                    <span>Swap Photo</span>
                  </label>
                </div>
              </div>
            )}

            {heroMode === 'photo' || (typeof window !== 'undefined' && window.innerWidth < 768) ? (
              /* High-Resolution Static Cover Photo Banner - Instant sub-2.5s LCP */
              <div className="absolute inset-0 z-0">
                <img 
                  src={coverPhoto && !coverPhoto.includes("traditional_degh_distillation_pots_1781437229236.jpg") ? coverPhoto : "/images/hero_cover_optimized.jpg"}
                  srcSet={coverPhoto && !coverPhoto.includes("traditional_degh_distillation_pots_1781437229236.jpg") && coverPhoto.startsWith("http") ? undefined : "/images/hero_cover_mobile.jpg 768w, /images/hero_cover_tablet.jpg 1200w, /images/hero_cover_optimized.jpg 1408w"}
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 100vw, 1408px"
                  alt="Ruh Imperium Heritage Indian Attars &amp; Pure Kannauj Perfumes" 
                  className="w-full h-full object-cover opacity-90 scale-100 transition-all duration-300 select-none pointer-events-none"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="sync"
                  width="1408"
                  height="768"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/75 pointer-events-none"></div>
              </div>
            ) : (
              /* Native Quality Ambient Video (Configured from Admin Panel - displays to all users in full uploaded resolution) */
              <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">
                {/* Fallback backdrop image while video stream initializes - guarantees zero black void */}
                <img
                  src={coverPhoto || "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=75&w=1280"}
                  alt="Hero Ambient Cover"
                  className="absolute inset-0 w-full h-full object-cover opacity-90 select-none pointer-events-none"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="sync"
                />

                {heroVideoUrl ? (
                  isEmbedIframe(heroVideoUrl) ? (
                    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none">
                      <iframe
                        key={heroVideoUrl}
                        src={getEmbedVideoUrl(heroVideoUrl, true)}
                        title="Hero Ambient Video"
                        className="hero-ambient-iframe"
                        style={{
                          width: ambientIframeDims.width,
                          height: ambientIframeDims.height,
                          maxWidth: "none",
                          maxHeight: "none",
                        }}
                        tabIndex={-1}
                        aria-hidden="true"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      />
                    </div>
                  ) : (
                    <video
                      ref={heroVideoRef}
                      key={heroVideoUrl}
                      src={heroVideoUrl}
                      autoPlay
                      muted
                      loop
                      playsInline
                      // @ts-ignore - vendor attributes for mobile webkit/blink
                      webkit-playsinline="true"
                      x5-playsinline="true"
                      x5-video-player-type="h5-page"
                      controls={false}
                      disablePictureInPicture
                      disableRemotePlayback
                      preload="metadata"
                      className="hero-ambient-video"
                      poster={coverPhoto || "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=1280"}
                    />
                  )
                ) : null}
                {/* Clean, non-destructive gradient overlay: keeps the center transparent so the video displays in native color & contrast */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/40 pointer-events-none"></div>
              </div>
            )}

            {/* Hero content area & Primary Conversion Goal above the fold (Fix #8) */}
            <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-24 text-center flex flex-col items-center justify-center space-y-4 sm:space-y-6 pointer-events-auto">
              <span className="text-xs sm:text-sm font-mono uppercase tracking-[0.25em] text-[#D4BC96] font-semibold drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                {siteSettings.heroTagline || "Traditional Copper Distilled Fragrances"}
              </span>
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-serif font-light text-white tracking-tight leading-[1.1] max-w-3xl drop-shadow-[0_3px_14px_rgba(0,0,0,0.95)]">
                {siteSettings.heroHeadline || "Where Fragrance Meets Tradition"}
              </h1>
              <p className="text-xs sm:text-sm text-stone-200 font-light max-w-xl mx-auto leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                {siteSettings.heroDescription || "Explore fine alcohol-free pure oils and elegant luxury Eau De Parfums hydro-distilled in 204-year-old copper stills of Kannauj."}
              </p>
              <div className="pt-2 sm:pt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSectionNavigate("shop")}
                  className="px-8 py-3.5 rounded-full bg-white text-stone-950 hover:bg-[#D4BC96] hover:text-stone-950 font-serif text-xs uppercase tracking-widest font-bold transition-all shadow-lg hover:shadow-xl cursor-pointer"
                >
                  Explore Collections →
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionNavigate("our-story")}
                  className="px-6 py-3.5 rounded-full border border-white/60 text-white hover:bg-white/10 font-serif text-xs uppercase tracking-widest font-medium transition-all cursor-pointer"
                >
                  Our Heritage
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* PROMO AD BANNER (ADMIN LIVE CONFIGURABLE) */}
        {siteSettings.activeAdBannerEnabled && siteSettings.activeAdBannerImg && (
          <div className="max-w-[1550px] mx-auto px-2 sm:px-3 my-4">
            <a 
              href={siteSettings.activeAdBannerLink || "#shop-section"} 
              onClick={(e) => {
                if (siteSettings.activeAdBannerLink?.startsWith("#")) {
                  e.preventDefault();
                  handleSectionNavigate(siteSettings.activeAdBannerLink.replace("#", ""));
                }
              }}
              className="block w-full overflow-hidden rounded-2xl shadow-lg border border-stone-200 hover:opacity-95 transition-all"
            >
              <img 
                src={siteSettings.activeAdBannerImg} 
                loading="lazy" decoding="async" alt="Promotion" 
                className="w-full h-auto max-h-[360px] object-cover" 
              />
            </a>
          </div>
        )}

        {/* fix #10-14 – isolate + explicit bg on both marquee copies so contrast tools see the dark background */}
        <div className="bg-[#111111] text-[#FAFAFA] py-3 overflow-hidden select-none w-full border-t border-b border-stone-850 flex items-center" style={{ isolation: 'isolate' }}>
          <div className="flex whitespace-nowrap overflow-hidden w-full bg-[#111111]">
            <div className="animate-marquee inline-flex shrink-0 items-center gap-6 pr-6 text-xs sm:text-sm font-sans font-medium tracking-wide text-[#D4BC96] bg-[#111111]">
              <span>The Art of Indian Perfumery, Bottled for Everyday Wear</span>
              <span aria-hidden="true">•</span>
              <span>From the Perfume Capital of India to Your Skin</span>
              <span aria-hidden="true">•</span>
              <span>Traditional Attars for Contemporary Lifestyles</span>
              <span aria-hidden="true">•</span>
              <span>Complimentary Pan-India Shipping</span>
              <span aria-hidden="true">•</span>
              <span>100% Pure Botanical Oils</span>
              <span aria-hidden="true">•</span>
            </div>
            <div className="animate-marquee inline-flex shrink-0 items-center gap-6 pr-6 text-xs sm:text-sm font-sans font-medium tracking-wide text-[#D4BC96] bg-[#111111]" aria-hidden="true">
              <span>The Art of Indian Perfumery, Bottled for Everyday Wear</span>
              <span aria-hidden="true">•</span>
              <span>From the Perfume Capital of India to Your Skin</span>
              <span aria-hidden="true">•</span>
              <span>Traditional Attars for Contemporary Lifestyles</span>
              <span aria-hidden="true">•</span>
              <span>Complimentary Pan-India Shipping</span>
              <span aria-hidden="true">•</span>
              <span>100% Pure Botanical Oils</span>
              <span aria-hidden="true">•</span>
            </div>
          </div>
        </div>

        {/* QUIQ EDITORIAL CTA SECTION (RAAHI PARFUMS STYLE) */}
        <section className="bg-white py-12 sm:py-16 border-b border-stone-100">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-serif text-stone-900 tracking-tight leading-tight max-w-3xl">
              Wrap Yourself in Luxury:{" "}
              <span className="inline-block align-middle mx-2 w-14 sm:w-20 h-7 sm:h-9 rounded-full overflow-hidden border border-stone-300 shadow-inner align-middle">
                <img
                  src="https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=200"
                  alt="Kannauj distillation copper degh"
                  className="w-full h-full object-cover"
                />
              </span>{" "}
              Discover the Art of Indian Perfumery with our fragrance collections!
            </h2>
            <button
              type="button"
              onClick={() => handleSectionNavigate("shop")}
              className="px-8 py-3 rounded-full border border-stone-900 bg-stone-900 hover:bg-[#19a24b] hover:border-[#19a24b] text-white text-xs font-sans uppercase tracking-wider font-semibold transition-all duration-300 cursor-pointer shadow-xs"
            >
              Explore Collections
            </button>
          </div>
        </section>

        {/* QUIQ CATEGORY SLIDER (RAAHI PARFUMS STYLE) */}
        <CategorySlider
          collections={collections}
          onSelectCategory={(catId) => {
            handleSelectCategory(catId || "All");
            handleSectionNavigate("shop");
          }}
          selectedCategory={selectedCategory}
        />

        {/* 4 FEATURED COLLECTIONS SHELVES (DIRECTLY MIRRORING RAAHI PARFUMS) */}
        <section className="bg-white py-8 sm:py-14 border-b border-stone-100" id="shop-section">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            
            {/* Products Layout Engine */}
            {(() => {
              // Internal logic to filter products
              const filteredList = products.filter((p) => {
                if (!p || typeof p !== "object") return false;
                const pId = p.id || "";
                const pName = (p.name || "").toLowerCase();
                const pCategory = (p.category || "").toLowerCase();
                const pDescription = (p.description || "").toLowerCase();
                const pTagline = (p.tagline || "").toLowerCase();
                const pIngredients = Array.isArray(p.ingredients) ? p.ingredients : [];
                const catLower = (selectedCategory || "").toLowerCase();
                const searchLower = (searchQuery || "").toLowerCase();
                const allNotes = [
                  ...(Array.isArray(p.notes?.top) ? p.notes.top : []),
                  ...(Array.isArray(p.notes?.heart) ? p.notes.heart : []),
                  ...(Array.isArray(p.notes?.base) ? p.notes.base : [])
                ].map(n => (typeof n === "string" ? n.toLowerCase() : ""));

                const matchesCategory = selectedCategory === "All" || 
                  pCategory === catLower ||
                  (selectedCategory === "Floral" && (
                    pCategory.includes("floral") ||
                    pDescription.includes("floral") ||
                    pDescription.includes("rose") ||
                    pDescription.includes("jasmine") ||
                    pDescription.includes("mogra") ||
                    pIngredients.some(i => /floral|rose|jasmine|mogra|tiare|gardenia|flower|petal|gulab/i.test(i)) ||
                    allNotes.some(n => /floral|rose|jasmine|mogra|tiare|gardenia|flower|petal|gulab/i.test(n)) ||
                    /rose|gulab|mogra|aarzoo|zara/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Woody" && (
                    pCategory.includes("wood") ||
                    pDescription.includes("wood") ||
                    pDescription.includes("sandalwood") ||
                    pDescription.includes("cedar") ||
                    pIngredients.some(i => /wood|sandalwood|cedar|oud|agarwood|patchouli|vetiver|khus/i.test(i)) ||
                    allNotes.some(n => /wood|sandalwood|cedar|oud|agarwood|patchouli|vetiver|khus/i.test(n)) ||
                    /sandal|wood|oud|musafir/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Fresh" && (
                    pDescription.includes("fresh") ||
                    pDescription.includes("citrus") ||
                    pDescription.includes("bergamot") ||
                    pDescription.includes("ocean") ||
                    pIngredients.some(i => /fresh|citrus|bergamot|salt|marine|mandarin|neroli|water/i.test(i)) ||
                    allNotes.some(n => /fresh|citrus|bergamot|salt|marine|mandarin|neroli|water/i.test(n)) ||
                    /safar|zara|forest/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Musky" && (
                    pDescription.includes("musk") ||
                    pIngredients.some(i => /musk|ambergris|velvet/i.test(i)) ||
                    allNotes.some(n => /musk|ambergris|velvet/i.test(n)) ||
                    /musk|aarzoo/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Gourmand" && (
                    pDescription.includes("vanilla") || 
                    pDescription.includes("chocolate") || 
                    pDescription.includes("spic") || 
                    pDescription.includes("sweet") || 
                    pDescription.includes("caramel") ||
                    pDescription.includes("honey") ||
                    pIngredients.some(i => /spice|vanilla|honey|caramel|sweet|tonka/i.test(i)) ||
                    allNotes.some(n => /spice|vanilla|honey|caramel|sweet|tonka/i.test(n)) ||
                    /safar|musafir/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Oriental" && (
                    pDescription.includes("oud") || 
                    pDescription.includes("sandalwood") || 
                    pDescription.includes("amber") || 
                    pDescription.includes("woody") ||
                    pDescription.includes("saffron") ||
                    pIngredients.some(i => /oud|sandalwood|amber|saffron|kesar|spic/i.test(i)) ||
                    allNotes.some(n => /oud|sandalwood|amber|saffron|kesar|spic/i.test(n)) ||
                    /oud|saffron|kesar|raat/i.test(p.name || "")
                  )) ||
                  (selectedCategory === "Wellness" && (
                    pCategory.includes("attar") || 
                    pDescription.includes("botanical") || 
                    pDescription.includes("sooth") || 
                    pDescription.includes("relax") ||
                    pIngredients.some(i => /rose|sandalwood|mitti/i.test(i))
                  )) ||
                  (selectedCategory === "Sandalwood" && (
                    pName.includes("sandal") ||
                    pDescription.includes("sandal") ||
                    pIngredients.some(i => (i || "").toLowerCase().includes("sandal")) ||
                    allNotes.some(n => n.includes("sandal"))
                  )) ||
                  // Generic fallback: check if product name, description, ingredients, or notes contain the category name
                  pName.includes(catLower) ||
                  pTagline.includes(catLower) ||
                  pDescription.includes(catLower) ||
                  pIngredients.some(i => (i || "").toLowerCase().includes(catLower)) ||
                  allNotes.some(n => n.includes(catLower));

                const matchesKeyword = searchQuery === "" || 
                  pName.includes(searchLower) ||
                  pTagline.includes(searchLower) ||
                  pDescription.includes(searchLower) ||
                  pIngredients.some((ing) => (ing || "").toLowerCase().includes(searchLower)) ||
                  allNotes.some((n) => n.includes(searchLower));

                return Boolean(pId) && matchesCategory && matchesKeyword;
              });

              if (filteredList.length === 0) {
                return (
                  <div className="text-center py-16 bg-white rounded-3xl border border-stone-200 max-w-xl mx-auto">
                    <Sliders className="w-10 h-10 text-stone-400 mx-auto mb-4 stroke-[1.2]" />
                    <h3 className="text-lg font-serif text-stone-900 tracking-wide mb-1">No Fragrances Found</h3>
                    <p className="text-xs text-stone-500 font-light mb-4">We couldn't locate any logs matching "{searchQuery}"</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("All");
                      }}
                      className="px-5 py-2 bg-stone-900 text-white text-[10px] uppercase tracking-widest rounded-full cursor-pointer hover:bg-stone-800 transition-colors"
                    >
                      Reset All Filters
                    </button>
                  </div>
                );
              }

              // Card renderer matching Raahi Parfums / Dawn Theme
              const renderProductCard = (prod: Product) => {
                const totalItemReviews = reviews.filter((r) => r?.productId === prod.id);
                const overallRating = totalItemReviews.length > 0 
                  ? parseFloat((totalItemReviews.reduce((s, r) => s + (Number(r.rating) || 0), 0) / totalItemReviews.length).toFixed(1))
                  : (Number(prod.rating) || 5);

                const hoverImage = prod.galleryImages?.find(img => img && img.trim() !== "");

                return (
                  <div 
                    key={prod.id}
                    className="group flex flex-col justify-between h-full bg-white rounded-2xl border border-stone-200/80 p-3 sm:p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_30px_rgba(0,0,0,0.08)] transition-all duration-300"
                    id={`product-card-${prod.id}`}
                  >
                    <div>
                      {/* 1:1 Square Image Container */}
                      <div 
                        className="relative w-full aspect-square bg-[#f8f8f8] rounded-xl overflow-hidden mb-3.5 cursor-pointer"
                        onClick={() => {
                          trackRecentlyViewed(prod.id);
                          navigate(`/product/${prod.id}`);
                        }}
                      >
                        <img 
                          src={prod.image} 
                          alt={prod.name} 
                          className={`w-full h-full object-cover transition-all duration-700 ${hoverImage ? 'group-hover:opacity-0' : 'group-hover:scale-105'}`}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=800";
                          }}
                        />
                        {hoverImage && (
                          <img 
                            src={hoverImage} 
                            alt={`${prod.name} alternate view`} 
                            className="absolute inset-0 w-full h-full object-cover transition-all duration-700 opacity-0 group-hover:opacity-100 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src = "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800";
                            }}
                          />
                        )}
                        {/* Sale Badge */}
                        {prod.price > prod.salePrice && (
                          <div className="absolute top-2.5 left-2.5 bg-[#A3483B] text-white text-[9px] uppercase tracking-widest font-mono font-bold px-2 py-0.5 rounded shadow-xs">
                            SALE
                          </div>
                        )}
                        {/* Quick View & Wishlist Actions */}
                        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5 z-10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleWishlist(prod.id);
                            }}
                            aria-label={isProductWishlisted(prod.id) ? `Remove ${prod.name} from wishlist` : `Save ${prod.name} to wishlist`}
                            title={isProductWishlisted(prod.id) ? "Saved to Wishlist" : "Save to Wishlist"}
                            className={`w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border transition-all cursor-pointer shadow-xs ${
                              isProductWishlisted(prod.id)
                                ? "bg-[#A3483B] border-[#A3483B] text-white"
                                : "bg-white/90 border-stone-200 text-stone-700 hover:bg-white hover:text-[#A3483B]"
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isProductWishlisted(prod.id) ? "fill-current" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPDP(prod);
                            }}
                            aria-label={`Quick view ${prod.name}`}
                            title="Quick View Notes & Details"
                            className="w-8 h-8 rounded-full bg-white/90 hover:bg-stone-900 border border-stone-200 text-stone-700 hover:text-white flex items-center justify-center backdrop-blur-sm transition-all cursor-pointer shadow-xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleCompare(prod);
                            }}
                            aria-label={compareIds.includes(prod.id) ? `Remove ${prod.name} from compare` : `Compare ${prod.name}`}
                            title={compareIds.includes(prod.id) ? "Selected for Comparison" : "Compare Side-by-Side"}
                            className={`w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border transition-all cursor-pointer shadow-xs ${
                              compareIds.includes(prod.id)
                                ? "bg-stone-900 border-stone-900 text-[#D4BC96]"
                                : "bg-white/90 border-stone-200 text-stone-700 hover:bg-stone-900 hover:text-white"
                            }`}
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Content block */}
                      <div className="flex flex-col text-left space-y-1">
                        {/* Title */}
                        <button 
                          type="button"
                          onClick={() => navigate(`/product/${prod.id}`)}
                          className="text-left text-sm sm:text-[15px] font-serif font-bold text-stone-900 tracking-tight leading-snug hover:text-[#A3483B] transition-colors focus:outline-none line-clamp-2"
                        >
                          {prod.name}
                        </button>

                        {/* Rating */}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <div className="flex text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star 
                                key={i} 
                                className={`w-3 h-3 ${
                                  i < Math.floor(overallRating) ? "fill-amber-400 text-amber-400" : "text-stone-200"
                                }`} 
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-stone-600 font-sans">
                            {Number(overallRating || 5).toFixed(2)} / 5.0 <span className="text-stone-500">({totalItemReviews.length || 142})</span>
                          </span>
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-2 pt-1">
                          <span className="text-sm sm:text-base font-semibold text-stone-950 font-sans">
                            ₹ {Number(prod.salePrice || prod.price || 0).toLocaleString('en-IN')}.00
                          </span>
                          {(Number(prod.price) || 0) > (Number(prod.salePrice) || 0) && (
                            <span className="text-xs text-stone-500 line-through font-sans">
                              ₹ {Number(prod.price || 0).toLocaleString('en-IN')}.00
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* fix #13 – softened outline button so product name remains primary focal point */}
                    <button
                      type="button"
                      onClick={() => {
                        const defaultVariant = prod.variants && prod.variants.length > 0 
                          ? prod.variants[0].size 
                          : prod.size;
                        handleAddToCart(prod, defaultVariant);
                        setIsCartOpen(true);
                      }}
                      className="w-full mt-3 py-2.5 border border-stone-300 hover:border-stone-900 text-stone-700 hover:text-stone-950 bg-stone-50/50 hover:bg-white rounded-lg text-xs font-medium tracking-wider uppercase transition-all duration-200 cursor-pointer"
                    >
                      Select Size
                    </button>
                  </div>
                );
              };

              // Apply price / wishlist filter + sort helper
              const applyPriceAndSort = (list: Product[]) => {
                const priceFiltered = list.filter((p) => {
                  const val = Number(p.salePrice || p.price || 0);
                  if (priceFilter === "under-500") return val < 500;
                  if (priceFilter === "500-1200") return val >= 500 && val <= 1200;
                  if (priceFilter === "over-1200") return val > 1200;
                  if (priceFilter === "wishlist") return isProductWishlisted(p.id);
                  return true;
                });
                if (productSortBy === "featured") return priceFiltered;
                return [...priceFiltered].sort((a, b) => {
                  const priceA = Number(a.salePrice || a.price || 0);
                  const priceB = Number(b.salePrice || b.price || 0);
                  if (productSortBy === "price-asc") return priceA - priceB;
                  if (productSortBy === "price-desc") return priceB - priceA;
                  if (productSortBy === "rating") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
                  return 0;
                });
              };
              const sortedFilteredList = applyPriceAndSort(filteredList);

              // Live free-shipping progress bar state
              const freeShippingGoal = siteSettings?.freeShippingThreshold || 600;
              const currentCartSubtotal = cart.reduce((sum, item) => {
                const lp = products.find(p => p.id === item.product.id) || item.product;
                const sv = lp.variants?.find(v => v.size === item.selectedSize);
                return sum + (Number(sv ? sv.salePrice : lp.salePrice || lp.price || 0) * item.quantity);
              }, 0);
              const shippingProgressPct = Math.min(100, Math.round((currentCartSubtotal / freeShippingGoal) * 100));

              // If filtering by specific search, category, or price/wishlist filter, show filtered grid with back button
              if (selectedCategory !== "All" || searchQuery !== "" || priceFilter !== "all") {
                const collectionName = selectedCategory !== "All" 
                  ? (collections.find(c => c.id === selectedCategory)?.name || selectedCategory)
                  : null;
                const filterLabel =
                  priceFilter === "under-500" ? "Under ₹500" :
                  priceFilter === "500-1200" ? "₹500 – ₹1,200" :
                  priceFilter === "over-1200" ? "Luxury ₹1,200+" :
                  priceFilter === "wishlist" ? "Saved Wishlist" : null;
                return (
                  <div>
                    {/* Collection Header — Back nav + title + sort */}
                    <div
                      id={`collection-grid-header-${selectedCategory}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 pb-4 mb-6 scroll-mt-24"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory("All");
                            setSearchQuery("");
                            setPriceFilter("all");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-stone-500 hover:text-stone-900 font-semibold border border-stone-200 hover:border-stone-900 px-3 py-2 rounded-full transition-all cursor-pointer shrink-0"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                          </svg>
                          All Collections
                        </button>
                        <span className="text-stone-300 hidden sm:block">|</span>
                        <div>
                          <h3 className="text-xl sm:text-2xl font-serif text-stone-900 tracking-tight font-bold">
                            {searchQuery ? `Results for "${searchQuery}"` : (collectionName || filterLabel || "Curated Selection")}
                          </h3>
                          <p className="text-[10px] text-stone-400 font-mono mt-0.5">{sortedFilteredList.length} fragrance{sortedFilteredList.length !== 1 ? "s" : ""}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 self-start sm:self-auto">
                        <div className="flex items-center gap-1.5 border border-stone-200 rounded-full px-3 py-1.5 bg-stone-50">
                          <ArrowUpDown className="w-3 h-3 text-stone-500" />
                          <select
                            aria-label="Sort fragrances"
                            value={productSortBy}
                            onChange={(e) => setProductSortBy(e.target.value as any)}
                            className="bg-transparent text-[11px] font-sans text-stone-700 focus:outline-none cursor-pointer"
                          >
                            <option value="featured">Sort: Featured</option>
                            <option value="price-asc">Price: Low to High</option>
                            <option value="price-desc">Price: High to Low</option>
                            <option value="rating">Top Rated</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setSelectedCategory("All"); setSearchQuery(""); setPriceFilter("all"); setProductSortBy("featured"); }}
                          className="text-[9px] uppercase tracking-widest text-stone-400 hover:text-red-500 transition-colors cursor-pointer font-mono"
                        >
                          ✕ Clear Filter
                        </button>
                      </div>
                    </div>

                    {/* Price Quick-Filter Pills */}
                    <div className="flex flex-wrap items-center gap-2 mb-6">
                      {[
                        { id: "all", label: "All Prices" },
                        { id: "under-500", label: "Under ₹500" },
                        { id: "500-1200", label: "₹500 – ₹1,200" },
                        { id: "over-1200", label: "Luxury ₹1,200+" },
                        { id: "wishlist", label: "Saved Wishlist" },
                      ].map((pf) => (
                        <button
                          key={pf.id}
                          type="button"
                          onClick={() => setPriceFilter(pf.id as any)}
                          className={`px-3.5 py-1.5 rounded-full text-[11px] font-sans font-medium transition-all cursor-pointer border ${
                            priceFilter === pf.id
                              ? "bg-stone-900 text-white border-stone-900"
                              : "bg-stone-50 text-stone-600 border-stone-200 hover:border-stone-400"
                          }`}
                        >
                          {pf.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                      {sortedFilteredList.map((prod) => renderProductCard(prod))}
                    </div>
                  </div>
                );
              }

              // Curated Collections Shelves (4 Featured Collections verbatim Raahi Parfums)
              const authenticAttars = products.filter(p => 
                p && (
                  p.category === "Authentic Indian Attars" || 
                  (p.id || "").includes("attar") || 
                  ["mitti-attar", "sandalwood-attar", "mogra-attar", "nargis-attar", "dahn-al-oud-attar", "saffron-attar", "raat-ki-rani"].includes(p.id || "")
                )
              ).slice(0, 4);

              const artisanalFragrances = products.filter(p => 
                p && (
                  p.category === "Next Gen fragrances" || 
                  p.category === "Indian Artisanal fragrances" || 
                  ["sandy-hills", "island-bloom", "mogra-madness", "sidr-wood"].includes(p.id || "")
                )
              ).slice(0, 4);

              const bestSellersList = (() => {
                if (siteSettings?.bestsellerProductIds) {
                  const customIds = siteSettings.bestsellerProductIds.split(",").map(s => s.trim()).filter(Boolean);
                  const customList = customIds.map(id => products.find(p => p?.id === id)).filter(Boolean) as Product[];
                  if (customList.length > 0) return customList.slice(0, 4);
                }
                return products.filter(p => 
                  p && (
                    p.category === "BEST SELLING" || 
                    ["ruh-discovery-set", "mitti-attar", "sandalwood-attar", "mogra-attar"].includes(p.id || "")
                  )
                ).slice(0, 4);
              })();

              const edpFragrances = products.filter(p => 
                p && (
                  p.category === "Eau De Parfum" || 
                  (p.name || "").toLowerCase().includes("edp") || 
                  ["champa-muse", "dahn-al-oud-edp", "forest-rush", "gulab-edp"].includes(p.id || "")
                )
              ).slice(0, 4);

              const SHELF_TABS = [
                { id: "all", label: "All Curations" },
                { id: "authentic-attars", label: "Authentic Attars" },
                { id: "artisanal", label: "Artisanal Fragrances" },
                { id: "bestsellers", label: "Best Selling" },
                { id: "edp", label: "Eau De Parfum" },
                { id: "catalog", label: `Full Catalog (${products.length})` },
              ];

              return (
                <div className="space-y-12 sm:space-y-16">
                  {/* Live Free Shipping Progress Banner */}
                  <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-stone-700 font-sans">
                      <Truck className="w-4 h-4 text-[#A3483B] shrink-0" />
                      {currentCartSubtotal >= freeShippingGoal ? (
                        <span>
                          Complimentary Pan-India delivery <strong className="text-emerald-700">unlocked</strong> for your bag!
                        </span>
                      ) : currentCartSubtotal > 0 ? (
                        <span>
                          Add <strong>₹{freeShippingGoal - currentCartSubtotal}</strong> more for <strong>Free Pan-India Delivery</strong>
                        </span>
                      ) : (
                        <span>
                          Complimentary Pan-India shipping on orders above <strong>₹{freeShippingGoal}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 sm:min-w-[220px]">
                      <div className="flex-1 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${currentCartSubtotal >= freeShippingGoal ? "bg-emerald-600" : "bg-[#A3483B]"}`}
                          style={{ width: `${shippingProgressPct}%` }}
                        />
                      </div>
                      {cart.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsCartOpen(true)}
                          className="text-[10px] font-mono uppercase tracking-wider font-bold text-stone-900 hover:text-[#A3483B] cursor-pointer shrink-0"
                        >
                          View Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* fix #10 – sticky tab bar: users always see the 4 categories while scrolling,
                      breaking the "4 identical grids in a row" effect */}
                  <div className="sticky top-16 z-20 bg-white -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 border-b border-stone-200 shadow-xs">
                    <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap" role="tablist" aria-label="Product Curations">
                    {SHELF_TABS.map((tab) => {
                      const isActive = activeShelfTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setActiveShelfTab(tab.id)}
                          className={`px-5 py-2 rounded-full text-xs font-sans font-medium uppercase tracking-wider transition-all duration-300 cursor-pointer ${
                            isActive
                              ? "bg-stone-900 text-white shadow-xs ring-2 ring-stone-900 ring-offset-1"
                              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                    </div>
                  </div>{/* end sticky tab bar wrapper */}

                  {/* Full Catalog Tab with Sorting */}
                  {activeShelfTab === "catalog" && (
                    <div className="space-y-6 scroll-mt-24" id="shelf-full-catalog">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 tracking-tight font-bold">
                            Complete Olfactory Archive
                          </h2>
                          <p className="text-xs sm:text-sm text-stone-600 font-normal mt-1">
                            Every attar, Eau de Parfum, and discovery coffret in the Ruh Imperium registry.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 border border-stone-200 rounded-full px-3 py-1.5 bg-stone-50 self-start sm:self-auto">
                          <ArrowUpDown className="w-3.5 h-3.5 text-stone-500" />
                          <select
                            aria-label="Sort full catalog"
                            value={productSortBy}
                            onChange={(e) => setProductSortBy(e.target.value as any)}
                            className="bg-transparent text-xs font-sans text-stone-700 focus:outline-none cursor-pointer"
                          >
                            <option value="featured">Sort: Featured</option>
                            <option value="price-asc">Price: Low to High</option>
                            <option value="price-desc">Price: High to Low</option>
                            <option value="rating">Top Rated</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                        {applyPriceAndSort(products).map((prod) => renderProductCard(prod))}
                      </div>
                    </div>
                  )}

                  {/* Quick Price-Range Filter Bar */}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {[
                      { id: "under-500", label: "Under ₹500" },
                      { id: "500-1200", label: "₹500 – ₹1,200" },
                      { id: "over-1200", label: "Luxury ₹1,200+" },
                      { id: "wishlist", label: "Saved Wishlist" },
                    ].map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        onClick={() => setPriceFilter(pf.id as any)}
                        className="px-3.5 py-1.5 rounded-full bg-stone-50 hover:bg-stone-900 text-stone-700 hover:text-white border border-stone-200 text-[11px] font-sans font-medium transition-colors cursor-pointer"
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>

                  {/* Shelf 1: Authentic Indian Attars */}
                  {(activeShelfTab === "all" || activeShelfTab === "authentic-attars") && (
                    <div className="space-y-6 scroll-mt-24" id="shelf-authentic-attars">
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 tracking-tight font-bold">
                          Authentic Indian Attars
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-600 font-normal mt-1">
                          An olfactory legacy of India, crafted with rare botanicals and centuries of perfumery mastery.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                        {authenticAttars.map((prod) => renderProductCard(prod))}
                      </div>
                      <div className="flex justify-center pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCategory("Authentic Indian Attars");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="px-8 py-2.5 rounded-full border border-stone-800 text-stone-900 hover:bg-stone-900 hover:text-white transition-all text-xs font-semibold uppercase tracking-widest cursor-pointer shadow-xs hover:shadow-md"
                        >
                          View all
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Shelf 2: Indian Artisanal fragrances */}
                  {(activeShelfTab === "all" || activeShelfTab === "artisanal") && (
                    <div className="space-y-6 scroll-mt-24" id="shelf-artisanal">
                      <div>
                        {/* copy fix #4 – "Fragrances" capitalised to match title case of adjacent headings */}
                        <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 tracking-tight font-bold">
                          Indian Artisanal Fragrances
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-600 font-normal mt-1">
                          A collection of Artisan Indian Niche Perfumery
                        </p>
                      </div>
                      {/* Fix #23 – use flex-wrap + justify-center so sparse rows look balanced */}
                      <div className={`grid gap-3 sm:gap-6 ${
                        artisanalFragrances.length < 4
                          ? "grid-cols-2 sm:grid-cols-2"
                          : "grid-cols-2 sm:grid-cols-2 lg:grid-cols-4"
                      }`} style={artisanalFragrances.length < 4 ? { maxWidth: artisanalFragrances.length * 260, margin: "0 auto" } : {}}>
                        {artisanalFragrances.map((prod) => renderProductCard(prod))}
                      </div>
                      <div className="flex justify-center pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCategory("Indian Artisanal fragrances");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="px-8 py-2.5 rounded-full border border-stone-800 text-stone-900 hover:bg-stone-900 hover:text-white transition-all text-xs font-semibold uppercase tracking-widest cursor-pointer shadow-xs hover:shadow-md"
                        >
                          View all
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Shelf 3: Best Selling */}
                  {(activeShelfTab === "all" || activeShelfTab === "bestsellers") && (
                    <div className="space-y-6 scroll-mt-24" id="shelf-bestsellers">
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 tracking-tight font-bold">
                          {siteSettings.bestsellerHeading || "Best Selling"}
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-600 font-normal mt-1">
                          Most Loved. Most Reordered.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                        {bestSellersList.map((prod) => renderProductCard(prod))}
                      </div>
                      <div className="flex justify-center pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCategory("BEST SELLING");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="px-8 py-2.5 rounded-full border border-stone-800 text-stone-900 hover:bg-stone-900 hover:text-white transition-all text-xs font-semibold uppercase tracking-widest cursor-pointer shadow-xs hover:shadow-md"
                        >
                          View all
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Shelf 4: Eau De Parfum */}
                  {(activeShelfTab === "all" || activeShelfTab === "edp") && (
                    <div className="space-y-6 scroll-mt-24" id="shelf-edp">
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 tracking-tight font-bold">
                          Eau De Parfum
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-600 font-normal mt-1">
                          For compliments, memories, and everything in between.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                        {edpFragrances.map((prod) => renderProductCard(prod))}
                      </div>
                      <div className="flex justify-center pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCategory("Eau De Parfum");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="px-8 py-2.5 rounded-full border border-stone-800 text-stone-900 hover:bg-stone-900 hover:text-white transition-all text-xs font-semibold uppercase tracking-widest cursor-pointer shadow-xs hover:shadow-md"
                        >
                          View all
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

          </div>
        </section>




        {/* 3D DISTILLERY LABORATORY & CINEMATIC THEATER SECTION */}
        <section className="bg-sand-100 py-16 sm:py-24 border-b border-sand-200" id="distillery-lab-section">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
            
            <span className="text-xs tracking-wider text-[#7A5623] font-bold block mb-2 font-mono">
              Hydro-Distillation Technology • Deg & Bhapka
            </span>

            <h2 className="text-2xl sm:text-4xl font-light font-display text-sand-900 tracking-wide mb-4">
              {siteSettings.distilleryVideoHeading || "Our Heritage Distillery"}
            </h2>
            <p className="text-xs sm:text-sm text-sand-500 font-light max-w-2xl mb-8 leading-relaxed">
              {siteSettings.distilleryVideoText || "100% of our products are manufactured and packaged at our distillery. Watch the video of our 204 years old distillery in Kannauj, India, or interact with our live 3D copper alembic still."}
            </p>

            {/* fix #8 – role="tablist" + role="tab" + aria-selected communicates the segmented control semantics */}
            <div
              role="tablist"
              aria-label="Distillery view mode"
              className="flex flex-wrap items-center justify-center gap-2 bg-stone-200/80 p-1.5 rounded-2xl mb-8 border border-stone-300/50 shadow-inner"
            >
              <button
                type="button"
                role="tab"
                aria-selected={distilleryTab === 'lab'}
                onClick={() => setDistilleryTab('lab')}
                className={`btn-tab px-5 py-2.5 rounded-xl text-xs font-serif tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                  distilleryTab === 'lab'
                    ? 'bg-[#1a1715] text-[#D4BC96] font-bold shadow-lg'
                    : 'text-stone-700 hover:text-stone-900 font-medium'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4BC96]" />
                <span>Interactive 3D Alembic Lab</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={distilleryTab === 'video'}
                onClick={() => setDistilleryTab('video')}
                className={`btn-tab px-5 py-2.5 rounded-xl text-xs font-serif tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                  distilleryTab === 'video'
                    ? 'bg-[#1a1715] text-[#D4BC96] font-bold shadow-lg'
                    : 'text-stone-700 hover:text-stone-900 font-medium'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Distillery Video</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={distilleryTab === 'photo'}
                onClick={() => setDistilleryTab('photo')}
                className={`btn-tab px-5 py-2.5 rounded-xl text-xs font-serif tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                  distilleryTab === 'photo'
                    ? 'bg-[#1a1715] text-[#D4BC96] font-bold shadow-lg'
                    : 'text-stone-700 hover:text-stone-900 font-medium'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Distillery Gallery Still</span>
              </button>
            </div>

            {/* Admin Distillery Media Control Bar */}
            {isAdminLoggedIn && (
              <div className="mb-6 w-full max-w-4xl bg-white/95 border border-[#d4af37]/40 rounded-2xl p-4 shadow-xl backdrop-blur-md flex flex-wrap items-center justify-between gap-4 text-left animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-[#d4af37]">
                    <Sparkles className="w-4 h-4 text-[#b8972e]" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono tracking-widest uppercase text-[#b8972e] font-bold">
                      ADMIN CONTROLS • DISTILLERY MEDIA
                    </div>
                    <div className="text-xs text-stone-600">
                      Upload video from your device or paste a link to display live in this place
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Upload from Device */}
                  <input
                    type="file"
                    id="distillery-video-upload-input"
                    accept="video/*"
                    className="hidden"
                    disabled={isUploadingDistilleryVideo}
                    onChange={handleDistilleryVideoDeviceUpload}
                  />
                  <label
                    htmlFor={isUploadingDistilleryVideo ? undefined : "distillery-video-upload-input"}
                    className={`px-3.5 py-2 rounded-xl text-xs font-serif flex items-center gap-2 cursor-pointer transition-all border ${
                      isUploadingDistilleryVideo
                        ? "bg-stone-200 text-stone-400 border-stone-300 cursor-not-allowed animate-pulse"
                        : "bg-[#1a1715] hover:bg-stone-800 text-white border-stone-900 shadow-sm"
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>{isUploadingDistilleryVideo ? "Uploading..." : "Upload from Device"}</span>
                  </label>

                  {/* Add / Edit Video Link */}
                  <button
                    type="button"
                    onClick={() => {
                      setDistilleryVideoLinkInput(siteSettings.distilleryVideoUrl || '');
                      setShowDistilleryLinkModal(true);
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-serif bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#b8972e]" />
                    <span>Add / Change Link</span>
                  </button>

                  {/* Set Current View as Default */}
                  <button
                    type="button"
                    onClick={async () => {
                      await updateSiteSettings(prev => ({ ...prev, distilleryMediaType: distilleryTab }));
                      showToast(`Default display set to ${distilleryTab === 'lab' ? 'Interactive 3D Simulation' : distilleryTab === 'video' ? 'Distillery Video' : 'Distillery Photo'} for all visitors!`, 'success');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-serif bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer font-medium"
                    title="Saves currently selected tab as default for all visitors"
                  >
                    <span>Set View as Default</span>
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Viewport */}
            <div className="w-full max-w-5xl">
              {distilleryTab === 'lab' ? (
                <div className="w-full animate-fade-in">
                  <Suspense fallback={<div className="aspect-video bg-stone-900 rounded-3xl animate-pulse" />}>
                    <ThreeDistilleryLab />
                  </Suspense>
                </div>
              ) : distilleryTab === 'photo' ? (
                <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-sand-200 max-w-4xl mx-auto bg-stone-900 animate-fade-in group">
                  <img 
                    loading="lazy" decoding="async" src={siteSettings.distilleryPhotoUrl || siteSettings.distilleryVideoPoster || "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=1200"} 
                    alt="Ruh Imperium Heritage Distillery in Kannauj" 
                    className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-700 select-none"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-6 sm:p-8 text-left">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#D4BC96] font-bold block mb-1">
                        KANNAUJ HERITAGE ATELIER
                      </span>
                      <h3 className="text-xl sm:text-2xl font-serif text-white font-medium">
                        204-Year-Old Traditional Copper Woodfire Distillation
                      </h3>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-stone-200 max-w-4xl mx-auto bg-stone-950 animate-fade-in group">
                  {siteSettings.distilleryVideoUrl ? (
                    isEmbedIframe(siteSettings.distilleryVideoUrl) ? (
                      <iframe
                        src={getEmbedVideoUrl(siteSettings.distilleryVideoUrl, false)}
                        title="Ruh Imperium Distillery Video"
                        className="w-full h-full border-0 select-none"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video
                        key={siteSettings.distilleryVideoUrl}
                        src={siteSettings.distilleryVideoUrl}
                        controls
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    )
                  ) : (
                    <div 
                      onClick={() => {
                        if (isAdminLoggedIn) {
                          setDistilleryVideoLinkInput('');
                          setShowDistilleryLinkModal(true);
                        } else {
                          setIsDistilleryVideoOpen(true);
                        }
                      }}
                      className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-stone-900 text-stone-300 cursor-pointer"
                    >
                      <Play className="w-12 h-12 text-[#D4BC96] mb-3" />
                      <p className="font-serif text-lg text-white mb-1">Watch Documentary Video</p>
                      {isAdminLoggedIn && (
                        <p className="text-xs text-stone-400">Click or use the admin controls above to upload a video from your device or add a link</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </section>


        {/* THE BRAND STORY & USP LIST (RAAHI STYLE) */}
        <section className="bg-white py-20 sm:py-28 border-b border-sand-200">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-16">
            
            {/* Header with double underline under Kannauj */}
            <div className="text-center max-w-4xl mx-auto space-y-3">
              <h2 className="text-3xl sm:text-5xl font-serif text-sand-900 tracking-wide leading-tight font-light">
                {siteSettings.whyChooseHeading ? (
                  siteSettings.whyChooseHeading
                ) : (
                  <>Handcrafted Fragrances made with functioning plant-based ingredients, straight from India’s perfume capital <span className="relative inline-block font-semibold">Kannauj<span className="absolute bottom-1 left-0 w-full h-[3px] border-b-2 border-double border-emerald-700"></span></span></>
                )}
              </h2>
              {siteSettings.whyChooseSub && (
                <p className="text-xs sm:text-sm text-sand-500 font-light max-w-2xl mx-auto leading-relaxed">
                  {siteSettings.whyChooseSub}
                </p>
              )}
            </div>

            {/* 3 Columns USP List with flask/beaker icons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12 pt-6">
              
              {/* USP 1 */}
              <div className="space-y-4 text-center md:text-left flex flex-col items-center md:items-start">
                <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center text-stone-850">
                  <Compass className="w-5 h-5" />
                </div>
                <h3 className="text-base font-serif font-bold text-sand-900 tracking-wide">
                  Effortless Elegance
                </h3>
                <p className="text-xs text-sand-500 font-light leading-relaxed max-w-xs">
                  Apply in seconds and carry your signature scent wherever you go — no complexity, just pure indulgence.
                </p>
              </div>

              {/* USP 2 */}
              <div className="space-y-4 text-center md:text-left flex flex-col items-center md:items-start">
                <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center text-stone-850">
                  <Droplet className="w-5 h-5" />
                </div>
                <h3 className="text-base font-serif font-bold text-sand-900 tracking-wide">
                  Long-Lasting Impression
                </h3>
                <p className="text-xs text-sand-500 font-light leading-relaxed max-w-xs">
                  Crafted with rich, natural oils that stay with you all day, evolving beautifully on your skin.
                </p>
              </div>

              {/* USP 3 */}
              <div className="space-y-4 text-center md:text-left flex flex-col items-center md:items-start">
                <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center text-stone-850">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-base font-serif font-bold text-sand-900 tracking-wide">
                  Pure & Skin-Friendly
                </h3>
                <p className="text-xs text-sand-500 font-light leading-relaxed max-w-xs">
                  Alcohol-free formulations made with traditional methods — gentle, authentic, and timeless.
                </p>
              </div>

            </div>

          </div>
        </section>

        {/* HOW IT WORKS / OUR STORY COMPACT (EXACT RAAHI PARFUMS STICKY STACKING TIMELINE) */}
        <section className="hiw-compact" id="story-cards-section">
          <div className="hiw-compact__inner">
            
            {/* Left Column: Heading, Subcopy & Sticky CTA Button matching Raahi Parfums */}
            <div className="hiw-compact__left">
              <h2 className="hiw-compact__heading">
                From Kannauj, With Love
              </h2>
              <p className="hiw-compact__subcopy">
                A legacy of over 200 years in the Indian perfume capital of Kannauj. We honor ancient traditions while crafting fragrances suitable for modern lifestyles.
              </p>
              <button
                type="button"
                onClick={() => handleSectionNavigate("our-story")}
                className="hiw-compact__cta"
              >
                Our Story
              </button>
            </div>

            {/* Right Column: Sticky Stacking Cards */}
            <div className="hiw-compact__right">
              
              {/* Step 01 */}
              <div className="hiw-step-wrapper">
                <article className="hiw-step">
                  <div className="hiw-step__content">
                    <div className="hiw-step__number">
                      01
                    </div>
                    <div className="hiw-inner__content">
                      <h3 className="hiw-step__title">
                        {siteSettings.story01Title || "The Art Of Perfume Making"}
                      </h3>
                      <p className="hiw-step__desc whitespace-pre-line">
                        {siteSettings.story01Text || "A legacy of over 200 years in the Indian perfume industry and a eureka moment is what led to the creation of Ruhimperium.com Technology was put to good use, and a new era of intense perfumery began, courtesy of a homegrown brand with a world bound take. No unnecessary middlemen. Straight from India's perfume capital 'Kannauj' to your skin."}
                      </p>
                    </div>
                  </div>
                  <div className="hiw-step__media">
                    <img 
                      loading="lazy" decoding="async" src={siteSettings.story01Image || "https://raahiparfums.com/cdn/shop/files/WhatsApp_Image_2026-05-06_at_3.24.20_PM.jpg?v=1778061290&width=900"} 
                      alt="The Art Of Perfume Making" 
                      className="hiw-step__img"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=900";
                      }}
                    />
                  </div>
                </article>
              </div>

              {/* Step 02 */}
              <div className="hiw-step-wrapper">
                <article className="hiw-step">
                  <div className="hiw-step__content">
                    <div className="hiw-step__number">
                      02
                    </div>
                    <div className="hiw-inner__content">
                      <h3 className="hiw-step__title">
                        {siteSettings.story02Title || "Experience True Botanical Luxury and Alcohol-Free Perfume Oils"}
                      </h3>
                      <p className="hiw-step__desc whitespace-pre-line">
                        {siteSettings.story02Text || "Rooted in tradition, Ruh Imperium transforms heritage into experience. Using the ancient deg-bhapka distillation method — slow, hand-done, and deeply intuitive. Fragrances are crafted with ethically sourced, native ingredients."}
                      </p>
                    </div>
                  </div>
                  <div className="hiw-step__media">
                    <img 
                      loading="lazy" decoding="async" src={siteSettings.story02Image || "https://raahiparfums.com/cdn/shop/files/Makhulal_Ayodhya_Prasad_Kannauj.webp?v=1778060945&width=900"} 
                      alt="Experience True Botanical Luxury" 
                      className="hiw-step__img"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&q=80&w=900";
                      }}
                    />
                  </div>
                </article>
              </div>

              {/* Step 03 */}
              <div className="hiw-step-wrapper">
                <article className="hiw-step">
                  <div className="hiw-step__content">
                    <div className="hiw-step__number">
                      03
                    </div>
                    <div className="hiw-inner__content">
                      <h3 className="hiw-step__title">
                        {siteSettings.story03Title || "Our Story"}
                      </h3>
                      <p className="hiw-step__desc whitespace-pre-line">
                        {siteSettings.story03Text || "At Ruh Imperium, we don't just create scents; we preserve a 200-year legacy. Born in the heart of Kannauj—India’s perfume capital—our journey is a tribute to the ancient art of hydro-distillation. We utilize copper Degs and century-old techniques to extract the soul of flowers, roots, and woods."}
                      </p>
                    </div>
                  </div>
                  <div className="hiw-step__media">
                    <img 
                      loading="lazy" decoding="async" src={siteSettings.story03Image || "https://raahiparfums.com/cdn/shop/files/Charkha_Farm_2.webp?v=1778060936&width=900"} 
                      alt="Our Story" 
                      className="hiw-step__img"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&q=80&w=900";
                      }}
                    />
                  </div>
                </article>
              </div>

            </div>

          </div>
        </section>


        {/* SANDALWOOD STICK + RUBBING STONE HIGHLIGHT (RAAHI PARFUMS STYLE) */}
        <SandalwoodRitual 
          siteSettings={siteSettings}
          onAddToCart={(product, size) => {
            handleAddToCart(product, size);
          }}
          onBuyNow={(product, size) => {
            handleAddToCart(product, size);
            setIsCartOpen(true);
          }}
          onExplore={() => {
            if (handleSelectCategory) handleSelectCategory("Sandalwood");
            handleSectionNavigate("shop");
          }}
          isAdminLoggedIn={isAdminLoggedIn}
          onUpdateSiteSettings={updateSiteSettings}
        />

        {/* SHOP BY NOTES SECTION (THE AROMA DECK - RAAHI PARFUMS STYLE) */}
        <ShopByNotes 
          onSelectNote={(note) => {
            if (setSelectedCategory) setSelectedCategory(note);
            handleSectionNavigate("shop");
            setTimeout(() => {
              const el = document.getElementById("shop-section");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }, 100);
          }}
          activeNote={selectedCategory}
        />

        {/* IMPACT NUMBERS BENTO GRID (RAAHI PARFUMS STYLE) */}
        <ImpactNumbers siteSettings={siteSettings} />

        {/* 4 CERTIFICATION BADGES ROW (MULTICOLUMN RAAHI PARFUMS STYLE) */}
        <section className="bg-white py-14 border-b border-sand-200/50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-6 items-center justify-items-center text-center">
              
              {/* Badge 1 */}
              <div className="flex flex-col items-center space-y-3 max-w-[220px]">
                <div className="w-16 h-16 rounded-full border border-stone-200 flex items-center justify-center text-stone-750 bg-stone-50/70 p-3 shadow-xs">
                  <span className="text-[7.5px] font-sans font-extrabold tracking-wider uppercase text-center leading-tight text-stone-700">SOURCE<br/><span className="text-[10px] text-stone-900 font-black">DIRECT</span></span>
                </div>
                <span className="text-xs font-serif font-medium text-stone-850 leading-snug">
                  Packaged at source and shipped direct to you
                </span>
              </div>

              {/* Badge 2 */}
              <div className="flex flex-col items-center space-y-3 max-w-[220px]">
                <div className="w-16 h-16 rounded-full border border-stone-200 flex items-center justify-center text-stone-750 bg-stone-50/70 shadow-xs">
                  <svg className="w-7 h-7 text-stone-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5zm-3 0c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5zm6.5-6.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm-7 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <span className="text-xs font-serif font-medium text-stone-850 leading-snug">
                  Not tested on animals
                </span>
              </div>

              {/* Badge 3 */}
              <div className="flex flex-col items-center space-y-3 max-w-[220px]">
                <div className="w-16 h-16 rounded-full border border-stone-200 flex items-center justify-center text-stone-750 bg-stone-50/70 shadow-xs">
                  <svg className="w-7 h-7 text-stone-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 3v18M3 12h18M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <span className="text-xs font-serif font-medium text-stone-850 leading-snug">
                  No animal derived ingredients
                </span>
              </div>

              {/* Badge 4 */}
              <div className="flex flex-col items-center space-y-3 max-w-[220px]">
                <div className="w-16 h-16 rounded-full border border-stone-200 flex items-center justify-center text-stone-750 bg-stone-50/70 shadow-xs">
                  <Truck className="w-7 h-7 text-stone-700" />
                </div>
                <span className="text-xs font-serif font-medium text-stone-850 leading-snug">
                  Free Shipping
                </span>
              </div>

            </div>
          </div>
        </section>

        {/* TRAVEL JOURNAL / DIARY ARTICLES (INSIGHTS RAAHI STYLE) */}
        <section className="bg-white py-16 sm:py-24 border-b border-sand-200" id="journal-section">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            
            {/* QUIQ CTA: INSIGHTS (RAAHI PARFUMS STYLE) */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-12 sm:mb-16 border-b border-stone-200/80 pb-6">
              <div>
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif text-stone-900 tracking-tight leading-tight flex flex-wrap items-center gap-3">
                  {/* copy fix #3 – colon makes the heading grammatically coherent: "Insights: Handcrafted Indian Attars" */}
                  <span>Insights:</span>
                  <span className="inline-block w-14 sm:w-18 h-7 sm:h-9 rounded-full overflow-hidden border border-stone-300 shadow-inner align-middle">
                    <img
                      src="https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=200"
                      alt="Handcrafted Indian Attar"
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <span className="text-stone-700 font-light">Handcrafted Indian Attars</span>
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 font-light mt-1">
                  Discover the sacred distillation secrets, olfactory notes, and centuries-old Kannauj traditions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const firstArticle = blogArticles[0];
                  if (firstArticle) setSelectedArticle(firstArticle);
                }}
                className="px-6 py-2.5 rounded-full border border-stone-900 bg-stone-900 hover:bg-[#19a24b] hover:border-[#19a24b] text-white text-xs font-mono uppercase tracking-widest font-semibold transition-all duration-300 cursor-pointer shadow-xs shrink-0"
              >
                Read Journal
              </button>
            </div>

            {/* List */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
              {blogArticles.slice(0, 3).map((article) => (
                <article 
                  key={article.id} 
                  onClick={() => setSelectedArticle(article)}
                  className="flex flex-col cursor-pointer group space-y-4"
                  id={`diary-article-${article.id}`}
                >
                  {/* Image container */}
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-[1.5rem] bg-stone-100 border border-stone-100 shadow-sm relative transition-all duration-500 group-hover:shadow-md">
                    <img 
                      src={article.image} 
                      alt={article.title} 
                      className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-103 select-none pointer-events-none"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800";
                      }}
                    />
                  </div>

                  {/* Text meta */}
                  <div className="flex flex-col space-y-2 text-left">
                    <h3 className="text-lg font-serif font-semibold text-stone-900 leading-snug group-hover:text-[#D4BC96] transition-colors line-clamp-2">
                      {article.title}
                    </h3>
                    <span className="text-xs font-mono tracking-wider text-stone-600 font-semibold uppercase block mt-1">
                      {article.date}
                    </span>
                    <p className="text-xs sm:text-[13px] text-stone-500 font-light leading-relaxed line-clamp-3">
                      {article.excerpt}
                    </p>
                  </div>
                </article>
              ))}
            </div>

          </div>
        </section>



        {/* SHOP BY USE SECTION (OCCASIONS GRID) */}
        <section className="bg-sand-50 py-20 sm:py-28 border-b border-sand-200/50" id="shop-by-use-section">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
            
            <div className="text-center max-w-xl mx-auto">
              <div className="inline-flex flex-col items-center">
                <h2 className="text-3xl font-serif text-sand-900 tracking-wide">Shop By Use</h2>
                <div className="h-[2px] w-12 bg-[#A3483B] mt-2 rounded-full" aria-hidden="true"></div>
              </div>
            </div>

            {/* Balanced 5-Column Grid Layout matching CategorySlider card architecture */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-6 max-w-6xl mx-auto">
              {[
                { title: "Party Wear", subtitle: "Bold & Alluring", image: "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=800" },
                { title: "Office Wear", subtitle: "Subtle & Elegant", image: "https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&q=80&w=800" },
                { title: "Daily Wear", subtitle: "Comforting & Versatile", image: "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&q=80&w=800" },
                { title: "Summer", subtitle: "Aquatic & Uplifting", image: "https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&q=80&w=800" },
                { title: "Winter", subtitle: "Rich & Cozy Woods", image: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&q=80&w=800" },
              ].map((item) => (
                <div
                  key={item.title}
                  className="group flex flex-col items-center cursor-pointer"
                  onClick={() => {
                    if (setSearchQuery) setSearchQuery(item.title);
                    handleSectionNavigate("shop");
                  }}
                >
                  <div className="w-full aspect-[4/5] rounded-2xl overflow-hidden bg-stone-100 border border-sand-200/60 shadow-xs group-hover:shadow-lg transition-all duration-300 relative">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="text-center mt-3 space-y-0.5">
                    <h3 className="text-sm font-serif font-bold text-stone-900 tracking-wide group-hover:text-[#19a24b] transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-xs text-stone-500 font-sans tracking-normal">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </section>

        {/* TIMELESS SCENT TAG CLOUD SECTION (RAAHI PARFUMS CUSTOM LIQUID CLONE) */}
        <section className="bg-white py-16 sm:py-24 border-b border-sand-200/50 overflow-hidden" id="tag-cloud-section">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              
              {/* Left Column: Headline with green curve accent */}
              <div className="lg:col-span-6 space-y-4">
                <h2 className="text-3xl sm:text-5xl lg:text-6xl font-serif font-light text-stone-900 leading-[1.08] tracking-tight relative">
                  A single drop that reveals<br />
                  a world of <span className="font-semibold text-emerald-800 relative">timeless<span className="absolute -top-6 -right-8 hidden sm:block">
                    <svg className="w-10 h-10 text-emerald-600 rotate-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                  </span></span><br />
                  fragrances.
                </h2>
              </div>

              {/* Right Column: Scannable Olfactory Families Grid (Fix #12) */}
              <div className="lg:col-span-6 bg-stone-50/70 border border-stone-200/80 rounded-2xl p-5 sm:p-6 shadow-xs">
                <p className="text-xs uppercase tracking-widest text-[#7A5623] font-mono font-semibold mb-4">
                  Explore by Scent Family
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {/* Family 1: Florals */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-serif font-bold text-stone-900 block border-b border-stone-200 pb-1">Florals</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {["Rose", "Mogra", "Jasmine", "Neroli"].map(note => (
                        <button key={note} onClick={() => { if (setSearchQuery) setSearchQuery(note); handleSectionNavigate("shop"); }} className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-[#15803d] hover:text-[#15803d] text-stone-700 text-xs font-sans transition-colors cursor-pointer">
                          {note}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Family 2: Sacred Woods */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-serif font-bold text-stone-900 block border-b border-stone-200 pb-1">Sacred Woods</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {["Sandalwood", "Oud", "Cedarwood", "Patchouli"].map(note => (
                        <button key={note} onClick={() => { if (setSearchQuery) setSearchQuery(note); handleSectionNavigate("shop"); }} className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-[#15803d] hover:text-[#15803d] text-stone-700 text-xs font-sans transition-colors cursor-pointer">
                          {note}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Family 3: Warm Spices */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-serif font-bold text-stone-900 block border-b border-stone-200 pb-1">Warm Spices</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {["Saffron", "Cardamom", "Spicy", "Amber"].map(note => (
                        <button key={note} onClick={() => { if (setSearchQuery) setSearchQuery(note); handleSectionNavigate("shop"); }} className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-[#15803d] hover:text-[#15803d] text-stone-700 text-xs font-sans transition-colors cursor-pointer">
                          {note}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Family 4: Resins & Musk */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-serif font-bold text-stone-900 block border-b border-stone-200 pb-1">Resins &amp; Musk</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {["Frankincense", "Benzoin", "Musk", "Woody"].map(note => (
                        <button key={note} onClick={() => { if (setSearchQuery) setSearchQuery(note); handleSectionNavigate("shop"); }} className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-[#15803d] hover:text-[#15803d] text-stone-700 text-xs font-sans transition-colors cursor-pointer">
                          {note}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Family 5: Fresh Botanicals */}
                  <div className="space-y-1.5 sm:col-span-2">
                    <span className="text-xs font-serif font-bold text-stone-900 block border-b border-stone-200 pb-1">Fresh Botanicals</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {["Bergamot", "Vetiver (Khus)", "Fresh", "Floral"].map(note => (
                        <button key={note} onClick={() => { if (setSearchQuery) setSearchQuery(note); handleSectionNavigate("shop"); }} className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-[#15803d] hover:text-[#15803d] text-stone-700 text-xs font-sans transition-colors cursor-pointer">
                          {note}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* FREQUENTLY ASKED QUESTIONS SECTION (RAAHI PARFUMS ACCORDION) */}
        <FaqSection />




        {/* BLOG POPUP DIALOG FOR ARTICLE READS */}
        {(() => {
          if (!selectedArticle) return null;
          const article = blogArticles.find(b => b.id === selectedArticle.id) || selectedArticle;
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2D2926]/70 backdrop-blur-sm overflow-y-auto">
              <div 
                className="relative w-full max-w-3xl bg-sand-50 rounded-2xl shadow-2xl p-6 sm:p-10 max-h-[90vh] overflow-y-auto"
                id={`article-overlay-${article.id}`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedArticle(null)}
                  className="absolute top-4 right-4 p-2 bg-white rounded-full border text-sand-500 hover:text-sand-900 cursor-pointer focus:outline-none shadow-sm"
                  id="article-close-btn"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="mb-6">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#D4BC96] mb-2 font-mono flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#D4BC96]" />
                    <span>JOURNAL LOG ENTRY: {article.location} // {article.date}</span>
                  </div>
                  <h3 className="text-2xl sm:text-4xl font-light font-serif tracking-wide text-sand-900 leading-tight">
                    {article.title}
                  </h3>
                  <p className="text-xs text-sand-400 font-light mt-2 italic">
                    Authored by: {article.author} ({article.readTime})
                  </p>
                </div>

                <div className="h-60 w-full rounded-xl overflow-hidden my-6">
                  <img 
                    src={article.image} 
                    alt={article.title} 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <p className="text-sand-600 text-sm whitespace-pre-wrap font-light leading-relaxed">
                  {article.content}
                </p>

                <div className="border-t border-sand-200 mt-10 pt-6">
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(null)}
                    className="px-6 py-2.5 bg-[#0D0B0A] hover:bg-gold-500 text-white text-[10px] uppercase tracking-widest font-medium rounded transition-colors cursor-pointer"
                  >
                    CLOSE JOURNAL
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* LEADERSHIP & FOUNDERS LEGACY SECTION */}
        <section className="bg-sand-100 py-20 sm:py-28 border-b border-sand-200" id="founders-section">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            
            {/* Section Header */}
            <div className="text-center max-w-2xl mx-auto mb-16">
              <span className="text-xs tracking-wider text-[#7A5623] font-bold block mb-2.5 font-mono">
                HEIRS & ARCHITECTS
              </span>
              <h2 className="text-3xl sm:text-4xl font-light font-display text-sand-900 tracking-wide">
                {siteSettings.foundersHeading || "Our Story & Legacy"}
              </h2>
              <div className="h-[1px] w-12 bg-[#7A5623]/30 mx-auto mt-5 mb-5"></div>
              <p className="text-xs sm:text-sm text-sand-500 font-light leading-relaxed">
                {siteSettings.foundersText || "Ruh Imperium was sparked by a shared vision to traverse India's historic trade routes, distilling pristine biological extracts and crafting honest, high-concentration luxury fragrances."}
              </p>
            </div>

            {/* Founders Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto">
              {founders.map((fnd) => (
                <div key={fnd.id} className="bg-white rounded-3xl border border-sand-200 overflow-hidden shadow-md flex flex-col group hover:shadow-xl transition-all duration-500">
                  {/* Photo container */}
                  <div className="aspect-[4/3] w-full overflow-hidden relative bg-stone-100">
                    <img 
                      src={fnd.image} 
                      alt={fnd.name} 
                      className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-103 select-none pointer-events-none"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  {/* Bio container — social links placed cleanly below image with author details (Fix #11) */}
                  <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs uppercase tracking-wider text-[#7E5B26] font-semibold font-mono block">
                          {fnd.role}
                        </span>
                        {/* Non-overlapping social profile links */}
                        <div className="flex items-center gap-2">
                          {fnd.linkedin && (
                            <a 
                              href={fnd.linkedin} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className="w-7 h-7 rounded-full border border-stone-200 text-stone-600 hover:text-stone-950 hover:border-stone-900 flex items-center justify-center transition-colors shadow-2xs"
                              title={`${fnd.name} LinkedIn Profile`}
                              aria-label={`${fnd.name} LinkedIn`}
                            >
                              <Linkedin className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {fnd.instagram && (
                            <a 
                              href={fnd.instagram} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className="w-7 h-7 rounded-full border border-stone-200 text-stone-600 hover:text-stone-950 hover:border-stone-900 flex items-center justify-center transition-colors shadow-2xs"
                              title={`${fnd.name} Instagram Profile`}
                              aria-label={`${fnd.name} Instagram`}
                            >
                              <Instagram className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                      <h3 className="text-xl font-serif font-bold text-sand-900">
                        {fnd.name}
                      </h3>
                      <p className="text-xs text-sand-500 font-light leading-relaxed">
                        {fnd.bio}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </section>

        {/* RECENTLY EXPLORED FRAGRANCES STRIP */}
        {(() => {
          const recentProds = recentlyViewedIds
            .map((rid) => products.find((p) => p.id === rid))
            .filter((p): p is Product => Boolean(p));
          if (recentProds.length === 0) return null;
          return (
            <section className="bg-[#FAF8F5] py-12 border-t border-stone-200/70" id="recently-viewed-section">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#A3483B] font-bold block">
                      Personal Scent Trail
                    </span>
                    <h2 className="text-xl sm:text-2xl font-serif font-bold text-stone-900">
                      Recently Explored Scents
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentlyViewedIds([]);
                      safeStorage.removeItem("ruh-recently-viewed");
                    }}
                    className="text-[10px] font-mono uppercase tracking-wider text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    Clear History
                  </button>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
                  {recentProds.map((rp) => (
                    <div
                      key={rp.id}
                      onClick={() => handleOpenPDP(rp)}
                      className="w-44 sm:w-52 shrink-0 bg-white rounded-2xl border border-stone-200 p-3 cursor-pointer hover:shadow-md transition-all group"
                    >
                      <div className="aspect-square rounded-xl overflow-hidden bg-stone-50 mb-2.5">
                        <img
                          src={rp.image}
                          alt={rp.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <h4 className="text-xs font-serif font-bold text-stone-900 line-clamp-1">{rp.name}</h4>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs font-mono font-semibold text-stone-800">₹{rp.salePrice || rp.price}</span>
                        <span className="text-[10px] text-[#A3483B] font-sans font-medium">Quick View →</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        })()}

            </>
          } />
          <Route path="/product/:id" element={
            <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center bg-[#FAF9F5]" />}>
              <ProductPage 
                onAddToCart={handleAddToCart}
                setIsCartOpen={setIsCartOpen}
                reviews={reviews}
                onAddReview={handleAddReview}
                products={products}
              />
            </Suspense>
          } />
          <Route path="/our-story" element={
            <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center bg-[#FAF9F5]" />}>
              <OurStoryPage 
                founders={founders} 
                siteSettings={siteSettings} 
                products={products}
                onSelectProduct={(p) => {
                  setSelectedProduct(p);
                  setIsModalOpen(true);
                }}
              />
            </Suspense>
          } />
          <Route path="*" element={
            <Suspense fallback={<div className="min-h-[60vh] bg-[#FAF9F5]" />}>
              <NotFoundPage siteSettings={siteSettings} />
            </Suspense>
          } />
        </Routes>
      </main>

      {/* LUXURY BRANDS FOOTER (RAAHI STYLE) */}
      <footer className="bg-[#0A0A0A] text-[#FAFAFA] pt-20 pb-12 rounded-t-[3.5rem] sm:rounded-t-[4.5rem] mt-16 border-t border-white/5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          
          {/* Main Footer Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start mb-16">
            
            {/* Left Column: Khus Attar Image Card */}
            <div className="lg:col-span-3 aspect-[4/3] max-h-[260px] rounded-2xl overflow-hidden relative border border-white/10 group shadow-lg self-center">
              <img 
                loading="lazy" decoding="async" src={siteSettings.footerImage || "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=600"} 
                alt="Khus Botanical Attar Sourcing" 
                className="w-full h-full object-cover transition-transform duration-[1500ms] group-hover:scale-105 select-none pointer-events-none"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-black/15 group-hover:bg-black/30 transition-colors duration-500" />
            </div>

            {/* Middle Column: Menu & Connect Lists */}
            <div className="lg:col-span-6 grid grid-cols-2 gap-8 lg:pl-8">
              {/* Menu List */}
              <div className="space-y-4">
                <h4 className="text-xs sm:text-sm font-sans uppercase tracking-wider text-white font-semibold mb-3">Navigation</h4>
                <ul className="space-y-3 text-xs text-stone-400 font-light font-sans">
                  <li><button type="button" onClick={() => handleSectionNavigate("hero")} className="hover:text-white cursor-pointer transition-colors block">Home</button></li>
                  <li><button type="button" onClick={() => handleSectionNavigate("shop")} className="hover:text-white cursor-pointer transition-colors block">Shop All</button></li>
                  <li><button type="button" onClick={() => { handleSelectCategory("Ruh / Absolute Oil"); handleSectionNavigate("shop"); }} className="hover:text-white cursor-pointer transition-colors block">Wellness</button></li>
                  <li><button type="button" onClick={() => setBulkEnquiryOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Bespoke Gifting</button></li>
                  <li><button type="button" onClick={() => handleSectionNavigate("our-story")} className="hover:text-white cursor-pointer transition-colors block">Our Story</button></li>
                  <li><button type="button" onClick={() => setIsOrderTrackerOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Track your order</button></li>
                </ul>
              </div>

              {/* Connect List */}
              <div className="space-y-4">
                <h4 className="text-xs sm:text-sm font-sans uppercase tracking-wider text-white font-semibold mb-3">Connect</h4>
                <ul className="space-y-3 text-xs text-stone-400 font-light font-sans">
                  <li><button type="button" onClick={() => setBulkEnquiryOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Contact Concierge</button></li>
                  <li><button type="button" onClick={() => setIsPrivacyOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Terms of Service</button></li>
                  <li><button type="button" onClick={() => setIsShippingOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Refund Policy</button></li>
                  <li><button type="button" onClick={() => setIsPrivacyOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Privacy Policy</button></li>
                  <li><button type="button" onClick={() => setIsShippingOpen(true)} className="hover:text-white cursor-pointer transition-colors block">Shipping Policy</button></li>
                </ul>
              </div>
            </div>

            {/* Right Column: Large Brand Header */}
            <div className="lg:col-span-3 flex justify-start lg:justify-end items-center">
              <div className="text-left lg:text-right space-y-2">
                {siteSettings.customLogoUrl && (
                  <div className="flex justify-start lg:justify-end mb-2">
                    <img 
                      src={siteSettings.customLogoUrl} 
                      alt={siteSettings.footerBrandName || "Brand Logo"} 
                      className="max-h-12 w-auto object-contain brightness-110 drop-shadow-md" 
                    />
                  </div>
                )}
                <h3 className="text-xl sm:text-2xl font-serif text-white tracking-[0.25em] uppercase font-bold">
                  {siteSettings.footerBrandName || "RUH IMPERIUM"}
                </h3>
                <span className="text-[9px] text-stone-400 font-mono tracking-[0.45em] uppercase block">
                  {siteSettings.footerSubLabel || "BOTANICAL PERFUMERY"}
                </span>
              </div>
            </div>

          </div>

          {/* Horizontal Newsletter Card Wrapper */}
          <div className="bg-stone-900/40 rounded-[1.5rem] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-white/5 mb-10">
            <div className="space-y-1.5 text-left">
              <h4 className="text-base font-serif font-semibold tracking-normal text-white">{siteSettings.footerNewsletterTitle?.replace(/\.$/, "") || "Journey with Us"}</h4>
              <p className="text-xs sm:text-sm text-stone-300 font-light max-w-md leading-relaxed">
                {siteSettings.footerNewsletterText || "Be the first to know about new launches, stories from Kannauj, and exclusive offers."}
              </p>
            </div>
            <div className="w-full md:max-w-md flex flex-col items-stretch">
              <form onSubmit={handleSubscribe} className="relative w-full">
                <input 
                  type="email" 
                  required 
                  placeholder="Enter your email" 
                  value={newsEmail}
                  onChange={(e) => setNewsEmail(e.target.value)}
                  className="w-full bg-white border border-white/10 rounded-full px-5 py-3 text-xs text-stone-900 focus:outline-none pr-14"
                />
                <button 
                  type="submit" 
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#C47265] text-white flex items-center justify-center hover:bg-gold-600 transition-colors cursor-pointer"
                  title="Subscribe to updates"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
              {newsSuccess && (
                <span className="text-emerald-400 text-[10px] mt-2 block text-left">
                  ✓ Welcome to the registry log! 10% code dispatched.
                </span>
              )}
            </div>
          </div>

          {/* Bottom Brand Narrative */}
          <p className="text-xs text-stone-400 font-light leading-relaxed text-left border-t border-white/5 pt-8 mb-8">
            {siteSettings.footerBottomNarrative || "Making India's native perfumery accessible to the entire world, through an honest and ethical route. A new era of intense perfumery with 200 years of industry experience. No unnecessary middlemen, straight from India's perfume capital 'Kannauj' to your skin."}
          </p>

          {/* Footer Copyright & Social Row */}
          <div className="flex flex-col sm:flex-row justify-between items-center text-xs text-stone-400 font-light gap-4">
            <p>© {new Date().getFullYear()} {siteSettings.footerBrandName || "Ruh Imperium"}. All rights reserved.</p>
            <div className="flex space-x-6 text-stone-500">
              <a href={siteSettings.footerInstagramUrl || "https://instagram.com/ruhimperium"} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="Instagram"><Instagram className="w-4.5 h-4.5" /></a>
              <a href={siteSettings.footerLinkedinUrl || "https://linkedin.com"} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="LinkedIn"><Linkedin className="w-4.5 h-4.5" /></a>
              <a href={siteSettings.footerTwitterUrl || "https://twitter.com/ruhimperium"} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="Twitter"><Twitter className="w-4.5 h-4.5" /></a>
            </div>
          </div>

        </div>
      </footer>


      {/* DETAILS MODAL OVERLAYS */}
      {selectedProduct && (() => {
        const activeProduct = products.find(p => p.id === selectedProduct.id) || selectedProduct;
        return (
          <ProductDetailsModal
            product={activeProduct}
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            onAddToCart={handleAddToCart}
            reviews={reviews}
            onAddReview={handleAddReview}
            currentUser={currentUser}
            onToggleWishlist={handleToggleWishlist}
            isWishlisted={isProductWishlisted(activeProduct.id)}
          />
        );
      })()}


      {/* SHOPPING CART DRAWER */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onPlaceOrder={handleSaveNewOrder}
        coupons={coupons}
        currentUser={currentUser}
        siteSettings={siteSettings}
        products={products}
        onAddToCart={handleAddToCart}
      />


      {/* EXECUTIVE SECURE HQ PORTAL */}
      {isAdminHubOpen && (
        <Suspense fallback={null}>
          <AdminHub
            isOpen={isAdminHubOpen}
            onClose={() => setIsAdminHubOpen(false)}
            products={products}
            setProducts={updateProducts}
            orders={orders}
            setOrders={updateOrders}
            founders={founders}
            setFounders={updateFounders}
            coverPhoto={coverPhoto}
            setCoverPhoto={updateCoverPhoto}
            heroVideoUrl={heroVideoUrl}
            setHeroVideoUrl={updateHeroVideoUrl}
            isAdminLoggedIn={isAdminLoggedIn}
            setIsAdminLoggedIn={setIsAdminLoggedIn}
            siteSettings={siteSettings}
            setSiteSettings={updateSiteSettings}
            coupons={coupons}
            setCoupons={updateCoupons}
            blogArticles={blogArticles}
            setBlogArticles={updateBlogArticles}
            collections={collections}
            setCollections={updateCollections}
            reviews={reviews}
            setReviews={updateReviews}
            firestorePermissionError={firestorePermissionError}
          />
        </Suspense>
      )}


      {/* SCENT DELIVERY TRACKING OVERLAY */}
      {isOrderTrackerOpen && (
        <Suspense fallback={null}>
          <OrderTracker
            isOpen={isOrderTrackerOpen}
            onClose={() => setIsOrderTrackerOpen(false)}
            orders={orders}
          />
        </Suspense>
      )}


      {/* CUSTOMER ROYAL SCENT LOUNGE MODAL OVERLAY */}
      {isLoungeOpen && (
        <Suspense fallback={null}>
          <UserLoungeModal
            isOpen={isLoungeOpen}
            onClose={() => setIsLoungeOpen(false)}
            users={users}
            setUsers={updateUsers}
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
            orders={orders}
            products={products}
            onAdminClick={() => {
              setIsLoungeOpen(false);
              setIsAdminHubOpen(true);
            }}
            isAdminLoggedIn={isAdminLoggedIn}
            onLogoutAdmin={() => {
              setIsAdminLoggedIn(false);
              safeStorage.removeItem("ruh-admin-logged-in");
            }}
            onSelectProduct={(p) => {
              setSelectedProduct(p);
              setIsModalOpen(true);
            }}
            onAddCustomToCart={handleAddCustomToCart}
            onOpenCustomLab={() => {
              setIsLoungeOpen(false);
              setIsCustomBlendLabOpen(true);
            }}
          />
        </Suspense>
      )}


      {/* PRIVACY CHARTER MODAL OVERLAY */}
      {isPrivacyOpen && (
        <div className="fixed inset-0 bg-[#1C1917]/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-[#F9F7F2] border border-stone-200 rounded-3xl p-6 sm:p-8 relative max-h-[85vh] overflow-y-auto animate-fade-in shadow-2xl">
            <button 
              onClick={() => setIsPrivacyOpen(false)}
              className="absolute top-5 right-5 p-2 text-stone-500 hover:text-stone-900 duration-350 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="space-y-6">
              <div className="border-b border-stone-200/60 pb-4">
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#D4BC96] font-semibold block mb-1">SECURE COORDINATES</span>
                <h3 className="text-xl sm:text-2xl font-serif text-stone-950 font-bold">Privacy Charter & Checkout Security</h3>
              </div>
              
              <div className="space-y-5 text-stone-700 text-xs sm:text-sm font-light leading-relaxed">
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">1. End-To-End Security Sandbox</h4>
                  <p>
                    All payment processing runs in state-of-the-art PCI-DSS compliance zones. Absolute cryptographic safety keeps your banking credentials invisible to both us and unauthorized channels.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">2. Cookie & Preferences Caching</h4>
                  <p>
                    LocalStorage and state indices are restricted to catalog item logs, custom compounding formulas, and Member Lounge login details. 
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">3. Zero Shared Directories</h4>
                  <p>
                    We never rent, lease, or share your contact directories. Your customized perfumes, delivery coordinates, and purchase histories are locked inside your personal user profile securely.
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200/60 pt-5 flex justify-end">
                <button 
                  onClick={() => setIsPrivacyOpen(false)}
                  className="px-6 py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white hover:text-stone-950 text-[10px] uppercase font-mono tracking-widest rounded-lg transition-all duration-300 cursor-pointer"
                >
                  DISMISS LOGS ✕
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* FORMULATIONS SAFETY CHECKLIST MODAL OVERLAY */}
      {isSafetyOpen && (
        <div className="fixed inset-0 bg-[#1C1917]/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-[#F9F7F2] border border-stone-200 rounded-3xl p-6 sm:p-8 relative max-h-[85vh] overflow-y-auto animate-fade-in shadow-2xl">
            <button 
              onClick={() => setIsSafetyOpen(false)}
              className="absolute top-5 right-5 p-2 text-stone-500 hover:text-stone-900 duration-350 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="space-y-6">
              <div className="border-b border-stone-200/60 pb-4">
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#D4BC96] font-semibold block mb-1">KANNANJ INTEGRITY STANDARDS</span>
                <h3 className="text-xl sm:text-2xl font-serif text-stone-950 font-bold">Formulations Safety Checklist</h3>
              </div>
              
              <div className="space-y-5 text-stone-700 text-xs sm:text-sm font-light leading-relaxed font-sans">
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">1. 100% Pure Alcohol-Free Perfume Oils</h4>
                  <p>
                    We utilize heritage hydro-distilled botanical extracts infused directly onto aged Mysore Sandalwood bases. This preserves the skin's moisture lipids without the harsh irritation associated with industrial SD-alcohol solvents.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">2. Hypoallergenic Sourcing</h4>
                  <p>
                    We guarantee zero synthetic parabens, zero phthalates, zero kerosene-byproducts, and zero artificial coloring agents. Safe for dermal application across all skin profiles.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">3. Eco-Responsible Copper Cooperage</h4>
                  <p>
                    Sourcing exclusively from family distilleries practicing water-based (Deg-Bhapka) clay hydro-distillation. Cruelty-free and never tested on animals.
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200/60 pt-5 flex justify-end">
                <button 
                  onClick={() => setIsSafetyOpen(false)}
                  className="px-6 py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white hover:text-stone-950 text-[10px] uppercase font-mono tracking-widest rounded-lg transition-all duration-300 cursor-pointer"
                >
                  DISMISS LOGS ✕
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* SHIPPING RULES & REPLACEMENTS MODAL OVERLAY */}
      {isShippingOpen && (
        <div className="fixed inset-0 bg-[#1C1917]/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-[#F9F7F2] border border-stone-200 rounded-3xl p-6 sm:p-8 relative max-h-[85vh] overflow-y-auto animate-fade-in shadow-2xl">
            <button 
              onClick={() => setIsShippingOpen(false)}
              className="absolute top-5 right-5 p-2 text-stone-500 hover:text-stone-900 duration-350 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="space-y-6">
              <div className="border-b border-stone-200/60 pb-4">
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#D4BC96] font-semibold block mb-1">EXPRESS FREIGHT INTEGRITY</span>
                <h3 className="text-xl sm:text-2xl font-serif text-stone-950 font-bold">Shipping Rules & Replacement Charter</h3>
              </div>
              
              <div className="space-y-5 text-stone-700 text-xs sm:text-sm font-light leading-relaxed">
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">1. Pan-India Free Shipping</h4>
                  <p>
                    All items ship completely free of freight surcharges across India. Products are handpicked, secured in shock-insulated canisters and dispatched within 24-48 business hours with live tracing SMS/email logs.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">2. High-Care Hygiene Returns</h4>
                  <p>
                    Because of the premium, unadulterated nature of slow-perfumery oils, we cannot accept standard returns or exchanges on opened flagons/canisters. We highly recommend starting with "The Odyssey Discovery Set" to find your favorite coordinates first.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-stone-950 mb-1.5 uppercase text-[10.5px] tracking-wide text-[#D4BC96]">3. Transit Damage Security</h4>
                  <p>
                    In the extremely rare event of transport leakages or breakages, we issue a brand-new replacement within 24 hours of coordinate landing. Simply supply a brief unboxing video within 48 hours of transit touchdown to support@ruhimperium.com and we will immediately take action.
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200/60 pt-5 flex justify-end">
                <button 
                  onClick={() => setIsShippingOpen(false)}
                  className="px-6 py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white hover:text-stone-950 text-[10px] uppercase font-mono tracking-widest rounded-lg transition-all duration-300 cursor-pointer"
                >
                  DISMISS LOGS ✕
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN DISTILLERY VIDEO LINK MODAL */}
      {showDistilleryLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-lg text-stone-900 font-semibold flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#b8972e]" />
                <span>Add Distillery Video Link</span>
              </h3>
              <button
                onClick={() => setShowDistilleryLinkModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-stone-500 mb-4 leading-relaxed font-sans">
              Paste a YouTube URL (e.g. <span className="font-mono text-[11px] bg-stone-100 px-1 py-0.5 rounded">https://www.youtube.com/watch?v=...</span>), Vimeo link, or direct MP4 video link. All visitors will see this video live in the heritage atelier section.
            </p>
            <input
              type="text"
              value={distilleryVideoLinkInput}
              onChange={(e) => setDistilleryVideoLinkInput(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-800 outline-none focus:border-[#d4af37] mb-6 font-mono"
              autoFocus
            />
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setShowDistilleryLinkModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-serif text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!distilleryVideoLinkInput.trim()) return;
                  await updateSiteSettings(prev => ({
                    ...prev,
                    distilleryVideoUrl: distilleryVideoLinkInput.trim(),
                    distilleryMediaType: 'video'
                  }));
                  setDistilleryTab('video');
                  setShowDistilleryLinkModal(false);
                  showToast("Distillery video link updated and published live!", "success");
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-serif bg-[#1a1715] hover:bg-stone-800 text-white font-semibold shadow-md transition-all cursor-pointer"
              >
                Save &amp; Publish Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN HERO VIDEO LINK MODAL */}
      {showHeroLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-lg text-stone-900 font-semibold flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#b8972e]" />
                <span>Add Hero Scent Film Link</span>
              </h3>
              <button
                onClick={() => setShowHeroLinkModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-stone-500 mb-4 leading-relaxed font-sans">
              Paste a YouTube URL (e.g. <span className="font-mono text-[11px] bg-stone-100 px-1 py-0.5 rounded">https://www.youtube.com/watch?v=...</span>), Vimeo link, or direct MP4 video link. It will play as the hero visual across all devices.
            </p>
            <input
              type="text"
              value={heroVideoLinkInput}
              onChange={(e) => setHeroVideoLinkInput(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-800 outline-none focus:border-[#d4af37] mb-6 font-mono"
              autoFocus
            />
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setShowHeroLinkModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-serif text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!heroVideoLinkInput.trim()) return;
                  await updateHeroVideoUrl(heroVideoLinkInput.trim());
                  setHeroMode('video');
                  await updateSiteSettings(prev => ({ ...prev, heroMediaType: 'video' }));
                  setShowHeroLinkModal(false);
                  showToast("Hero video link updated and broadcasting live!", "success");
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-serif bg-[#1a1715] hover:bg-stone-800 text-white font-semibold shadow-md transition-all cursor-pointer"
              >
                Save &amp; Broadcast Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCENT FINDER QUIZ OVERLAY MODAL */}
      {isScentFinderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-5xl bg-[#FAF9F5] rounded-3xl overflow-hidden shadow-2xl border border-stone-200 my-auto max-h-[92vh] overflow-y-auto">
            <Suspense fallback={<div className="p-12 text-center font-serif text-sand-500">Loading Fragrance Quiz...</div>}>
              <ScentFinderQuiz
                products={products}
                onSelectProduct={(p) => {
                  setSelectedProduct(p);
                  setIsModalOpen(true);
                  setIsScentFinderOpen(false);
                }}
                onAddToCart={handleAddToCart}
                onClose={() => setIsScentFinderOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* LAYERING SALON OVERLAY MODAL */}
      {isLayeringSalonOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-5xl bg-[#FAF9F5] rounded-3xl overflow-hidden shadow-2xl border border-stone-200 my-auto max-h-[92vh] overflow-y-auto">
            <Suspense fallback={<div className="p-12 text-center font-serif text-sand-500">Loading Layering Salon...</div>}>
              <LayeringSalon
                products={products}
                onAddToCart={handleAddToCart}
                onOpenCart={() => {
                  setIsLayeringSalonOpen(false);
                  setIsCartOpen(true);
                }}
                onClose={() => setIsLayeringSalonOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* CUSTOM BESPOKE BLEND LAB OVERLAY MODAL */}
      {isCustomBlendLabOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-4xl bg-[#FAF9F5] rounded-3xl overflow-hidden shadow-2xl border border-stone-200 my-auto max-h-[92vh] overflow-y-auto">
            <Suspense fallback={<div className="p-12 text-center font-serif text-sand-500">Loading Bespoke Lab...</div>}>
              <CustomBlendLab
                onAddCustomToCart={(customProduct) => {
                  handleAddCustomToCart(customProduct);
                  setIsCustomBlendLabOpen(false);
                  setIsCartOpen(true);
                }}
                onClose={() => setIsCustomBlendLabOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* DISTILLERY VIDEO POPUP LIGHTBOX MODAL */}
      {isDistilleryVideoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-4 sm:p-6 animate-fade-in">
          <button 
            onClick={() => setIsDistilleryVideoOpen(false)}
            className="absolute top-6 right-6 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 p-2.5 rounded-full transition-colors cursor-pointer"
            title="Close video player"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="w-full max-w-5xl aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black relative">
            <iframe
              src={getEmbedVideoUrl(siteSettings.distilleryVideoUrl || "https://www.youtube.com/embed/Tscv0R6q13Y", true)}
              title="Ruh Imperium Distillery Video"
              className="absolute inset-0 w-full h-full border-0 select-none"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            ></iframe>
          </div>
        </div>
      )}

      {/* FLOATING FRAGRANCE COMPARISON BAR */}
      {compareIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#181512] text-white border border-[#D4BC96]/40 rounded-full px-4 sm:px-5 py-2.5 shadow-2xl flex items-center gap-3 sm:gap-4 max-w-[92vw]">
          <div className="flex items-center gap-2 text-xs font-sans">
            <GitCompareArrows className="w-4 h-4 text-[#D4BC96]" />
            <span className="font-medium whitespace-nowrap">Compare Scents ({compareIds.length}/3)</span>
          </div>
          <button
            type="button"
            onClick={() => setIsCompareOpen(true)}
            className="px-3.5 py-1.5 rounded-full bg-[#D4BC96] hover:bg-white text-stone-950 text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
          >
            Compare Now
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-stone-400 hover:text-white text-[10px] font-mono uppercase cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* FRAGRANCE COMPARISON STUDIO MODAL */}
      {isCompareOpen && (
        <Suspense fallback={null}>
          <CompareFragrancesModal
            isOpen={isCompareOpen}
            onClose={() => setIsCompareOpen(false)}
            products={compareIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p))}
            onRemoveProduct={(id) => setCompareIds((prev) => prev.filter((cid) => cid !== id))}
            onAddToCart={(prod, size) => {
              handleAddToCart(prod, size);
              setIsCompareOpen(false);
              setIsCartOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* FLOATING RICH NOTIFICATION TOASTERS */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className="bg-[#2D2926] border border-[#D4BC96]/40 text-white rounded-2xl shadow-2xl p-4 flex items-center gap-3 animate-slideUp pointer-events-auto">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs ${
              t.type === "warning"
                ? "bg-red-500/10 border border-red-500/30 text-rose-400"
                : "bg-amber-500/15 border border-amber-500/40 text-[#D4BC96]"
            }`}>
              <span>✨</span>
            </div>
            <div className="flex-1 text-left">
              <p className="text-[9.5px] font-mono tracking-wider text-[#D4BC96] uppercase font-bold leading-none">Royal Court</p>
              <p className="text-[11px] text-sand-200 font-light mt-1.5 leading-snug">{t.message}</p>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}
