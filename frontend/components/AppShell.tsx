"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Bot,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  ExternalLink,
  LogOut,
  Menu,
  PlayCircle,
  Radio,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Workflow,
  X,
} from "lucide-react";
import { api, useApi } from "@/lib/api";
import { clearSession, getToken, getUser, setSession, type SessionUser } from "@/lib/auth";
import { ROLE_META, allowedRolesForPath, canAccessPath, canAccessRoles, normalizeRole, roleHome } from "@/lib/access";
import { navGroups, pageTitles } from "@/lib/nav";
import { cn, firstName, relativeTime, titleCase } from "@/lib/utils";
import { formatVNTime } from "@/lib/time";
import { Avatar, Button } from "./ui";
import { CommandPalette } from "./CommandPalette";
import { DemoTour, DemoTourButton } from "./DemoTour";
import { ThemeToggle } from "./ThemeToggle";
import { ToastProvider, useToast } from "./toast";

function Brand({ collapsed, href = "/dashboard" }: { collapsed: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 px-4 py-4">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-600">
        <Shield className="h-[18px] w-[18px] text-white" strokeWidth={2.2} />
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[15px] font-semibold text-white">MedicareGuard</p>
          <p className="truncate text-[11px] text-slate-500">Trung tâm vận hành an ninh</p>
        </div>
      )}
    </Link>
  );
}

function NavBadge({ badge }: { badge: string }) {
  const styles: Record<string, string> = {
    live: "text-critical border-critical/30",
    n8n: "text-slate-400 border-white/10",
    AI: "text-slate-400 border-white/10",
  };
  return (
    <span className={cn("rounded border px-1.5 py-0.5 text-[11px] font-semibold tracking-normal", styles[badge] || "border-white/10 bg-white/5 text-slate-500")}>
      {badge === "live" ? (
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-critical" />
          {badge}
        </span>
      ) : (
        badge
      )}
    </span>
  );
}

