import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { AnalyticsProvider } from "@/components/analytics/provider";
import { ThemeProvider } from "@/components/theme-provider";

type RootLayoutProps = {
  children: ReactNode;
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} ${inter.variable}`}>
        <AnalyticsProvider />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="dreamjobtracker-theme">
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
