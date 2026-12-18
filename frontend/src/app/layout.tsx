import type { Metadata } from "next";
import {
  Space_Grotesk,
  Be_Vietnam_Pro,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  display: "swap",
});

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "GEARVN Atelier — Gaming Gear Chế Tác CNC, Studio 3D & Showroom Trải Nghiệm",
  description:
    "Cửa hàng Gaming Gear cao cấp tích hợp Xưởng Tùy Chỉnh 3D, thanh toán SePay VietQR và đặt lịch trải nghiệm trực tiếp tại Showroom TP.HCM & Hà Nội.",
  icons: {
    icon: "/assets/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${spaceGrotesk.variable} ${beVietnamPro.variable} ${jetBrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#0D0D0F] text-[#F5F5F7] selection:bg-[#C7381E] selection:text-white">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
