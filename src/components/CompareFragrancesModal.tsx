import { X, Star, Sparkles, Clock, Wind, MapPin, ShoppingBag, Check } from "lucide-react";
import { Product } from "../types";

interface CompareFragrancesModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onRemoveProduct: (id: string) => void;
  onAddToCart: (product: Product, size: string) => void;
}

export default function CompareFragrancesModal({
  isOpen,
  onClose,
  products,
  onRemoveProduct,
  onAddToCart
}: CompareFragrancesModalProps) {
  if (!isOpen || products.length === 0) return null;

  return (
    <div className="fixed inset-0 bg-[#1C1917]/75 backdrop-blur-sm z-[9998] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white max-w-5xl w-full rounded-3xl shadow-2xl border border-stone-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-[#181512] text-white flex items-center justify-between border-b border-stone-800 shrink-0">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#D4BC96] block">
              Olfactory Comparison Studio
            </span>
            <h3 className="text-lg sm:text-xl font-serif font-semibold">
              Side-by-Side Scent Architecture ({products.length}/3)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white/10 text-stone-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Close comparison"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Comparison Table */}
        <div className="overflow-x-auto overflow-y-auto p-4 sm:p-6 flex-1">
          <div
            className="grid gap-4 min-w-[640px]"
            style={{ gridTemplateColumns: `repeat(${products.length}, minmax(0, 1fr))` }}
          >
            {products.map((p) => {
              const price = Number(p.salePrice || p.price || 0);
              const originalPrice = Number(p.price || 0);
              const defaultSize = p.variants?.[0]?.size || p.size || "Standard";

              return (
                <div
                  key={p.id}
                  className="bg-[#FAF8F5] rounded-2xl border border-stone-200 p-4 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Image & Remove */}
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-white border border-stone-200">
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => onRemoveProduct(p.id)}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 hover:bg-red-600 text-stone-700 hover:text-white flex items-center justify-center shadow transition-colors cursor-pointer"
                        title="Remove from comparison"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Title & Price */}
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#A3483B] font-semibold">
                        {p.category || "Artisanal Scent"}
                      </span>
                      <h4 className="text-base font-serif font-bold text-stone-900 mt-0.5 leading-snug">
                        {p.name}
                      </h4>
                      <p className="text-[11px] text-stone-500 line-clamp-2 mt-0.5">
                        {p.tagline}
                      </p>
                      <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-base font-bold text-stone-950 font-sans">
                          ₹{price.toLocaleString("en-IN")}
                        </span>
                        {originalPrice > price && (
                          <span className="text-xs text-stone-400 line-through">
                            ₹{originalPrice.toLocaleString("en-IN")}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-stone-500 ml-auto">
                          {p.size}
                        </span>
                      </div>
                    </div>

                    {/* Specs */}
                    <div className="space-y-2.5 pt-3 border-t border-stone-200/80 text-xs">
                      <div className="flex items-start gap-2">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-mono uppercase text-stone-400 block">Rating</span>
                          <span className="font-semibold text-stone-800">{Number(p.rating || 5).toFixed(1)} / 5.0</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#A3483B] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-mono uppercase text-stone-400 block">Longevity</span>
                          <span className="text-stone-800">{p.longevity || "8–10 hours"}</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Wind className="w-3.5 h-3.5 text-stone-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-mono uppercase text-stone-400 block">Projection</span>
                          <span className="text-stone-800">{p.projection || "Moderate to strong"}</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-mono uppercase text-stone-400 block">Origin</span>
                          <span className="text-stone-800">{p.destination || "Kannauj, India"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Olfactory Pyramid */}
                    <div className="space-y-2 pt-3 border-t border-stone-200/80 text-[11px]">
                      <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-stone-500 font-bold">
                        <Sparkles className="w-3 h-3 text-[#D4BC96]" />
                        <span>Olfactory Pyramid</span>
                      </div>
                      <div>
                        <span className="font-semibold text-stone-700">Top: </span>
                        <span className="text-stone-600">{p.notes?.top?.join(", ") || "Botanical Citrus"}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-stone-700">Heart: </span>
                        <span className="text-stone-600">{p.notes?.heart?.join(", ") || "Floral Accord"}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-stone-700">Base: </span>
                        <span className="text-stone-600">{p.notes?.base?.join(", ") || "Sandalwood & Musk"}</span>
                      </div>
                    </div>

                    {/* Key Botanicals */}
                    {Array.isArray(p.ingredients) && p.ingredients.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-1">
                        {p.ingredients.slice(0, 4).map((ing, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] text-stone-700"
                          >
                            <Check className="w-2.5 h-2.5 text-emerald-600" />
                            {ing}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* CTA */}
                  <button
                    type="button"
                    onClick={() => onAddToCart(p, defaultSize)}
                    className="w-full py-2.5 bg-[#181512] hover:bg-[#A3483B] text-white rounded-xl text-xs font-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Add {defaultSize}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
