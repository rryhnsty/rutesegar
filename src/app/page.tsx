import { BatchStockTable } from "@/components/BatchStockTable";
import { HomeHero } from "@/components/HomeHero";
import { SiteChrome } from "@/components/SiteChrome";

export default function HomePage() {
  return (
    <SiteChrome>
      <main className="bg-cream">
        <HomeHero />
        <BatchStockTable />
      </main>
    </SiteChrome>
  );
}
