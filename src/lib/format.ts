import type { ProductRecord } from "./types.ts";

export function roundToHundred(amount: number): number {
  return Math.round(amount / 100) * 100;
}

export function formatRupiah(amount: number): string {
  const num = Math.round(Number(amount) || 0);
  const prefix = num < 0 ? "-Rp" : "Rp";
  return prefix + Math.abs(num).toLocaleString("id-ID");
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatValidUntilWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(d);
  return `${datePart}, ${timePart} WIB`;
}

export function formatRemainingHours(sisaJam: number): string {
  if (sisaJam <= 0) {
    const lewat = Math.abs(sisaJam);
    return lewat === 0 ? "0 jam" : `-${lewat.toFixed(1)} jam`;
  }
  return `${sisaJam.toFixed(1)} jam`;
}

export function formatExpiryCountdown(
  iso: string,
  nowMs: number | null,
): { days: number; clock: string; expiredLabel: string; urgent: boolean; expired: boolean } {
  if (nowMs === null) {
    return { days: 0, clock: "--:--:--", expiredLabel: "", urgent: false, expired: false };
  }
  const targetMs = Date.parse(iso);
  if (Number.isNaN(targetMs)) {
    return { days: 0, clock: "--:--:--", expiredLabel: "", urgent: false, expired: false };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    const overSec = Math.floor(Math.abs(diffMs) / 1000);
    const overDays = Math.floor(overSec / 86400);
    const overHours = Math.floor((overSec % 86400) / 3600);
    const overMins = Math.floor((overSec % 3600) / 60);
    const expiredLabel =
      overDays > 0
        ? overHours > 0
          ? `Lewat ${overDays} hari ${overHours} jam`
          : `Lewat ${overDays} hari`
        : overHours > 0
          ? `Lewat ${overHours} jam`
          : overMins > 0
            ? `Lewat ${overMins} mnt`
            : "Lewat < 1 mnt";
    return { days: 0, clock: "00:00:00", expiredLabel, urgent: true, expired: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    days,
    clock: `${pad(hours)}:${pad(mins)}:${pad(secs)}`,
    expiredLabel: "",
    urgent: totalSec < 3600,
    expired: false,
  };
}

export function formatCountdown(
  iso: string,
  nowMs: number | null,
): { text: string; urgent: boolean; expired: boolean } {
  const detail = formatExpiryCountdown(iso, nowMs);
  if (detail.expired) {
    return { text: "00:00:00", urgent: true, expired: true };
  }
  return {
    text: detail.days > 0 ? `${detail.days} hari ${detail.clock}` : detail.clock,
    urgent: detail.urgent,
    expired: false,
  };
}

export function formatHomeRemainingTime(
  expiryAt: string,
  referenceTime: number,
): string {
  const expiryTime = Date.parse(expiryAt);
  if (!Number.isFinite(expiryTime)) return "-";
  const remainingMs = expiryTime - referenceTime;
  if (remainingMs <= 0) return "-";
  const remainingHours = Math.floor(remainingMs / 3_600_000);
  return remainingHours < 1 ? "Kurang dari 1 jam" : `${remainingHours} jam`;
}

export function recommendedWindow(sisaJam: number): string {
  if (sisaJam <= 10) return "Tayang sekarang s.d. 20.00 WIB";
  if (sisaJam <= 18) return "16.00 s.d. 21.00 WIB";
  if (sisaJam <= 30) return "17.00 s.d. 21.00 WIB";
  return "Besok pagi 07.00 s.d. 11.00 WIB";
}

export function getProductImage(
  name = "",
  category = "",
  customUrl?: string | null,
): string {
  if (customUrl && customUrl.trim()) return customUrl.trim();
  const txt = `${name} ${category}`.toLowerCase();
  if (txt.includes("croissant") || txt.includes("danish")) return "/images/croissant.jpg";
  if (txt.includes("muffin")) return "/images/muffin.jpg";
  if (txt.includes("brioche")) return "/images/brioche.jpg";
  if (txt.includes("bagel")) return "/images/bagel.jpg";
  if (txt.includes("donat") || txt.includes("donut")) return "/images/donat.jpg";
  if (txt.includes("pandan") || txt.includes("bolu")) return "/images/bolu-pandan.jpg";
  if (txt.includes("sobek") || txt.includes("keju")) return "/images/roti-sobek.jpg";
  if (txt.includes("lapis") || txt.includes("brownies")) return "/images/lapis.jpg";
  if (txt.includes("cinnamon") || txt.includes("roll")) return "/images/cinnamon.jpg";
  if (txt.includes("tawar") || txt.includes("gandum") || txt.includes("baguette")) return "/images/gandum.jpg";
  if (txt.includes("sourdough") || txt.includes("artisan")) return "/images/sourdough.jpg";
  if (txt.includes("pastry")) return "/images/croissant.jpg";
  if (txt.includes("kue")) return "/images/lapis.jpg";
  return "/images/croissant.jpg";
}

export function getProductDescription(name = "", category = ""): string {
  const txt = `${name} ${category}`.toLowerCase();
  if (txt.includes("croissant")) return "Pastry berlapis mentega yang renyah di luar dan lembut di dalam, nikmat disantap bersama kopi.";
  if (txt.includes("gandum") || txt.includes("tawar")) return "Roti tawar gandum berserat lembut, cocok untuk sarapan dan bekal sehat keluarga.";
  if (txt.includes("lapis")) return "Kue lapis legit beraroma rempah dan mentega harum dengan tekstur lembut dan kaya rasa.";
  if (txt.includes("brioche")) return "Roti brioche empuk dengan isian cokelat lembut yang pas untuk camilan sore.";
  if (txt.includes("bagel")) return "Bagel kenyal bertabur wijen panggang, cocok dinikmati polos atau dengan olesan favorit.";
  if (txt.includes("donat")) return "Donat kentang empuk dengan taburan gula halus, tetap lembut dan manis pas.";
  if (txt.includes("sourdough")) return "Roti artisan fermentasi alami berkerak renyah dengan rasa gurih khas.";
  if (txt.includes("pandan") || txt.includes("bolu")) return "Bolu gulung pandan lembut dengan olesan krim halus dan aroma pandan segar.";
  if (txt.includes("sobek") || txt.includes("keju")) return "Roti sobek manis bertabur keju panggang gurih, pas untuk dinikmati bersama.";
  if (txt.includes("muffin")) return "Muffin lembut dengan buah blueberry segar di setiap gigitan.";
  if (txt.includes("cinnamon")) return "Roti gulung kayu manis hangat dengan lapisan glasur vanilla tipis.";
  return "Dipanggang segar hari ini dengan bahan pilihan, siap diambil langsung di toko.";
}

export function buildPromoCopy(params: {
  storeName: string;
  title: string;
  product: ProductRecord;
  qty: number;
  promoPrice: number;
  discountPercent: number;
  sisaJam: number;
}): string {
  const win = recommendedWindow(params.sisaJam);
  return [
    `[${params.storeName}] ${params.title}!`,
    `Stok terbatas ${params.qty} pcs saja.`,
    `Harga spesial ${formatRupiah(params.promoPrice)} (normal ${formatRupiah(params.product.normal_price)}, hemat ${params.discountPercent}%).`,
    `Jadwal ambil: ${win}.`,
    `Pesan sebelum kehabisan dan bantu kurangi roti terbuang hari ini.`,
  ].join(" ");
}
