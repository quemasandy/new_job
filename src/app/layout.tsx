import type { Metadata } from "next";
import { Suspense } from "react";
import { Nav } from "@/components/nav";
import { QuickCaptureSlot } from "@/components/quick-capture-slot";
import { QuickCapture } from "@/components/quick-capture";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Acquisition System",
  description: "Tu búsqueda de empleo como un pipeline de ventas: decisiones, tareas y seguimiento en un solo lugar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Nav
          capture={
            <Suspense fallback={<QuickCapture strategies={[]} disabled />}>
              <QuickCaptureSlot />
            </Suspense>
          }
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
