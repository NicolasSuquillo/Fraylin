import { describe, expect, it } from "vitest";
import {
  INSTALLMENT_MONTH_OPTIONS,
  INSTALLMENT_PLAN_BPS,
  PAYPHONE_ALLOWED_BANKS,
  calculateInstallmentQuote,
  calculateTransferSavings,
  formatSurchargePercent,
  isInstallmentMonths,
  normalizeBankSearch,
} from "@/lib/installments";
import { MAX_PRICE_CENTS } from "@/lib/money";

describe("isInstallmentMonths", () => {
  it("acepta únicamente los 4 plazos habilitados por Payphone (3, 6, 9, 12)", () => {
    for (const m of [3, 6, 9, 12]) {
      expect(isInstallmentMonths(m)).toBe(true);
    }
    for (const bad of [0, -3, 1, 2, 4, 15, 18, 24, 36, 3.5, NaN, Infinity]) {
      expect(isInstallmentMonths(bad)).toBe(false);
    }
  });
});

describe("PAYPHONE_ALLOWED_BANKS", () => {
  it("expone las 22 entidades oficiales con nombres únicos y marcas válidas", () => {
    expect(PAYPHONE_ALLOWED_BANKS).toHaveLength(22);
    const names = PAYPHONE_ALLOWED_BANKS.map((bank) => bank.name);
    expect(new Set(names).size).toBe(22);
    for (const bank of PAYPHONE_ALLOWED_BANKS) {
      expect(bank.name.trim().length).toBeGreaterThan(0);
      expect(bank.brands.length).toBeGreaterThan(0);
    }
    expect(
      PAYPHONE_ALLOWED_BANKS.find((b) => b.name === "Pichincha")?.brands
    ).toEqual(["Discover", "Mastercard", "Visa"]);
    expect(
      PAYPHONE_ALLOWED_BANKS.find(
        (b) => b.name === "Banco Diners Club del Ecuador, S.A."
      )?.brands
    ).toEqual(["Diners Club International", "Discover", "Mastercard", "Visa"]);
  });

  it("normaliza búsquedas sin distinguir tildes, mayúsculas ni espacios repetidos", () => {
    expect(normalizeBankSearch("Manabí")).toBe("manabi");
    expect(normalizeBankSearch("  RUMIÑAHUI ")).toBe("ruminahui");
    expect(normalizeBankSearch("Andalucía")).toBe("andalucia");
    expect(normalizeBankSearch("banco   pichincha")).toBe("banco pichincha");
  });
});

describe("calculateInstallmentQuote", () => {
  it("calcula con precisión de centavos (ejemplo $384.99 a 3 meses con 4%)", () => {
    const quote = calculateInstallmentQuote(38499, 3);
    expect(quote).toEqual({
      months: 3,
      surchargeBps: 400,
      totalCents: 40039,
      monthlyCents: 13346,
      lastInstallmentCents: 13347,
    });
  });

  it("aplica el recargo bps correcto para los 4 plazos y acepta el tope inclusivo MAX_PRICE_CENTS", () => {
    const expectedBps: Record<number, number> = {
      3: 400,
      6: 700,
      9: 1000,
      12: 1300,
    };
    for (const months of INSTALLMENT_MONTH_OPTIONS) {
      const quote = calculateInstallmentQuote(10_000, months);
      expect(quote).not.toBeNull();
      expect(quote!.surchargeBps).toBe(expectedBps[months]);
      expect(quote!.surchargeBps).toBe(INSTALLMENT_PLAN_BPS[months]);
    }
    expect(calculateInstallmentQuote(MAX_PRICE_CENTS, 3)).not.toBeNull();
  });

  it("mantiene el invariante exacto y nunca emite cuotas nulas o negativas", () => {
    for (const cardCents of [1, 2, 10, 50, 100, 147, 148, 1379, 9999, 11300, 38499, 125000]) {
      for (const months of INSTALLMENT_MONTH_OPTIONS) {
        const quote = calculateInstallmentQuote(cardCents, months);
        if (quote == null) continue;
        expect(quote.monthlyCents).toBeGreaterThanOrEqual(1);
        expect(quote.lastInstallmentCents).toBeGreaterThanOrEqual(1);
        expect(
          quote.monthlyCents * (quote.months - 1) + quote.lastInstallmentCents
        ).toBe(quote.totalCents);
        expect(quote.totalCents).toBeGreaterThanOrEqual(cardCents);
      }
    }
    expect(calculateInstallmentQuote(1, 3)).toBeNull();
    expect(calculateInstallmentQuote(100, 12)?.lastInstallmentCents).toBeGreaterThanOrEqual(1);
  });

  it("devuelve null ante precio 0, negativo, no entero, infinito, mayor al tope o plazo inválido", () => {
    expect(calculateInstallmentQuote(0, 3)).toBeNull();
    expect(calculateInstallmentQuote(-500, 3)).toBeNull();
    expect(calculateInstallmentQuote(100.5, 3)).toBeNull();
    expect(calculateInstallmentQuote(Number.NaN, 3)).toBeNull();
    expect(calculateInstallmentQuote(Number.POSITIVE_INFINITY, 3)).toBeNull();
    expect(calculateInstallmentQuote(MAX_PRICE_CENTS + 1, 3)).toBeNull();
    expect(calculateInstallmentQuote(10000, 5)).toBeNull();
    expect(calculateInstallmentQuote(10000, 18)).toBeNull();
    expect(calculateInstallmentQuote(10000, 24)).toBeNull();
    expect(calculateInstallmentQuote(10000, 0)).toBeNull();
  });
});

