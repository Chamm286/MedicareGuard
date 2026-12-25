"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BadgeCheck,
  ChevronDown,
  Clock,
  HeartPulse,
  Headphones,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { clearStoreSession, getStoreCustomer, STORE_CATEGORIES, useCartCount, type StoreCustomer } from "@/lib/store";

const links = [
  { href: "/store", label: "Trang chủ" },
  { href: "/store/orders", label: "Đơn hàng" },
  { href: "/store/account", label: "Tài khoản" },
];

export function StoreHeader() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/store/admin");
  const count = useCartCount();
  const [customer, setCustomer] = useState<StoreCustomer | null>(null);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const sync = () => setCustomer(getStoreCustomer());
    sync();
    window.addEventListener("mg-store-auth-changed", sync);
    return () => window.removeEventListener("mg-store-auth-changed", sync);
  }, []);

  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [pathname]);

  const isActive = (href: string) =>
    pathname === href || (href !== "/store" && pathname.startsWith(href));

  return (
    <header className="relative z-50 bg-white">
      {!isAdmin && (
        <div className="bg-blue-700 text-blue-50">
          <div className="mx-auto flex min-h-9 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 text-[10.5px] sm:px-6 lg:px-8">
            <div className="flex items-center gap-4">
              <a href="tel:19001234" className="inline-flex items-center gap-1.5 font-semibold text-white transition hover:text-blue-100">
                <Phone className="h-3 w-3" /> Hotline: 1900 1234
              </a>
              <span className="hidden items-center gap-1.5 text-blue-100 sm:inline-flex">
                <MapPin className="h-3 w-3" /> Hệ thống nhà thuốc trực tuyến toàn quốc
              </span>
            </div>
            <div className="flex items-center gap-3 text-blue-100">
              <Link href="/store/orders" className="inline-flex items-center gap-1 transition hover:text-white">
                <Truck className="h-3 w-3" /> Tra cứu đơn hàng
              </Link>
              <span className="hidden h-3 w-px bg-blue-400/60 sm:block" />
              <Link href="/store#bao-ve" className="inline-flex items-center gap-1 transition hover:text-white">
                <ShieldCheck className="h-3 w-3" /> Bảo vệ bởi MedicareGuard SOC
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-[0_4px_24px_-18px_rgba(15,23,42,0.45)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-3 px-4 py-2 sm:px-6 lg:h-[74px] lg:flex-nowrap lg:gap-6 lg:px-8 lg:py-0">
          <Link href="/store" className="group flex shrink-0 items-center gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 shadow-lg shadow-blue-500/20 transition group-hover:scale-[1.03]">
              <HeartPulse className="h-5 w-5 text-white" />
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[10px] font-black leading-none text-white">+</span>
            </span>
            <span className="leading-tight">
              <span className="block font-display text-lg font-extrabold tracking-tight text-slate-900">
                Medicare <span className="text-blue-600">Store</span>
              </span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">
                {isAdmin ? "Quản trị cửa hàng" : "Nhà thuốc & thiết bị y tế"}
              </span>
            </span>
            {isAdmin && (
              <span className="hidden rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-700 sm:inline">
                Admin
              </span>
            )}
          </Link>

          {!isAdmin && (
            <form action="/store" method="get" role="search" className="hidden min-w-0 flex-1 lg:flex">
              <div className="flex h-11 w-full items-center overflow-hidden rounded-2xl border-2 border-blue-100 bg-slate-50 transition focus-within:border-blue-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-50">
                <Search className="ml-3.5 h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="search"
                  name="q"
                  aria-label="Tìm kiếm sản phẩm"
                  placeholder="Tìm sản phẩm, thương hiệu, danh mục..."
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-800 outline-none placeholder:text-slate-400"
                />
                <button type="button" onClick={(event) => event.currentTarget.form?.requestSubmit()} className="mr-1.5 h-8 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-700">
                  Tìm kiếm
                </button>
              </div>
            </form>
          )}

          <div className={cn("ml-auto flex items-center gap-2", isAdmin && "ml-auto")}>
            {isAdmin ? (
              <>
                <Link href="/store" className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700 sm:flex">
                  <ShoppingBag className="h-3.5 w-3.5" /> Về cửa hàng
                </Link>
                <Link href="/dashboard" className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-500/25">
                  <LayoutDashboard className="h-3.5 w-3.5" /> SOC
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/dashboard"
                  className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700 xl:flex"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" /> SOC
                </Link>
                <Link
                  href="/store/orders"
                  aria-label="Đơn hàng của tôi"
                  className="hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 md:flex"
                >
                  <ShoppingBag className="h-4 w-4" />
                </Link>
                {customer ? (
                  <div className="relative">
                    <button
                      onClick={() => setMenu((value) => !value)}
                      className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/50"
                      aria-expanded={menu}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                        {customer.fullName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="hidden max-w-24 truncate sm:block">{customer.fullName}</span>
                      <ChevronDown className="h-3 w-3" />
                    </button>
                    {menu && (
                      <div className="absolute right-0 top-12 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                        <div className="border-b border-slate-100 px-4 py-3">
                          <p className="truncate text-xs font-semibold text-slate-900">{customer.fullName}</p>
                          <p className="truncate text-[10px] text-slate-500">{customer.email}</p>
                        </div>
                        <Link href="/store/account" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-50">
                          <UserRound className="h-3.5 w-3.5" /> Tài khoản
                        </Link>
                        <Link href="/store/orders" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-700 hover:bg-slate-50">
                          <ShoppingBag className="h-3.5 w-3.5" /> Đơn hàng
                        </Link>
                        <button
                          onClick={() => {
                            clearStoreSession();
                            setMenu(false);
                          }}
                          className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs text-red-600 hover:bg-red-50"
                        >
                          <LogOut className="h-3.5 w-3.5" /> Đăng xuất
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    href="/store/account"
                    className="hidden h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-4 text-xs font-semibold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-700 hover:to-blue-800 sm:flex"
                  >
                    <UserRound className="h-3.5 w-3.5" /> Đăng nhập
                  </Link>
                )}
                <Link
                  href="/store/cart"
                  aria-label="Giỏ hàng"
                  className="relative flex h-10 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 text-blue-700 transition hover:border-blue-200 hover:bg-blue-100"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {count > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white shadow-sm">
                      {count}
                    </span>
                  )}
                  <div className="hidden text-left leading-tight sm:block">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-blue-500">Giỏ hàng</p>
                    <p className="text-[11px] font-bold text-blue-700">{count > 0 ? `${count} sản phẩm` : "Trống"}</p>
                  </div>
                </Link>
              </>
            )}
            <button
              onClick={() => setOpen((value) => !value)}
              aria-label="Mở menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-blue-300 md:hidden"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {!isAdmin && (
          <div className="hidden border-t border-slate-100 bg-white lg:block">
            <div className="mx-auto flex h-11 max-w-7xl items-center gap-1 px-4 sm:px-6 lg:px-8">
              <Link
                href="/store"
                className={cn(
                  "mr-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition",
                  pathname === "/store" ? "bg-blue-600 text-white shadow-sm" : "bg-blue-50 text-blue-700 hover:bg-blue-100",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Danh mục
              </Link>
              <span className="mr-1 h-4 w-px bg-slate-200" />
              {STORE_CATEGORIES.map((category) => (
                <Link
                  key={category.name}
                  href={`/store?category=${encodeURIComponent(category.name)}`}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                >
                  {category.name}
                </Link>
              ))}
              <Link href="/store#bao-ve" className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-700 transition hover:text-cyan-800">
                <ShieldCheck className="h-3.5 w-3.5" /> Mua sắm an toàn · SOC 24/7
              </Link>
            </div>
          </div>
        )}

        {!isAdmin && (
          <div className="border-t border-slate-100 bg-white px-4 py-2 lg:hidden">
            <form action="/store" method="get" role="search" className="flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 focus-within:border-blue-400 focus-within:bg-white">
              <Search className="ml-3 h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="search"
                name="q"
                aria-label="Tìm kiếm sản phẩm"
                placeholder="Tìm sản phẩm, thương hiệu..."
                className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-xs text-slate-800 outline-none placeholder:text-slate-400"
              />
              <button type="button" onClick={(event) => event.currentTarget.form?.requestSubmit()} className="mr-1 h-8 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold text-white">
                Tìm
              </button>
            </form>
          </div>
        )}

        {open && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
            {isAdmin ? (
              <>
                <Link href="/store" className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Về cửa hàng</Link>
                <Link href="/dashboard" className="block rounded-xl px-3 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50">Mở SOC</Link>
              </>
            ) : (
              <>
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "block rounded-xl px-3 py-2.5 text-sm font-medium",
                      isActive(link.href) ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="my-2 border-t border-slate-100 pt-2">
                  <p className="px-3 pb-1 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Danh mục sản phẩm</p>
                  <div className="grid grid-cols-2 gap-1">
                    {STORE_CATEGORIES.map((category) => (
                      <Link
                        key={category.name}
                        href={`/store?category=${encodeURIComponent(category.name)}`}
                        className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                      >
                        {category.name}
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <Link href="/dashboard" className="block rounded-xl px-3 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50">Mở SOC</Link>
                  {!customer && (
                    <Link href="/store/account" className="mt-1 block rounded-xl bg-blue-600 px-3 py-2.5 text-center text-sm font-semibold text-white">
                      Đăng nhập / Đăng ký
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

export function StoreFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/store/admin")) return null;

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="border-b border-slate-100 bg-slate-50/70">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            { icon: BadgeCheck, title: "100% hàng chính hãng", detail: "Cam kết nguồn gốc rõ ràng", tone: "bg-blue-50 text-blue-600" },
            { icon: Truck, title: "Miễn phí giao hàng", detail: "Cho đơn từ 500.000 ₫", tone: "bg-cyan-50 text-cyan-600" },
            { icon: RotateCcw, title: "Đổi trả 7 ngày", detail: "Hỗ trợ đổi sản phẩm lỗi", tone: "bg-emerald-50 text-emerald-600" },
            { icon: Headphones, title: "Hỗ trợ 24/7", detail: "Hotline 1900 1234 · SOC giám sát", tone: "bg-violet-50 text-violet-600" },
          ].map((item) => (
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

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link href="/store" className="flex items-center gap-2.5 text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><HeartPulse className="h-4 w-4" /></span>
            <span>
              <span className="block font-display text-base font-extrabold">Medicare Store</span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Sức khỏe của bạn, an tâm mỗi ngày</span>
            </span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-500">
            Cửa hàng thiết bị y tế và chăm sóc sức khỏe thuộc hệ sinh thái MedicareGuard. Mọi giao dịch được bảo vệ bởi SOC, phát hiện gian lận thời gian thực và tự động hóa n8n.
          </p>
          <div className="mt-4 space-y-1.5 text-xs text-slate-600">
            <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-blue-600" /> Hotline đặt hàng: <span className="font-semibold text-slate-900">1900 1234</span></p>
            <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5 text-blue-600" /> Hỗ trợ trực tuyến 24/7 · Giao hàng toàn quốc</p>
            <p className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-cyan-600" /> Giám sát gian lận bởi MedicareGuard SOC</p>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Danh mục sản phẩm</p>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            {STORE_CATEGORIES.map((category) => (
              <Link key={category.name} href={`/store?category=${encodeURIComponent(category.name)}`} className="block transition hover:text-blue-700">
                {category.name}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Hỗ trợ khách hàng</p>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <Link href="/store/orders" className="block transition hover:text-blue-700">Tra cứu đơn hàng</Link>
            <Link href="/store/cart" className="block transition hover:text-blue-700">Giỏ hàng</Link>
            <Link href="/store/account" className="block transition hover:text-blue-700">Tài khoản khách hàng</Link>
            <Link href="/store#bao-ve" className="block transition hover:text-blue-700">Bảo vệ giao dịch</Link>
            <Link href="/store/admin" className="block transition hover:text-blue-700">Quản trị cửa hàng</Link>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Thanh toán &amp; bảo mật</p>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <p className="flex items-center gap-2"><BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> COD, chuyển khoản, thẻ, SePay QR</p>
            <p className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-cyan-600" /> Giao dịch mô phỏng an toàn</p>
            <p className="flex items-center gap-2"><LayoutDashboard className="h-3.5 w-3.5 text-blue-600" /> Hệ thống SOC &amp; n8n SOAR</p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 py-4">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-center text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:text-left lg:px-8">
          <p>© 2026 MedicareGuard · Medicare Store. Bản demo phục vụ học tập.</p>
          <p>Thanh toán mô phỏng · Không thực hiện giao dịch thật</p>
        </div>
      </div>
    </footer>
  );
}
