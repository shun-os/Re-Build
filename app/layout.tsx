import type { Metadata } from "next";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "SafeLink",
  description: "避難所をめぐってスタンプを集め、集めた情報が災害時の道しるべになるアプリ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased">
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