describe("formatSurchargePercent", () => {
  it("formatea basis points enteros y decimales y cae a 0 % en inválidos", () => {
    expect(formatSurchargePercent(400)).toBe("4 %");
    expect(formatSurchargePercent(1300)).toBe("13 %");
    expect(formatSurchargePercent(575)).toBe("5.75 %");
    expect(formatSurchargePercent(0)).toBe("0 %");
    expect(formatSurchargePercent(-10)).toBe("0 %");
    expect(formatSurchargePercent(Number.NaN)).toBe("0 %");
    expect(formatSurchargePercent(12.5)).toBe("0 %");
  });
});

describe("calculateTransferSavings", () => {
  it("calcula ahorro real cuando transferencia < tarjeta", () => {
    expect(calculateTransferSavings(38499, 34999)).toEqual({
      hasDual: true,
      effectiveTransferCents: 34999,
      savingsCents: 3500,
      discountPct: 9,
    });
  });

  it("maneja ahorros pequeños donde discountPct redondea a 0 sin romper hasDual", () => {
    expect(calculateTransferSavings(100000, 99999)).toEqual({
      hasDual: true,
      effectiveTransferCents: 99999,
      savingsCents: 1,
      discountPct: 0,
    });
  });

  it("protege contra transferCents <= 0, >= cardCents, null o inválidos", () => {
    expect(calculateTransferSavings(10000, 0)).toEqual({
      hasDual: false,
      effectiveTransferCents: 10000,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(10000, 10000)).toEqual({
      hasDual: false,
      effectiveTransferCents: 10000,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(10000, 12000)).toEqual({
      hasDual: false,
      effectiveTransferCents: 10000,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(10000, null)).toEqual({
      hasDual: false,
      effectiveTransferCents: 10000,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(10000, Number.NaN).hasDual).toBe(false);
    expect(calculateTransferSavings(10000, 100.5).effectiveTransferCents).toBe(10000);
    expect(calculateTransferSavings(10000, MAX_PRICE_CENTS + 1).hasDual).toBe(false);
  });

  it("maneja cardCents 0, negativo o null sin dividir para cero", () => {
    expect(calculateTransferSavings(0, 0)).toEqual({
      hasDual: false,
      effectiveTransferCents: 0,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(-1, 500)).toEqual({
      hasDual: false,
      effectiveTransferCents: null,
      savingsCents: 0,
      discountPct: 0,
    });
    expect(calculateTransferSavings(null, 500)).toEqual({
      hasDual: false,
      effectiveTransferCents: null,
      savingsCents: 0,
      discountPct: 0,
    });
  });
});
