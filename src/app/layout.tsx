import type { Metadata, Viewport } from "next";
import "@fontsource/fredoka/500.css";
import "@fontsource/fredoka/600.css";
import "@fontsource/fredoka/700.css";
import "@fontsource/nunito/500.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";
import "@fontsource/caveat/500.css";
import "@fontsource/caveat/700.css";
import "./globals.css";
import { RegisterSW } from "@/components/RegisterSW";


export const metadata: Metadata = {
  title: "Cozy Home",
  description: "A cozy room that keeps track of the parts of your life: deen, journaling, work, study and more.",
  appleWebApp: { capable: true, title: "Cozy Home", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
// themeColor is the first paint only: the sky keeps it (and the page behind the phone's bars) in step with the time of day.
// colorScheme "light" stops phone browsers' forced dark mode from repainting the sky and room.
export const viewport: Viewport = { themeColor: "#8FC2DE", colorScheme: "light", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
