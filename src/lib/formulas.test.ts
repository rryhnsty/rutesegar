import { describe, expect, it } from "vitest";
import {
  calcRiskScore,
  evaluateBatchRisk,
  getRiskStatus,
} from "./formulas.ts";

describe("Rumus deterministik RuteSegar", () => {
  it("menghitung Croissant Butter dengan tepat", () => {
    const result = evaluateBatchRisk({
      hpp: 8000,
      hargaNormal: 16000,
      qty: 18,
      sisaJam: 14,
    });

    expect(result.riskScoreRounded).toBe(68.7);
    expect(result.suggestedDiscountPct).toBe(42.48);
    expect(result.promoPrice).toBe(9203);
    expect(result.isBelowHPP).toBe(false);
    expect(result.status).toBe("Kritis");
    expect(result.canDiscount).toBe(true);
  });

  it("menghitung Roti Tawar Gandum dengan tepat", () => {
    const result = evaluateBatchRisk({
      hpp: 11000,
      hargaNormal: 20000,
      qty: 10,
      sisaJam: 30,
    });

    expect(result.riskScoreRounded).toBe(31.9);
    expect(result.suggestedDiscountPct).toBe(27.75);
    expect(result.promoPrice).toBe(14450);
    expect(result.isBelowHPP).toBe(false);
    expect(result.status).toBe("Waspada");
  });

  it("menghitung Kue Lapis Legit (kasus di bawah HPP) dengan tepat", () => {
    const result = evaluateBatchRisk({
      hpp: 15000,
      hargaNormal: 25000,
      qty: 8,
      sisaJam: 8,
    });

    expect(result.riskScoreRounded).toBe(68.3);
    expect(result.suggestedDiscountPct).toBe(42.33);
    expect(result.promoPrice).toBe(14417);
    expect(result.isBelowHPP).toBe(true);
    expect(result.status).toBe("Kritis");
  });

  it("menangani kasus sisaJam <= 0 sebagai Kedaluwarsa dan melarang diskon/promo/donasi", () => {
    const zeroHours = evaluateBatchRisk({
      hpp: 10000,
      hargaNormal: 20000,
      qty: 12,
      sisaJam: 0,
    });
    const negativeHours = evaluateBatchRisk({
      hpp: 10000,
      hargaNormal: 20000,
      qty: 20,
      sisaJam: -5,
    });

    expect(zeroHours.status).toBe("Kedaluwarsa");
    expect(zeroHours.canDiscount).toBe(false);
    expect(zeroHours.canPromote).toBe(false);
    expect(zeroHours.canDonate).toBe(false);
    expect(zeroHours.suggestedDiscount).toBe(0);
    expect(zeroHours.promoPrice).toBe(20000);
    expect(zeroHours.isBelowHPP).toBe(false);

    expect(negativeHours.status).toBe("Kedaluwarsa");
    expect(negativeHours.riskScore).toBe(100);
    expect(negativeHours.canDiscount).toBe(false);
    expect(negativeHours.canPromote).toBe(false);
    expect(negativeHours.canDonate).toBe(false);
  });

  it("menangani kasus sisaJam > 48 sebagai Aman dan menjepit RiskScore ke 0", () => {
    const result = evaluateBatchRisk({
      hpp: 9000,
      hargaNormal: 18000,
      qty: 15,
      sisaJam: 72,
    });

    expect(result.status).toBe("Aman");
    expect(result.riskScore).toBe(0);
    expect(result.riskScoreRounded).toBe(0);
    expect(result.suggestedDiscountPct).toBe(15);
    expect(result.promoPrice).toBe(15300);
    expect(result.isBelowHPP).toBe(false);
  });

  it("menangani kasus qty 0 tanpa NaN dan menonaktifkan aksi promo", () => {
    expect(calcRiskScore(24, 0)).toBe(35);

    const result = evaluateBatchRisk({
      hpp: 8000,
      hargaNormal: 16000,
      qty: 0,
      sisaJam: 24,
    });

    expect(Number.isNaN(result.riskScore)).toBe(false);
    expect(result.status).toBe("Kritis");
    expect(result.canDiscount).toBe(false);
    expect(result.canPromote).toBe(false);
    expect(result.canDonate).toBe(false);
    expect(result.suggestedDiscount).toBe(0);
    expect(result.promoPrice).toBe(16000);
  });

  it("menentukan batas status dengan benar", () => {
    expect(getRiskStatus(0)).toBe("Kedaluwarsa");
    expect(getRiskStatus(24)).toBe("Kritis");
    expect(getRiskStatus(24.1)).toBe("Waspada");
    expect(getRiskStatus(48)).toBe("Waspada");
    expect(getRiskStatus(48.1)).toBe("Aman");
  });
});
