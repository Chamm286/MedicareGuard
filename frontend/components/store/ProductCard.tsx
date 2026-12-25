"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, ShoppingCart, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatVnd, type StoreProduct } from "@/lib/store";

export function RatingStars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            "h-3 w-3",
            value <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200",
          )}
        />
      ))}
    </span>
  );
}

export function ProductCard({ product, onAdd }: { product: StoreProduct; onAdd: (product: StoreProduct) => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const discount = product.sale_price ? Math.round((1 - product.sale_price / product.price) * 100) : 0;

  const add = async () => {
    setAdding(true);
    try {
      await onAdd(product);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5">
      <Link href={`/store/product/${product.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-slate-50">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">Không có ảnh</div>
        )}
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {discount > 0 && (
            <span className="rounded-lg bg-rose-500 px-2 py-1 text-[10px] font-bold text-white shadow-md">
              -{discount}%
            </span>
          )}
          {product.tags?.includes("bán chạy") && (
            <span className="rounded-lg bg-amber-400 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-950 shadow-sm">
              Bán chạy
            </span>
          )}
        </div>
        {product.stock <= 10 && product.stock > 0 && (
          <span className="absolute right-3 top-3 rounded-lg border border-amber-200 bg-white/95 px-2 py-1 text-[9px] font-semibold text-amber-700 shadow-sm">
            Sắp hết
          </span>
        )}
        {product.stock <= 0 && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-bold uppercase tracking-wide text-slate-600 backdrop-blur-[1px]">
            Hết hàng
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[9.5px] font-bold uppercase tracking-[0.12em] text-blue-600">{product.category}</p>
          <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-semibold text-emerald-700">Chính hãng</span>
        </div>

        <Link
          href={`/store/product/${product.slug}`}
          className="mt-1.5 line-clamp-2 min-h-[40px] font-display text-sm font-semibold leading-snug text-slate-900 transition group-hover:text-blue-700"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-center gap-1.5">
          <RatingStars rating={product.rating} />
          <span className="text-[10.5px] font-semibold text-slate-600">{product.rating.toFixed(1)}</span>
          <span className="text-slate-300">·</span>
          <span className="truncate text-[10.5px] text-slate-500">{product.brand || "Medicare"}</span>
        </div>

        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-display text-base font-extrabold text-blue-700">{formatVnd(product.effective_price)}</p>
            {product.sale_price && (
              <p className="text-[11px] text-slate-400 line-through">{formatVnd(product.price)}</p>
            )}
          </div>
          <button
            onClick={add}
            disabled={adding || product.stock <= 0}
            className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 text-[11.5px] font-semibold text-blue-700 transition hover:border-blue-600 hover:bg-blue-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Thêm ${product.name} vào giỏ`}
          >
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShoppingCart className="h-3.5 w-3.5" />}
            {product.stock <= 0 ? "Hết hàng" : adding ? "Đang thêm..." : "Thêm vào giỏ"}
          </button>
        </div>
      </div>
    </div>
  );
}
