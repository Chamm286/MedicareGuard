"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, HeartPulse, Loader2, ShieldCheck } from "lucide-react";
import { API_URL, api } from "@/lib/api";
import { titleCase } from "@/lib/utils";
import { getUser, setSession, isAuthenticated } from "@/lib/auth";
import { roleHome } from "@/lib/access";

const DEMO_ACCOUNTS = [
  { role: "Administrator", email: "admin@medicareguard.io", password: "Admin@123" },
  { role: "SOC Analyst", email: "analyst@medicareguard.io", password: "Analyst@123" },
  { role: "Threat Hunter", email: "hunter@medicareguard.io", password: "Hunter@123" },
  { role: "Viewer", email: "viewer@medicareguard.io", password: "Viewer@123" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@medicareguard.io");
  const [password, setPassword] = useState("Admin@123");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endpointCount, setEndpointCount] = useState(537);

  useEffect(() => {
    if (isAuthenticated()) router.replace(roleHome(getUser()?.role));
    fetch(`${API_URL}/_meta/endpoints`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => data?.total && setEndpointCount(data.total))
      .catch(() => {});
  }, [router]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ token: string; user: any }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      setSession(result.token, result.user);
      router.push(roleHome(result.user?.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đăng nhập");
      setLoading(false);
    }
  };

  const useDemo = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
  };

  return (
    <main className="min-h-screen bg-surface-900">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        <section className="hidden flex-col justify-between border-r border-white/[0.06] bg-surface-950 px-14 py-12 lg:flex">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-600">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div className="leading-tight">
              <p className="text-base font-semibold text-white">MedicareGuard</p>
              <p className="text-xs text-slate-500">Trung tâm vận hành an ninh</p>
            </div>
          </div>

          <div className="max-w-[34rem]">
            <h1 className="text-[34px] font-semibold leading-[1.2] text-white">
              Theo dõi cảnh báo, điều tra sự cố và chạy quy trình phản hồi cho hệ thống y tế.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-400">
              Dữ liệu từ cổng bệnh nhân, cửa hàng và hạ tầng được gom về một chỗ. Khi có dấu hiệu tấn công, các
              quy trình n8n chặn IP, mở ticket và báo cho người trực.
            </p>

            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-white/[0.08] pt-6">
              <div>
                <dt className="text-xs text-slate-500">Quy trình n8n</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-white">15</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">API endpoint</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-white">{endpointCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Vai trò</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-white">{DEMO_ACCOUNTS.length}</dd>
              </div>
            </dl>
          </div>

          <p className="text-xs text-slate-600">Bản demo. Dữ liệu bệnh nhân và giao dịch đều là dữ liệu mẫu.</p>
        </section>

        <section className="flex items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-[400px]">
            <div className="mb-8 flex items-center gap-2.5 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-600">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <p className="text-base font-semibold text-white">MedicareGuard</p>
            </div>

            <h2 className="text-2xl font-semibold text-white">Đăng nhập</h2>
            <p className="mt-1.5 text-sm text-slate-400">Dùng email công việc của bạn hoặc chọn một tài khoản demo bên dưới.</p>

            <form onSubmit={submit} className="mt-7 space-y-4">
              <div>
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="input h-10"
                  placeholder="analyst@medicareguard.io"
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="password">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input h-10 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-300"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-md border border-critical/30 bg-critical/[0.08] px-3 py-2.5 text-sm text-red-200">
                  {error}
                </p>
              )}

              <button type="submit" disabled={loading} className="btn btn-primary h-10 w-full">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? "Đang đăng nhập…" : "Đăng nhập"}
              </button>
            </form>

            <div className="mt-8">
              <p className="text-sm font-medium text-slate-300">Tài khoản demo</p>
              <p className="mt-0.5 text-xs text-slate-500">Bấm một dòng để điền sẵn email và mật khẩu.</p>
              <div className="mt-3 divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.08]">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.role}
                    type="button"
                    onClick={() => useDemo(account)}
                    className={
                      "flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04] " +
                      (email === account.email ? "bg-white/[0.04]" : "")
                    }
                  >
                    <span className="text-sm text-slate-200">{titleCase(account.role)}</span>
                    <span className="truncate text-xs text-slate-500">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>

            <Link
              href="/portal"
              className="mt-6 flex items-center justify-between gap-3 rounded-md border border-white/[0.08] px-3 py-2.5 text-sm text-slate-300 transition-colors hover:border-white/[0.16] hover:text-white"
            >
              <span className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-brand-300" />
                Mở cổng bệnh nhân (demo)
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500" />
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
