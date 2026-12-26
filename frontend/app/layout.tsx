import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MedicareGuard SOC",
    template: "%s · MedicareGuard SOC",
  },
  description:
    "Trung tâm vận hành an ninh cho hệ thống y tế: theo dõi cảnh báo, xử lý sự cố và chạy quy trình phản hồi tự động bằng n8n.",
  keywords: ["SOC", "an ninh mạng", "Medicare", "phát hiện mối đe dọa", "SIEM", "n8n", "chuyên viên AI"],
  authors: [{ name: "Đội ngũ an ninh MedicareGuard" }],
  openGraph: {
    title: "MedicareGuard SOC",
    description: "Trung tâm điều hành an ninh tự động dành cho nền tảng chăm sóc sức khỏe của Medicare.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#131c20",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('mg_theme')||'dark';var r=document.documentElement;r.classList.toggle('dark',t!=='light');r.classList.toggle('theme-light',t==='light');r.style.colorScheme=t==='light'?'light':'dark';}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
