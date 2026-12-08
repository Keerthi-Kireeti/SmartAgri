import type { Metadata } from "next";
import "./globals.css";
import AgriSmartEntry from "@/components/agrismart-entry";

export const metadata: Metadata = {
  title: "AgriSmart AI | Precision Agriculture Intelligence Platform",
  description:
    "AgriSmart AI combines farm data, crop images, and weather intelligence to support farming decisions.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><AgriSmartEntry /></body>
    </html>
  );
}
