"use client";

import { useState } from "react";

export function SharePromoButton() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/katalog`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // silent fallback
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#333333] text-[0.73rem] font-semibold px-3.5 py-1.5 rounded-[2px] cursor-pointer focus:outline-none"
    >
      {copied ? "Tautan tersalin" : "Bagikan promo"}
    </button>
  );
}
