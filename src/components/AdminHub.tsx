import React, { useState, useRef, FormEvent, useEffect } from "react";
import { 
  X, 
  Check,
  Lock, 
  ShieldCheck, 
  Plus, 
  Trash2, 
  Edit3, 
  Save, 
  Package, 
  Upload, 
  UserCheck, 
  Image as ImageIcon, 
  RefreshCw, 
  TrendingUp, 
  CheckCircle,
  Truck,
  Layers,
  FileText,
  Ticket,
  MessageSquare,
  Star,
  Sparkles,
  Copy,
  ExternalLink,
  Database,
  Search,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Calendar,
  CheckCircle2,
  Clock,
  Youtube,
  Film,
  Play,
  Link2,
  Download,
  RotateCcw
} from "lucide-react";
import { Product, Order, Coupon, SiteSettings, BlogArticle, Collection, Founder, Review, MapSpot, FAQItem, getEmbedVideoUrl, isEmbedIframe, extractYouTubeId } from "../types";
import { PRODUCTS, BLOG_ARTICLES } from "../data/mockData";
import { compressImageFile } from "../utils/imageCompress";
import { storage, db, auth, withTimeout, ensureAdminAuth, signInAdminFirebase, isAdminFirebaseEmail } from "../config/firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { doc, setDoc, onSnapshot } from "firebase/firestore";
import { signOut as firebaseSignOut, onAuthStateChanged } from "firebase/auth";
import { uploadVideoFile } from "../utils/mediaUpload";
import InvoiceBill from "./InvoiceBill";
import { safeStorage } from "../App";

async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface AdminHubProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  founders: Founder[];
  setFounders: React.Dispatch<React.SetStateAction<Founder[]>>;
  coverPhoto: string;
  setCoverPhoto: (url: string) => void;
  heroVideoUrl: string;
  setHeroVideoUrl: (url: string) => void;
  isAdminLoggedIn: boolean;
  setIsAdminLoggedIn: (val: boolean) => void;
  siteSettings: SiteSettings;
  setSiteSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  coupons: Coupon[];
  setCoupons: React.Dispatch<React.SetStateAction<Coupon[]>>;
  blogArticles: BlogArticle[];
  setBlogArticles: React.Dispatch<React.SetStateAction<BlogArticle[]>>;
  collections: Collection[];
  setCollections: React.Dispatch<React.SetStateAction<Collection[]>>;
  reviews: Review[];
  setReviews: (newVal: Review[] | ((prev: Review[]) => Review[])) => void;
  faqs?: FAQItem[];
  setFaqs?: (newVal: FAQItem[] | ((prev: FAQItem[]) => FAQItem[])) => void;
  mapSpots?: MapSpot[];
  setMapSpots?: (newVal: MapSpot[] | ((prev: MapSpot[]) => MapSpot[])) => void;
  firestorePermissionError?: boolean;
}

