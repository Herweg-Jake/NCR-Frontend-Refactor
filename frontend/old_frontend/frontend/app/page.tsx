"use client"
import SiteHeader from "@/components/site-header"

export default function Home() {
  return (
    <div className="min-h-dvh grid grid-rows-[auto_1fr]">
      <SiteHeader />
      <iframe
        src="https://nevadacyberrange.org"
        className="w-full h-full"
        style={{ border: 0 }}
        loading="eager"
        title="Temp Landing Page"
      />
    </div>
  ) 
}