import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Hệ thống An ninh Y tế Quốc gia — MedicareGuard SOC",
    template: "%s · MedicareGuard SOC",
  },
  description:
    "Trung tâm Điều hành An ninh Tự động bảo vệ nền tảng chăm sóc sức khỏe của Medicare bằng khả năng phát hiện theo thời gian thực, phản hồi được hỗ trợ bởi AI và tự động hóa SOAR n8n.",
  keywords: ["SOC", "an ninh mạng", "Medicare", "phát hiện mối đe dọa", "SIEM", "n8n", "chuyên viên AI"],
  authors: [{ name: "Đội ngũ an ninh MedicareGuard" }],
  openGraph: {
    title: "MedicareGuard SOC",
    description: "Trung tâm điều hành an ninh tự động dành cho nền tảng chăm sóc sức khỏe của Medicare.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#020617",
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
