import type { Metadata } from "next";
import "./globals.css";
import "./theme.css";
import "./theme-control.css";
import "./traceability.css";
import {ThemeProvider} from "../components/theme-provider";
import {buildThemeBootstrap} from "../lib/theme-preference";

export const metadata: Metadata = {
  title: "EcoCircuit — Closing the Loop",
  description: "Give your electronics a better next chapter. Responsible e-waste collection, transparent processing, and a circular future for Bangladesh.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script id="ecocircuit-theme-init" dangerouslySetInnerHTML={{__html:buildThemeBootstrap()}}/></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
