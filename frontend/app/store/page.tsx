"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Headphones,
  HeartPulse,
  PackageCheck,
  Percent,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Truck,
  Workflow,
} from "lucide-react";
import { ProductCard, RatingStars } from "@/components/store/ProductCard";
import { useToast } from "@/components/toast";
import { useDebounced } from "@/lib/api";
import { cn } from "@/lib/utils";
import { STORE_CATEGORIES, storeFetch, useStoreCart, type StoreProduct } from "@/lib/store";

type Category = { category: string; total: number; from_price: number };

const CATEGORY_ICONS: Record<string, { icon: typeof Activity; tone: string }> = {
  "Thiết bị đo": { icon: Activity, tone: "bg-blue-50 text-blue-600" },
  "Thiết bị hỗ trợ": { icon: HeartPulse, tone: "bg-violet-50 text-violet-600" },
  "Sức khỏe hô hấp": { icon: Stethoscope, tone: "bg-cyan-50 text-cyan-600" },
  "Vật tư y tế": { icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-600" },
  "Thực phẩm bổ sung": { icon: Sparkles, tone: "bg-amber-50 text-amber-600" },
  "Chăm sóc vết thương": { icon: PackageCheck, tone: "bg-rose-50 text-rose-600" },
};

const TRUST_ITEMS = [
  { icon: BadgeCheck, title: "100% chính hãng", detail: "Nguồn gốc rõ ràng", tone: "bg-blue-50 text-blue-600" },
  { icon: Truck, title: "Miễn phí giao hàng", detail: "Đơn từ 500.000 ₫", tone: "bg-cyan-50 text-cyan-600" },
  { icon: RotateCcw, title: "Đổi trả trong 7 ngày", detail: "Hỗ trợ sản phẩm lỗi", tone: "bg-emerald-50 text-emerald-600" },
  { icon: Headphones, title: "Tư vấn & hỗ trợ 24/7", detail: "Hotline 1900 1234", tone: "bg-violet-50 text-violet-600" },
];

function StoreHomeContent() {
  const searchParams = useSearchParams();
  const { success, error: toastError } = useToast();
  const { addItem } = useStoreCart();
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [sort, setSort] = useState("rating");
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const query = useDebounced(search, 350);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const nextQuery = searchParams.get("q") || "";
    const nextCategory = searchParams.get("category") || "";
    setSearch((current) => (current === nextQuery ? current : nextQuery));
    setCategory((current) => (current === nextCategory ? current : nextCategory));
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (category) params.set("category", category);
      if (sort) params.set("sort", sort);
      params.set("limit", "24");
      const [productResponse, categoryResponse] = await Promise.all([
        storeFetch<{ data: StoreProduct[] }>(`/products?${params.toString()}`),
        storeFetch<{ data: Category[] }>("/categories"),
      ]);
      setProducts(productResponse.data);
      setCategories(categoryResponse.data);
    } catch (err) {
      toastError("Không thể tải cửa hàng", err instanceof Error ? err.message : "Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, [query, category, sort, toastError]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (product: StoreProduct) => {
    try {
      await addItem(product.id, 1);
      success("Đã thêm vào giỏ", `${product.name} đã được thêm vào giỏ hàng.`);
    } catch (err) {
      toastError("Không thể thêm vào giỏ", err instanceof Error ? err.message : "Vui lòng thử lại.");
    }
  };

  const totalProducts = useMemo(() => categories.reduce((sum, item) => sum + item.total, 0), [categories]);

  const categoryTiles = useMemo(() => {
    const names = [
      ...STORE_CATEGORIES.map((item) => item.name),
      ...categories.map((item) => item.category).filter((name) => !STORE_CATEGORIES.some((entry) => entry.name === name)),
    ];
    return names.map((name) => {
      const apiItem = categories.find((item) => item.category === name);
      const meta = STORE_CATEGORIES.find((item) => item.name === name);
      return { name, total: apiItem?.total ?? 0, description: meta?.description || "Sản phẩm chăm sóc sức khỏe" };
    });
  }, [categories]);

  const chooseCategory = (name: string) => {
    setCategory(name);
    window.requestAnimationFrame(() => {
      document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="min-h-screen bg-slate-50/70">
      <section className="border-b border-blue-100/70 bg-gradient-to-br from-blue-50 via-white to-cyan-50/60">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="grid gap-5 lg:grid-cols-[1.55fr_0.85fr]">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-600 p-6 text-white shadow-xl shadow-blue-900/15 sm:p-8 lg:p-10">
              <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-cyan-300/20 blur-3xl" />
              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-50 backdrop-blur">
                  <Sparkles className="h-3 w-3" /> Nhà thuốc trực tuyến · Bảo vệ 24/7
                </span>
                <h1 className="mt-5 max-w-2xl font-display text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-4xl lg:text-[44px]">
                  Chăm sóc sức khỏe gia đình, <span className="text-cyan-200">an tâm mỗi ngày.</span>
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-blue-50/90">
                  Thiết bị y tế và vật tư chăm sóc sức khỏe chính hãng từ các thương hiệu uy tín. Mỗi đơn hàng đều được MedicareGuard SOC giám sát gian lận theo thời gian thực và tự động hóa bằng n8n.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#products"
                    className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-sm font-bold text-blue-700 shadow-lg shadow-blue-950/15 transition hover:bg-blue-50"
                  >
                    Mua sắm ngay <ArrowRight className="h-4 w-4" />
                  </a>
                  <Link
                    href="/store/orders"
                    className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Tra cứu đơn hàng
                  </Link>
                </div>
                <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-medium text-blue-50/90">
                  <span className="flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5 text-cyan-200" /> Hàng chính hãng</span>
                  <span className="flex items-center gap-1.5"><Truck className="h-3.5 w-3.5 text-cyan-200" /> Miễn phí giao từ 500.000 ₫</span>
                  <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-cyan-200" /> Chống gian lận thời gian thực</span>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              <div className="relative overflow-hidden rounded-3xl border border-blue-100 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">Gói chăm sóc tại nhà</p>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-900">Thiết bị đo chính hãng</h2>
                    <p className="mt-1 text-[11px] text-slate-500">Omron · Roche · 3M · Contec</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-600">
                    <Percent className="h-3 w-3" /> Đến 16%
                  </span>
                </div>
                <Link href="/store/product/may-do-huyet-ap-omron-hem-7000" className="mt-4 flex items-center gap-3 rounded-2xl bg-blue-50/80 p-3 transition hover:bg-blue-50">
                  <img src="/products/may-do-huyet-ap.jpg" alt="Máy đo huyết áp Omron HEM-7000" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900">Máy đo huyết áp Omron HEM-7000</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <RatingStars rating={4.8} />
                      <span className="text-[10px] text-slate-500">4.8</span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <p className="font-display text-sm font-extrabold text-blue-700">1.590.000 ₫</p>
                      <p className="text-[10px] text-slate-400 line-through">1.890.000 ₫</p>
                    </div>
                  </div>
                </Link>
                <Link href="#products" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 transition hover:text-blue-800">
                  Khám phá tất cả sản phẩm <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Truck className="h-4 w-4" /></span>
                  <p className="mt-3 text-xs font-bold text-slate-900">Giao nhanh 2–4 ngày</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">Miễn phí đơn từ 500K</p>
                </div>
                <div className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600"><ShieldCheck className="h-4 w-4" /></span>
                  <p className="mt-3 text-xs font-bold text-slate-900">SOC bảo vệ 24/7</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">Phát hiện gian lận n8n</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_ITEMS.map((item) => (
              <div key={item.title} className="flex items-center gap-3">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl", item.tone)}>
                  <item.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">Danh mục sản phẩm</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">Mua sắm theo nhu cầu</h2>
          </div>
          <p className="text-xs text-slate-500">
            {totalProducts ? `${totalProducts} sản phẩm đang có sẵn` : "Sản phẩm chính hãng, sẵn kho"} · Bảo vệ bởi SOC
          </p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categoryTiles.map((tile) => {
            const meta = CATEGORY_ICONS[tile.name] || { icon: PackageCheck, tone: "bg-blue-50 text-blue-600" };
            const Icon = meta.icon;
            return (
              <button
                key={tile.name}
                onClick={() => chooseCategory(tile.name)}
                className={cn(
                  "group rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md",
                  category === tile.name ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200",
                )}
              >
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-2xl transition group-hover:scale-105", meta.tone)}>
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-bold text-slate-900 transition group-hover:text-blue-700">{tile.name}</p>
                <p className="mt-0.5 line-clamp-2 min-h-[28px] text-[10px] leading-relaxed text-slate-500">{tile.description}</p>
                <p className="mt-2 text-[10px] font-semibold text-blue-600">{tile.total > 0 ? `${tile.total} sản phẩm` : "Xem ngay"}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section id="products" className="mx-auto max-w-7xl scroll-mt-32 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">Sản phẩm nổi bật</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">Chăm sóc sức khỏe chủ động</h2>
            <p className="mt-1 text-sm text-slate-500">Thiết bị y tế gia đình, vật tư và thực phẩm bổ sung được chọn lọc.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm thiết bị, thương hiệu..."
                aria-label="Tìm sản phẩm trong cửa hàng"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-64"
              />
            </div>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sắp xếp sản phẩm"
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-44"
            >
              <option value="rating">Đánh giá cao</option>
              <option value="newest">Mới nhất</option>
              <option value="price_asc">Giá thấp đến cao</option>
              <option value="price_desc">Giá cao đến thấp</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setCategory("")}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition",
              !category
                ? "border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-500/20"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700",
            )}
          >
            Tất cả
          </button>
          {categories.map((item) => (
            <button
              key={item.category}
              onClick={() => setCategory(item.category)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition",
                category === item.category
                  ? "border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700",
              )}
            >
              {item.category} <span className="ml-1 text-[10px] opacity-70">{item.total}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-[330px] animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : products.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={add} />
            ))}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white py-16 text-center shadow-sm">
            <Stethoscope className="h-10 w-10 text-slate-300" />
            <p className="text-sm font-medium text-slate-600">Không tìm thấy sản phẩm phù hợp.</p>
            <button
              onClick={() => {
                setSearch("");
                setCategory("");
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
            >
              Xóa bộ lọc
            </button>
          </div>
        )}
      </section>

      <section id="bao-ve" className="mx-auto max-w-7xl scroll-mt-32 px-4 pb-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-cyan-50 p-6 shadow-sm sm:p-8">
            <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-blue-200/30 blur-3xl" />
            <div className="relative">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                <CreditCard className="h-3.5 w-3.5" /> Thanh toán linh hoạt
              </p>
              <h3 className="mt-2 max-w-md font-display text-xl font-bold text-slate-900">Mua sắm tiện lợi, thanh toán an tâm</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                Hỗ trợ thanh toán khi nhận hàng (COD), chuyển khoản ngân hàng, thẻ tín dụng mô phỏng và SePay QR. Đơn từ 500.000 ₫ được miễn phí giao hàng toàn quốc.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  { icon: Truck, label: "Miễn phí giao từ 500K" },
                  { icon: Percent, label: "Mã MEDICARE10 · VIP20" },
                  { icon: Clock, label: "Giao hàng 2–4 ngày" },
                  { icon: RotateCcw, label: "Đổi trả 7 ngày" },
                ].map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm">
                    <item.icon className="h-3.5 w-3.5 text-blue-600" /> {item.label}
                  </span>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/store/cart" className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-500/20 transition hover:bg-blue-700">
                  <ShoppingBag className="h-3.5 w-3.5" /> Thử quy trình thanh toán <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link href="/store/orders" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700">
                  Theo dõi đơn hàng
                </Link>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 p-6 text-white shadow-xl shadow-slate-900/10 sm:p-8">
            <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-cyan-500/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-10 h-44 w-44 rounded-full bg-blue-500/10 blur-3xl" />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/10 text-cyan-300"><ShieldCheck className="h-4 w-4" /></span>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-300">MedicareGuard SOC</p>
                  <h3 className="font-display text-base font-bold text-white">Mỗi đơn hàng là một sự kiện an ninh</h3>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Hệ thống ghi nhận IP thực qua Cloudflare, đối chiếu quốc gia giao hàng, chấm điểm rủi ro và tự động mở cảnh báo SOC. Quy trình n8n với AI Agent sẽ đánh giá và phản hồi trước khi đơn được xử lý.
              </p>
              <div className="mt-4 space-y-2.5">
                {[
                  { icon: Activity, title: "Chấm điểm rủi ro", detail: "IP, quốc gia, giá trị đơn, số lượng và tốc độ đặt hàng" },
                  { icon: Workflow, title: "Cảnh báo SOC + n8n", detail: "mg-ecommerce-fraud và mg-fraud-confirmed với AI Agent" },
                  { icon: ShieldCheck, title: "Tạm giữ & xác minh", detail: "Đơn đáng ngờ được kiểm tra trước khi xác nhận xử lý" },
                ].map((step, index) => (
                  <div key={step.title} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-300"><step.icon className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-white"><span className="mr-1.5 font-mono text-cyan-300">0{index + 1}</span>{step.title}</p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">{step.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[10px] leading-relaxed text-amber-200">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Gợi ý demo: chọn thanh toán thẻ với đơn từ 3.000.000 ₫ để kích hoạt cảnh báo gian lận và xem quy trình xử lý trong Quản trị cửa hàng.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function StoreHomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="h-96 animate-pulse rounded-3xl bg-slate-100" />
        </div>
      }
    >
      <StoreHomeContent />
    </Suspense>
  );
}
