import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard | Traffic & Search",
  robots: { index: false, follow: false },
};

export default function TrafficLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
