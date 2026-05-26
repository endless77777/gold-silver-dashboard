import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "实时黄金白银价格看板",
  description: "展示黄金、白银实时价格和近一个月价格走势的金融数据看板。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
