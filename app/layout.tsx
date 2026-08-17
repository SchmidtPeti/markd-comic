import type { Metadata } from "next";
import { headers } from "next/headers";
import "@fontsource/comic-neue/400.css";
import "@fontsource/comic-neue/400-italic.css";
import "@fontsource/comic-neue/700.css";
import "@fontsource/comic-neue/700-italic.css";
import "@fontsource-variable/source-sans-3";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);
  return {
    metadataBase,
    title: "Markd Comic Maker",
    description: "A local-first workspace for turning story JSON into finished comic pages.",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: { title: "Markd Comic Maker", description: "Story JSON to finished pages.", images: [{ url: new URL("/og.png", metadataBase).toString(), width: 1739, height: 909 }] },
    twitter: { card: "summary_large_image", title: "Markd Comic Maker", description: "Story JSON to finished pages.", images: [new URL("/og.png", metadataBase).toString()] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