function NotificationsMenu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { data, refetch } = useApi<any>("/notifications?limit=8&sort=created_at&order=desc", { refreshInterval: 60000 });
  const { success } = useToast();
  const notifications = data?.data || [];
  const unread = notifications.filter((item: any) => !item.read).length;

  const open = async (item: any) => {
    try {
      if (!item.read) await api(`/notifications/${item.id}`, { method: "PATCH", body: { read: true } });
    } catch {
      // non-blocking
    }
    refetch();
    onClose();
    if (item.link) router.push(item.link);
  };

  const markAll = async () => {
    const unreadItems = notifications.filter((item: any) => !item.read);
    await Promise.allSettled(unreadItems.map((item: any) => api(`/notifications/${item.id}`, { method: "PATCH", body: { read: true } })));
    refetch();
    success("Đã dọn hộp thư", `${unreadItems.length} thông báo đã được đánh dấu đã đọc.`);
  };

  return (
    <div className="absolute right-0 top-11 z-50 w-[360px] overflow-hidden rounded-lg border border-white/10 bg-surface-850/95 shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-white">Thông báo</p>
          {unread > 0 && <span className="rounded-full bg-critical/15 px-1.5 py-0.5 text-[11px] font-semibold text-critical">{unread} mới</span>}
        </div>
        {unread > 0 && (
          <button onClick={markAll} className="flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-brand-300">
            <CheckCheck className="h-3 w-3" /> Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        {notifications.length === 0 && <p className="px-4 py-10 text-center text-xs text-slate-600">Chưa có thông báo nào.</p>}
        {notifications.map((item: any) => (
          <button key={item.id} onClick={() => open(item)} className="flex w-full gap-3 border-b border-white/[0.03] px-4 py-3 text-left transition last:border-0 hover:bg-white/[0.03]">
            <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border", item.read ? "border-white/[0.06] bg-white/[0.02] text-slate-600" : "border-brand-400/25 bg-brand-500/10 text-brand-300")}>
              <Bell className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-xs", item.read ? "text-slate-400" : "font-medium text-slate-200")}>{item.title}</span>
              {item.message && <span className="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-slate-600">{item.message}</span>}
              <span className="mt-1 block text-[11px] text-slate-700">{relativeTime(item.created_at)} · {titleCase(item.type)}</span>
            </span>
            {!item.read && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />}
          </button>
        ))}
      </div>
      <Link href="/logs" onClick={onClose} className="flex items-center justify-center gap-1 border-t border-white/[0.06] bg-surface-900/40 py-2.5 text-[11px] text-slate-500 transition hover:text-brand-300">
        Xem nhật ký hoạt động <ChevronLeft className="h-3 w-3 rotate-180" />
      </Link>
    </div>
  );
}

function AccessDenied({ role, pathname }: { role: "admin" | "analyst" | "hunter" | "viewer"; pathname: string }) {
  const meta = ROLE_META[role];
  const allowed = allowedRolesForPath(pathname);
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center">
      <div className="panel w-full p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg border border-amber-400/25 bg-amber-500/10 text-amber-300">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <p className="mt-5 text-[11px] font-semibold tracking-normal text-amber-300">Kiểm soát truy cập theo vai trò</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-white">Trang này không thuộc quyền của bạn</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
          Vai trò <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", meta.tone)}>{meta.label}</span> không được phép mở đường dẫn này. Trang này dành cho {allowed.map((item) => ROLE_META[item].short).join(", ")}.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={meta.home} className="btn btn-primary h-10 px-4 text-xs">Về workspace của tôi <ChevronRight className="h-3.5 w-3.5" /></Link>
          <Link href="/reports" className="btn btn-secondary h-10 px-4 text-xs">Mở báo cáo</Link>
        </div>
      </div>
    </div>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { success } = useToast();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [clock, setClock] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const health = useApi<{ status: string }>("/health", { refreshInterval: 30000 });
  const posture = useApi<any>("/stats/overview", { refreshInterval: 60000 });
  const notifications = useApi<any>(user ? "/notifications?limit=20&sort=created_at&order=desc" : null, { refreshInterval: 60000 });
  const unread = (notifications.data?.data || []).filter((item: any) => !item.read).length;
  const role = normalizeRole(user?.role);
  const roleMeta = ROLE_META[role];
  const denied = Boolean(user) && !canAccessPath(pathname, user?.role);
  const postureData = posture.data?.data || {};
  const criticalCount = Number(postureData.critical_alerts || 0);
  const openAlertCount = Number(postureData.open_alerts || 0);
  const threatLevel = criticalCount > 0
    ? { label: "Khẩn cấp", cls: "border-red-400/35 bg-red-500/10 text-red-300", dot: "bg-red-400" }
    : openAlertCount > 0
      ? { label: "Cảnh báo", cls: "border-amber-400/35 bg-amber-500/10 text-amber-300", dot: "bg-amber-400" }
      : { label: "An toàn", cls: "border-emerald-400/35 bg-emerald-500/10 text-emerald-300", dot: "bg-emerald-400" };
  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({ ...group, items: group.items.filter((item) => canAccessRoles(user, item.roles)) }))
        .filter((group) => group.items.length > 0),
    [user],
  );

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setUser(getUser());
    setChecking(false);
    api<{ data: SessionUser }>("/auth/me")
      .then((response) => {
        setUser(response.data);
        const token = getToken();
        if (token) setSession(token, response.data);
      })
      .catch(() => {});
    const stored = window.localStorage.getItem("mg_sidebar");
    if (stored === "collapsed") setCollapsed(true);
  }, [router]);

  useEffect(() => {
    const tick = () => setClock(formatVNTime(new Date(), true));
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setNotificationsOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (mod && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleSidebar = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem("mg_sidebar", next ? "collapsed" : "expanded");
      return next;
    });
  }, []);

  const signOut = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    clearSession();
    router.replace("/login");
  };

  const current = useMemo(() => {
    const match = Object.keys(pageTitles)
      .filter((key) => pathname === key || pathname.startsWith(`${key}/`))
      .sort((a, b) => b.length - a.length)[0];
    return match ? pageTitles[match] : { title: "MedicareGuard", subtitle: "Trung tâm vận hành an ninh", icon: Shield };
  }, [pathname]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-slate-500">Đang tải…</p>
      </div>
    );
  }

  const sidebar = (
    <aside
      className={cn(
        "mg-sidebar fixed inset-y-0 left-0 z-50 flex flex-col border-r transition-all duration-300",
        collapsed ? "w-[82px]" : "w-[264px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      )}
    >
      <div className="relative">
        <Brand collapsed={collapsed} href={roleHome(user?.role)} />
        <button
          onClick={toggleSidebar}
          className="absolute -right-3 top-7 hidden h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-surface-850 text-slate-500 transition hover:text-white lg:flex"
          aria-label="Thu gọn thanh bên"
        >
          <ChevronLeft className={cn("h-3.5 w-3.5 transition-transform", collapsed && "rotate-180")} />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-1 scrollbar-thin">
        {visibleNavGroups.map((group) => (
          <div key={group.title}>
            {!collapsed && <p className="mb-1 px-2.5 text-[12px] font-medium text-slate-500">{group.title}</p>}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] transition-colors duration-100",
                      active ? "bg-white/[0.06] font-medium text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    {active && <span className="absolute -left-2.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-brand-400" />}
                    <item.icon className={cn("h-[17px] w-[17px] shrink-0 transition", active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")} />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {!collapsed && item.badge && <NavBadge badge={item.badge} />}
                    {collapsed && item.badge === "live" && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-critical" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-3 pb-3">
        {!collapsed ? (
          <div className="flex items-center gap-2 rounded-md border border-white/[0.06] px-2.5 py-2 text-[12px] text-slate-400">
            <span className={cn("h-2 w-2 rounded-full", health.data ? "bg-low" : "bg-medium")} />
            <span className="flex-1">Máy chủ API</span>
            <span className={health.data ? "text-slate-300" : "text-medium"}>{health.data ? "Trực tuyến" : "Đang kiểm tra"}</span>
          </div>
        ) : (
          <div className="flex justify-center py-2">
            <span className={cn("h-2 w-2 rounded-full", health.data ? "bg-low" : "bg-medium")} />
          </div>
        )}
      </div>

      <div className={cn("border-t border-white/[0.06] p-3", collapsed && "px-2")}>
        <Link href={canAccessPath("/settings", user?.role) ? "/settings" : roleMeta.home} className={cn("flex items-center gap-2.5 rounded-lg p-1.5 transition hover:bg-white/[0.04]", collapsed && "justify-center")}>
          <Avatar name={user?.fullName} email={user?.email} src={user?.avatarUrl} size="sm" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-medium text-slate-200">{user?.fullName || "Chuyên viên"}</p>
              <p className="truncate text-[11px] tracking-normal text-slate-600">{titleCase(user?.role) || "SOC"}</p>
            </div>
          )}
        </Link>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen text-slate-200">
      {sidebar}
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileOpen(false)} />}

      <div className={cn("transition-[padding] duration-300", collapsed ? "lg:pl-[82px]" : "lg:pl-[264px]")}>
        <header className="mg-header sticky top-0 z-30 border-b">
          <div className="flex h-14 items-center gap-3 px-4 md:px-6">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/[0.05] lg:hidden" aria-label="Mở menu">
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[13px] text-slate-500">
                <span className="hidden truncate sm:inline">MedicareGuard</span>
                <span className="hidden text-slate-600 sm:inline">/</span>
                <span className="truncate font-medium text-slate-200">{current.title}</span>
              </div>
              <p className="truncate text-[13px] font-medium text-slate-200 md:hidden">{current.title}</p>
            </div>

            <button
              onClick={() => setCommandOpen(true)}
              className="hidden h-9 w-64 items-center gap-2 rounded-md border border-white/[0.07] bg-white/[0.025] px-3 text-left text-xs text-slate-600 transition hover:border-white/[0.12] hover:bg-white/[0.04] md:flex xl:w-80"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="flex-1">Tìm cảnh báo, sự cố, IP…</span>
              <kbd className="flex items-center gap-0.5 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px]">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>
            <button onClick={() => setCommandOpen(true)} className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] md:hidden" aria-label="Tìm kiếm">
              <Search className="h-4.5 w-4.5" />
            </button>

            <span className={cn("hidden items-center gap-1.5 rounded border px-2 py-0.5 text-[12px] font-medium lg:flex", threatLevel.cls)} title={`${openAlertCount} cảnh báo mở · ${criticalCount} nghiêm trọng`}>
              <span className={cn("h-1.5 w-1.5 rounded-full", threatLevel.dot)} /> {threatLevel.label}
            </span>
            <div className="hidden items-center gap-1.5 px-1 text-[12px] text-slate-500 sm:flex mg-header-compact-hide">
                            <span className="tabular-nums">{clock || "00:00:00"} (UTC+7)</span>
            </div>
            <DemoTourButton onClick={() => setTourOpen(true)} />
            <ThemeToggle compact />
            <span className={cn("hidden items-center gap-1.5 rounded border px-2 py-0.5 text-[12px] font-medium lg:flex", roleMeta.tone)}>
              {roleMeta.label}
            </span>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setUserMenuOpen(false);
                }}
                className="relative rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-white"
                aria-label="Thông báo"
              >
                <Bell className="h-4.5 w-4.5" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-critical px-1 text-[10px] font-semibold leading-none text-white">{unread > 9 ? "9+" : unread}</span>}
              </button>
              {notificationsOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                  <NotificationsMenu onClose={() => setNotificationsOpen(false)} />
                </>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => {
                  setUserMenuOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.02] py-1 pl-1 pr-2 transition hover:bg-white/[0.05]"
              >
                <Avatar name={user?.fullName} email={user?.email} src={user?.avatarUrl} size="xs" />
                <span className="hidden text-left lg:block">
                  <span className="block max-w-[120px] truncate text-[11px] font-medium text-slate-200">{firstName(user?.fullName)}</span>
                  <span className="block text-[11px] tracking-normal text-slate-600">{titleCase(user?.role)}</span>
                </span>
                <ChevronDown className="hidden h-3 w-3 text-slate-600 lg:block" />
              </button>
              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                  <div className="absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-lg border border-white/10 bg-surface-850/95 shadow-2xl">
                    <div className="border-b border-white/[0.06] px-4 py-3">
                      <p className="truncate text-xs font-medium text-white">{user?.fullName}</p>
                      <p className="truncate text-[11px] text-slate-600">{user?.email}</p>
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded border border-brand-400/20 bg-brand-500/10 px-1.5 py-0.5 text-[11px] font-semibold tracking-normal text-brand-300">
                        <ShieldCheck className="h-2.5 w-2.5" /> {titleCase(user?.role)}
                      </p>
                    </div>
                    <div className="p-1.5">
                      {canAccessPath("/settings", user?.role) && (
                        <Link href="/settings" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition hover:bg-white/[0.04] hover:text-white">
                          <Settings className="h-3.5 w-3.5" /> Hồ sơ &amp; cài đặt
                        </Link>
                      )}
                      <Link href="/ai" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition hover:bg-white/[0.04] hover:text-white">
                        <Bot className="h-3.5 w-3.5" /> Chuyên viên AI
                      </Link>
                      {canAccessPath("/automation", user?.role) && (
                        <Link href="/automation" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition hover:bg-white/[0.04] hover:text-white">
                          <Workflow className="h-3.5 w-3.5" /> Tự động hóa
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-white/[0.06] p-1.5">
                      <button onClick={signOut} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-500 transition hover:bg-critical/10 hover:text-critical">
                        <LogOut className="h-3.5 w-3.5" /> Đăng xuất
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 lg:py-7">{denied ? <AccessDenied role={role} pathname={pathname} /> : children}</main>

        <footer className="mg-footer border-t px-4 py-4 md:px-6">
          <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>MedicareGuard SOC, phiên bản 1.0.0</span>
            <span className="flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", threatLevel.dot)} /> Mức cảnh báo hiện tại: {threatLevel.label}
            </span>
          </div>
        </footer>
        <a
          href="https://n8n.cham164.id.vn"
          target="_blank"
          rel="noreferrer"
          className="fixed bottom-4 right-4 z-30 hidden items-center gap-1.5 rounded-md border border-white/10 bg-surface-850 px-2.5 py-1.5 text-[12px] text-slate-300 transition-colors hover:text-white sm:flex"
        >
          <Workflow className="h-3.5 w-3.5" /> Mở n8n <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>

      <DemoTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} role={user?.role} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ShellInner>{children}</ShellInner>
    </ToastProvider>
  );
}