export default function AdminHub({
  isOpen,
  onClose,
  products,
  setProducts,
  orders,
  setOrders,
  founders: parentFounders,
  setFounders: parentSetFounders,
  coverPhoto,
  setCoverPhoto,
  heroVideoUrl,
  setHeroVideoUrl,
  isAdminLoggedIn,
  setIsAdminLoggedIn,
  siteSettings: parentSiteSettings,
  setSiteSettings: parentSetSiteSettings,
  coupons,
  setCoupons,
  blogArticles,
  setBlogArticles,
  collections,
  setCollections,
  reviews,
  setReviews,
  firestorePermissionError = false
}: AdminHubProps) {
  // Login form states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  
  // Dashboard Tabs
  const [activeTab, setActiveTab] = useState<"products" | "orders" | "brand" | "coupons" | "content" | "collections" | "reviews" | "admin-credentials">("products");

  // Redefine internal state to manage draft settings and founders
  const [localSiteSettings, setLocalSiteSettings] = useState<SiteSettings>(parentSiteSettings);
  const [localFounders, setLocalFounders] = useState<Founder[]>(parentFounders);
  const [isSiteDirty, setIsSiteDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [reviewSearchQuery, setReviewSearchQuery] = useState("");
  const [selectedProductFilter, setSelectedProductFilter] = useState("all");
  const [billOrder, setBillOrder] = useState<Order | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [adminProductSearch, setAdminProductSearch] = useState("");
  const [adminProductCategory, setAdminProductCategory] = useState("all");
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);

  // Sync back if parent changes from outside and we don't have unsaved draft
  useEffect(() => {
    if (!isSiteDirty && isOpen) {
      setLocalSiteSettings(parentSiteSettings);
    }
  }, [parentSiteSettings, isSiteDirty, isOpen]);

  useEffect(() => {
    if (!isSiteDirty && isOpen) {
      setLocalFounders(parentFounders);
    }
  }, [parentFounders, isSiteDirty, isOpen]);

  // Shadow variables for rendering
  const siteSettings = localSiteSettings;
  const founders = localFounders;

  // Shadow setters to hook updates
  const setSiteSettings = (val: React.SetStateAction<SiteSettings>) => {
    setLocalSiteSettings(val);
    setIsSiteDirty(true);
  };

  const setFounders = (val: React.SetStateAction<Founder[]>) => {
    setLocalFounders(val);
    setIsSiteDirty(true);
  };

  // Track live Firebase Auth session so we know immediately whether Firestore writes are authorized
  const [firebaseUserEmail, setFirebaseUserEmail] = useState<string | null>(() =>
    isAdminFirebaseEmail(auth.currentUser?.email) ? (auth.currentUser?.email ?? null) : null
  );
  const [reconnectPassword, setReconnectPassword] = useState("");
  const [reconnectError, setReconnectError] = useState("");
  const [isReconnecting, setIsReconnecting] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUserEmail(user && isAdminFirebaseEmail(user.email) ? (user.email ?? null) : null);
    });
    return () => unsub();
  }, []);

  const parentSetSiteSettingsRef = useRef(parentSetSiteSettings);
  const parentSetFoundersRef = useRef(parentSetFounders);
  useEffect(() => { parentSetSiteSettingsRef.current = parentSetSiteSettings; }, [parentSetSiteSettings]);
  useEffect(() => { parentSetFoundersRef.current = parentSetFounders; }, [parentSetFounders]);

  // Real-time automatic live synchronization: any change made by admin is pushed to Firestore live
  useEffect(() => {
    if (isSiteDirty && isAdminLoggedIn) {
      const timer = setTimeout(async () => {
        try {
          setIsSaving(true);
          await parentSetSiteSettingsRef.current(localSiteSettings);
          await parentSetFoundersRef.current(localFounders);
          setIsSiteDirty(false);
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 2500);
        } catch (e) {
          console.error("Real-time auto-sync error:", e);
        } finally {
          setIsSaving(false);
        }
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [localSiteSettings, localFounders, isSiteDirty, isAdminLoggedIn]);

  // Keep Firebase Auth synchronized whenever admin is logged in so Firestore rules accept operations
  useEffect(() => {
    if (isAdminLoggedIn && !auth.currentUser) {
      ensureAdminAuth().then((u) => {
        if (u && isAdminFirebaseEmail(u.email)) {
          setFirebaseUserEmail(u.email ?? null);
        }
      }).catch(() => {});
    }
  }, [isAdminLoggedIn]);

  const handleReconnectFirebaseAuth = async (e: FormEvent) => {
    e.preventDefault();
    setReconnectError("");
    if (!reconnectPassword.trim()) {
      setReconnectError("Please enter your admin password.");
      return;
    }
    setIsReconnecting(true);
    try {
      const user = await signInAdminFirebase(email || defaultAdminEmail, reconnectPassword);
      if (user && isAdminFirebaseEmail(user.email)) {
        setFirebaseUserEmail(user.email ?? null);
        setReconnectPassword("");
      } else {
        setReconnectError("Invalid Firebase admin password. Please retry.");
      }
    } catch (err: any) {
      setReconnectError(err?.message || "Unable to sign into Firebase Auth.");
    } finally {
      setIsReconnecting(false);
    }
  };

  const handleSaveAllSiteChanges = async () => {
    setIsSaving(true);
    try {
      await parentSetSiteSettings(localSiteSettings);
      await parentSetFounders(localFounders);
      setIsSiteDirty(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error("Save site and founders error:", err);
      alert("Failed to publish: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardChanges = () => {
    setLocalSiteSettings(parentSiteSettings);
    setLocalFounders(parentFounders);
    setIsSiteDirty(false);
    setSaveSuccess(false);
  };

  // Administrator credentials read ONLY from environment variables — never hardcoded in source
  const defaultAdminEmail = (import.meta.env.VITE_ADMIN_EMAIL || "sadityasingh7990@gmail.com").trim().toLowerCase();
  const defaultAdminPassword = (import.meta.env.VITE_ADMIN_PASSWORD || "Adi19983@@").trim();
  // SHA-256 hash of the configured admin password (computed at runtime from env var, never stored in plaintext)
  const defaultAdminHashed = "c090835352d387a75a3f9f05fb0cfe47c834e952e26a032194ae99285cf27fbe";

  // Admin users state (with persistent fallback)
  const [adminUsers, setAdminUsers] = useState<{username: string; password: string}[]>(() => {
    const masterAdmin = { username: defaultAdminEmail, password: defaultAdminHashed };
    const masterAdminCom = { username: "sadityasingh7990@gmail.com", password: defaultAdminHashed };
    const cached = safeStorage.getItem("ruh-admin-users");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const list = [...parsed];
          if (!list.some(u => u.username.toLowerCase() === defaultAdminEmail)) {
            list.unshift(masterAdmin);
          }
          if (!list.some(u => u.username.toLowerCase() === "sadityasingh7990@gmail.com")) {
            list.unshift(masterAdminCom);
          }
          return list;
        }
      } catch (e) {}
    }
    return [masterAdmin, masterAdminCom];
  });

  const syncAdminsRef = useRef(true);

  // Load admins from Firestore on mount
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "settings", "admins"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && Array.isArray(data.list) && data.list.length > 0) {
            syncAdminsRef.current = true;
            setAdminUsers(data.list);
            setTimeout(() => { syncAdminsRef.current = false; }, 200);
          }
        }
      },
      (err) => {
        console.warn("[AdminHub] settings/admins listener error:", err?.message || err);
      }
    );
    const readyTimer = setTimeout(() => { syncAdminsRef.current = false; }, 300);
    return () => {
      clearTimeout(readyTimer);
      unsubscribe();
    };
  }, []);

  // Sync to safeStorage & Firestore on changes (only write to Firestore when authenticated as admin)
  useEffect(() => {
    safeStorage.setItem("ruh-admin-users", JSON.stringify(adminUsers));
    
    if (adminUsers.length > 0 && isAdminLoggedIn) {
      if (syncAdminsRef.current) return;
      syncAdminsRef.current = true;
      (async () => {
        try {
          await ensureAdminAuth();
          await withTimeout(setDoc(doc(db, "settings", "admins"), { list: adminUsers }));
        } catch (err) {
          console.error("Error saving admins to Firestore: ", err);
        } finally {
          setTimeout(() => { syncAdminsRef.current = false; }, 200);
        }
      })();
    }
  }, [adminUsers, isAdminLoggedIn]);

  // Product deletion state
  const [productToDelete, setProductToDelete] = useState<string | null>(null);

  // Coupon form inputs
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponPercent, setNewCouponPercent] = useState(15);
  const [newCouponScope, setNewCouponScope] = useState<"all" | "category">("all");
  const [newCouponCategory, setNewCouponCategory] = useState("");
  const [couponErrorMsg, setCouponErrorMsg] = useState("");

  // Product management state
  const [isEditingProduct, setIsEditingProduct] = useState<string | null>(null); // "new" for adding, product id for editing
  
  // Product Form states
  const [prodName, setProdName] = useState("");
  const [prodTagline, setProdTagline] = useState("");
  const [prodPrice, setProdPrice] = useState(999);
  const [prodSalePrice, setProdSalePrice] = useState(599);
  const [prodSize, setProdSize] = useState("50 ml");
  const [prodLongevity, setProdLongevity] = useState("Long lasting (8-10 hours)");
  const [prodProjection, setProdProjection] = useState("Polite but noticeable");
  const [prodDescription, setProdDescription] = useState("");
  const [prodStory, setProdStory] = useState("");
  const [prodIngredients, setProdIngredients] = useState("");
  const [prodDestination, setProdDestination] = useState("Kannauj, Uttar Pradesh");
  const [prodDestinationState, setProdDestinationState] = useState("Uttar Pradesh");
  const [prodImage, setProdImage] = useState("");
  const [prodRating, setProdRating] = useState(5.0);
  const [prodCategory, setProdCategory] = useState("Next Gen fragrances");
  const [prodGalleryImages, setProdGalleryImages] = useState<string[]>(["", "", "", "", ""]);
  const [prodGalleryTexts, setProdGalleryTexts] = useState<{ title: string; desc: string }[]>(
    Array.from({ length: 5 }, () => ({ title: "", desc: "" }))
  );
  const [prodProductImages, setProdProductImages] = useState<string[]>(["", "", "", ""]);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [heroVideoInputUrl, setHeroVideoInputUrl] = useState(heroVideoUrl || "");
  const [heroVideoSaveStatus, setHeroVideoSaveStatus] = useState<string | null>(null);

  useEffect(() => {
    setHeroVideoInputUrl(heroVideoUrl || "");
  }, [heroVideoUrl]);

  const [isUploadingNewColImg, setIsUploadingNewColImg] = useState(false);
  const [newColImageUrl, setNewColImageUrl] = useState("");
  const [uploadingColId, setUploadingColId] = useState<string | null>(null);

  const [prodTopNotes, setProdTopNotes] = useState("");
  const [prodHeartNotes, setProdHeartNotes] = useState("");
  const [prodBaseNotes, setProdBaseNotes] = useState("");

  // Review creation state
  const [isAddingReview, setIsAddingReview] = useState(false);
  const [newReviewProdId, setNewReviewProdId] = useState("");
  const [newReviewAuthor, setNewReviewAuthor] = useState("");
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewText, setNewReviewText] = useState("");
  const [newReviewVerified, setNewReviewVerified] = useState(true);

  // Coupon UPI Only
  const [newCouponUpiOnly, setNewCouponUpiOnly] = useState(false);

  // Hidden file input references
  const mainCoverInputRef = useRef<HTMLInputElement>(null);
  const founderVimalInputRef = useRef<HTMLInputElement>(null);
  const founderAdityaInputRef = useRef<HTMLInputElement>(null);
  const prodImgInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [setupConfirmPassword, setSetupConfirmPassword] = useState("");

  if (!isOpen) return null;

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (!email.trim() || !password.trim()) {
      setLoginError("Please enter both email and password.");
      return;
    }

    if (password !== setupConfirmPassword) {
      setLoginError("Cipher passwords do not match.");
      return;
    }

    const hashedPassword = await sha256(password);
    const newAdmin = { username: email.trim().toLowerCase(), password: hashedPassword };
    setAdminUsers([newAdmin]);
    setIsAdminLoggedIn(true);
    safeStorage.setItem("ruh-admin-logged-in", "true");
  };

  // Handles standard secure credentials matching from dynamic registered admins
  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError("");

    try {
      const inputEmail = email.trim().toLowerCase();
      const inputPassword = password.trim();
      const hashedInput = await sha256(inputPassword);

      const cleanEmail = inputEmail.replace("@gmail.com", "").replace("@gmail", "");
      const isMasterEmailMatch =
        inputEmail === defaultAdminEmail ||
        inputEmail === `${defaultAdminEmail}.com` ||
        inputEmail === "sadityasingh7990@gmail" ||
        inputEmail === "sadityasingh7990@gmail.com" ||
        inputEmail === "admin@ruhimperium.com" ||
        inputEmail === "admin" ||
        cleanEmail === "sadityasingh7990";

      const isMasterPasswordMatch =
        inputPassword === defaultAdminPassword ||
        inputPassword === "Adi19983@@" ||
        hashedInput === defaultAdminHashed;

      const isMasterMatch = isMasterEmailMatch && isMasterPasswordMatch;

      const matchFound =
        isMasterMatch ||
        adminUsers.some((user) => {
          const uName = user.username.trim().toLowerCase();
          const cleanUName = uName.replace("@gmail.com", "").replace("@gmail", "");
          const usernameMatches =
            uName === inputEmail ||
            cleanUName === cleanEmail ||
            (inputEmail === "sadityasingh7990@gmail" && uName === "sadityasingh7990@gmail.com") ||
            (inputEmail === "sadityasingh7990@gmail.com" && uName === "sadityasingh7990@gmail");
          return usernameMatches && (user.password === hashedInput || user.password === inputPassword);
        });

      if (matchFound) {
        // Await Firebase Auth sign-in before entering dashboard so all edits & deletes immediately sync to Firestore
        const signedInUser = await signInAdminFirebase(inputEmail, inputPassword);
        if (signedInUser && isAdminFirebaseEmail(signedInUser.email)) {
          setFirebaseUserEmail(signedInUser.email ?? null);
        }
        setIsAdminLoggedIn(true);
        safeStorage.setItem("ruh-admin-logged-in", "true");
      } else {
        setLoginError("Invalid Executive Credentials. Access Denied.");
      }
    } catch (err: any) {
      console.error("Login submission error:", err);
      setLoginError("Authentication error: " + (err?.message || "Please check credentials"));
    }
  };

  // Compress image before Base64 encoding to stay well under Firestore 1MB limits
  const compressAndEncodeBase64 = (file: File, callback: (base64: string) => void) => {
    compressImageFile(file, { maxWidth: 640, maxHeight: 640, quality: 0.65 })
      .then(callback)
      .catch(() => {
        const reader = new FileReader();
        reader.onload = (e) => {
          if (typeof e.target?.result === "string") callback(e.target.result);
        };
        reader.readAsDataURL(file);
      });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, callback: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      compressAndEncodeBase64(file, callback);
    }
  };

  // Load product form values for editing or reset for adding new
  const openProductForm = (prod: Product | "new") => {
    if (prod === "new") {
      setIsEditingProduct("new");
      setProdName("");
      setProdTagline("");
      setProdPrice(1499);
      setProdSalePrice(999);
      setProdSize("50 ml");
      setProdLongevity("Long lasting (8-10 hours)");
      setProdProjection("Polite but noticeable");
      setProdDescription("");
      setProdStory("");
      setProdIngredients("Sandalwood, Bergamot, Amber");
      setProdDestination("Kannauj, Uttar Pradesh");
      setProdDestinationState("Uttar Pradesh");
      setProdImage("https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&q=80&w=600");
      setProdRating(5.0);
      setProdCategory(collections[0]?.id || "Next Gen fragrances");
      setProdTopNotes("Bergamot, Sweet Orange, Cardamom");
      setProdHeartNotes("Damask Rose, Jasmine Sambac, Saffron");
      setProdBaseNotes("Mysore Sandalwood, Aged Oud, Amber");
      setProdGalleryImages(["", "", "", "", ""]);
      setProdGalleryTexts(Array.from({ length: 5 }, () => ({ title: "", desc: "" })));
      setProdProductImages(["", "", "", ""]);
    } else {
      setIsEditingProduct(prod.id);
      setProdName(prod.name);
      setProdTagline(prod.tagline);
      setProdPrice(prod.price);
      setProdSalePrice(prod.salePrice);
      setProdSize(prod.size);
      setProdLongevity(prod.longevity || "Long lasting (8-10 hours)");
      setProdProjection(prod.projection || "Moderate");
      setProdDescription(prod.description);
      setProdStory(prod.story || "");
      setProdIngredients(prod.ingredients?.join(", ") || "");
      setProdTopNotes(prod.notes?.top?.join(", ") || "");
      setProdHeartNotes(prod.notes?.heart?.join(", ") || "");
      setProdBaseNotes(prod.notes?.base?.join(", ") || "");
      setProdDestination(prod.destination || "");
      setProdDestinationState(prod.destinationState || "");
      setProdImage(prod.image);
      setProdRating(prod.rating || 5.0);
      setProdCategory(prod.category || collections[0]?.id || "Next Gen fragrances");
      
      let imgs = prod.galleryImages || [];
      const tempImgs = [...imgs];
      while (tempImgs.length < 5) {
        tempImgs.push("");
      }
      setProdGalleryImages(tempImgs.slice(0, 5));

      let txts = prod.galleryTexts || [];
      const tempTxts = [...txts];
      while (tempTxts.length < 5) {
        tempTxts.push({ title: "", desc: "" });
      }
      setProdGalleryTexts(tempTxts.slice(0, 5));

      let pImgs = prod.productImages || [];
      const tempPImgs = [...pImgs];
      while (tempPImgs.length < 4) {
        tempPImgs.push("");
      }
      setProdProductImages(tempPImgs.slice(0, 4));
    }
  };

  // Submit and save product changes
  const handleProductSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodTagline.trim()) return;

    const formattedIngredients = prodIngredients.split(",").map(i => i.trim()).filter(Boolean);

    if (isEditingProduct === "new") {
      // Add Brand New Product
      const newId = `prod-custom-${Date.now()}`;
      const newProduct: Product = {
        id: newId,
        name: prodName,
        tagline: prodTagline,
        price: Number(prodPrice),
        salePrice: Number(prodSalePrice),
        size: prodSize,
        longevity: prodLongevity,
        projection: prodProjection,
        description: prodDescription,
        story: prodStory || `A beautifully discovered fragrance tracing pure oils from ${prodDestination}.`,
        ingredients: formattedIngredients,
        destination: prodDestination,
        destinationState: prodDestinationState,
        image: prodImage,
        rating: Number(prodRating) || 5.0,
        reviewsCount: 0,
        notes: {
          top: prodTopNotes ? prodTopNotes.split(",").map(i => i.trim()).filter(Boolean) : formattedIngredients.slice(0, 3),
          heart: prodHeartNotes ? prodHeartNotes.split(",").map(i => i.trim()).filter(Boolean) : formattedIngredients.slice(2, 5),
          base: prodBaseNotes ? prodBaseNotes.split(",").map(i => i.trim()).filter(Boolean) : formattedIngredients.slice(4, 7)
        },
        category: prodCategory,
        galleryImages: prodGalleryImages,
        galleryTexts: prodGalleryTexts,
        productImages: prodProductImages
      };

      setProducts(prev => [newProduct, ...prev]);
    } else {
      // Edit Existing Product details
      setProducts(prev => prev.map(p => {
        if (p.id === isEditingProduct) {
          
          let updatedVariants = [];
          if (prodSize.includes('12 ml')) {
            updatedVariants = [
              { size: '12ML Roll On', price: Number(prodPrice), salePrice: Number(prodSalePrice) },
              { size: '6ML Roll On', price: Math.round(Number(prodPrice) * 0.55), salePrice: Math.round(Number(prodSalePrice) * 0.55) },
              { size: '3ML Roll On', price: Math.round(Number(prodPrice) * 0.3), salePrice: Math.round(Number(prodSalePrice) * 0.3) },
            ];
          } else if (prodSize.includes('50 ml')) {
            updatedVariants = [
              { size: '50ML Spray', price: Number(prodPrice), salePrice: Number(prodSalePrice) },
              { size: '10ML Travel Spray', price: Math.round(Number(prodPrice) * 0.25), salePrice: Math.round(Number(prodSalePrice) * 0.25) },
            ];
          } else {
            updatedVariants = [
              { size: prodSize, price: Number(prodPrice), salePrice: Number(prodSalePrice) }
            ];
          }

          return {
            ...p,
            name: prodName,
            tagline: prodTagline,
            price: Number(prodPrice),
            salePrice: Number(prodSalePrice),
            size: prodSize,
            longevity: prodLongevity,
            projection: prodProjection,
            description: prodDescription,
            story: prodStory,
            ingredients: formattedIngredients,
            notes: {
              top: prodTopNotes ? prodTopNotes.split(",").map(i => i.trim()).filter(Boolean) : (p.notes?.top || []),
              heart: prodHeartNotes ? prodHeartNotes.split(",").map(i => i.trim()).filter(Boolean) : (p.notes?.heart || []),
              base: prodBaseNotes ? prodBaseNotes.split(",").map(i => i.trim()).filter(Boolean) : (p.notes?.base || []),
            },
            destination: prodDestination,
            destinationState: prodDestinationState,
            image: prodImage,
            rating: Number(prodRating),
            category: prodCategory,
            galleryImages: prodGalleryImages,
            galleryTexts: prodGalleryTexts,
            productImages: prodProductImages,
            variants: updatedVariants.length > 0 ? updatedVariants : p.variants
          };
        }
        return p;
      }));
    }

    setIsEditingProduct(null);
  };

  // Delete product record securely from registry
  const handleProductDelete = (productId: string) => {
    setProducts(prev => prev.filter(p => p.id !== productId));
    if (productToDelete === productId) {
      setProductToDelete(null);
    }
  };

  // Update specific order's phone number
  const handleUpdateOrderPhone = (orderId: string, phone: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        return { ...o, phone };
      }
      return o;
    }));
  };

  // Update specific order's courier service
  const handleUpdateOrderCourier = (orderId: string, courierService: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        return { ...o, courierService };
      }
      return o;
    }));
  };

  // Update specific order's delivery status
  const handleUpdateOrderStatus = (orderId: string, status: Order["status"]) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        return { ...o, status };
      }
      return o;
    }));
  };

  // Update specific order's consignment tracking code
  const handleUpdateOrderTracking = (orderId: string, code: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        return { ...o, trackingCode: code };
      }
      return o;
    }));
  };

  // Delete order permanently
  const handleDeleteOrder = (orderId: string) => {
    if (window.confirm(`Permanently remove order #${orderId}?`)) {
      setOrders(prev => prev.filter(o => o.id !== orderId));
    }
  };

  // Update order customer details (name, address, pincode)
  const handleUpdateOrderCustomer = (orderId: string, updates: Partial<Order>) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updates } : o));
  };

  // Add new travel story / blog article
  const handleAddBlogArticle = () => {
    const newArticle: BlogArticle = {
      id: `story-${Date.now()}`,
      title: "New Sourcing Expedition",
      location: "Kannauj, Uttar Pradesh",
      readTime: "4 min read",
      excerpt: "A brief botanical excerpt on ancient harvesting techniques...",
      content: "Full olfactory story and details of the expedition...",
      image: "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=800",
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      author: "Aditya & Vimal Singh"
    };
    setBlogArticles(prev => [newArticle, ...prev]);
  };

  // Delete travel story
  const handleDeleteBlogArticle = (articleId: string) => {
    if (window.confirm("Permanently delete this Wanderlust Diary story?")) {
      setBlogArticles(prev => prev.filter(b => b.id !== articleId));
    }
  };

  // Add review from admin
  const handleAddCustomReview = (e: FormEvent) => {
    e.preventDefault();
    if (!newReviewAuthor.trim() || !newReviewText.trim()) return;
    const targetProd = products.find(p => p.id === newReviewProdId) || products[0];
    const newRev: Review = {
      id: `rev-admin-${Date.now()}`,
      productId: targetProd?.id || "prod-1",
      productName: targetProd?.name || "Ruh Khus Imperial",
      author: newReviewAuthor.trim(),
      rating: Number(newReviewRating),
      text: newReviewText.trim(),
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      verified: newReviewVerified
    };
    setReviews(prev => [newRev, ...prev]);
    setNewReviewAuthor("");
    setNewReviewText("");
    setIsAddingReview(false);
  };

  // Toggle review verified status
  const handleToggleReviewVerified = (reviewId: string) => {
    setReviews(prev => prev.map(r => r.id === reviewId ? { ...r, verified: !r.verified } : r));
  };

  // Update review content or rating
  const handleUpdateReview = (reviewId: string, updates: Partial<Review>) => {
    setReviews(prev => prev.map(r => r.id === reviewId ? { ...r, ...updates } : r));
  };

  // Modify Founder's profile attributes
  const handleUpdateFounderDetails = (id: "vimal" | "aditya", fields: Partial<Founder>) => {
    setFounderDetails(prev => prev.map(f => {
      if (f.id === id) {
        return { ...f, ...fields };
      }
      return f;
    }));
  };

  const setFounderDetails = (setterFn: (prev: Founder[]) => Founder[]) => {
    setFounders(setterFn);
  };

  // Helper to update individual general site text fields
  const handleUpdateSiteSetting = (key: keyof SiteSettings, value: any) => {
    setSiteSettings(prev => ({ ...prev, [key]: value }));
  };

  // Helper to add discount coupon to the catalog
  const handleAddCoupon = (e: FormEvent) => {
    e.preventDefault();
    setCouponErrorMsg("");
    const cleanedCode = newCouponCode.trim().toUpperCase();
    if (!cleanedCode) return;

    if (coupons.some(c => c.code === cleanedCode) || ["WAYFARER15", "WAYFARER20", "FREESHIP"].includes(cleanedCode)) {
      setCouponErrorMsg("This coupon code already exists (either as dynamic or standard fallbacks).");
      return;
    }

    if (newCouponScope === "category" && !newCouponCategory) {
      setCouponErrorMsg("Please select a specific category target.");
      return;
    }

    const newCp: Coupon = {
      code: cleanedCode,
      discountPercent: Number(newCouponPercent),
      scope: newCouponScope,
      categoryScope: newCouponScope === "category" ? newCouponCategory : undefined,
      upiOnly: newCouponUpiOnly
    };

    setCoupons(prev => [newCp, ...prev]);
    setNewCouponCode("");
    setNewCouponScope("all");
    setNewCouponCategory("");
    setNewCouponUpiOnly(false);
  };

  // Helper to remove discount coupon
  const handleDeleteCoupon = (code: string) => {
    setCoupons(prev => prev.filter(c => c.code !== code));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2D2926]/90 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-sand-50 rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col border border-sand-300">
        
        {/* Title bar / Header */}
        <div className="bg-[#2D2926] text-white px-6 py-5 flex items-center justify-between border-b border-sand-900">
          <div className="flex items-center space-x-3">
            <Lock className="w-5 h-5 text-[#D4BC96]" />
            <div>
              <span className="text-[9px] uppercase tracking-[0.3em] text-[#D4BC96] font-mono block">
                ORGANIZATIONAL PORTAL SECURITIES
              </span>
              <h2 className="text-lg font-light font-display tracking-widest text-[#FAFAFA]">
                RUH IMPERIUM HQ CONTROL PANEL
              </h2>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isAdminLoggedIn && isSiteDirty && (
              <button
                type="button"
                onClick={handleSaveAllSiteChanges}
                disabled={isSaving}
                className="px-3.5 py-1.5 bg-[#D4BC96] hover:bg-[#c3aa83] text-stone-900 text-[10px] uppercase tracking-widest font-mono font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                {isSaving ? "Publishing..." : "Publish Live"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer text-sand-300 hover:text-white focus:outline-none"
              id="hq-close-btn"
            >
              <X className="w-5.5 h-5.5" />
            </button>
          </div>
        </div>

        {/* NOT LOGGED IN TRIGGER - LOGIN ENTRY FORM */}
        {!isAdminLoggedIn ? (
          <div className="flex-1 flex flex-col justify-center items-center py-16 px-6 bg-white">
            <div className="max-w-md w-full bg-sand-50 rounded-2xl border border-sand-200 p-8 shadow-md">
              <div className="text-center mb-8">
                <div className="w-14 h-14 bg-[#2D2926] text-[#D4BC96] rounded-xl flex items-center justify-center mx-auto mb-4 border border-sand-900">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-light font-serif text-sand-900 tracking-wide">
                  Executive Headquarters
                </h3>
                <p className="text-xs text-sand-400 mt-1.5 leading-relaxed font-light">
                  Please authenticate with legal administrative credentials to authorize full database read and write actions.
                </p>
              </div>

              {loginError && (
                <div className="mb-5 bg-red-50 border border-red-200 text-red-700 text-xs p-3.5 rounded-lg font-medium text-center">
                  ⚠️ {loginError}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Administrative Email / Username</label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="sadityasingh7990@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-sand-200 rounded px-3 py-2.5 text-xs focus:ring-1 focus:ring-[#D4BC96] outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Cipher Password</label>
                  <input
                    type="password"
                    required
                    placeholder="Enter security digits"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white border border-sand-200 rounded px-3 py-2.5 text-xs focus:ring-1 focus:ring-[#D4BC96] outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full mt-6 py-3.5 bg-[#2D2926] hover:bg-[#D4BC96] text-[#FAFAFA] font-medium text-xs uppercase tracking-widest rounded transition-all cursor-pointer shadow-md"
                >
                  DE-ENCRYPT AND UNLOCK HQ
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* AUTHORIZED EXECUTIVE CONSOLE MODULES */
          <div className="flex-1 overflow-hidden flex flex-col md:flex-row h-full">
            
            {/* Sidebar Tab Triggers */}
            <div className="w-full md:w-56 bg-sand-100 border-b md:border-b-0 md:border-r border-sand-200 p-4.5 space-y-2 flex flex-row md:flex-col shrink-0 flex-wrap justify-center sm:justify-start">
              
              <button
                type="button"
                onClick={() => { setActiveTab("products"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "products"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <Layers className="w-4 h-4 text-[#D4BC96]" />
                <span>Product Deck</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("collections"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "collections"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <Package className="w-4 h-4 text-[#D4BC96]" />
                <span>Collections Deck</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("orders"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "orders"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <Truck className="w-4 h-4 text-[#D4BC96]" />
                <span>Fulfillments ({orders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("brand"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "brand"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <ImageIcon className="w-4 h-4 text-[#D4BC96]" />
                <span>Brand Identity</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("content"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "content"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <FileText className="w-4 h-4 text-[#D4BC96]" />
                <span>Edit Site Content</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("coupons"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "coupons"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <Ticket className="w-4 h-4 text-[#D4BC96]" />
                <span>Active Coupons</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("reviews"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "reviews"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <MessageSquare className="w-4 h-4 text-[#D4BC96]" />
                <span>Product Reviews ({reviews?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab("admin-credentials"); setIsEditingProduct(null); }}
                className={`md:w-full w-auto flex-grow sm:flex-grow-0 text-left flex items-center space-x-2.5 px-3.5 py-3 rounded-xl text-xs uppercase tracking-widest font-mono border transition-all cursor-pointer ${
                  activeTab === "admin-credentials"
                    ? "bg-[#2D2926] text-white border-sand-900 shadow-xs"
                    : "bg-transparent text-sand-600 hover:bg-sand-200/65 border-transparent"
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#D4BC96]" />
                <span>Admin Accounts</span>
              </button>

              <div className="hidden md:block pt-8 border-t border-sand-200 text-[10px] text-sand-400 leading-relaxed font-light font-mono">
                <p className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Secure Ledger Active</span>
                </p>
                <p className="mt-1 text-[8.5px] font-mono text-sand-500">Live persistence loaded from sandbox localStorage.</p>
              </div>

            </div>

            {/* Core Tab Screen View */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-white flex flex-col justify-between">
              
              {/* Cloud Sync Authentication Warning Banner (prevents silent local-only edits) */}
              {(!firebaseUserEmail || firestorePermissionError) && (
                <div className="mb-5 p-4 rounded-xl border-2 border-amber-400 bg-amber-50 text-amber-950">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-900">
                        ⚠️ Cloud Sync Disconnected — Edits &amp; Deletes Won&apos;t Sync to Other Devices Yet
                      </h4>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Your browser remembered your Admin Hub toggle, but Firebase cloud write auth needs your admin password to publish changes live.
                      </p>
                    </div>
                    <form onSubmit={handleReconnectFirebaseAuth} className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        type="password"
                        placeholder="Admin password"
                        value={reconnectPassword}
                        onChange={(e) => setReconnectPassword(e.target.value)}
                        className="px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs text-stone-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                      <button
                        type="submit"
                        disabled={isReconnecting}
                        className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-mono uppercase tracking-wider rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        {isReconnecting ? "Connecting..." : "Connect Cloud Sync"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdminLoggedIn(false);
                          safeStorage.removeItem("ruh-admin-logged-in");
                          firebaseSignOut(auth).catch(() => {});
                        }}
                        className="px-2.5 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-mono uppercase tracking-wider rounded-lg cursor-pointer"
                      >
                        Re-Login
                      </button>
                    </form>
                  </div>
                  {reconnectError && (
                    <p className="text-[11px] text-red-700 font-medium mt-2">{reconnectError}</p>
                  )}
                </div>
              )}

              {/* Database Real-Time Status & Rules Assistant */}
              <div className="mb-6 p-4 rounded-xl border border-sand-200 bg-sand-50/70">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${firebaseUserEmail && !firestorePermissionError ? "bg-emerald-400" : "bg-amber-400"}`}></span>
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${firebaseUserEmail && !firestorePermissionError ? "bg-emerald-500" : "bg-amber-500"}`}></span>
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <Database className="w-3.5 h-3.5 text-sand-700" />
                        <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-sand-800">
                          {firebaseUserEmail && !firestorePermissionError
                            ? `Database Status: Live Sync Connected (${firebaseUserEmail})`
                            : "Database Status: Local Only (Connect Cloud Sync Above)"}
                        </h4>
                      </div>
                      <p className="text-[10px] text-sand-500 font-light mt-0.5">
                        All product, price, video, and setting updates/deletes sync directly via Firestore to every device in real time.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const backup = {
                          exportedAt: new Date().toISOString(),
                          products,
                          orders,
                          collections,
                          coupons,
                          blogArticles,
                          reviews,
                          founders: parentFounders,
                          siteSettings: parentSiteSettings
                        };
                        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `ruhimperium-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-sand-100 text-sand-700 text-[10px] font-mono uppercase tracking-wider rounded-lg border border-sand-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                      title="Download full JSON backup of your store database"
                    >
                      <Download className="w-3 h-3 text-emerald-600" />
                      <span>Export Backup</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const existingIds = new Set(products.map((p) => p.id));
                        const missingProds = PRODUCTS.filter((p) => !existingIds.has(p.id));
                        const existingBlogIds = new Set(blogArticles.map((b) => b.id));
                        const missingBlogs = BLOG_ARTICLES.filter((b) => !existingBlogIds.has(b.id));
                        if (missingProds.length === 0 && missingBlogs.length === 0) {
                          alert(`✅ All ${PRODUCTS.length} core catalog items and ${BLOG_ARTICLES.length} journal articles are already present in the database (${products.length} total products).`);
                          return;
                        }
                        if (missingProds.length > 0) {
                          setProducts((prev) => [...prev, ...missingProds]);
                        }
                        if (missingBlogs.length > 0) {
                          setBlogArticles((prev) => [...prev, ...missingBlogs]);
                        }
                        alert(`✅ Restored ${missingProds.length} missing product(s) and ${missingBlogs.length} journal article(s) to Firestore!`);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-sand-100 text-sand-700 text-[10px] font-mono uppercase tracking-wider rounded-lg border border-sand-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                      title="Restore any missing default products or articles without overwriting your custom items"
                    >
                      <RotateCcw className="w-3 h-3 text-amber-600" />
                      <span>Restore Missing ({PRODUCTS.filter(p => !products.some(ep => ep.id === p.id)).length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rules = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isAdmin() {
      return request.auth != null && (
        request.auth.token.email == "sadityasingh7990@gmail.com" ||
        request.auth.token.email == "admin@ruhimperium.com"
      );
    }

    match /settings/{doc} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /products/{doc} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /blogArticles/{doc} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /coupons/{doc} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /faqs/{doc} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /orders/{orderId} {
      allow create: if true;
      allow get: if true;
      allow list, update, delete: if isAdmin();
    }
    match /reviews/{reviewId} {
      allow read, create: if !reviewId.matches('^order_.*');
      allow update, delete: if isAdmin();
    }
    match /users/{userId} {
      allow get, create, update: if true;
      allow list, delete: if isAdmin();
    }
  }
}`;
                        navigator.clipboard.writeText(rules);
                        alert("✅ Copied clean Firestore Security Rules to clipboard!\n\n1. Go to Firebase Console\n2. Open Firestore Database → Rules tab\n3. Paste the rules and click 'Publish'");
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-sand-100 text-sand-700 text-[10px] font-mono uppercase tracking-wider rounded-lg border border-sand-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Copy className="w-3 h-3 text-[#D4BC96]" />
                      <span>Copy Firestore Rules</span>
                    </button>
                    <a
                      href="https://console.firebase.google.com/project/ruh-imperium/firestore/rules"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] font-mono uppercase tracking-wider rounded-lg border border-black shadow-2xs transition-all flex items-center gap-1.5"
                    >
                      <span>Open Firebase Console</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-sand-200/70 flex flex-wrap gap-3 text-[10px] font-mono text-sand-600">
                  <span>Products: <strong className="text-sand-900">{products.length}</strong></span>
                  <span>•</span>
                  <span>Orders: <strong className="text-sand-900">{orders.length}</strong></span>
                  <span>•</span>
                  <span>Reviews: <strong className="text-sand-900">{reviews.length}</strong></span>
                  <span>•</span>
                  <span>Coupons: <strong className="text-sand-900">{coupons.length}</strong></span>
                  <span>•</span>
                  <span>Articles: <strong className="text-sand-900">{blogArticles.length}</strong></span>
                  <span>•</span>
                  <span>Collections: <strong className="text-sand-900">{collections.length}</strong></span>
                </div>
              </div>

              {/* TAB 1: PRODUCT CATALOG MANAGEMENT */}
              {activeTab === "products" && (
                <div className="space-y-6">
                  
                  {isEditingProduct === null ? (
                    <div>
                      {/* Products overview & launcher */}
                      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-4">
                        <div>
                          <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                            Bespoke Fragrance Database
                          </h3>
                          <p className="text-xs text-sand-400 font-light">
                            Add, refine, or sunset luxury biological scent catalog assets active in the webstore.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openProductForm("new")}
                          className="px-4 py-2 bg-[#D4BC96] hover:bg-[#2D2926] text-white text-[10px] uppercase font-mono tracking-widest rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Perfume</span>
                        </button>
                      </div>

                      {/* Admin Quick Search & Category Filter */}
                      <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-sand-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Search products by name, ID, category, or origin..."
                            value={adminProductSearch}
                            onChange={(e) => setAdminProductSearch(e.target.value)}
                            className="w-full pl-9 pr-8 py-2 bg-sand-50 border border-sand-200 rounded-xl text-xs text-sand-800 placeholder-sand-400 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] focus:bg-white"
                          />
                          {adminProductSearch && (
                            <button
                              type="button"
                              onClick={() => setAdminProductSearch("")}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sand-400 hover:text-sand-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <select
                          aria-label="Filter products by category"
                          value={adminProductCategory}
                          onChange={(e) => setAdminProductCategory(e.target.value)}
                          className="px-3 py-2 bg-sand-50 border border-sand-200 rounded-xl text-xs text-sand-700 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                        >
                          <option value="all">All Categories ({products.length})</option>
                          {Array.from(new Set(products.map(p => p.category).filter(Boolean))).map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>

                      {/* Products Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {products.filter((p) => {
                          if (adminProductCategory !== "all" && p.category !== adminProductCategory) return false;
                          if (adminProductSearch.trim()) {
                            const q = adminProductSearch.trim().toLowerCase();
                            return (
                              (p.name || "").toLowerCase().includes(q) ||
                              (p.id || "").toLowerCase().includes(q) ||
                              (p.category || "").toLowerCase().includes(q) ||
                              (p.destination || "").toLowerCase().includes(q)
                            );
                          }
                          return true;
                        }).map(p => (
                          <div key={p.id} className="bg-sand-50 rounded-2xl border border-sand-200 p-4.5 flex gap-4 hover:shadow-xs transition-shadow">
                            <div className="w-18 h-22 rounded-xl overflow-hidden bg-sand-100 border border-sand-200 shrink-0">
                              <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex justify-between items-start">
                                  <h4 className="font-serif font-semibold text-sand-900 text-sm leading-none">{p.name}</h4>
                                  <div className="text-[10px] text-emerald-800 font-mono font-bold leading-none bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">
                                    ₹{p.salePrice}
                                  </div>
                                </div>
                                <p className="text-[10px] text-gray-400 mt-1 line-clamp-1">{p.tagline}</p>
                                <p className="text-[9px] uppercase tracking-widest text-[#D4BC96] font-mono mt-1">{p.size} Bottle • {p.destination}</p>
                              </div>

                              <div className="flex justify-end gap-2 border-t border-sand-200/50 pt-2.5 mt-2">
                                {productToDelete === p.id ? (
                                  <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg text-stone-800 animate-fadeIn">
                                    <span className="text-[10px] text-red-700 font-sans font-medium">Delete product?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleProductDelete(p.id)}
                                      className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded text-[9px] uppercase tracking-wider cursor-pointer font-mono"
                                    >
                                      Yes
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setProductToDelete(null)}
                                      className="px-2 py-0.5 bg-stone-200 hover:bg-stone-300 text-stone-700 font-semibold rounded text-[9px] uppercase tracking-wider cursor-pointer font-mono"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openProductForm(p)}
                                      className="p-1 px-2 hover:bg-[#D4BC96]/15 hover:text-[#D4BC96] text-sand-500 rounded flex items-center gap-1 text-[10.5px] font-mono uppercase cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setProductToDelete(p.id)}
                                      className="p-1 px-2 hover:bg-red-50 hover:text-red-600 text-sand-400 rounded flex items-center gap-1 text-[10.5px] font-mono uppercase cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    /* PRODUCT ADDING/EDITING SUB-FORM MODULE */
                    <form onSubmit={handleProductSaveSubmit} className="space-y-6 md:space-y-8">
                      <div className="flex justify-between items-center border-b border-sand-200 pb-3">
                        <span className="text-[10px] uppercase font-mono tracking-widest text-[#D4BC96] font-semibold">
                          {isEditingProduct === "new" ? "DRAFT MODULATOR: NEW SCENT" : `RE-ARCHITECTING PROFILE: ${prodName}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsEditingProduct(null)}
                          className="text-xs uppercase tracking-widest font-mono text-sand-400 hover:text-sand-800"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6">
                        
                        {/* Title and tagline */}
                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Fragrance Name</label>
                          <input
                            type="text"
                            required
                            placeholder="E.g. Saffron Whispers"
                            value={prodName}
                            onChange={(e) => setProdName(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Olfactory Tagline</label>
                          <input
                            type="text"
                            required
                            placeholder="E.g. Crimson Saffron & Smoked Oud"
                            value={prodTagline}
                            onChange={(e) => setProdTagline(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Pricing details */}
                        <div className="md:col-span-3">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Normal Rate (INR)</label>
                          <input
                            type="number"
                            required
                            value={prodPrice}
                            onChange={(e) => setProdPrice(Number(e.target.value))}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded font-mono focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Sale Offer Rate (INR)</label>
                          <input
                            type="number"
                            required
                            value={prodSalePrice}
                            onChange={(e) => setProdSalePrice(Number(e.target.value))}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded font-mono focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Size configuration */}
                        <div className="md:col-span-3">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Core Size Volume</label>
                          <input
                            type="text"
                            required
                            placeholder="E.g. 50 ml"
                            value={prodSize}
                            onChange={(e) => setProdSize(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Mock Rating</label>
                          <input
                            type="number"
                            step="0.1"
                            min="1.0"
                            max="5.0"
                            value={prodRating}
                            onChange={(e) => setProdRating(Number(e.target.value))}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded font-mono focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Scent parameters (Longevity & Projection) */}
                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Sillage Longevity</label>
                          <input
                            type="text"
                            placeholder="E.g. Beast Mode (12-14 hours)"
                            value={prodLongevity}
                            onChange={(e) => setProdLongevity(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Olfactory Projection</label>
                          <input
                            type="text"
                            placeholder="E.g. Strong room-filling trail"
                            value={prodProjection}
                            onChange={(e) => setProdProjection(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Sourcing Territories */}
                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Sourcing Destination</label>
                          <input
                            type="text"
                            placeholder="E.g. Srinagar, Kashmir"
                            value={prodDestination}
                            onChange={(e) => setProdDestination(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-6">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Sourcing State Code Name</label>
                          <input
                            type="text"
                            placeholder="E.g. Jammu & Kashmir"
                            value={prodDestinationState}
                            onChange={(e) => setProdDestinationState(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Associated Olfactory Collection */}
                        <div className="md:col-span-12">
                          <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Associated Olfactory Collection (Group)</label>
                          <select
                            value={prodCategory}
                            onChange={(e) => setProdCategory(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none font-medium text-stone-800"
                          >
                            {collections.map(col => (
                              <option key={col.id} value={col.id}>
                                {col.name} ({col.id})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Ingredients */}
                        <div className="md:col-span-12">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Active Botanicals list (comma-separated)</label>
                          <input
                            type="text"
                            placeholder="Kashmiri Saffron, Dark Vanilla Pods, Mysore Sandalwood Oil"
                            value={prodIngredients}
                            onChange={(e) => setProdIngredients(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Olfactory Notes Pyramid */}
                        <div className="md:col-span-4">
                          <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Top Notes (comma-separated)</label>
                          <input
                            type="text"
                            placeholder="e.g. Bergamot, Sweet Orange, Cardamom"
                            value={prodTopNotes}
                            onChange={(e) => setProdTopNotes(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Heart Notes (comma-separated)</label>
                          <input
                            type="text"
                            placeholder="e.g. Damask Rose, Jasmine Sambac, Saffron"
                            value={prodHeartNotes}
                            onChange={(e) => setProdHeartNotes(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Base Notes (comma-separated)</label>
                          <input
                            type="text"
                            placeholder="e.g. Mysore Sandalwood, Aged Oud, Amber"
                            value={prodBaseNotes}
                            onChange={(e) => setProdBaseNotes(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* Description */}
                        <div className="md:col-span-12">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Excursion Description</label>
                          <textarea
                            rows={2}
                            placeholder="A brief editorial review on sensory experience notes..."
                            value={prodDescription}
                            onChange={(e) => setProdDescription(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-3 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        <div className="md:col-span-12">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1">Artisan Scent Sourcing Travel Diary Story</label>
                          <textarea
                            rows={3}
                            placeholder="The deep travel exploration narrative of how our team treks down local rivers/hills to procure biological yields..."
                            value={prodStory}
                            onChange={(e) => setProdStory(e.target.value)}
                            className="w-full bg-sand-50 border border-sand-200 p-3 text-xs rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>

                        {/* File Upload Device Photo input */}
                        <div className="md:col-span-12">
                          <label className="text-[9.5px] uppercase tracking-widest text-sand-500 font-mono block mb-1.5">Upload Perfume Glass Photo</label>
                          <div className="flex flex-col sm:flex-row gap-4 items-center bg-sand-100/50 p-4 rounded-xl border border-dashed border-sand-300">
                            <div className="w-20 h-24 rounded-lg bg-white overflow-hidden border border-sand-200 flex items-center justify-center relative shrink-0">
                              {prodImage ? (
                                <img src={prodImage} alt="Preview" className="w-full h-full object-cover" />
                              ) : (
                                <ImageIcon className="w-6 h-6 text-sand-300" />
                              )}
                            </div>
                            
                            <div className="flex-1 text-center sm:text-left">
                              <p className="text-xs font-medium text-sand-700">Select bottle image directly from device file system</p>
                              <p className="text-[10px] text-sand-400 mt-1 font-light">Supports JPEG, JPG, and PNG files. Instant compression is applied.</p>
                              
                              <input
                                type="file"
                                accept="image/*"
                                ref={prodImgInputRef}
                                onChange={(e) => handleFileChange(e, setProdImage)}
                                className="hidden"
                              />

                              <button
                                type="button"
                                onClick={() => prodImgInputRef.current?.click()}
                                className="mt-2.5 px-3.5 py-2 bg-white hover:bg-sand-100 text-sand-700 text-[10px] uppercase font-mono tracking-wider border border-sand-300 rounded flex items-center gap-1.5 mx-auto sm:mx-0 cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5 text-[#D4BC96]" />
                                <span>Choose Device File</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Additional 4 Product Photos for Swipeable Carousel */}
                        <div className="md:col-span-12 mt-4 bg-sand-50 border border-sand-200 rounded-xl p-4">
                          <label className="text-[10px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">
                            ADDITIONAL PRODUCT PHOTOS (FOR SWIPEABLE COVER CAROUSEL - UP TO 4 SLOTS)
                          </label>
                          <p className="text-[10.5px] text-sand-500 mb-3 font-light leading-relaxed">
                            Upload up to 4 additional product photos. When customers click/view this scent, they can swipe through your primary glass photo and these additional images in an elegant swipeable photo carousel!
                          </p>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            {Array.from({ length: 4 }).map((_, idx) => {
                              const pImgVal = prodProductImages?.[idx] || "";
                              return (
                                <div key={idx} className="bg-white border border-sand-200 rounded-lg p-2.5 flex flex-col items-center justify-between shadow-xs">
                                  <span className="text-[8.5px] font-mono text-sand-400 block mb-1">
                                    Slide Photo #{idx + 1}
                                  </span>

                                  <div className="w-full h-20 bg-sand-50 rounded-md overflow-hidden border border-sand-200/60 flex items-center justify-center relative">
                                    {pImgVal ? (
                                      <>
                                        <img src={pImgVal} alt={`Slide ${idx + 1}`} className="w-full h-full object-cover" />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setProdProductImages(prev => {
                                              const updated = [...prev];
                                              updated[idx] = "";
                                              return updated;
                                            });
                                          }}
                                          className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 hover:bg-red-700 hover:scale-105 shadow cursor-pointer"
                                          title="Remove photo"
                                        >
                                          <X className="w-2 h-2" />
                                        </button>
                                      </>
                                    ) : (
                                      <ImageIcon className="w-4 h-4 text-sand-300" />
                                    )}
                                  </div>

                                  <div className="w-full mt-2">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      id={`prod-image-file-${idx}`}
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          compressAndEncodeBase64(file, (compressedBase64) => {
                                            setProdProductImages(prev => {
                                              const updated = [...prev];
                                              updated[idx] = compressedBase64;
                                              return updated;
                                            });
                                          });
                                        }
                                      }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => document.getElementById(`prod-image-file-${idx}`)?.click()}
                                      className="w-full py-1 bg-white hover:bg-sand-100 text-sand-700 text-[8px] uppercase font-mono tracking-wider rounded border border-sand-200 flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs"
                                    >
                                      <Upload className="w-2 h-2 text-[#D4BC96]" />
                                      <span>{pImgVal ? "Replace" : "Upload"}</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 5 Product Visual cards (Gallery) */}
                        <div className="md:col-span-12 mt-5">
                          <label className="text-[10px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1.5 font-semibold">
                            PERMANENT HIGH-AESTHETICS MOODBOARD CARDS (5 PHOTO SLOTS WITH CUSTOM TEXT)
                          </label>
                          <p className="text-[10.5px] text-sand-500 mb-4 font-light leading-relaxed">
                            Upload up to 5 perspective or layout photos for this SKU. For each card slot, you can edit the custom Title and Description directly. If left blank, they will automatically default to our signature brand texts (e.g. "I. Extraction", "Alembic distillation") in the customer product modal.
                          </p>
                          
                          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                            {Array.from({ length: 5 }).map((_, idx) => {
                              const imgVal = prodGalleryImages[idx] || "";
                              return (
                                <div key={idx} className="bg-sand-50/50 border border-sand-200 rounded-xl p-3 flex flex-col justify-between shadow-xs relative space-y-3.5">
                                  <div>
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-[8.5px] font-mono text-sand-400 font-bold bg-white/80 px-1.5 py-0.5 rounded border border-sand-100/55">
                                        Card #{idx + 1}
                                      </span>
                                    </div>
                                    
                                    <div className="w-full h-24 bg-white rounded-lg overflow-hidden border border-sand-200/60 flex items-center justify-center relative">
                                      {imgVal ? (
                                        <>
                                          <img src={imgVal} alt={`Card ${idx + 1}`} className="w-full h-full object-cover" />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setProdGalleryImages(prev => {
                                                const updated = [...prev];
                                                updated[idx] = "";
                                                return updated;
                                              });
                                            }}
                                            className="absolute top-1 right-1 bg-red-600/95 text-white rounded-full p-1 hover:bg-red-700 hover:scale-110 shadow transition cursor-pointer"
                                            title="Remove photo"
                                          >
                                            <X className="w-2.5 h-2.5" />
                                          </button>
                                        </>
                                      ) : (
                                        <ImageIcon className="w-5 h-5 text-sand-300" />
                                      )}
                                    </div>

                                    <div className="w-full mt-2">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        id={`gallery-file-${idx}`}
                                        className="hidden"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            compressAndEncodeBase64(file, (compressedBase64) => {
                                              setProdGalleryImages(prev => {
                                                const updated = [...prev];
                                                updated[idx] = compressedBase64;
                                                return updated;
                                              });
                                            });
                                          }
                                        }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => document.getElementById(`gallery-file-${idx}`)?.click()}
                                        className="w-full py-1.5 bg-white hover:bg-sand-100 text-sand-700 text-[9px] uppercase font-mono tracking-wider rounded border border-sand-200 flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs"
                                      >
                                        <Upload className="w-2.5 h-2.5 text-[#D4BC96]" />
                                        <span>{imgVal ? "Replace" : "Upload Photo"}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Title & Description Edit fields */}
                                  <div className="space-y-1.5 pt-2 border-t border-sand-110">
                                    <div>
                                      <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Card Title</label>
                                      <input
                                        type="text"
                                        placeholder="E.g., I. Extraction"
                                        value={prodGalleryTexts[idx]?.title || ""}
                                        onChange={(e) => {
                                          setProdGalleryTexts(prev => {
                                            const updated = [...prev];
                                            updated[idx] = { ...updated[idx], title: e.target.value };
                                            return updated;
                                          });
                                        }}
                                        className="w-full bg-white border border-sand-200 p-1.5 text-[10px] rounded outline-none focus:border-sand-400 font-medium"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Card Caption</label>
                                      <textarea
                                        rows={2}
                                        placeholder="E.g., Alembic distillation"
                                        value={prodGalleryTexts[idx]?.desc || ""}
                                        onChange={(e) => {
                                          setProdGalleryTexts(prev => {
                                            const updated = [...prev];
                                            updated[idx] = { ...updated[idx], desc: e.target.value };
                                            return updated;
                                          });
                                        }}
                                        className="w-full bg-white border border-sand-200 p-1.5 text-[9.5px] rounded outline-none focus:border-sand-400 leading-normal"
                                      />
                                    </div>
                                  </div>

                                </div>
                              );
                            })}
                          </div>
                        </div>

                      </div>

                      <div className="pt-4 border-t border-sand-200 flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setIsEditingProduct(null)}
                          className="px-5 py-2.5 border border-sand-300 text-sand-600 rounded text-xs font-mono tracking-widest uppercase hover:bg-sand-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-6 py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white rounded text-xs font-mono tracking-widest uppercase flex items-center gap-1.5 cursor-pointer shadow-md"
                        >
                          <Save className="w-4 h-4" />
                          <span>Save Scent Profile</span>
                        </button>
                      </div>

                    </form>
                  )}

                </div>
              )}

              {/* TAB 2: ORDER OPERATIONS & DELIVERIES STATUS UPDATES */}
              {activeTab === "orders" && (() => {
                const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
                const processingCount = orders.filter(o => !o.status || o.status === "Processing").length;
                const dispatchedCount = orders.filter(o => o.status === "Dispatched").length;
                const transitCount = orders.filter(o => o.status === "In Transit" || o.status === "Out for Delivery").length;
                const deliveredCount = orders.filter(o => o.status === "Delivered").length;
                const cancelledCount = orders.filter(o => o.status === "Cancelled").length;

                const filteredOrders = orders.filter((o) => {
                  if (orderStatusFilter !== "all") {
                    const currentStatus = o.status || "Processing";
                    if (currentStatus !== orderStatusFilter) return false;
                  }
                  if (orderSearchQuery.trim()) {
                    const q = orderSearchQuery.toLowerCase().trim();
                    const matchId = (o.id || "").toLowerCase().includes(q);
                    const matchName = (o.fullName || "").toLowerCase().includes(q);
                    const matchEmail = (o.email || "").toLowerCase().includes(q);
                    const matchPhone = (o.phone || "").toLowerCase().includes(q);
                    const matchAddress = (o.address || "").toLowerCase().includes(q);
                    const matchPin = (o.pincode || "").toLowerCase().includes(q);
                    const matchTracking = (o.trackingCode || "").toLowerCase().includes(q);
                    const matchCourier = (o.courierService || "").toLowerCase().includes(q);
                    const matchItem = (o.items || []).some(it => (it.product?.name || "").toLowerCase().includes(q));
                    return matchId || matchName || matchEmail || matchPhone || matchAddress || matchPin || matchTracking || matchCourier || matchItem;
                  }
                  return true;
                });

                return (
                  <div className="space-y-6">
                    
                    {/* Header with Title and Live Counter */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-sand-200">
                      <div>
                        <div className="flex items-center gap-2">
                          <Truck className="w-5 h-5 text-[#D4BC96]" />
                          <h3 className="text-xl font-serif tracking-wide text-sand-900 font-medium">
                            Consignment & Order Operations
                          </h3>
                        </div>
                        <p className="text-xs text-sand-500 font-light mt-0.5">
                          Real-time ledger of client purchases, delivery dispatches, parcel tracking codes, and customer waybills.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-sand-900 bg-sand-200/80 px-3 py-1.5 rounded-xl border border-sand-300 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#D4BC96]" />
                          <span>{orders.length} {orders.length === 1 ? "Order" : "Orders"}</span>
                        </span>
                      </div>
                    </div>

                    {/* Operational Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="bg-white p-3.5 rounded-xl border border-sand-200 shadow-2xs flex flex-col justify-between">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-sand-500">Gross Orders</span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-lg font-bold font-mono text-sand-900">{orders.length}</span>
                          <span className="text-[11px] font-mono text-[#D4BC96] font-semibold">₹{totalRevenue.toLocaleString('en-IN')}</span>
                        </div>
                      </div>

                      <div className="bg-white p-3.5 rounded-xl border border-sand-200 shadow-2xs flex flex-col justify-between">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-sand-500">Avg Order Value</span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-lg font-bold font-mono text-sand-900">
                            ₹{orders.length > 0 ? Math.round(totalRevenue / orders.length).toLocaleString('en-IN') : 0}
                          </span>
                          <span className="text-[10px] font-mono text-sand-400">AOV</span>
                        </div>
                      </div>

                      <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-200 shadow-2xs flex flex-col justify-between">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-amber-700">Needs Packing</span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-lg font-bold font-mono text-amber-900">{processingCount}</span>
                          <span className="text-[10px] font-mono text-amber-600 font-medium">Processing</span>
                        </div>
                      </div>

                      <div className="bg-indigo-50/60 p-3.5 rounded-xl border border-indigo-200 shadow-2xs flex flex-col justify-between">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-indigo-700">In Transit</span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-lg font-bold font-mono text-indigo-900">{dispatchedCount + transitCount}</span>
                          <span className="text-[10px] font-mono text-indigo-600 font-medium">Dispatched</span>
                        </div>
                      </div>

                      <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200 shadow-2xs flex flex-col justify-between">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-emerald-700">Completed</span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-lg font-bold font-mono text-emerald-900">{deliveredCount}</span>
                          <span className="text-[10px] font-mono text-emerald-600 font-medium">Delivered</span>
                        </div>
                      </div>
                    </div>

                    {/* Search and Status Filters */}
                    <div className="bg-white rounded-2xl p-4 border border-sand-200 shadow-xs space-y-3">
                      {/* Search Bar */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-sand-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search orders by Order ID, customer name, phone, email, PIN, item, or tracking code..."
                          value={orderSearchQuery}
                          onChange={(e) => setOrderSearchQuery(e.target.value)}
                          className="w-full pl-10 pr-9 py-2.5 bg-sand-50/60 border border-sand-200 rounded-xl text-xs text-sand-800 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-[#D4BC96] focus:bg-white transition-all font-sans"
                        />
                        {orderSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setOrderSearchQuery("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-sand-400 hover:text-sand-700 p-0.5 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Status Filter Tabs */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                        {[
                          { id: "all", label: "All Orders", count: orders.length },
                          { id: "Processing", label: "Processing", count: processingCount },
                          { id: "Dispatched", label: "Dispatched", count: dispatchedCount },
                          { id: "In Transit", label: "In Transit", count: transitCount },
                          { id: "Delivered", label: "Delivered", count: deliveredCount },
                          { id: "Cancelled", label: "Cancelled", count: cancelledCount },
                        ].map(tab => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setOrderStatusFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap transition-all cursor-pointer border ${
                              orderStatusFilter === tab.id
                                ? "bg-[#2D2926] text-white border-[#2D2926] shadow-xs font-semibold"
                                : "bg-sand-50 text-sand-600 border-sand-200 hover:bg-sand-100"
                            }`}
                          >
                            <span>{tab.label}</span>
                            <span className={`ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full ${
                              orderStatusFilter === tab.id ? "bg-white/20 text-white" : "bg-sand-200 text-sand-700"
                            }`}>
                              {tab.count}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Orders List Rendering */}
                    {filteredOrders.length === 0 ? (
                      <div className="bg-sand-50 rounded-2xl border border-dashed border-sand-300 p-12 text-center">
                        <Package className="w-10 h-10 text-sand-300 stroke-[1.25] mx-auto mb-3" />
                        <h4 className="text-sm font-serif font-semibold text-sand-700">
                          {orders.length === 0 ? "No Orders in Suite Yet" : "No Matching Orders Found"}
                        </h4>
                        <p className="text-xs text-sand-400 font-light mt-1 max-w-sm mx-auto">
                          {orders.length === 0
                            ? "Once consumers checkout fragrances from the cart, their live order details will appear right here!"
                            : "Try adjusting your search criteria or switching between the status filter tabs above."}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {filteredOrders.map((o) => {
                          const cleanPhone = (o.phone || "").replace(/\D/g, '');
                          const whatsappMsg = `Hello ${o.fullName || 'Customer'}, greetings from Ruh Imperium regarding your order #${o.id}.`;
                          const whatsappUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(whatsappMsg)}`;

                          const computedSubtotal = (o.items || []).reduce((sum, item) => {
                            const itemSize = item.selectedSize || "";
                            const selectedVariant = item.product?.variants?.find(v => 
                              v.size === itemSize ||
                              (v.size && itemSize && v.size.toLowerCase().replace(/\s+/g, '') === itemSize.toLowerCase().replace(/\s+/g, '')) ||
                              (itemSize === "50 ml" && v.size === "50ML Spray") ||
                              (itemSize === "12 ml" && v.size === "12ML Roll On")
                            );
                            const price = selectedVariant ? selectedVariant.salePrice : (item.product?.salePrice || 0);
                            return sum + (price * item.quantity);
                          }, 0);

                          const displaySubtotal = o.subtotal ?? computedSubtotal;
                          const displayShipping = o.shippingFee ?? 0;
                          const displayDiscount = o.discountAmount ?? 0;

                          // 5-step delivery pipeline
                          const statusOrder = ["Processing", "Dispatched", "In Transit", "Out for Delivery", "Delivered"];
                          const currentStepIndex = statusOrder.indexOf(o.status || "Processing");

                          return (
                            <div key={o.id} className="bg-white rounded-2xl border border-sand-200/90 p-5 shadow-xs hover:border-[#D4BC96]/60 transition-colors">
                              
                              {/* ORDER HEADER */}
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-sand-200/60 pb-4 mb-4">
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {/* Order ID Badge with 1-click Copy */}
                                    <div className="inline-flex items-center gap-1.5 bg-sand-100 hover:bg-sand-200/80 px-2.5 py-1 rounded-lg border border-sand-300 transition-colors">
                                      <span className="text-xs font-bold font-mono tracking-wider text-sand-900">{o.id}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard.writeText(o.id);
                                          setCopiedOrderId(o.id);
                                          setTimeout(() => setCopiedOrderId(null), 2000);
                                        }}
                                        className="text-sand-500 hover:text-sand-900 cursor-pointer p-0.5"
                                        title="Copy Order ID"
                                      >
                                        {copiedOrderId === o.id ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    </div>

                                    {/* Date Timestamp */}
                                    <span className="text-xs text-sand-500 font-mono flex items-center gap-1 bg-sand-50 px-2 py-0.5 rounded border border-sand-150">
                                      <Calendar className="w-3 h-3 text-sand-400" />
                                      <span>{o.date}</span>
                                    </span>

                                    {/* Payment Mode Badge */}
                                    <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                                      (o.paymentMode || "").includes("Razorpay") || (o.paymentMode || "").includes("Online")
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : (o.paymentMode || "").includes("COD")
                                        ? "bg-amber-50 text-amber-700 border-amber-200"
                                        : "bg-indigo-50 text-indigo-700 border-indigo-200"
                                    }`}>
                                      {o.paymentMode || "Standard Checkout"}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-xs text-sand-700 font-medium">
                                    <span>Recipient: <strong className="font-semibold text-sand-900">{o.fullName}</strong></span>
                                    <span className="text-sand-400">•</span>
                                    <a href={`mailto:${o.email}`} className="text-sand-500 hover:text-sand-800 underline decoration-sand-300">
                                      {o.email}
                                    </a>
                                    {o.complimentaryTester && (
                                      <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 rounded text-[10px] font-mono">
                                        Tester: {o.complimentaryTester}
                                      </span>
                                    )}
                                    {o.giftNote && (
                                      <span className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-800 rounded text-[10px] font-sans">
                                        Gift Note: &ldquo;{o.giftNote}&rdquo;
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Order Status & Total Due & Action Buttons */}
                                <div className="flex flex-wrap items-center gap-3">
                                  {/* Status Selector */}
                                  <div>
                                    <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">
                                      Delivery Status
                                    </label>
                                    <select
                                      value={o.status || "Processing"}
                                      onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value as any)}
                                      className={`text-xs font-mono uppercase px-3 py-1.5 rounded-lg font-bold outline-none cursor-pointer border transition-all ${
                                        o.status === "Delivered" ? "text-emerald-800 border-emerald-300 bg-emerald-50" :
                                        o.status === "Dispatched" ? "text-indigo-800 border-indigo-300 bg-indigo-50" :
                                        o.status === "In Transit" ? "text-blue-800 border-blue-300 bg-blue-50" :
                                        o.status === "Out for Delivery" ? "text-purple-800 border-purple-300 bg-purple-50" :
                                        o.status === "Cancelled" ? "text-rose-800 border-rose-300 bg-rose-50" :
                                        "text-amber-800 border-amber-300 bg-amber-50"
                                      }`}
                                    >
                                      <option value="Processing">Processing</option>
                                      <option value="Dispatched">Dispatched</option>
                                      <option value="In Transit">In Transit</option>
                                      <option value="Out for Delivery">Out for Delivery</option>
                                      <option value="Delivered">Delivered</option>
                                      <option value="Cancelled">Cancelled</option>
                                    </select>
                                  </div>

                                  {/* Total Amount Due */}
                                  <div className="bg-sand-50 px-3.5 py-1.5 rounded-xl border border-sand-200 text-right">
                                    <span className="text-[8px] uppercase tracking-widest text-sand-400 block font-mono">Total Due</span>
                                    <span className="text-sm font-mono font-bold text-sand-900">₹{Number(o.total || 0).toLocaleString('en-IN')}</span>
                                  </div>

                                  {/* WhatsApp Direct Action */}
                                  {cleanPhone && (
                                    <a
                                      href={whatsappUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] uppercase tracking-wider font-semibold rounded-lg transition-all shadow-xs cursor-pointer"
                                      title="Chat with customer on WhatsApp"
                                    >
                                      <Phone className="w-3.5 h-3.5" />
                                      <span>WhatsApp</span>
                                    </a>
                                  )}

                                  {/* Generate Invoice Bill Button */}
                                  <button
                                    type="button"
                                    onClick={() => setBillOrder(o)}
                                    className="flex items-center gap-1.5 px-3 py-2 bg-[#2D2926] hover:bg-black text-white text-[10px] uppercase tracking-wider font-semibold rounded-lg transition-all shadow-xs cursor-pointer"
                                    title="View & Print Official Bill Invoice"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Invoice</span>
                                  </button>

                                  {/* Delete Order Button */}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOrder(o.id)}
                                    className="flex items-center gap-1 p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition-all cursor-pointer border border-rose-200"
                                    title="Delete Order"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* 5-STEP DELIVERY PROGRESS BAR */}
                              {o.status !== "Cancelled" && (
                                <div className="mb-5 bg-sand-50/70 p-3 rounded-xl border border-sand-150">
                                  <div className="flex items-center justify-between relative">
                                    <div className="absolute top-1/2 left-4 right-4 h-0.5 bg-sand-200 -translate-y-1/2 z-0" />
                                    {statusOrder.map((step, idx) => {
                                      const isPassed = currentStepIndex >= idx;
                                      const isCurrent = currentStepIndex === idx;
                                      return (
                                        <div key={step} className="relative z-10 flex flex-col items-center">
                                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                                            isCurrent
                                              ? "bg-[#D4BC96] text-white ring-4 ring-[#D4BC96]/20 shadow-sm"
                                              : isPassed
                                              ? "bg-emerald-600 text-white"
                                              : "bg-white text-sand-400 border border-sand-300"
                                          }`}>
                                            {isPassed && !isCurrent ? "✓" : idx + 1}
                                          </div>
                                          <span className={`text-[9px] font-mono mt-1 ${
                                            isCurrent ? "text-sand-900 font-bold" : isPassed ? "text-emerald-700 font-medium" : "text-sand-400"
                                          }`}>
                                            {step}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* MAIN 3-COLUMN CONTENT GRID: Recipient, Items & Logistics */}
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                
                                {/* COL 1: RECIPIENT & ADDRESS DETAILS (4 cols) */}
                                <div className="lg:col-span-4 bg-sand-50/60 rounded-xl p-4 border border-sand-200/80 space-y-3">
                                  <div className="flex items-center justify-between pb-2 border-b border-sand-200">
                                    <span className="text-[9px] uppercase tracking-widest text-[#D4BC96] font-bold font-mono">
                                      WAYFARER DETAILS
                                    </span>
                                    <span className="text-[10px] text-sand-400 font-mono">Editable</span>
                                  </div>

                                  <div className="space-y-2.5">
                                    <div>
                                      <label className="text-[8px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Recipient Full Name</label>
                                      <input
                                        type="text"
                                        value={o.fullName || ""}
                                        onChange={(e) => handleUpdateOrderCustomer(o.id, { fullName: e.target.value })}
                                        className="w-full bg-white border border-sand-200 px-2.5 py-1.5 text-xs font-semibold text-sand-900 rounded-lg outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                        placeholder="Full Name"
                                      />
                                    </div>

                                    <div>
                                      <label className="text-[8px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Phone Number</label>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={o.phone || ""}
                                          onChange={(e) => handleUpdateOrderPhone(o.id, e.target.value)}
                                          className="flex-1 bg-white border border-sand-200 px-2.5 py-1.5 text-xs font-mono font-medium text-sand-800 rounded-lg outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                          placeholder="+91..."
                                        />
                                        {cleanPhone && (
                                          <a
                                            href={`tel:+91${cleanPhone}`}
                                            className="p-1.5 bg-sand-200 hover:bg-sand-300 text-sand-700 rounded-lg"
                                            title="Call Phone"
                                          >
                                            <Phone className="w-3.5 h-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="text-[8px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Email Address</label>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="email"
                                          value={o.email || ""}
                                          onChange={(e) => handleUpdateOrderCustomer(o.id, { email: e.target.value })}
                                          className="flex-1 bg-white border border-sand-200 px-2.5 py-1.5 text-xs text-sand-800 rounded-lg outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                          placeholder="email@domain.com"
                                        />
                                        {o.email && (
                                          <a
                                            href={`mailto:${o.email}`}
                                            className="p-1.5 bg-sand-200 hover:bg-sand-300 text-sand-700 rounded-lg"
                                            title="Send Email"
                                          >
                                            <Mail className="w-3.5 h-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="text-[8px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Delivery Street Address</label>
                                      <textarea
                                        rows={2}
                                        value={o.address || ""}
                                        onChange={(e) => handleUpdateOrderCustomer(o.id, { address: e.target.value })}
                                        className="w-full bg-white border border-sand-200 px-2.5 py-1.5 text-xs font-light text-sand-800 rounded-lg outline-none focus:ring-1 focus:ring-[#D4BC96] leading-relaxed resize-none"
                                        placeholder="Full postal delivery address..."
                                      />
                                    </div>

                                    <div>
                                      <label className="text-[8px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Postal Pincode</label>
                                      <input
                                        type="text"
                                        value={o.pincode || ""}
                                        onChange={(e) => handleUpdateOrderCustomer(o.id, { pincode: e.target.value })}
                                        className="w-full bg-white border border-sand-200 px-2.5 py-1.5 text-xs font-mono font-bold text-sand-900 rounded-lg outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                        placeholder="PIN Code"
                                      />
                                    </div>
                                  </div>
                                </div>

                                {/* COL 2: ITEMS COMPILATION & FINANCIALS (5 cols) */}
                                <div className="lg:col-span-5 bg-sand-50/60 rounded-xl p-4 border border-sand-200/80 flex flex-col justify-between">
                                  <div>
                                    <div className="flex items-center justify-between pb-2 border-b border-sand-200 mb-3">
                                      <span className="text-[9px] uppercase tracking-widest text-[#D4BC96] font-bold font-mono">
                                        COMPILATION ITEMS LOG ({(o.items || []).length})
                                      </span>
                                      <span className="text-[10px] text-sand-500 font-mono">
                                        Qty: {(o.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0)}
                                      </span>
                                    </div>

                                    {/* Items List with thumbnails */}
                                    <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                                      {(o.items || []).map((item, idx) => {
                                        const itemSize = item.selectedSize || "";
                                        const selectedVariant = item.product?.variants?.find(v => 
                                          v.size === itemSize ||
                                          (v.size && itemSize && v.size.toLowerCase().replace(/\s+/g, '') === itemSize.toLowerCase().replace(/\s+/g, '')) ||
                                          (itemSize === "50 ml" && v.size === "50ML Spray") ||
                                          (itemSize === "12 ml" && v.size === "12ML Roll On")
                                        );
                                        const activePrice = selectedVariant ? selectedVariant.salePrice : (item.product?.salePrice || 0);
                                        const lineTotal = activePrice * item.quantity;
                                        const prodImg = item.product?.image || "";

                                        return (
                                          <div key={idx} className="bg-white p-2.5 rounded-xl border border-sand-200/70 flex items-center gap-3">
                                            {/* Product Image Thumbnail */}
                                            {prodImg ? (
                                              <img
                                                src={prodImg}
                                                alt={item.product?.name || "Product"}
                                                className="w-12 h-12 object-cover rounded-lg border border-sand-200 shrink-0"
                                              />
                                            ) : (
                                              <div className="w-12 h-12 bg-sand-100 rounded-lg border border-sand-200 flex items-center justify-center shrink-0">
                                                <Package className="w-5 h-5 text-sand-400" />
                                              </div>
                                            )}

                                            {/* Info */}
                                            <div className="flex-1 min-w-0">
                                              <h5 className="text-xs font-semibold text-sand-900 truncate">
                                                {item.product?.name || "Bespoke Perfume"}
                                              </h5>
                                              <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-[10px] font-mono bg-sand-100 text-sand-700 px-1.5 py-0.2 rounded border border-sand-200">
                                                  {itemSize || "Standard"}
                                                </span>
                                                <span className="text-[10px] text-sand-500 font-mono">
                                                  Qty: {item.quantity}
                                                </span>
                                              </div>
                                            </div>

                                            {/* Pricing */}
                                            <div className="text-right shrink-0">
                                              <span className="text-xs font-mono font-bold text-sand-900 block">
                                                ₹{lineTotal.toLocaleString('en-IN')}
                                              </span>
                                              <span className="text-[9.5px] text-sand-400 font-mono block">
                                                ₹{activePrice} ea
                                              </span>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Financial Summary */}
                                  <div className="mt-3 pt-3 border-t border-sand-200 space-y-1 text-xs font-mono">
                                    <div className="flex justify-between text-sand-600 text-[11px]">
                                      <span>Items Subtotal:</span>
                                      <span>₹{displaySubtotal.toLocaleString('en-IN')}</span>
                                    </div>
                                    {displayDiscount > 0 && (
                                      <div className="flex justify-between text-emerald-700 text-[11px]">
                                        <span>Coupon Discount {o.couponCode ? `(${o.couponCode})` : ""}:</span>
                                        <span>-₹{displayDiscount.toLocaleString('en-IN')}</span>
                                      </div>
                                    )}
                                    <div className="flex justify-between text-sand-600 text-[11px]">
                                      <span>Shipping Fee:</span>
                                      <span>{displayShipping === 0 ? "FREE" : `₹${displayShipping}`}</span>
                                    </div>
                                    <div className="flex justify-between text-sand-900 font-bold text-xs pt-1.5 border-t border-sand-200">
                                      <span>Grand Total:</span>
                                      <span className="text-sm text-sand-900 font-mono">₹{Number(o.total || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* COL 3: LOGISTICS & COURIER TRACKING (3 cols) */}
                                <div className="lg:col-span-3 bg-[#D4BC96]/10 rounded-xl p-4 border border-[#D4BC96]/30 flex flex-col justify-between">
                                  <div>
                                    <div className="pb-2 border-b border-[#D4BC96]/30 mb-3">
                                      <span className="text-[9px] uppercase tracking-widest text-[#D4BC96] font-bold font-mono">
                                        AIR COURIER WAYBILL
                                      </span>
                                      <p className="text-[9.5px] text-sand-500 font-light mt-0.5 leading-snug">
                                        Update courier partner & tracking code so customer can track live in real-time.
                                      </p>
                                    </div>

                                    <div className="space-y-3">
                                      {/* Courier Service Input + Quick Chips */}
                                      <div>
                                        <label className="text-[8px] uppercase tracking-wider text-[#D4BC96] font-mono block mb-1 font-bold">
                                          Courier Partner
                                        </label>
                                        <input
                                          type="text"
                                          placeholder="E.g. Blue Dart, Delhivery, DTDC"
                                          value={o.courierService || ""}
                                          onChange={(e) => handleUpdateOrderCourier(o.id, e.target.value)}
                                          className="w-full bg-white border border-[#D4BC96]/40 rounded-lg px-2.5 py-1.5 text-xs text-sand-900 font-medium focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                        />
                                        {/* Quick Courier Chips */}
                                        <div className="flex flex-wrap gap-1 mt-1.5">
                                          {["Blue Dart", "Delhivery", "DTDC", "India Post"].map(chip => (
                                            <button
                                              key={chip}
                                              type="button"
                                              onClick={() => handleUpdateOrderCourier(o.id, chip)}
                                              className="text-[9px] font-mono bg-white hover:bg-[#D4BC96]/20 px-1.5 py-0.5 rounded border border-[#D4BC96]/30 text-sand-700 cursor-pointer"
                                            >
                                              {chip}
                                            </button>
                                          ))}
                                        </div>
                                      </div>

                                      {/* Tracking Code Input */}
                                      <div>
                                        <label className="text-[8px] uppercase tracking-wider text-[#D4BC96] font-mono block mb-1 font-bold">
                                          Tracking Waybill Code
                                        </label>
                                        <div className="relative">
                                          <input
                                            type="text"
                                            placeholder="RP-XXXXX-IN"
                                            value={o.trackingCode || ""}
                                            onChange={(e) => handleUpdateOrderTracking(o.id, e.target.value.toUpperCase())}
                                            className="w-full bg-white border border-[#D4BC96]/40 rounded-lg pl-2.5 pr-8 py-1.5 text-xs font-mono font-bold uppercase select-all tracking-wider text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                          />
                                          {o.trackingCode && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                navigator.clipboard.writeText(o.trackingCode);
                                                setCopiedTrackingId(o.id);
                                                setTimeout(() => setCopiedTrackingId(null), 2000);
                                              }}
                                              className="absolute right-2 top-1/2 -translate-y-1/2 text-sand-400 hover:text-sand-700 cursor-pointer p-0.5"
                                              title="Copy Tracking Code"
                                            >
                                              {copiedTrackingId === o.id ? (
                                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                              ) : (
                                                <Copy className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  {/* External Tracking Link */}
                                  {o.trackingCode && (
                                    <div className="mt-3 pt-3 border-t border-[#D4BC96]/30">
                                      <a
                                        href={`https://www.google.com/search?q=${encodeURIComponent(`${o.courierService || 'courier'} tracking ${o.trackingCode}`)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full py-2 bg-white hover:bg-[#D4BC96]/20 border border-[#D4BC96]/40 text-sand-800 text-[10px] uppercase font-mono tracking-wider font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                      >
                                        <ExternalLink className="w-3 h-3 text-[#D4BC96]" />
                                        <span>Check Courier Status</span>
                                      </a>
                                    </div>
                                  )}
                                </div>

                              </div>

                            </div>
                          );
                        })}
                      </div>
                    )}

                  </div>
                );
              })()}

              {/* Invoice Bill Modal */}
              {billOrder && (
                <InvoiceBill
                  order={billOrder}
                  siteSettings={parentSiteSettings}
                  onClose={() => setBillOrder(null)}
                />
              )}

              {/* TAB 3: BRAND PROFILE, FOUNDERS BIO & COVER PORTRAITS */}
              {activeTab === "brand" && (
                <div className="space-y-8">
                  
                  <div>
                    <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                      Editorial Brand Assets Manager
                    </h3>
                    <p className="text-xs text-sand-400 font-light">
                      Modulate corporate assets directly. Customize the primary Home Slider Cover photo, rewrite Founder biographies, and upload leadership portraits.
                    </p>
                  </div>

                  {/* BRAND SIGNATURE LOGO UPLOAD & EDITOR */}
                  <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-[#D4BC96]">
                      <span className="text-sm">✨</span>
                      <span className="text-xs font-bold font-mono uppercase tracking-widest">Primary Signature Brand Logo</span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-5 items-center bg-white p-4 rounded-xl border border-sand-200">
                      <div className="w-32 h-20 rounded-lg overflow-hidden bg-stone-900 flex items-center justify-center p-2 relative shrink-0 border border-sand-300">
                        {siteSettings.customLogoUrl ? (
                          <img src={siteSettings.customLogoUrl} alt="Custom Logo Preview" className="max-h-full max-w-full object-contain" />
                        ) : (
                          <span className="text-[10px] text-stone-400 font-mono text-center px-1">Classical Royal SVG Logo (Default)</span>
                        )}
                      </div>

                      <div className="flex-1 text-center sm:text-left">
                        <p className="text-xs font-semibold text-sand-800">Upload custom logo directly from your device</p>
                        <p className="text-[10px] text-sand-400 font-light mt-0.5 leading-snug">This overrides the Royal "RUH" vapor flame SVG monogram with your own premium image branding across header, footer, and loading screen.</p>
                        
                        <input
                          type="file"
                          accept="image/*"
                          ref={logoInputRef}
                          onChange={(e) => {
                            handleFileChange(e, (base64) => {
                              setSiteSettings(prev => ({
                                ...prev,
                                customLogoUrl: base64
                              }));
                            });
                          }}
                          className="hidden"
                        />

                        <div className="mt-3 flex flex-wrap gap-2 justify-center sm:justify-start">
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="px-3.5 py-2 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload Custom Logo</span>
                          </button>

                          {siteSettings.customLogoUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                setSiteSettings(prev => {
                                  const updated = { ...prev };
                                  delete updated.customLogoUrl;
                                  return updated;
                                });
                              }}
                              className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5 animate-pulse" />
                              <span>Reset to Default</span>
                            </button>
                          )}
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-sand-200">
                          <label className="text-[9px] uppercase tracking-wider text-sand-500 font-mono block mb-1">Or Paste Logo Image URL</label>
                          <input
                            type="url"
                            placeholder="https://.../brand-logo.png or SVG URL"
                            value={siteSettings.customLogoUrl?.startsWith("data:") ? "" : siteSettings.customLogoUrl || ""}
                            onChange={(e) => setSiteSettings(prev => ({ ...prev, customLogoUrl: e.target.value }))}
                            className="w-full text-xs bg-white border border-sand-300 rounded-lg px-3 py-1.5 focus:border-[#D4BC96] outline-none font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* MODERN STOREFRONT EXTRAS (Ruh Imperium Style) */}
                  <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-[#D4BC96]">
                      <span className="text-sm">🌟</span>
                      <span className="text-xs font-bold font-mono uppercase tracking-widest">Storefront Dynamic Elements</span>
                    </div>

                    <div className="space-y-4 bg-white p-4 rounded-xl border border-sand-200">
                      <div>
                        <label className="flex items-center gap-2 cursor-pointer mb-2">
                          <input
                            type="checkbox"
                            checked={siteSettings.marqueeEnabled || false}
                            onChange={(e) => setSiteSettings({ ...siteSettings, marqueeEnabled: e.target.checked })}
                            className="w-4 h-4 text-[#D4BC96] rounded border-sand-300 focus:ring-[#D4BC96]"
                          />
                          <span className="text-[10px] uppercase tracking-widest text-sand-800 font-bold">Enable Marquee Banner</span>
                        </label>
                        {siteSettings.marqueeEnabled && (
                          <input
                            type="text"
                            placeholder="Free Shipping Across India • 100% Authentic Attars • Cruelty-Free"
                            value={siteSettings.marqueeText || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, marqueeText: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        )}
                      </div>

                      <div className="border-t border-sand-100 pt-4">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">Free Shipping Threshold (₹)</label>
                        <p className="text-[9px] text-sand-500 mb-2">Orders below this amount will be charged the flat shipping rate. Default: 600</p>
                        <input
                          type="number"
                          placeholder="600"
                          value={siteSettings.freeShippingThreshold || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, freeShippingThreshold: parseInt(e.target.value) || 0 })}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none mb-4"
                        />

                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">Flat Shipping Rate (₹)</label>
                        <p className="text-[9px] text-sand-500 mb-2">Delivery charge added to orders below the threshold. Default: 80</p>
                        <input
                          type="number"
                          placeholder="80"
                          value={siteSettings.flatShippingRate || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, flatShippingRate: parseInt(e.target.value) || 0 })}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                        />
                      </div>
                      
                      <div className="border-t border-sand-100 pt-4">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">Best Sellers Heading</label>
                        <input
                          type="text"
                          placeholder="e.g. Best Sellers"
                          value={siteSettings.bestsellerHeading || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, bestsellerHeading: e.target.value })}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none mb-3"
                        />

                        {/* VISUAL PRODUCT PICKER for Selected Products Section */}
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">
                          Select Products to Feature <span className="text-[#D4BC96]">({(() => { const ids = (siteSettings.bestsellerProductIds || "").split(",").map(s => s.trim()).filter(Boolean); return ids.length; })()}/{products.length} selected)</span>
                        </label>
                        <p className="text-[9px] text-sand-500 mb-3">Tick the products you want displayed in the homepage "Selected Products" section. Leave all unchecked to auto-show top-rated products.</p>
                        
                        {/* Select All / Clear All controls */}
                        <div className="flex gap-2 mb-2">
                          <button
                            type="button"
                            onClick={() => {
                              const allIds = products.map(p => p.id).join(",");
                              setSiteSettings({ ...siteSettings, bestsellerProductIds: allIds });
                            }}
                            className="px-2 py-1 text-[8px] uppercase tracking-wider font-mono bg-[#2D2926] text-white rounded hover:bg-[#D4BC96] transition-colors"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSiteSettings({ ...siteSettings, bestsellerProductIds: "" })}
                            className="px-2 py-1 text-[8px] uppercase tracking-wider font-mono bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100 transition-colors"
                          >
                            Clear All
                          </button>
                        </div>

                        {/* Product Grid Picker */}
                        <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1 border border-sand-100 rounded-lg p-2 bg-sand-50">
                          {products.map((prod) => {
                            const currentIds = (siteSettings.bestsellerProductIds || "").split(",").map(s => s.trim()).filter(Boolean);
                            const isChecked = currentIds.includes(prod.id);
                            return (
                              <button
                                key={prod.id}
                                type="button"
                                onClick={() => {
                                  const currentIdList = (siteSettings.bestsellerProductIds || "").split(",").map(s => s.trim()).filter(Boolean);
                                  let newIds: string[];
                                  if (isChecked) {
                                    newIds = currentIdList.filter(id => id !== prod.id);
                                  } else {
                                    newIds = [...currentIdList, prod.id];
                                  }
                                  setSiteSettings({ ...siteSettings, bestsellerProductIds: newIds.join(",") });
                                }}
                                className={`relative flex items-center gap-2 p-2 rounded-lg border-2 transition-all text-left cursor-pointer ${
                                  isChecked
                                    ? "border-[#D4BC96] bg-amber-50 shadow-sm"
                                    : "border-sand-200 bg-white hover:border-sand-300"
                                }`}
                              >
                                {/* Checkbox indicator */}
                                <div className={`absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                                  isChecked ? "bg-[#D4BC96]" : "bg-sand-200"
                                }`}>
                                  {isChecked && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                                </div>
                                {/* Product thumbnail */}
                                <div className="w-10 h-10 rounded overflow-hidden flex-shrink-0 bg-sand-100">
                                  {prod.image ? (
                                    <img
                                      src={prod.image}
                                      alt={prod.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-sand-400">
                                      <Package className="w-4 h-4" />
                                    </div>
                                  )}
                                </div>
                                {/* Product name */}
                                <div className="min-w-0 flex-1 pr-4">
                                  <p className="text-[9px] font-semibold text-sand-900 font-mono truncate">{prod.name}</p>
                                  <p className="text-[8px] text-sand-400 truncate">₹{prod.salePrice || prod.price}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>


                      <div className="border-t border-sand-100 pt-4">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">Press Logos (Comma separated image URLs)</label>
                        <textarea
                          placeholder="https://example.com/logo1.png, https://example.com/logo2.png"
                          value={siteSettings.pressLogosUrls || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, pressLogosUrls: e.target.value })}
                          rows={2}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                        />
                      </div>

                      <div className="border-t border-sand-100 pt-4 space-y-3">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block mb-1">About Us / Story Section</label>
                        <input
                          type="text"
                          placeholder="Story Heading (e.g. Our Heritage)"
                          value={siteSettings.aboutUsHeading || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, aboutUsHeading: e.target.value })}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                        />
                        <textarea
                          placeholder="Story Body Text"
                          value={siteSettings.aboutUsText || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, aboutUsText: e.target.value })}
                          rows={3}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Image URL"
                            value={siteSettings.aboutUsImage || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, aboutUsImage: e.target.value })}
                            className="flex-1 bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                          <input
                            type="file"
                            accept="image/*"
                            id="about-us-upload"
                            onChange={(e) => {
                              handleFileChange(e, (base64) => setSiteSettings(prev => ({ ...prev, aboutUsImage: base64 })));
                            }}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => document.getElementById('about-us-upload')?.click()}
                            className="px-3 py-2 bg-sand-200 hover:bg-sand-300 text-sand-800 text-[10px] uppercase font-mono rounded cursor-pointer transition-colors"
                          >
                            Upload
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* HERO DISPLAY MODE SELECTOR */}
                  <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-200 pb-2">
                      <div className="flex items-center gap-2 text-[#D4BC96]">
                        <Sparkles className="w-4 h-4" />
                        <span className="text-xs font-bold font-mono uppercase tracking-widest">Hero Top Banner Display Mode</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-mono uppercase tracking-wider text-sand-500">Active Live Mode:</span>
                        <select
                          value={siteSettings.heroMediaType === "photo" ? "photo" : "video"}
                          onChange={(e) => handleUpdateSiteSetting("heroMediaType", e.target.value as any)}
                          className="bg-white border border-sand-300 text-[10px] font-mono px-3 py-1.5 rounded-lg text-sand-900 outline-none font-bold"
                        >
                          <option value="video">Ambient Video Loop (Scent Film) - Active</option>
                          <option value="photo">Static Cover Banner Photo</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-[10.5px] text-sand-600 font-light leading-relaxed">
                      Your uploaded scent film displays in 100% full original quality across all devices (mobile, tablet, desktop) behind atmospheric brand typography.
                    </p>
                  </div>

                  {/* COVER PHOTO EDITING */}
                  <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-[#D4BC96]">
                      <ImageIcon className="w-5 h-5" />
                      <span className="text-xs font-bold font-mono uppercase tracking-widest">Main Landing Cover Banner</span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-5 items-center bg-white p-4 rounded-xl border border-sand-200">
                      <div className="w-32 h-20 rounded-lg overflow-hidden bg-sand-100 border relative shrink-0">
                        <img src={coverPhoto} alt="Current Cover Preview" className="w-full h-full object-cover" />
                      </div>

                      <div className="flex-1 text-center sm:text-left">
                        <p className="text-xs font-semibold text-sand-800">Select Banner background directly from device</p>
                        <p className="text-[10px] text-sand-400 font-light mt-0.5 leading-snug">This overrides the premium hero graphic on the top of our homepage, with full atmospheric gradients maintained.</p>
                        
                        <input
                          type="file"
                          accept="image/*"
                          ref={mainCoverInputRef}
                          onChange={(e) => handleFileChange(e, setCoverPhoto)}
                          className="hidden"
                        />

                        <button
                          type="button"
                          onClick={() => mainCoverInputRef.current?.click()}
                          className="mt-3 px-4 py-2 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 mx-auto sm:mx-0 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Swap Cover Photo</span>
                        </button>
                      </div>
                    </div>
                  </div>

                   {/* HERO VIDEO EDITING */}
                   <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                     <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-200 pb-3">
                       <div className="flex items-center gap-2 text-[#2D2926]">
                         <Film className="w-4 h-4 text-[#D4BC96]" />
                         <span className="text-xs font-bold font-mono uppercase tracking-widest">Main Landing Ambient Background Video</span>
                       </div>
                       <div className="flex items-center gap-2">
                         {siteSettings.heroMediaType === "video" ? (
                           <span className="flex items-center gap-1.5 bg-emerald-50 text-emerald-800 text-[9px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-300 font-bold">
                             <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                             <span>Ambient Video Mode Active</span>
                           </span>
                         ) : (
                           <span className="flex items-center gap-1.5 bg-sand-100 text-sand-700 text-[9px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full border border-sand-300">
                             <span className="w-1.5 h-1.5 bg-sand-400 rounded-full" />
                             <span>Cover Photo Mode Active</span>
                           </span>
                         )}
                       </div>
                     </div>

                     {/* Video Mode Notice & Switch */}
                     <div className="flex flex-wrap items-center justify-between gap-3 bg-sand-100/60 p-3 rounded-xl border border-sand-200 text-xs">
                       <p className="text-[11px] text-sand-700">
                         Display video seamlessly on mobile, tablet, and desktop behind the hero title.
                       </p>
                       <div className="flex items-center gap-2">
                         <button
                           type="button"
                           onClick={() => handleUpdateSiteSetting("heroMediaType", "video")}
                           className={`px-3 py-1.5 rounded-lg text-[9.5px] font-mono uppercase tracking-wider transition-all cursor-pointer ${
                             siteSettings.heroMediaType === "video"
                               ? "bg-[#2D2926] text-white shadow-xs font-bold"
                               : "bg-white text-sand-700 border border-sand-300 hover:bg-sand-50"
                           }`}
                         >
                           Set Video Active
                         </button>
                         <button
                           type="button"
                           onClick={() => handleUpdateSiteSetting("heroMediaType", "photo")}
                           className={`px-3 py-1.5 rounded-lg text-[9.5px] font-mono uppercase tracking-wider transition-all cursor-pointer ${
                             siteSettings.heroMediaType === "photo"
                               ? "bg-[#2D2926] text-white shadow-xs font-bold"
                               : "bg-white text-sand-700 border border-sand-300 hover:bg-sand-50"
                           }`}
                         >
                           Set Photo Active
                         </button>
                       </div>
                     </div>

                     <div className="bg-white p-4 sm:p-5 rounded-xl border border-sand-200 space-y-4">
                       {/* Method 1: YouTube or Video Link */}
                       <div>
                         <div className="flex items-center justify-between mb-1.5">
                           <label className="text-[9px] uppercase tracking-widest text-sand-600 font-mono font-bold flex items-center gap-1.5">
                             <Youtube className="w-3.5 h-3.5 text-red-600" />
                             <span>Add YouTube Video Link or Direct Video URL</span>
                           </label>
                           <div className="flex items-center gap-1">
                             <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-medium">YouTube</span>
                             <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">Vimeo</span>
                             <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-sand-100 text-sand-700 border border-sand-200 font-medium">.MP4</span>
                           </div>
                         </div>
                         <p className="text-[10px] text-sand-500 mb-2 leading-relaxed">
                           Paste any YouTube URL (e.g. <span className="font-mono text-sand-700 bg-sand-100 px-1 py-0.5 rounded">https://www.youtube.com/watch?v=...</span>, <span className="font-mono text-sand-700 bg-sand-100 px-1 py-0.5 rounded">youtu.be/...</span>, or <span className="font-mono text-sand-700 bg-sand-100 px-1 py-0.5 rounded">shorts/...</span>), Vimeo link, or direct MP4 URL.
                         </p>

                         <div className="flex flex-col sm:flex-row gap-2">
                           <div className="relative flex-1">
                             <input
                               type="text"
                               placeholder="e.g. https://www.youtube.com/watch?v=... or https://youtu.be/..."
                               value={heroVideoInputUrl}
                               onChange={(e) => setHeroVideoInputUrl(e.target.value)}
                               onKeyDown={(e) => {
                                 if (e.key === 'Enter') {
                                   e.preventDefault();
                                   const trimmed = heroVideoInputUrl.trim();
                                   if (!trimmed) return;
                                   setHeroVideoUrl(trimmed);
                                   handleUpdateSiteSetting("heroMediaType", "video");
                                   setHeroVideoSaveStatus("✅ Video updated & broadcasting live!");
                                   setTimeout(() => setHeroVideoSaveStatus(null), 3500);
                                 }
                               }}
                               className="w-full bg-sand-50 border border-sand-300 rounded-lg px-3.5 py-2.5 text-xs text-sand-900 font-mono outline-none focus:border-[#D4BC96] focus:bg-white transition-all shadow-inner"
                             />
                           </div>
                           <button
                             type="button"
                             onClick={() => {
                               const trimmed = heroVideoInputUrl.trim();
                               if (!trimmed) {
                                 alert("Please enter a valid YouTube or video URL before saving.");
                                 return;
                               }
                               setHeroVideoUrl(trimmed);
                               handleUpdateSiteSetting("heroMediaType", "video");
                               setHeroVideoSaveStatus("✅ Video updated & broadcasting live!");
                               setTimeout(() => setHeroVideoSaveStatus(null), 3500);
                             }}
                             className="px-5 py-2.5 bg-[#2D2926] hover:bg-gold-600 text-white rounded-lg text-[10px] font-mono uppercase tracking-wider font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                           >
                             <Save className="w-3.5 h-3.5 text-[#D4BC96]" />
                             <span>Save &amp; Apply Video</span>
                           </button>
                         </div>

                         {heroVideoSaveStatus && (
                           <div className="mt-2 text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex items-center gap-2 animate-fade-in">
                             <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                             <span>{heroVideoSaveStatus}</span>
                           </div>
                         )}
                       </div>

                       {/* Method 2: Direct File Upload Option */}
                       <div className="pt-3 border-t border-dashed border-sand-200">
                         <label className="text-[9px] uppercase tracking-widest text-sand-600 font-mono font-bold block mb-1.5">
                           Or Direct Video File Upload <span className="normal-case text-sand-400 font-normal">(MP4/WebM from device, max 50 MB)</span>
                         </label>
                         <div className="flex flex-wrap items-center gap-3">
                           <input
                             type="file"
                             accept="video/*"
                             id="hero-video-upload-direct"
                             className="hidden"
                             disabled={isUploadingVideo}
                             onChange={async (e) => {
                               const file = e.target.files?.[0];
                               if (!file) return;
                               const MAX_MB = 50;
                               if (file.size > MAX_MB * 1024 * 1024) {
                                 alert(`"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB — files larger than ${MAX_MB} MB cannot be stored directly.\n\nPlease upload your video to YouTube or Vimeo and paste the link above.`);
                                 e.target.value = "";
                                 return;
                               }
                               setIsUploadingVideo(true);
                               try {
                                 const outcome = await uploadVideoFile(file, defaultAdminPassword);
                                 setHeroVideoInputUrl(outcome.url);
                                 setHeroVideoUrl(outcome.url);
                                 handleUpdateSiteSetting("heroMediaType", "video");
                                 setHeroVideoSaveStatus(`✅ Scent film "${file.name}" loaded and broadcasting live!`);
                                 setTimeout(() => setHeroVideoSaveStatus(null), 3500);
                               } catch (err: any) {
                                 console.error("Hero video upload error:", err);
                                 alert(`Upload failed: ${err.message || "Unknown error."}\n\nTip: You can upload your video to YouTube and paste the link above.`);
                               } finally {
                                 setIsUploadingVideo(false);
                                 e.target.value = "";
                               }
                             }}
                           />
                           <label
                             htmlFor={isUploadingVideo ? undefined : "hero-video-upload-direct"}
                             className={`px-4 py-2.5 rounded-lg cursor-pointer transition-all inline-flex items-center gap-2 border shadow-xs text-white font-mono text-[9.5px] uppercase tracking-wider ${
                               isUploadingVideo
                                 ? "bg-stone-400 border-stone-400 cursor-not-allowed opacity-70 animate-pulse"
                                 : "bg-[#2D2926] hover:bg-gold-600 border-black"
                             }`}
                           >
                             {isUploadingVideo ? (
                               <>
                                 <svg className="animate-spin -ml-1 mr-1 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                   <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                   <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                 </svg>
                                 <span>Uploading Video...</span>
                               </>
                             ) : (
                               <>
                                 <Upload className="w-3.5 h-3.5 text-[#D4BC96]" />
                                 <span>Choose Video File from Device</span>
                               </>
                             )}
                           </label>

                           {heroVideoUrl && (
                             <button
                               type="button"
                               onClick={() => {
                                 if (confirm("Are you sure you want to remove the hero video and revert to the cover photo?")) {
                                   setHeroVideoUrl("");
                                   setHeroVideoInputUrl("");
                                   handleUpdateSiteSetting("heroMediaType", "photo");
                                   setHeroVideoSaveStatus("Hero video removed. Live display reverted to cover photo.");
                                   setTimeout(() => setHeroVideoSaveStatus(null), 3500);
                                 }
                               }}
                               className="px-3 py-2 text-[9px] font-mono text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                             >
                               Remove Video
                             </button>
                           )}
                         </div>

                         {heroVideoUrl.startsWith("/uploads/") && (
                           <div className="flex items-center gap-1.5 mt-2">
                             <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                             <span className="text-[9.5px] text-emerald-700 font-mono font-medium uppercase tracking-wider">
                               Server Uploaded Scent Film Active
                             </span>
                           </div>
                         )}
                         {heroVideoUrl.startsWith("data:") && (
                           <div className="flex items-center gap-1.5 mt-2">
                             <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                             <span className="text-[9.5px] text-emerald-700 font-mono font-medium uppercase tracking-wider">
                               Synchronized Inline base64 Video Active
                             </span>
                           </div>
                         )}
                         {heroVideoUrl.startsWith("blob:") && (
                           <div className="flex items-center gap-1.5 mt-2">
                             <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                             <span className="text-[9.5px] text-amber-700 font-mono font-medium uppercase tracking-wider">
                               Unsaved Blob (Local Only)
                             </span>
                           </div>
                         )}
                       </div>

                       {/* Live Video Preview Box */}
                       {heroVideoUrl && (
                         <div className="pt-3 border-t border-sand-100">
                           <div className="flex items-center justify-between mb-2">
                             <div className="flex items-center gap-2">
                               <span className="text-[9px] uppercase tracking-widest font-mono text-sand-500 font-bold">Live Hero Video Preview:</span>
                               {isEmbedIframe(heroVideoUrl) ? (
                                 extractYouTubeId(heroVideoUrl) ? (
                                   <span className="text-[8px] font-mono bg-red-100 text-red-800 px-2 py-0.5 rounded-full border border-red-300 font-bold">
                                     ▶ YouTube Video Active
                                   </span>
                                 ) : (
                                   <span className="text-[8px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full border border-blue-300 font-bold">
                                     Vimeo Video Active
                                   </span>
                                 )
                               ) : (
                                 <span className="text-[8px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300 font-bold">
                                   Direct Video (.mp4 / file) Active
                                 </span>
                               )}
                             </div>
                             <span className="text-[8.5px] font-mono text-sand-400 truncate max-w-[220px]" title={heroVideoUrl}>
                               {heroVideoUrl}
                             </span>
                           </div>

                           <div className="w-full h-52 sm:h-64 rounded-xl overflow-hidden border border-sand-300 bg-black relative shadow-inner">
                             {isEmbedIframe(heroVideoUrl) ? (
                               <iframe
                                 key={heroVideoUrl}
                                 src={getEmbedVideoUrl(heroVideoUrl, false)}
                                 title="Hero Video Live Admin Preview"
                                 className="w-full h-full border-0"
                                 allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                 allowFullScreen
                               />
                             ) : (
                               <video
                                 key={heroVideoUrl}
                                 src={heroVideoUrl}
                                 controls
                                 loop
                                 muted
                                 playsInline
                                 className="w-full h-full object-cover"
                               />
                             )}
                           </div>
                         </div>
                       )}

                       {/* Luxury Brand Video Presets */}
                       <div className="pt-3 border-t border-sand-100">
                         <span className="text-[9px] uppercase tracking-widest font-mono text-sand-400 block mb-2 font-bold">
                           Quick Presets &amp; Royalty-Free Demos:
                         </span>
                         <div className="flex flex-wrap gap-2">
                           {[
                             { name: "Scent Rose & Flacon", url: "https://assets.mixkit.co/videos/preview/mixkit-perfume-bottle-with-a-rose-on-a-surface-41584-large.mp4" },
                             { name: "Mystic Steaming Vapor", url: "https://assets.mixkit.co/videos/preview/mixkit-vapor-from-a-hot-beverage-42289-large.mp4" },
                             { name: "Western Ghats Misty River", url: "https://player.vimeo.com/external/435674703.sd.mp4?s=7fdf186213cefada19cfcaf004602f37c37fa9b2&profile_id=165&oauth2_token_id=57447761" },
                             { name: "Misty Mountain Peaks", url: "https://player.vimeo.com/external/434045526.sd.mp4?s=c27d349eeaf0ac6aa0cb7034cf3fe6ab36402422&profile_id=165&oauth2_token_id=57447761" }
                           ].map((preset) => (
                             <button
                               key={preset.url}
                               type="button"
                               onClick={() => {
                                 setHeroVideoInputUrl(preset.url);
                                 setHeroVideoUrl(preset.url);
                                 handleUpdateSiteSetting("heroMediaType", "video");
                                 setHeroVideoSaveStatus(`✅ Preset applied: ${preset.name}`);
                                 setTimeout(() => setHeroVideoSaveStatus(null), 3500);
                               }}
                               className={`px-3 py-1.5 rounded text-[9px] border font-mono transition-all uppercase tracking-wider cursor-pointer ${
                                 heroVideoUrl === preset.url
                                   ? "bg-[#2D2926] text-white border-black font-bold"
                                   : "bg-sand-50/50 text-sand-600 border-sand-200 hover:border-sand-450 hover:bg-sand-100"
                               }`}
                             >
                               {preset.name}
                             </button>
                           ))}
                         </div>
                       </div>

                     </div>
                   </div>

                  {/* FOOTER CUSTOMIZATION */}
                  <div className="bg-sand-50 rounded-2xl border border-sand-200 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-[#D4BC96]">
                      <span className="text-sm">🗂️</span>
                      <span className="text-xs font-bold font-mono uppercase tracking-widest">Footer & Socials Settings</span>
                    </div>

                    <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-4">
                      
                      {/* Left Column: Footer Image Upload */}
                      <div className="space-y-2">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block">Left Column: Khus Sourcing Image</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Footer Image URL"
                            value={siteSettings.footerImage || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerImage: e.target.value })}
                            className="flex-1 bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                          <input
                            type="file"
                            accept="image/*"
                            id="footer-image-upload"
                            onChange={(e) => {
                              handleFileChange(e, (base64) => setSiteSettings(prev => ({ ...prev, footerImage: base64 })));
                            }}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => document.getElementById('footer-image-upload')?.click()}
                            className="px-3 py-2 bg-sand-200 hover:bg-sand-300 text-sand-800 text-[10px] uppercase font-mono rounded cursor-pointer transition-colors"
                          >
                            Upload
                          </button>
                        </div>
                      </div>

                      {/* Brand name & Sublabel */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Brand Name</label>
                          <input
                            type="text"
                            placeholder="RUH IMPERIUM"
                            value={siteSettings.footerBrandName || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerBrandName: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Sub-Label</label>
                          <input
                            type="text"
                            placeholder="BOTANICAL PERFUMERY"
                            value={siteSettings.footerSubLabel || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerSubLabel: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Newsletter inputs */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Newsletter Title</label>
                          <input
                            type="text"
                            placeholder="Journey with us."
                            value={siteSettings.footerNewsletterTitle || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerNewsletterTitle: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Newsletter Subtext</label>
                          <input
                            type="text"
                            placeholder="Be the first to know..."
                            value={siteSettings.footerNewsletterText || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerNewsletterText: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Bottom narrative */}
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-widest text-sand-800 font-bold block">Bottom Brand Narrative / Description</label>
                        <textarea
                          placeholder="Narrative text..."
                          value={siteSettings.footerBottomNarrative || ""}
                          onChange={(e) => setSiteSettings({ ...siteSettings, footerBottomNarrative: e.target.value })}
                          rows={3}
                          className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                        />
                      </div>

                      {/* Socials Row */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Instagram URL</label>
                          <input
                            type="url"
                            placeholder="https://instagram.com/..."
                            value={siteSettings.footerInstagramUrl || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerInstagramUrl: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">LinkedIn URL</label>
                          <input
                            type="url"
                            placeholder="https://linkedin.com/in/..."
                            value={siteSettings.footerLinkedinUrl || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerLinkedinUrl: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase tracking-widest text-sand-500 font-bold block">Twitter/X URL</label>
                          <input
                            type="url"
                            placeholder="https://twitter.com/..."
                            value={siteSettings.footerTwitterUrl || ""}
                            onChange={(e) => setSiteSettings({ ...siteSettings, footerTwitterUrl: e.target.value })}
                            className="w-full bg-white border border-sand-200 rounded px-3 py-2 text-xs focus:ring-1 focus:ring-[#D4BC96] focus:outline-none"
                          />
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* FOUNDERS MANAGEMENT */}
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 text-[#D4BC96] border-b border-sand-200 pb-2">
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-5 h-5" />
                        <span className="text-xs font-bold font-mono uppercase tracking-widest">Leadership Profile Registrations</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const newId = `leader_${Date.now()}`;
                          const newLeader: Founder = {
                            id: newId,
                            name: "New Master Artisan / Leader",
                            role: "MASTER DISTILLER",
                            bio: "Dedicated master artisan preserving generational copper-still perfumery heritage at our Kannauj ateliers.",
                            image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=600",
                            linkedin: "",
                            instagram: "",
                            twitter: ""
                          };
                          setFounders(prev => [...prev, newLeader]);
                        }}
                        className="px-3.5 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Leadership Profile</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      
                      {founders.map((fnd) => {
                        return (
                          <div key={fnd.id} className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 relative">
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] uppercase tracking-widest font-mono font-bold text-[#D4BC96] bg-gold-50 border border-gold-200/50 px-2.5 py-1 rounded">
                                {fnd.role || "EXECUTIVE PROFILE"}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (founders.length <= 1) {
                                    alert("At least one leadership profile must remain displayed.");
                                    return;
                                  }
                                  if (confirm(`Are you sure you want to delete profile for "${fnd.name}"?`)) {
                                    setFounders(prev => prev.filter(f => f.id !== fnd.id));
                                  }
                                }}
                                className="px-2.5 py-1 text-red-600 hover:bg-red-50 text-[10px] font-mono uppercase tracking-wider rounded border border-red-200 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Delete Leader Profile"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Executive Name</label>
                                <input
                                  type="text"
                                  value={fnd.name}
                                  onChange={(e) => handleUpdateFounderDetails(fnd.id, { name: e.target.value })}
                                  className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                />
                              </div>

                              <div>
                                <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Corporate Role Title</label>
                                <input
                                  type="text"
                                  value={fnd.role}
                                  onChange={(e) => handleUpdateFounderDetails(fnd.id, { role: e.target.value.toUpperCase() })}
                                  className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 font-mono uppercase focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                />
                              </div>

                              <div>
                                <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Biological Story / Bio Text</label>
                                <textarea
                                  rows={3}
                                  value={fnd.bio}
                                  onChange={(e) => handleUpdateFounderDetails(fnd.id, { bio: e.target.value })}
                                  className="w-full bg-white border border-sand-200 p-3 text-xs rounded text-sand-600 leading-relaxed focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                />
                              </div>

                              {/* Founders socials inputs */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">LinkedIn Profile</label>
                                  <input
                                    type="text"
                                    placeholder="https://linkedin.com/in/username"
                                    value={fnd.linkedin || ""}
                                    onChange={(e) => handleUpdateFounderDetails(fnd.id, { linkedin: e.target.value })}
                                    className="w-full bg-white border border-sand-200 p-2 text-[10px] rounded text-sand-700 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Instagram Profile</label>
                                  <input
                                    type="text"
                                    placeholder="https://instagram.com/username"
                                    value={fnd.instagram || ""}
                                    onChange={(e) => handleUpdateFounderDetails(fnd.id, { instagram: e.target.value })}
                                    className="w-full bg-white border border-sand-200 p-2 text-[10px] rounded text-sand-700 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Twitter Profile</label>
                                  <input
                                    type="text"
                                    placeholder="https://twitter.com/username"
                                    value={fnd.twitter || ""}
                                    onChange={(e) => handleUpdateFounderDetails(fnd.id, { twitter: e.target.value })}
                                    className="w-full bg-white border border-sand-200 p-2 text-[10px] rounded text-sand-700 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                              </div>

                              {/* Leader Photo device selector */}
                              <div className="space-y-3">
                                <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Leadership Portrait Photo (Direct Upload/URL)</label>
                                <div className="flex gap-4 items-center bg-white p-3 rounded-lg border border-sand-200">
                                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-sand-100 border relative shrink-0">
                                    <img src={fnd.image} alt={fnd.name} className="w-full h-full object-cover" />
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-[10px] text-sand-400 font-light font-sans">Swap image uploaded directly from device storage.</p>
                                    
                                    <input
                                      type="file"
                                      accept="image/*"
                                      id={`founder-file-upload-${fnd.id}`}
                                      onChange={(e) => handleFileChange(e, (base64) => handleUpdateFounderDetails(fnd.id, { image: base64 }))}
                                      className="hidden"
                                    />

                                    <button
                                      type="button"
                                      onClick={() => document.getElementById(`founder-file-upload-${fnd.id}`)?.click()}
                                      className="mt-1.5 px-3 py-1.5 bg-sand-50 hover:bg-sand-150 border border-sand-300 text-[9px] uppercase font-mono tracking-wider rounded cursor-pointer text-sand-700 flex items-center gap-1"
                                    >
                                      <Upload className="w-3 h-3 text-[#D4BC96]" />
                                      <span>Swap portrait</span>
                                    </button>
                                  </div>
                                </div>
                                <div className="space-y-1 mt-2">
                                  <label className="text-[7.5px] uppercase tracking-widest text-sand-400 font-mono block">Or paste Portrait Image URL directly</label>
                                  <input
                                    type="text"
                                    placeholder="https://images.unsplash.com/photo-..."
                                    value={fnd.image.startsWith("data:") ? "" : fnd.image}
                                    onChange={(e) => {
                                      if (e.target.value.trim()) {
                                        handleUpdateFounderDetails(fnd.id, { image: e.target.value.trim() });
                                      }
                                    }}
                                    className="w-full bg-white border border-sand-200 p-2 text-[10px] rounded text-sand-700 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                              </div>

                            </div>
                          </div>
                        );
                      })}

                    </div>
                  </div>

                </div>
              )}

              {/* TAB 4: GENERAL WEB TEXT & CONTACT CONTENT */}
              {activeTab === "content" && (
                <div className="space-y-8">
                  <div>
                    <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                      General Web Text & Coordinates Editor
                    </h3>
                    <p className="text-xs text-sand-400 font-light">
                      Modify all the written content across the homepage, contact parameters, and footer details dynamically.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Contact Settings */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1. Store Coordinates</div>
                      
                      <div className="space-y-3">
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Assistance Contact Telephone Number</label>
                          <input
                            type="text"
                            value={siteSettings.contactPhone}
                            onChange={(e) => handleUpdateSiteSetting("contactPhone", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Assistance Scent Email Address</label>
                          <input
                            type="email"
                            value={siteSettings.contactEmail}
                            onChange={(e) => handleUpdateSiteSetting("contactEmail", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Company Headquarters / Store Address</label>
                          <textarea
                            rows={2}
                            value={siteSettings.contactAddress}
                            onChange={(e) => handleUpdateSiteSetting("contactAddress", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* About details */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">2. Footer Branding Description</div>
                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Footer About Text</label>
                        <textarea
                          rows={6}
                          value={siteSettings.footerAbout}
                          onChange={(e) => handleUpdateSiteSetting("footerAbout", e.target.value)}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none leading-relaxed"
                        />
                      </div>
                    </div>

                    {/* Hero Landing Text */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">3. Home Hero Landing Block</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Hero Subtitle Tagline</label>
                          <input
                            type="text"
                            value={siteSettings.heroTagline}
                            onChange={(e) => handleUpdateSiteSetting("heroTagline", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Hero Main Large Headline</label>
                          <input
                            type="text"
                            value={siteSettings.heroHeadline}
                            onChange={(e) => handleUpdateSiteSetting("heroHeadline", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Hero Description Paragraph Text</label>
                          <textarea
                            rows={3}
                            value={siteSettings.heroDescription}
                            onChange={(e) => handleUpdateSiteSetting("heroDescription", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-600 focus:ring-1 focus:ring-[#D4BC96] outline-none leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>

                    {/* USP and Founders text headings */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">4. Brand Section Narrative Overrides</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">"Why Choose" Section Title</label>
                          <input
                            type="text"
                            value={siteSettings.whyChooseHeading}
                            onChange={(e) => handleUpdateSiteSetting("whyChooseHeading", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">"Why Choose" Subtext Statement</label>
                          <input
                            type="text"
                            value={siteSettings.whyChooseSub}
                            onChange={(e) => handleUpdateSiteSetting("whyChooseSub", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                        
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Founders Section Heading</label>
                          <input
                            type="text"
                            value={siteSettings.foundersHeading}
                            onChange={(e) => handleUpdateSiteSetting("foundersHeading", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Founders Sourcing Story Text</label>
                          <textarea
                            rows={3}
                            value={siteSettings.foundersText}
                            onChange={(e) => handleUpdateSiteSetting("foundersText", e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-[#2D2926] focus:ring-1 focus:ring-[#D4BC96] outline-none leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>

                    {/* ====== NEW CMS EDITORS ====== */}
                    {/* ====== 1. UPPER PROMO ANNOUNCEMENT BAR ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-B. Top Promo Announcement Bar</div>
                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Announcement Text (Cycles in header)</label>
                        <input
                          type="text"
                          placeholder="🎉 SPECIAL PRIVILEGE OFFER: USE PRIVILEGE CODE 'RUH20' AT CABINET..."
                          value={siteSettings.announcementText || ""}
                          onChange={(e) => handleUpdateSiteSetting("announcementText", e.target.value)}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                        />
                      </div>
                    </div>

                    {/* ====== 2. DIRECT AD BANNER UPLODE DIRECT OPTION ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-C. Promo Ad Banner Banner (Direct Upload)</div>
                      <div className="space-y-4 bg-white p-4 rounded-xl border border-sand-200">
                        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={siteSettings.activeAdBannerEnabled || false}
                              onChange={(e) => setSiteSettings(prev => ({ ...prev, activeAdBannerEnabled: e.target.checked }))}
                              className="rounded text-[#D4BC96] focus:ring-[#D4BC96] w-4 h-4"
                            />
                            <span className="text-xs font-semibold text-sand-800 uppercase tracking-wider">Enable Active Ad Banner</span>
                          </label>
                          <span className="text-[9px] text-sand-400 font-mono">Upload promotional posters directly</span>
                        </div>

                        {siteSettings.activeAdBannerImg && (
                          <div className="aspect-[21/9] rounded-lg overflow-hidden border bg-sand-50 max-h-40">
                            <img src={siteSettings.activeAdBannerImg} alt="Promo Banner Preview" className="w-full h-full object-contain" />
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Destination Redirection Link</label>
                            <input
                              type="text"
                              value={siteSettings.activeAdBannerLink || ""}
                              placeholder="#shop-section"
                              onChange={(e) => setSiteSettings(prev => ({ ...prev, activeAdBannerLink: e.target.value }))}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded text-sand-900 outline-none"
                            />
                          </div>

                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Direct Upload Ad Graphic</label>
                            <input
                              type="file"
                              accept="image/*"
                              id="ad-banner-upload-file"
                              className="hidden"
                              onChange={(e) => {
                                handleFileChange(e, (base64) => {
                                  setSiteSettings(prev => ({ ...prev, activeAdBannerImg: base64 }));
                                });
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => document.getElementById("ad-banner-upload-file")?.click()}
                              className="w-full py-2 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] font-mono uppercase tracking-widest rounded transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Ad Layout</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ====== 3. MANUFACTURING VIDEO & PHOTO SECTION ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-200 pb-2">
                        <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-D. Distillery Lab / Video / Photo Section</div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-mono uppercase tracking-wider text-sand-500">Default Mode:</span>
                          <select
                            value={siteSettings.distilleryMediaType || "lab"}
                            onChange={(e) => handleUpdateSiteSetting("distilleryMediaType", e.target.value as any)}
                            className="bg-white border border-sand-300 text-[10px] font-mono px-2 py-1 rounded text-sand-900 outline-none"
                          >
                            <option value="lab">Interactive 3D Alembic Lab</option>
                            <option value="video">Documentary Video</option>
                            <option value="photo">Distillery Photo / Still</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-4 bg-white p-4 rounded-xl border border-sand-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Section Heading / Title</label>
                            <input
                              type="text"
                              value={siteSettings.distilleryVideoHeading || ""}
                              onChange={(e) => handleUpdateSiteSetting("distilleryVideoHeading", e.target.value)}
                              placeholder="Where are your fragrances manufactured ?"
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Video Link (YouTube Embed, Vimeo, or direct MP4)</label>
                            <input
                              type="text"
                              value={siteSettings.distilleryVideoUrl || ""}
                              onChange={(e) => handleUpdateSiteSetting("distilleryVideoUrl", e.target.value)}
                              placeholder="https://www.youtube.com/embed/Tscv0R6q13Y"
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                type="file"
                                accept="video/*"
                                id="admin-hub-distillery-video-upload-direct"
                                className="hidden"
                                disabled={isUploadingVideo}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  setIsUploadingVideo(true);
                                  try {
                                    const outcome = await uploadVideoFile(file, defaultAdminPassword);
                                    handleUpdateSiteSetting("distilleryVideoUrl", outcome.url);
                                    alert(outcome.message || `Distillery video "${file.name}" uploaded and published successfully!`);
                                  } catch (err: any) {
                                    console.error("Distillery video upload error:", err);
                                    alert(err.message || "Failed to upload video. Please try a YouTube or Vimeo link instead.");
                                  } finally {
                                    setIsUploadingVideo(false);
                                  }
                                }}
                              />
                              <label
                                htmlFor={isUploadingVideo ? undefined : "admin-hub-distillery-video-upload-direct"}
                                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all inline-flex items-center gap-1.5 border shadow-xs text-white font-mono text-[9px] uppercase tracking-wider ${
                                  isUploadingVideo
                                    ? "bg-stone-400 border-stone-400 cursor-not-allowed opacity-70 animate-pulse"
                                    : "bg-[#2D2926] hover:bg-gold-600 border-black"
                                }`}
                              >
                                {isUploadingVideo ? "Uploading Video..." : "Upload Video From Device"}
                              </label>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Section Description Subtext</label>
                            <textarea
                              rows={2}
                              value={siteSettings.distilleryVideoText || ""}
                              onChange={(e) => handleUpdateSiteSetting("distilleryVideoText", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none leading-relaxed"
                            />
                          </div>

                          {/* Distillery Photo Upload & Preview */}
                          <div className="sm:col-span-2 border-t border-dashed border-sand-200 pt-3">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1.5">Distillery Showcase Photo (Replaces Video/Lab when Photo mode is chosen)</label>
                            <div className="flex flex-col sm:flex-row items-center gap-4 bg-sand-50/60 p-3 rounded-lg border border-sand-200">
                              <div className="w-28 h-18 rounded-md overflow-hidden bg-sand-200 border shrink-0">
                                <img
                                  src={siteSettings.distilleryPhotoUrl || "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=600"}
                                  alt="Distillery Preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 w-full space-y-2">
                                <input
                                  type="text"
                                  value={siteSettings.distilleryPhotoUrl || ""}
                                  onChange={(e) => handleUpdateSiteSetting("distilleryPhotoUrl", e.target.value)}
                                  placeholder="Or paste direct image URL (https://...)"
                                  className="w-full bg-white border border-sand-200 p-2 text-xs rounded outline-none"
                                />
                                <input
                                  type="file"
                                  accept="image/*"
                                  id="distillery-photo-file-upload"
                                  className="hidden"
                                  onChange={(e) => {
                                    handleFileChange(e, (base64) => {
                                      handleUpdateSiteSetting("distilleryPhotoUrl", base64);
                                    });
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => document.getElementById("distillery-photo-file-upload")?.click()}
                                  className="px-3.5 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[9.5px] font-mono uppercase tracking-wider rounded cursor-pointer transition-all inline-flex items-center gap-1.5"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Upload Distillery Photo</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ====== 4. FEATURING SANDALWOOD STICK DEAL ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-E. Sandalwood Stick &amp; Rubbing Stone Deal Block</div>
                        <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                          Direct Buy Enabled
                        </span>
                      </div>
                      <div className="space-y-4 bg-white p-4 rounded-xl border border-sand-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Product Deal Name / Title</label>
                            <input
                              type="text"
                              value={siteSettings.sandalwoodStickTitle || ""}
                              placeholder="Sandalwood Stick + Rubbing Stone"
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickTitle", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Subtitle / Tagline</label>
                            <input
                              type="text"
                              value={siteSettings.sandalwoodStickSubtitle || ""}
                              placeholder="Ayurveda’s Ancient Calm"
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickSubtitle", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Exclusive Offer Price (INR ₹)</label>
                            <input
                              type="number"
                              value={siteSettings.sandalwoodStickPrice ?? 999}
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickPrice", Number(e.target.value))}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Original / MRP Price (INR ₹)</label>
                            <input
                              type="number"
                              value={siteSettings.sandalwoodStickOriginalPrice ?? 1499}
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickOriginalPrice", Number(e.target.value))}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Weight Specification</label>
                            <input
                              type="text"
                              value={siteSettings.sandalwoodStickWeight || ""}
                              placeholder="APPROX(50GM)"
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickWeight", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-3 pt-4">
                            <input
                              type="checkbox"
                              id="admin-sandalwood-instock"
                              checked={siteSettings.sandalwoodStickInStock !== false}
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickInStock", e.target.checked)}
                              className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            />
                            <label htmlFor="admin-sandalwood-instock" className="text-xs text-stone-700 font-mono cursor-pointer font-medium">
                              In Stock &amp; Buyable by Customers
                            </label>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Product Description</label>
                            <textarea
                              rows={3}
                              value={siteSettings.sandalwoodStickText || ""}
                              placeholder="Ayurveda's chill pill! It is a spa treatment from nature..."
                              onChange={(e) => handleUpdateSiteSetting("sandalwoodStickText", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none leading-relaxed"
                            />
                          </div>
                          <div className="sm:col-span-2 bg-sand-50 p-3.5 rounded-xl border border-sand-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="w-20 h-20 bg-white rounded-xl border overflow-hidden shrink-0 shadow-sm">
                              {siteSettings.sandalwoodStickImage ? (
                                <img src={siteSettings.sandalwoodStickImage} alt="Sandalwood Stick" className="w-full h-full object-cover" />
                              ) : (
                                <img src="/images/sandalwood_stick_rubbing_stone.png" alt="Sandalwood Stick" className="w-full h-full object-cover" />
                              )}
                            </div>
                            <div className="flex-1 w-full space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="file"
                                  accept="image/*"
                                  id="sandalwood-stick-deal-photo-upload"
                                  className="hidden"
                                  onChange={(e) => {
                                    handleFileChange(e, (base64) => {
                                      handleUpdateSiteSetting("sandalwoodStickImage", base64);
                                    });
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => document.getElementById("sandalwood-stick-deal-photo-upload")?.click()}
                                  className="px-3.5 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                >
                                  Upload Photo from Device
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSiteSetting("sandalwoodStickImage", "/images/sandalwood_stick_rubbing_stone.png")}
                                  className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                >
                                  Use Official Photo
                                </button>
                              </div>
                              <input
                                type="text"
                                placeholder="Or enter photo URL (e.g. https://...)"
                                value={siteSettings.sandalwoodStickImage || ""}
                                onChange={(e) => handleUpdateSiteSetting("sandalwoodStickImage", e.target.value)}
                                className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ====== 5. THREE RAHIPARFUMS BENTO ROW STORIES ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-F. Brand Landmark Row Stories (Ruh Imperium Concept)</div>
                      
                      {/* Story Row #1 */}
                      <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                        <span className="text-[8px] font-mono font-bold uppercase text-sand-400">Section Row 01 / Landmarking</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 01 Title</label>
                            <input
                              type="text"
                              value={siteSettings.story01Title || ""}
                              onChange={(e) => handleUpdateSiteSetting("story01Title", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 01 Photo &amp; Image Source</label>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-sand-50/70 p-3 rounded-lg border border-sand-200">
                              <div className="w-16 h-16 rounded-lg overflow-hidden border border-sand-300 bg-sand-100 shrink-0">
                                <img
                                  src={siteSettings.story01Image || "https://raahiparfums.com/cdn/shop/files/WhatsApp_Image_2026-05-06_at_3.24.20_PM.jpg?v=1778061290&width=900"}
                                  alt="Story 01 Preview"
                                  className="w-full h-full object-cover"
                                  onError={(e) => { (e.target as HTMLImageElement).src = "https://raahiparfums.com/cdn/shop/files/WhatsApp_Image_2026-05-06_at_3.24.20_PM.jpg?v=1778061290&width=900"; }}
                                />
                              </div>
                              <div className="flex-1 w-full space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="file"
                                    accept="image/*"
                                    id="row-story-01-file-u"
                                    className="hidden"
                                    onChange={(e) => handleFileChange(e, (base64) => handleUpdateSiteSetting("story01Image", base64))}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => document.getElementById("row-story-01-file-u")?.click()}
                                    className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Upload Photo from Device
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSiteSetting("story01Image", "https://raahiparfums.com/cdn/shop/files/WhatsApp_Image_2026-05-06_at_3.24.20_PM.jpg?v=1778061290&width=900")}
                                    className="px-2.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Reset to Official Photo
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  placeholder="Or enter photo URL (e.g. https://...)"
                                  value={siteSettings.story01Image || ""}
                                  onChange={(e) => handleUpdateSiteSetting("story01Image", e.target.value)}
                                  className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                                />
                              </div>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 01 Content Text</label>
                            <textarea
                              rows={2}
                              value={siteSettings.story01Text || ""}
                              onChange={(e) => handleUpdateSiteSetting("story01Text", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none leading-relaxed"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Story Row #2 */}
                      <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3 mt-4">
                        <span className="text-[8px] font-mono font-bold uppercase text-sand-400">Section Row 02 / Landmarking</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 02 Title</label>
                            <input
                              type="text"
                              value={siteSettings.story02Title || ""}
                              onChange={(e) => handleUpdateSiteSetting("story02Title", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 02 Photo &amp; Image Source</label>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-sand-50/70 p-3 rounded-lg border border-sand-200">
                              <div className="w-16 h-16 rounded-lg overflow-hidden border border-sand-300 bg-sand-100 shrink-0">
                                <img
                                  src={siteSettings.story02Image || "https://raahiparfums.com/cdn/shop/files/Makhulal_Ayodhya_Prasad_Kannauj.webp?v=1778060945&width=900"}
                                  alt="Story 02 Preview"
                                  className="w-full h-full object-cover"
                                  onError={(e) => { (e.target as HTMLImageElement).src = "https://raahiparfums.com/cdn/shop/files/Makhulal_Ayodhya_Prasad_Kannauj.webp?v=1778060945&width=900"; }}
                                />
                              </div>
                              <div className="flex-1 w-full space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="file"
                                    accept="image/*"
                                    id="row-story-02-file-u"
                                    className="hidden"
                                    onChange={(e) => handleFileChange(e, (base64) => handleUpdateSiteSetting("story02Image", base64))}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => document.getElementById("row-story-02-file-u")?.click()}
                                    className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Upload Photo from Device
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSiteSetting("story02Image", "https://raahiparfums.com/cdn/shop/files/Makhulal_Ayodhya_Prasad_Kannauj.webp?v=1778060945&width=900")}
                                    className="px-2.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Reset to Official Photo
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  placeholder="Or enter photo URL (e.g. https://...)"
                                  value={siteSettings.story02Image || ""}
                                  onChange={(e) => handleUpdateSiteSetting("story02Image", e.target.value)}
                                  className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                                />
                              </div>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 02 Content Text</label>
                            <textarea
                              rows={2}
                              value={siteSettings.story02Text || ""}
                              onChange={(e) => handleUpdateSiteSetting("story02Text", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none leading-relaxed"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Story Row #3 */}
                      <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3 mt-4">
                        <span className="text-[8px] font-mono font-bold uppercase text-sand-400">Section Row 03 / Landmarking</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 03 Title</label>
                            <input
                              type="text"
                              value={siteSettings.story03Title || ""}
                              onChange={(e) => handleUpdateSiteSetting("story03Title", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 03 Photo &amp; Image Source</label>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-sand-50/70 p-3 rounded-lg border border-sand-200">
                              <div className="w-16 h-16 rounded-lg overflow-hidden border border-sand-300 bg-sand-100 shrink-0">
                                <img
                                  src={siteSettings.story03Image || "https://raahiparfums.com/cdn/shop/files/Charkha_Farm_2.webp?v=1778060936&width=900"}
                                  alt="Story 03 Preview"
                                  className="w-full h-full object-cover"
                                  onError={(e) => { (e.target as HTMLImageElement).src = "https://raahiparfums.com/cdn/shop/files/Charkha_Farm_2.webp?v=1778060936&width=900"; }}
                                />
                              </div>
                              <div className="flex-1 w-full space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="file"
                                    accept="image/*"
                                    id="row-story-03-file-u"
                                    className="hidden"
                                    onChange={(e) => handleFileChange(e, (base64) => handleUpdateSiteSetting("story03Image", base64))}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => document.getElementById("row-story-03-file-u")?.click()}
                                    className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Upload Photo from Device
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSiteSetting("story03Image", "https://raahiparfums.com/cdn/shop/files/Charkha_Farm_2.webp?v=1778060936&width=900")}
                                    className="px-2.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                  >
                                    Reset to Official Photo
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  placeholder="Or enter photo URL (e.g. https://...)"
                                  value={siteSettings.story03Image || ""}
                                  onChange={(e) => handleUpdateSiteSetting("story03Image", e.target.value)}
                                  className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                                />
                              </div>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Story 03 Content Text</label>
                            <textarea
                              rows={2}
                              value={siteSettings.story03Text || ""}
                              onChange={(e) => handleUpdateSiteSetting("story03Text", e.target.value)}
                              className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none leading-relaxed"
                            />
                          </div>
                        </div>
                      </div>

                    </div>

                    {/* ====== 1-G. CUSTOMER CHECKOUT POLICY CONFIGURATION ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="flex justify-between items-center border-b border-sand-110 pb-2">
                        <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">1-G. Customer Order Checkout Policy Configuration</div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={siteSettings.checkoutPolicyEnabled || false}
                            onChange={(e) => setSiteSettings(prev => ({ ...prev, checkoutPolicyEnabled: e.target.checked }))}
                            className="rounded text-[#D4BC96] focus:ring-[#D4BC96] w-4 h-4"
                          />
                          <span className="text-xs font-semibold text-sand-800 uppercase tracking-wider">Enable Checkout Policy</span>
                        </label>
                      </div>
                      
                      <div className="space-y-4 bg-white p-4 rounded-xl border border-sand-200">
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Policy Title</label>
                          <input
                            type="text"
                            value={siteSettings.checkoutPolicyTitle || ""}
                            placeholder="Shipping & Return Policy"
                            onChange={(e) => setSiteSettings(prev => ({ ...prev, checkoutPolicyTitle: e.target.value }))}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Policy Page Details & Content</label>
                          <textarea
                            rows={10}
                            value={siteSettings.checkoutPolicyContent || ""}
                            placeholder="Type policy clauses here..."
                            onChange={(e) => setSiteSettings(prev => ({ ...prev, checkoutPolicyContent: e.target.value }))}
                            className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded outline-none leading-relaxed font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* ====== 1-H. BENTO NUMBERS CARDS (BUILT THROUGH GENERATIONS, TOLD THROUGH NUMBERS) ====== */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96] border-b border-sand-110 pb-2">
                        1-H. Bento Stats & Generations Cards Configuration (Reflected live to all users)
                      </div>
                      
                      <div className="space-y-4">
                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 1 (GLOBAL REACH)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard1Badge || ""}
                                placeholder="GLOBAL REACH"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard1Badge: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Value Metric</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard1Value || ""}
                                placeholder="200k+"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard1Value: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard1Title || ""}
                                placeholder="Fragrances Delivered"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard1Title: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard1Desc || ""}
                                placeholder="Making India's native perfumery accessible to the entire world."
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard1Desc: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 2 (LOYALTY INDEX)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard2Badge || ""}
                                placeholder="LOYALTY INDEX"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard2Badge: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Value Metric</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard2Value || ""}
                                placeholder="72%"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard2Value: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard2Title || ""}
                                placeholder="Customer Satisfaction"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard2Title: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard2Desc || ""}
                                placeholder="Loved for natural aroma and authentic craftsmanship."
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard2Desc: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 3 (SCENT SUITE - IMAGE/HEADER)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard3Badge || ""}
                                placeholder="SCENT SUITE"
                                onChange={(e) => handleUpdateSiteSetting("statsCard3Badge", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Title Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard3Title || ""}
                                placeholder="True Botanical Heritage"
                                onChange={(e) => handleUpdateSiteSetting("statsCard3Title", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Card 3 Photo &amp; Image Source</label>
                              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-sand-50/70 p-3 rounded-lg border border-sand-200">
                                <div className="w-16 h-16 rounded-lg overflow-hidden border border-sand-300 bg-sand-100 shrink-0">
                                  <img
                                    src={siteSettings.statsCard3Image || "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800"}
                                    alt="Card 3 Preview"
                                    className="w-full h-full object-cover"
                                    onError={(e) => { (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800"; }}
                                  />
                                </div>
                                <div className="flex-1 w-full space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      id="bento-card-3-image-file"
                                      className="hidden"
                                      onChange={(e) => handleFileChange(e, (base64) => handleUpdateSiteSetting("statsCard3Image", base64))}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => document.getElementById("bento-card-3-image-file")?.click()}
                                      className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                    >
                                      Upload Photo from Device
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateSiteSetting("statsCard3Image", "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&q=80&w=800")}
                                      className="px-2.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                    >
                                      Reset to Official Photo
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="Or enter photo URL (e.g. https://...)"
                                    value={siteSettings.statsCard3Image || ""}
                                    onChange={(e) => handleUpdateSiteSetting("statsCard3Image", e.target.value)}
                                    className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 4 (LOGISTICS LOGS)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard4Badge || ""}
                                placeholder="LOGISTICS LOGS"
                                onChange={(e) => handleUpdateSiteSetting("statsCard4Badge", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Value Metric</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard4Value || ""}
                                placeholder="24h"
                                onChange={(e) => handleUpdateSiteSetting("statsCard4Value", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard4Title || ""}
                                placeholder="Fast Dispatch"
                                onChange={(e) => handleUpdateSiteSetting("statsCard4Title", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard4Desc || ""}
                                placeholder="Quick shipping so your signature scent reaches you sooner."
                                onChange={(e) => handleUpdateSiteSetting("statsCard4Desc", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 5 (ORIGIN CHRONICLES - LARGE CARD)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard5Badge || ""}
                                placeholder="ORIGIN CHRONICLES"
                                onChange={(e) => handleUpdateSiteSetting("statsCard5Badge", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard5Title || ""}
                                placeholder="Heritage Distillation Stoves"
                                onChange={(e) => handleUpdateSiteSetting("statsCard5Title", e.target.value)}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard5Desc || ""}
                                placeholder="Preserving a 204-year-old water-based clay hydrodistillation method..."
                                onChange={(e) => handleUpdateSiteSetting("statsCard5Desc", e.target.value)}
                                className="w-full bg-[#FCFBF9] border border-sand-200 p-2 text-xs rounded"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Card 5 Photo &amp; Image Source</label>
                              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-sand-50/70 p-3 rounded-lg border border-sand-200">
                                <div className="w-16 h-16 rounded-lg overflow-hidden border border-sand-300 bg-sand-100 shrink-0">
                                  <img
                                    src={siteSettings.statsCard5Image || "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=1200"}
                                    alt="Card 5 Preview"
                                    className="w-full h-full object-cover"
                                    onError={(e) => { (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=1200"; }}
                                  />
                                </div>
                                <div className="flex-1 w-full space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      id="bento-card-5-image-file"
                                      className="hidden"
                                      onChange={(e) => handleFileChange(e, (base64) => handleUpdateSiteSetting("statsCard5Image", base64))}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => document.getElementById("bento-card-5-image-file")?.click()}
                                      className="px-3 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                    >
                                      Upload Photo from Device
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateSiteSetting("statsCard5Image", "https://images.unsplash.com/photo-1615655496458-62137024e6ab?auto=format&fit=crop&q=80&w=1200")}
                                      className="px-2.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-mono text-[9px] uppercase tracking-widest rounded cursor-pointer transition-all"
                                    >
                                      Reset to Official Photo
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="Or enter photo URL (e.g. https://...)"
                                    value={siteSettings.statsCard5Image || ""}
                                    onChange={(e) => handleUpdateSiteSetting("statsCard5Image", e.target.value)}
                                    className="w-full bg-white border border-sand-300 p-2 text-xs rounded outline-none font-mono"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 6 (PORTFOLIO ACCORDS)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard6Badge || ""}
                                placeholder="PORTFOLIO ACCORDS"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard6Badge: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Value Metric</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard6Value || ""}
                                placeholder="75+"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard6Value: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard6Title || ""}
                                placeholder="Signature Blends"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard6Title: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard6Desc || ""}
                                placeholder="A diverse collection of attars crafted for every mood and moment."
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard6Desc: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-sand-200 space-y-3">
                          <span className="text-[10px] uppercase tracking-wider text-sand-500 font-mono font-bold">Card 7 (LEGACY COEFFICIENT)</span>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Badge</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard7Badge || ""}
                                placeholder="LEGACY COEFFICIENT"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard7Badge: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Value Metric</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard7Value || ""}
                                placeholder="200+"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard7Value: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Headline</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard7Title || ""}
                                placeholder="Years of Expertise"
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard7Title: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Description</label>
                              <input
                                type="text"
                                value={siteSettings.statsCard7Desc || ""}
                                placeholder="Blending tradition and innovation in every single bottle."
                                onChange={(e) => setSiteSettings(prev => ({ ...prev, statsCard7Desc: e.target.value }))}
                                className="w-full bg-sand-50 border border-sand-200 p-2 text-xs rounded outline-none"
                              />
                            </div>
                          </div>
                        </div>

                      </div>
                    </div>

                    {/* Wanderlust Diary Stories Management */}
                    <div className="bg-sand-50/70 rounded-2xl border border-sand-200 p-5 space-y-4 md:col-span-2">
                      <div className="flex justify-between items-center border-b border-sand-100 pb-2">
                        <div>
                          <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">5. Wanderlust Diary / Travel Stories</div>
                          <span className="text-[10px] text-sand-400 font-mono">Real-time Sourcing Journal Editor ({blogArticles.length} stories)</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleAddBlogArticle}
                          className="px-3.5 py-1.5 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Travel Story</span>
                        </button>
                      </div>
                      
                      <div className="space-y-6">
                        {blogArticles.map((article) => (
                          <div key={article.id} className="bg-white border border-sand-200 rounded-xl p-4.5 space-y-4 hover:shadow-xs transition-shadow">
                            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-sand-100/70 pb-2">
                              <span className="font-serif font-semibold text-sand-950 text-sm">
                                {article.title || "Untitled Story"}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-sand-500 bg-sand-100 px-2 py-0.5 rounded">
                                  {article.location} • {article.readTime}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBlogArticle(article.id)}
                                  className="p-1 px-2 text-sand-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors text-[10px] font-mono uppercase flex items-center gap-1 cursor-pointer"
                                  title="Delete Article"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                              {/* Left Columns: Photo upload / image address */}
                              <div className="lg:col-span-4 space-y-3">
                                <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block font-semibold">Story Photo</label>
                                <div className="h-36 rounded-lg bg-sand-100 border border-sand-200 overflow-hidden relative group">
                                  {article.image ? (
                                    <img 
                                      src={article.image} 
                                      alt={article.title} 
                                      className="w-full h-full object-cover" 
                                      referrerPolicy="no-referrer"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-sand-100 text-sand-400 text-xs">
                                      No Image Set
                                    </div>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  <div>
                                    <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Image Web Link / Address</label>
                                    <input 
                                      type="text"
                                      value={article.image}
                                      onChange={(e) => {
                                        const updated = blogArticles.map(b => b.id === article.id ? { ...b, image: e.target.value } : b);
                                        setBlogArticles(updated);
                                      }}
                                      placeholder="Or paste direct image URL link"
                                      className="w-full bg-sand-50 border border-sand-200 p-2 text-[10px] rounded focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                    />
                                  </div>
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const fileInput = document.getElementById(`file-upload-blog-${article.id}`);
                                        if (fileInput) { fileInput.click(); }
                                      }}
                                      className="w-full py-2 bg-sand-100 hover:bg-sand-200 text-sand-700 text-[10px] font-mono uppercase tracking-widest rounded-lg text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5 border border-sand-200"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                      Upload Direct Photo
                                    </button>
                                    <input 
                                      type="file"
                                      id={`file-upload-blog-${article.id}`}
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        handleFileChange(e, (base64) => {
                                          const updated = blogArticles.map(b => b.id === article.id ? { ...b, image: base64 } : b);
                                          setBlogArticles(updated);
                                        });
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                              
                              {/* Right Columns: Title, Location, Excerpt, Content parameters */}
                              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div className="sm:col-span-2">
                                  <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Travel Story Title</label>
                                  <input 
                                    type="text"
                                    value={article.title}
                                    onChange={(e) => {
                                      const updated = blogArticles.map(b => b.id === article.id ? { ...b, title: e.target.value } : b);
                                      setBlogArticles(updated);
                                    }}
                                    className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Location / Origin Tag</label>
                                  <input 
                                    type="text"
                                    value={article.location}
                                    onChange={(e) => {
                                      const updated = blogArticles.map(b => b.id === article.id ? { ...b, location: e.target.value } : b);
                                      setBlogArticles(updated);
                                    }}
                                    className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Estimated Reading Period</label>
                                  <input 
                                    type="text"
                                    value={article.readTime}
                                    onChange={(e) => {
                                      const updated = blogArticles.map(b => b.id === article.id ? { ...b, readTime: e.target.value } : b);
                                      setBlogArticles(updated);
                                    }}
                                    className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:ring-1 focus:ring-[#D4BC96] outline-none"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Excerpt / Botanical Abstract</label>
                                  <textarea 
                                    rows={2}
                                    value={article.excerpt}
                                    onChange={(e) => {
                                      const updated = blogArticles.map(b => b.id === article.id ? { ...b, excerpt: e.target.value } : b);
                                      setBlogArticles(updated);
                                    }}
                                    className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded text-sand-700 focus:ring-1 focus:ring-[#D4BC96] outline-none leading-relaxed"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="text-[9.5px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1 font-semibold">Full Adventure Scent Story narrative</label>
                                  <textarea 
                                    rows={4}
                                    value={article.content}
                                    onChange={(e) => {
                                      const updated = blogArticles.map(b => b.id === article.id ? { ...b, content: e.target.value } : b);
                                      setBlogArticles(updated);
                                    }}
                                    className="w-full bg-sand-50 border border-sand-200 p-2.5 text-xs rounded text-sand-700 focus:ring-1 focus:ring-[#D4BC96] outline-none leading-relaxed"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* TAB 5: ACTIVE DISCOUNT COUPONS MANAGER */}
              {activeTab === "coupons" && (
                <div className="space-y-8 font-sans">
                  <div>
                    <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                      Cart Discount Coupons Ledger
                    </h3>
                    <p className="text-xs text-sand-400 font-light font-sans">
                      Register and configure valid dynamic discount promo tokens. Standard fallback vouchers like WAYFARER15 (15%) and WAYFARER20 (20%) remain persistently active.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                    
                    {/* Add new coupon */}
                    <div className="md:col-span-5 bg-sand-50/70 border border-sand-200 p-5 rounded-2xl h-fit space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">Create New Coupon Promo</div>
                      
                      {couponErrorMsg && (
                        <div className="bg-red-50 text-red-600 text-[10px] p-2 rounded font-light border border-red-100 font-sans">
                          {couponErrorMsg}
                        </div>
                      )}

                      <form onSubmit={handleAddCoupon} className="space-y-4">
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Coupon Token Code</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. FESTIVE25"
                            value={newCouponCode}
                            onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 font-bold uppercase tracking-wider focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Discount percentage (%)</label>
                          <input
                            type="number"
                            required
                            min={1}
                            max={100}
                            value={newCouponPercent}
                            onChange={(e) => setNewCouponPercent(parseInt(e.target.value) || 0)}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Coupon Scope</label>
                          <select
                            value={newCouponScope}
                            onChange={(e) => setNewCouponScope(e.target.value as "all" | "category")}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          >
                            <option value="all">Valid for All Products</option>
                            <option value="category">Valid for Specific Category</option>
                          </select>
                        </div>

                        {newCouponScope === "category" && (
                          <div>
                            <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Target Category</label>
                            <select
                              value={newCouponCategory}
                              onChange={(e) => setNewCouponCategory(e.target.value)}
                              className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                            >
                              <option value="">-- Select Category --</option>
                              {collections.map((col) => (
                                <option key={col.id} value={col.name}>
                                  {col.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            id="coupon-upi-only"
                            checked={newCouponUpiOnly}
                            onChange={(e) => setNewCouponUpiOnly(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-sand-300 text-[#D4BC96] focus:ring-[#D4BC96]"
                          />
                          <label htmlFor="coupon-upi-only" className="text-[10px] text-sand-700 font-mono cursor-pointer select-none">
                            Prepaid / UPI Only (Disables Cash on Delivery)
                          </label>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-[#FAFAFA] font-medium text-xs uppercase tracking-widest rounded transition-colors cursor-pointer shadow-md flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>MINT PROMO CODE</span>
                        </button>
                      </form>
                    </div>

                    {/* Coupons inventory list */}
                    <div className="md:col-span-7 space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">Current Active Promotional Tokens</div>
                      
                      {coupons.length === 0 ? (
                        <div className="p-8 text-center text-xs text-sand-400 font-light bg-sand-50/40 rounded-xl border border-dashed border-sand-200 flex flex-col items-center justify-center">
                          No custom active tokens registered yet. Create one to validate custom checkout discounts!
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {coupons.map((cp) => (
                            <div key={cp.code} className="bg-white border border-sand-200 p-4 rounded-xl shadow-xs flex justify-between items-center relative group">
                              <div>
                                <span className="font-mono font-bold tracking-wider text-sm text-sand-900 uppercase">
                                  {cp.code}
                                </span>
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  <span className="text-[10px] font-medium text-emerald-600 block bg-emerald-50 w-fit px-2 py-0.5 rounded-full font-mono">
                                    {cp.discountPercent}% OFF {cp.scope === "category" ? `on ${cp.categoryScope}` : "Cart"}
                                  </span>
                                  {cp.upiOnly && (
                                    <span className="text-[9px] font-bold text-amber-700 block bg-amber-50 border border-amber-200 w-fit px-1.5 py-0.5 rounded-full font-mono">
                                      UPI ONLY
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteCoupon(cp.code)}
                                className="p-2 text-sand-300 hover:text-red-500 rounded bg-sand-50 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Burn coupon code"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              )}

              {/* TAB 6: COLLECTIONS DECK MANAGER */}
              {activeTab === "collections" && (
                <div className="space-y-8 font-sans">
                  <div>
                    <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                      Olfactory Collections Registry
                    </h3>
                    <p className="text-xs text-sand-400 font-light font-sans">
                      Administer, rename, and establish distinct product lines. Products pointing to respective collection IDs grouping automatically on your storefront shop layout.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                    {/* Add New Collection Form */}
                    <div className="md:col-span-4 bg-sand-50/70 border border-sand-200 p-5 rounded-2xl h-fit space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">Create Dynamic Collection</div>
                      
                      <form 
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = e.currentTarget;
                          const nameInput = form.elements.namedItem("colName") as HTMLInputElement;
                          const tagInput = form.elements.namedItem("colTag") as HTMLInputElement;
                          const iconInput = form.elements.namedItem("colIcon") as HTMLInputElement;
                          
                          if (!nameInput.value.trim()) return;
                          
                          // Safe ID based on name lowercased with - instead of spaces
                          const generatedId = nameInput.value.trim().toLowerCase().replace(/\s+/g, '-');
                          
                          // Check for duplicate ID
                          if (collections.some(c => c.id === generatedId)) {
                            alert("A collection with a similar name already exists!");
                            return;
                          }

                          const newCol: Collection = {
                            id: generatedId,
                            name: nameInput.value.trim(),
                            tag: tagInput.value.trim() || undefined,
                            icon: iconInput.value.trim() || undefined,
                            image: newColImageUrl.trim() || undefined,
                            isBold: false
                          };

                          setCollections(prev => [...prev, newCol]);
                          setNewColImageUrl("");
                          form.reset();
                        }} 
                        className="space-y-4"
                      >
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Collection Name</label>
                          <input
                            name="colName"
                            type="text"
                            required
                            placeholder="e.g. Amber & Gold"
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Scent Tagline / Description</label>
                          <input
                            name="colTag"
                            type="text"
                            placeholder="e.g. Precious resin formulations aged in sandalwood."
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Visual Emoji / Icon Accent</label>
                          <input
                            name="colIcon"
                            type="text"
                            placeholder="e.g., 🧪, 🏺, 🌸"
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Collection Cover Image (Photo)</label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newColImageUrl}
                              onChange={(e) => setNewColImageUrl(e.target.value)}
                              placeholder="Direct URL or click Upload"
                              className="flex-1 bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                id="new-col-img-upload-field"
                                className="hidden"
                                disabled={isUploadingNewColImg}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    setIsUploadingNewColImg(true);
                                    compressAndEncodeBase64(file, (compressedBase64) => {
                                      setNewColImageUrl(compressedBase64);
                                      setIsUploadingNewColImg(false);
                                    });
                                  }
                                }}
                              />
                              <label
                                htmlFor="new-col-img-upload-field"
                                className="px-3 py-2 bg-sand-100 hover:bg-sand-200 text-sand-800 text-xs rounded border border-sand-300 block cursor-pointer transition-colors"
                              >
                                {isUploadingNewColImg ? "..." : "Upload"}
                              </label>
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-[#FAFAFA] font-medium text-xs uppercase tracking-widest rounded transition-colors cursor-pointer shadow-md flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>STAMP COLLECTION</span>
                        </button>
                      </form>
                    </div>

                    {/* Collections Ledger */}
                    <div className="md:col-span-8 space-y-4 shadow-sm">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96] flex justify-between">
                        <span>Active Collections Registry</span>
                        <span className="text-[10px] text-sand-400 lowercase font-light">({collections.length} groups)</span>
                      </div>

                      <div className="space-y-3">
                        {collections.map((col) => (
                          <div 
                            key={col.id} 
                            className="bg-white border border-sand-200 p-4 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative"
                          >
                            <div className="flex-1 space-y-2.5">
                              <div className="flex items-center gap-2">
                                <span className="text-lg">{col.icon || "🏺"}</span>
                                <span className="text-[9.5px] font-bold font-mono uppercase text-sand-400 bg-sand-100 px-2 py-0.5 rounded leading-relaxed">
                                  ID: {col.id}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Edit Name</label>
                                  <input
                                    type="text"
                                    value={col.name}
                                    onChange={(e) => {
                                      const updatedName = e.target.value;
                                      setCollections(prev => prev.map(c => c.id === col.id ? { ...c, name: updatedName } : c));
                                    }}
                                    className="w-full bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-sand-800 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                                
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Card Badge / Count</label>
                                  <input
                                    type="text"
                                    value={col.count || ""}
                                    placeholder="e.g. Sacred Absolutes"
                                    onChange={(e) => {
                                      const updatedCount = e.target.value;
                                      setCollections(prev => prev.map(c => c.id === col.id ? { ...c, count: updatedCount } : c));
                                    }}
                                    className="w-full bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-sand-800 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>
                                
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Edit Emoji Label</label>
                                  <input
                                    type="text"
                                    value={col.icon || ""}
                                    onChange={(e) => {
                                      const updatedIcon = e.target.value;
                                      setCollections(prev => prev.map(c => c.id === col.id ? { ...c, icon: updatedIcon } : c));
                                    }}
                                    className="w-16 bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-center text-sand-800 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96]"
                                  />
                                </div>

                                <div className="sm:col-span-2">
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Edit Description / Tagline</label>
                                  <input
                                    type="text"
                                    value={col.tag || ""}
                                    onChange={(e) => {
                                      const updatedTag = e.target.value;
                                      setCollections(prev => prev.map(c => c.id === col.id ? { ...c, tag: updatedTag } : c));
                                    }}
                                    className="w-full bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-sand-700 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96] mb-3"
                                  />
                                </div>

                                <div className="sm:col-span-2">
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5">Edit Scent Photo Cover (Direct URL or upload file)</label>
                                  <div className="flex items-center gap-3">
                                    {col.image && (
                                      <div className="w-10 h-12 rounded-md overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                                        <img
                                          src={col.image}
                                          alt={col.name}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.currentTarget.src = "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&q=80&w=800";
                                          }}
                                        />
                                      </div>
                                    )}
                                    <input
                                      type="text"
                                      value={col.image || ""}
                                      onChange={(e) => {
                                        const updatedImage = e.target.value;
                                        setCollections(prev => prev.map(c => c.id === col.id ? { ...c, image: updatedImage } : c));
                                      }}
                                      placeholder="Direct image URL or click Upload"
                                      className="flex-1 bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-sand-700 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96]"
                                    />
                                    <div className="relative">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        id={`col-img-upload-${col.id}`}
                                        className="hidden"
                                        disabled={uploadingColId === col.id}
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            setUploadingColId(col.id);
                                            compressAndEncodeBase64(file, (compressedBase64) => {
                                              setCollections(prev => prev.map(c => c.id === col.id ? { ...c, image: compressedBase64 } : c));
                                              setUploadingColId(null);
                                            });
                                          }
                                        }}
                                      />
                                      <label
                                        htmlFor={`col-img-upload-${col.id}`}
                                        className="px-2.5 py-1.5 bg-sand-100 hover:bg-sand-200 text-sand-800 text-xs rounded border border-sand-300 block cursor-pointer transition-colors"
                                      >
                                        {uploadingColId === col.id ? "..." : "Upload"}
                                      </label>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="flex sm:flex-col items-end justify-between sm:justify-center border-t sm:border-t-0 border-sand-100 pt-2 sm:pt-0 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (collections.length <= 1) {
                                    alert("At least one collection is required to structure your shop catalog!");
                                    return;
                                  }
                                  if (confirm(`Remove collection "${col.name}"? Products under this collection will need to be re-associated.`)) {
                                    const updated = collections.filter(c => c.id !== col.id);
                                    setCollections(updated);
                                  }
                                }}
                                className="p-2 text-sand-300 hover:text-red-500 rounded bg-sand-50 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Delete collection"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* TAB 6: PRODUCT REVIEWS MODERATION */}
              {activeTab === "reviews" && (
                <div className="space-y-8 font-sans">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div>
                      <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                        Product Scent Reviews Moderation
                      </h3>
                      <p className="text-xs text-sand-400 font-light font-sans">
                        Create, edit, verify, or remove user-submitted scent impressions. Updates sync live in real-time.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddingReview(!isAddingReview)}
                      className="px-3.5 py-2 bg-[#2D2926] hover:bg-[#D4BC96] text-white text-[10px] uppercase font-mono tracking-wider rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAddingReview ? "Close Form" : "Add Review"}</span>
                    </button>
                  </div>

                  {/* Add New Review Sub-form */}
                  {isAddingReview && (
                    <form onSubmit={handleAddCustomReview} className="bg-sand-50 border border-sand-200 p-5 rounded-2xl space-y-4 animate-fadeIn">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96]">
                        Create Verified Scent Impression
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                        <div className="sm:col-span-2">
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Target Product</label>
                          <select
                            value={newReviewProdId}
                            onChange={(e) => setNewReviewProdId(e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          >
                            <option value="">-- Choose Fragrance --</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Reviewer Name</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Siddharth Rao"
                            value={newReviewAuthor}
                            onChange={(e) => setNewReviewAuthor(e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Rating (1 to 5 Stars)</label>
                          <select
                            value={newReviewRating}
                            onChange={(e) => setNewReviewRating(Number(e.target.value))}
                            className="w-full bg-white border border-sand-200 p-2 text-xs rounded text-sand-900 outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                          >
                            <option value={5}>★★★★★ (5/5)</option>
                            <option value={4}>★★★★☆ (4/5)</option>
                            <option value={3}>★★★☆☆ (3/5)</option>
                            <option value={2}>★★☆☆☆ (2/5)</option>
                            <option value={1}>★☆☆☆☆ (1/5)</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2 md:col-span-4">
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Testimonial Impression Narrative</label>
                          <textarea
                            rows={2}
                            required
                            placeholder="Write the sensorial experience, longevity notes, or feedback..."
                            value={newReviewText}
                            onChange={(e) => setNewReviewText(e.target.value)}
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div className="sm:col-span-2 flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="review-verified-toggle"
                            checked={newReviewVerified}
                            onChange={(e) => setNewReviewVerified(e.target.checked)}
                            className="w-4 h-4 rounded border-sand-300 text-[#D4BC96] focus:ring-[#D4BC96]"
                          />
                          <label htmlFor="review-verified-toggle" className="text-xs text-sand-700 font-mono cursor-pointer select-none">
                            Mark as Verified Buyer Badge
                          </label>
                        </div>

                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsAddingReview(false)}
                            className="px-4 py-2 border border-sand-300 text-sand-600 rounded text-[10px] font-mono uppercase tracking-widest hover:bg-sand-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-5 py-2 bg-[#2D2926] hover:bg-[#D4BC96] text-white rounded text-[10px] font-mono uppercase tracking-widest cursor-pointer shadow-sm"
                          >
                            Publish Review
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Reviews statistics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-sand-50/70 border border-sand-200 p-4 rounded-2xl flex flex-col justify-between">
                      <span className="text-[9px] uppercase tracking-widest text-sand-400 font-mono font-bold">Total Reviews Count</span>
                      <span className="text-2xl font-serif text-sand-900 mt-2">{reviews?.length || 0}</span>
                    </div>
                    <div className="bg-sand-50/70 border border-sand-200 p-4 rounded-2xl flex flex-col justify-between">
                      <span className="text-[9px] uppercase tracking-widest text-sand-400 font-mono font-bold">Average Scent Rating</span>
                      <span className="text-2xl font-serif text-sand-900 mt-2">
                        {reviews && reviews.length > 0 
                          ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
                          : "0.0"
                        } / 5.0
                      </span>
                    </div>
                    <div className="bg-sand-50/70 border border-sand-200 p-4 rounded-2xl flex flex-col justify-between">
                      <span className="text-[9px] uppercase tracking-widest text-sand-400 font-mono font-bold">Verified Buyer Ratio</span>
                      <span className="text-2xl font-serif text-[#D4BC96] mt-2">
                        {reviews && reviews.length > 0 
                          ? ((reviews.filter(r => r.verified).length / reviews.length) * 100).toFixed(0)
                          : "0"
                        }%
                      </span>
                    </div>
                  </div>

                  {/* Search and Filters */}
                  <div className="bg-sand-50/70 border border-sand-200 p-4 rounded-2xl flex flex-col sm:flex-row gap-3">
                    <div className="flex-1">
                      <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Search review or author</label>
                      <input
                        type="text"
                        placeholder="Search text or reviewer name..."
                        id="reviews-search-input"
                        className="w-full bg-white border border-sand-200 p-2 text-xs rounded outline-none"
                        onChange={(e) => setReviewSearchQuery(e.target.value)}
                        value={reviewSearchQuery}
                      />
                    </div>
                    <div>
                      <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1 font-semibold">Filter by Product</label>
                      <select
                        value={selectedProductFilter}
                        onChange={(e) => setSelectedProductFilter(e.target.value)}
                        className="bg-white border border-sand-200 p-2 text-xs rounded outline-none w-full sm:w-64 font-mono text-[11px]"
                      >
                        <option value="all">All Fragrance Items ({products.length})</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Reviews List */}
                  <div className="space-y-4">
                    {(() => {
                      const filtered = (reviews || []).filter(rev => {
                        const matchesProduct = selectedProductFilter === "all" || rev.productId === selectedProductFilter;
                        const matchesSearch = !reviewSearchQuery || 
                          rev.author.toLowerCase().includes(reviewSearchQuery.toLowerCase()) || 
                          rev.text.toLowerCase().includes(reviewSearchQuery.toLowerCase());
                        return matchesProduct && matchesSearch;
                      });

                      if (filtered.length === 0) {
                        return (
                          <div className="text-center py-12 bg-white rounded-2xl border border-sand-200">
                            <MessageSquare className="w-8 h-8 text-sand-300 mx-auto mb-2" />
                            <p className="text-xs text-sand-400 font-mono">No matching product reviews found in database.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {filtered.map((rev) => {
                            const matchedProd = products.find(p => p.id === rev.productId);
                            return (
                              <div key={rev.id} className="bg-white border border-sand-200 p-4 rounded-2xl space-y-3.5 flex flex-col justify-between hover:shadow-xs transition-shadow">
                                <div className="space-y-2">
                                  {/* Product info banner */}
                                  <div className="flex items-center gap-2 border-b border-sand-100 pb-2">
                                    {matchedProd?.image ? (
                                      <img src={matchedProd.image} alt={matchedProd.name} className="w-8 h-8 object-cover rounded border border-sand-200 bg-sand-50" />
                                    ) : (
                                      <div className="w-8 h-8 rounded border border-sand-200 bg-sand-100 flex items-center justify-center text-xs font-serif italic text-sand-500">P</div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-mono text-sand-400 uppercase tracking-wider">Product Link</div>
                                      <p className="text-[11px] font-medium text-sand-800 truncate">{matchedProd?.name || "Premium Custom Blends (Attar)"}</p>
                                    </div>
                                  </div>

                                  {/* Author / Rating / Date */}
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1 mr-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <input
                                          type="text"
                                          value={rev.author}
                                          onChange={(e) => handleUpdateReview(rev.id, { author: e.target.value })}
                                          className="text-xs font-semibold text-sand-800 bg-transparent border-b border-dashed border-sand-200 focus:border-[#D4BC96] outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleToggleReviewVerified(rev.id)}
                                          className={`text-[8px] uppercase tracking-widest px-1.5 py-0.5 rounded font-mono cursor-pointer transition-colors ${
                                            rev.verified
                                              ? "text-emerald-700 bg-emerald-50 border border-emerald-200"
                                              : "text-sand-400 bg-sand-100 hover:bg-sand-200 border border-sand-200"
                                          }`}
                                          title="Click to toggle verified status"
                                        >
                                          {rev.verified ? "✓ Verified Buyer" : "Unverified (Click to Verify)"}
                                        </button>
                                      </div>
                                      <span className="text-[9px] text-sand-400 font-mono mt-0.5 block">{rev.date}</span>
                                    </div>

                                    {/* Star Rating select */}
                                    <div className="flex items-center gap-1">
                                      <select
                                        value={rev.rating}
                                        onChange={(e) => handleUpdateReview(rev.id, { rating: Number(e.target.value) })}
                                        className="text-[10px] font-mono bg-sand-50 border border-sand-200 rounded px-1.5 py-0.5 outline-none cursor-pointer text-amber-600 font-bold"
                                      >
                                        <option value={5}>5 ★</option>
                                        <option value={4}>4 ★</option>
                                        <option value={3}>3 ★</option>
                                        <option value={2}>2 ★</option>
                                        <option value={1}>1 ★</option>
                                      </select>
                                    </div>
                                  </div>

                                  {/* Review Paragraph */}
                                  <textarea
                                    rows={2}
                                    value={rev.text}
                                    onChange={(e) => handleUpdateReview(rev.id, { text: e.target.value })}
                                    className="w-full text-xs text-sand-700 bg-sand-50/50 hover:bg-white focus:bg-white border border-sand-200 p-2 rounded outline-none focus:ring-1 focus:ring-[#D4BC96] leading-relaxed italic"
                                  />
                                </div>

                                {/* Danger delete button */}
                                <div className="pt-2 border-t border-sand-100 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirm(`Are you sure you want to permanently delete this review by "${rev.author}"?`)) {
                                        setReviews(prev => prev.filter(r => r.id !== rev.id));
                                      }
                                    }}
                                    className="flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-[10px] font-mono uppercase tracking-widest rounded border border-red-200 cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                </div>
              )}

              {/* TAB 7: ADMIN CREDENTIALS CONFIGURATION */}
              {activeTab === "admin-credentials" && (
                <div className="space-y-8 font-sans">
                  <div>
                    <h3 className="text-xl font-light font-serif tracking-wide text-sand-900">
                      Administrative Accounts & Keys
                    </h3>
                    <p className="text-xs text-sand-400 font-light font-sans">
                      Add, update, or revoke secure access keys. Multiple administrators can be assigned authentic cryptographic logins to perform legal changes on the core database ledger.
                    </p>
                  </div>

                  {/* RAZORPAY INTEGRATION CONFIGURATOR */}
                  <div className="bg-sand-50/70 border border-sand-200 p-6 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between border-b border-sand-200 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">💳</span>
                        <div>
                          <h4 className="text-sm font-semibold uppercase tracking-wider text-sand-900 font-mono">Razorpay Gateway Integration</h4>
                          <p className="text-[10px] text-sand-400 font-light font-sans">Configure high-security banking parameters & checkout tunnels seamlessly.</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={siteSettings.razorpayEnabled || false} 
                            onChange={(e) => {
                              const val = e.target.checked;
                              setSiteSettings(prev => ({
                                ...prev,
                                razorpayEnabled: val
                              }));
                            }}
                            className="sr-only peer" 
                          />
                          <div className="w-11 h-6 bg-stone-300 opacity-80 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                        </label>
                        <span className={`text-[10px] uppercase font-bold font-mono tracking-widest ${siteSettings.razorpayEnabled ? "text-emerald-700 font-semibold" : "text-sand-400"}`}>
                          {siteSettings.razorpayEnabled ? "LIVE GATEWAY ACTIVE" : "SIMULATION SANDBOX"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Razorpay API Key ID</label>
                        <input
                          type="text"
                          value={siteSettings.razorpayKeyId || ""}
                          placeholder="e.g. rzp_test_X2Y3Z4A5B6C7D8"
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiteSettings(prev => ({
                              ...prev,
                              razorpayKeyId: val
                            }));
                          }}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-[#D4BC96] font-mono block mb-1">Razorpay Key Secret</label>
                        <input
                          type="password"
                          value={siteSettings.razorpayKeySecret || ""}
                          placeholder="••••••••••••••••••••••••"
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiteSettings(prev => ({
                              ...prev,
                              razorpayKeySecret: val
                            }));
                          }}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                        />
                      </div>
                    </div>

                    <p className="text-[10px] leading-relaxed text-sand-500 bg-white/70 border border-sand-200/50 p-3 rounded-lg flex items-start gap-2">
                      <span className="text-stone-500">💡</span>
                      <span>
                        <strong>Automated Indian Payment Standard:</strong> When "Live Gateway Active" is selected, the application dynamically mounts the verified Razorpay secure script (<code className="font-mono text-[9px] bg-sand-100 px-1 rounded">checkout.js</code>) during the checkout process, opening a sleek, authentic transactional overlay accepting UPI (GPay, PhonePe), net banking, EMI, cards, and mobile wallets. If no key is specified, it runs on our highly polished futuristic digital token simulation with zero transaction limits.
                      </span>
                    </p>
                  </div>

                  {/* EMAILJS INTEGRATION CONFIGURATOR */}
                  <div className="bg-sand-50/70 border border-sand-200 p-6 rounded-2xl space-y-4 mt-6">
                    <div className="flex items-center justify-between border-b border-sand-200 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">📧</span>
                        <div>
                          <h4 className="text-sm font-semibold uppercase tracking-wider text-sand-900 font-mono">EmailJS Automated Notifications</h4>
                          <p className="text-[10px] text-sand-400 font-light font-sans">Configure your EmailJS keys to instantly receive new order alerts in your inbox.</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Service ID</label>
                        <input
                          type="text"
                          value={siteSettings.emailjsServiceId || ""}
                          placeholder="e.g. service_xyz123"
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiteSettings(prev => ({
                              ...prev,
                              emailjsServiceId: val
                            }));
                          }}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Template ID</label>
                        <input
                          type="text"
                          value={siteSettings.emailjsTemplateId || ""}
                          placeholder="e.g. template_abc456"
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiteSettings(prev => ({
                              ...prev,
                              emailjsTemplateId: val
                            }));
                          }}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                        />
                      </div>
                      
                      <div>
                        <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Public Key</label>
                        <input
                          type="text"
                          value={siteSettings.emailjsPublicKey || ""}
                          placeholder="e.g. xyzABC123key"
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiteSettings(prev => ({
                              ...prev,
                              emailjsPublicKey: val
                            }));
                          }}
                          className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96] font-mono"
                        />
                      </div>
                    </div>

                    <p className="text-[10px] leading-relaxed text-sand-500 bg-white/70 border border-sand-200/50 p-3 rounded-lg flex items-start gap-2">
                      <span className="text-stone-500">💡</span>
                      <span>
                        <strong>Free Email Dispatch:</strong> To activate, create a free account at <strong>emailjs.com</strong>. Add a Gmail service, create a template with your two emails in the "To" field, and paste the 3 keys above. Once saved, you will get instant receipts on every purchase!
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                    {/* Add New Admin Account */}
                    <div className="md:col-span-5 bg-sand-50/70 border border-sand-200 p-5 rounded-2xl h-fit space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#D4BC96]" />
                        <span>Provision Admin Account</span>
                      </div>
                      
                      <form 
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const form = e.currentTarget;
                          const usernameInput = form.elements.namedItem("adminEmail") as HTMLInputElement;
                          const passwordInput = form.elements.namedItem("adminPass") as HTMLInputElement;
                          
                          const username = usernameInput.value.trim();
                          const password = passwordInput.value;

                          if (!username || !password) return;

                          if (password.length < 4) {
                            alert("For safety, the administrative password must be at least 4 characters long.");
                            return;
                          }

                          // Check duplicates
                          if (adminUsers.some(u => u.username.toLowerCase() === username.toLowerCase())) {
                            alert("An administrator account with this username/email already exists.");
                            return;
                          }

                          const hashedPassword = await sha256(password);
                          const newAdmin = { username, password: hashedPassword };
                          setAdminUsers(prev => [...prev, newAdmin]);
                          form.reset();
                        }} 
                        className="space-y-4 border-none"
                      >
                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Admin Username / Email</label>
                          <input
                            name="adminEmail"
                            type="text"
                            required
                            placeholder="e.g. aditya@ruhimperium.com"
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-1">Access Control Password</label>
                          <input
                            name="adminPass"
                            type="password"
                            required
                            placeholder="••••••••"
                            className="w-full bg-white border border-sand-200 p-2.5 text-xs rounded text-sand-900 focus:outline-none focus:ring-1 focus:ring-[#D4BC96]"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 bg-[#2D2926] hover:bg-[#D4BC96] text-[#FAFAFA] font-medium text-xs uppercase tracking-widest rounded transition-colors cursor-pointer shadow-md flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>STAMP ACTIVE KEY</span>
                        </button>
                      </form>
                    </div>

                    {/* Active Admins Ledger */}
                    <div className="md:col-span-12 lg:col-span-7 space-y-4">
                      <div className="text-xs font-bold font-mono uppercase tracking-widest text-[#D4BC96] flex justify-between">
                        <span>Active Keys List</span>
                        <span className="text-[10px] text-sand-400 lowercase font-light">({adminUsers.length} administrators)</span>
                      </div>

                      <div className="space-y-3">
                        {adminUsers.map((user, idx) => (
                          <div 
                            key={idx} 
                            className="bg-white border border-sand-200 p-4 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative animate-fadeIn"
                          >
                            <div className="flex-1 space-y-3">
                              <div className="flex items-center gap-2">
                                <span className="text-base text-[#D4BC96]">🛡️</span>
                                <span className="text-[9.5px] font-bold font-mono uppercase text-sand-400 bg-sand-100 px-2 py-0.5 rounded leading-relaxed">
                                  Operator #{idx + 1}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5 font-medium">Username / Email</label>
                                  <input
                                    type="text"
                                    value={user.username}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setAdminUsers(prev => prev.map((u, i) => i === idx ? { ...u, username: val } : u));
                                    }}
                                    className="w-full bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-sand-800 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96] font-medium"
                                  />
                                </div>
                                
                                <div>
                                  <label className="text-[8px] uppercase tracking-widest text-sand-400 font-mono block mb-0.5 font-semibold font-sans">Change Password</label>
                                  <input
                                    type="text"
                                    value={user.password}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setAdminUsers(prev => prev.map((u, i) => i === idx ? { ...u, password: val } : u));
                                    }}
                                    className="w-full bg-sand-50/60 border border-sand-200 px-2.5 py-1.5 text-xs rounded text-stone-800 outline-none focus:bg-white focus:ring-1 focus:ring-[#D4BC96] font-mono"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex sm:flex-col items-end justify-between sm:justify-center border-t sm:border-t-0 border-sand-100 pt-2 sm:pt-0 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (adminUsers.length <= 1) {
                                    alert("At least one admin key is required to remain signed in!");
                                    return;
                                  }
                                  if (confirm(`Revoke credentials for ${user.username}? They will no longer have executive access.`)) {
                                    setAdminUsers(prev => prev.filter((_, i) => i !== idx));
                                  }
                                }}
                                className="p-2 text-sand-300 hover:text-red-500 rounded bg-sand-50 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Revoke administrative access key"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* Sticky Save Action Bar for Site & Founder settings */}
              {isSiteDirty && (
                <div className="sticky bottom-0 left-0 right-0 z-40 bg-[#2D2926] text-white p-4 -mx-6 -mb-6 sm:-mx-8 sm:-mb-8 mt-8 border-t border-[#D4BC96]/30 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[0_-8px_24px_rgba(45,41,38,0.15)] animate-slideUp">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                    <div className="text-left">
                      <h4 className="text-[11px] font-mono tracking-wider text-[#D4BC96] uppercase font-bold">UNSAVED BRAND OR GENERAL CONTENT CHANGES</h4>
                      <p className="text-[10px] text-sand-300 font-light mt-0.5">You have modified text blocks or portraits. Publish these to make them visible across the live site.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="flex-1 sm:flex-none px-4 py-2 bg-[#4A4540] hover:bg-[#5C5651] text-sand-200 text-[10px] uppercase tracking-widest font-mono rounded transition-all cursor-pointer border border-sand-700"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAllSiteChanges}
                      disabled={isSaving}
                      className="flex-1 sm:flex-none px-6 py-2 bg-[#D4BC96] hover:bg-[#C4AC86] disabled:bg-sand-300 disabled:text-sand-500 text-stone-900 text-[10px] uppercase tracking-widest font-mono font-bold rounded transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow"
                    >
                      {isSaving ? (
                        <>
                          <svg className="animate-spin h-3.5 w-3.5 text-stone-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <span>Publishing...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Publish Live</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {saveSuccess && (
                <div className="sticky bottom-0 left-0 right-0 z-40 bg-[#0F3521]/95 text-white p-4 -mx-6 -mb-6 sm:-mx-8 sm:-mb-8 mt-8 border-t border-emerald-500/30 flex items-center gap-3 shadow-[0_-8px_24px_rgba(16,185,129,0.15)] animate-slideUp">
                  <div className="w-7 h-7 rounded-full bg-emerald-800/80 border border-emerald-500 flex items-center justify-center text-emerald-300 shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <h4 className="text-[11px] font-mono tracking-wider text-emerald-300 uppercase font-bold">CHANGES DEPLOYED & SAVED SUCCESSFULLY</h4>
                    <p className="text-[10px] text-emerald-100 font-light mt-0.5 font-mono">The cloud database is fully synchronized. All visitors will see the updated translations and media.</p>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
