import { MAX_PRICE_CENTS } from "@/lib/money";

/**
 * Plazos de diferido con intereses habilitados en Payphone (3, 6, 9 y 12 meses).
 * Los recargos son referenciales en basis points (ej. 400 = 4%, 1300 = 13%),
 * siguiendo la misma convención que `PAYPHONE_FEE_BPS_DEFAULT` en `money.ts`.
 */
export const INSTALLMENT_PLAN_BPS = {
  3: 400,
  6: 700,
  9: 1000,
  12: 1300,
} as const;

export type InstallmentMonths = keyof typeof INSTALLMENT_PLAN_BPS;

export const INSTALLMENT_MONTH_OPTIONS: readonly InstallmentMonths[] = [
  3, 6, 9, 12,
] as const;

export type PayphoneCardBrand =
  | "Visa"
  | "Mastercard"
  | "Diners Club International"
  | "Discover";

export interface PayphoneAllowedBank {
  name: string;
  brands: readonly PayphoneCardBrand[];
}

export const PAYPHONE_ALLOWED_BANKS: readonly PayphoneAllowedBank[] = [
  { name: "Amazonas", brands: ["Visa"] },
  { name: "Banco Comercial Manabí", brands: ["Visa"] },
  {
    name: "Banco Diners Club del Ecuador, S.A.",
    brands: ["Diners Club International", "Discover", "Mastercard", "Visa"],
  },
  { name: "Banco Pichincha (PA)", brands: ["Diners Club International"] },
  { name: "BGR", brands: ["Visa"] },
  { name: "Bolivariano", brands: ["Mastercard", "Visa"] },
  { name: "Coop Aho & Cred Educadores De Loja", brands: ["Visa"] },
  { name: "Coop Aho & Cred Grameen Amazonas", brands: ["Visa"] },
  { name: "Coop Aho & Cred Pequeña Emp. De Loja CACPE Ltda", brands: ["Visa"] },
  {
    name: "Coop de Ah y Cr Obras Públicas Fiscales de Loja",
    brands: ["Visa"],
  },
  { name: "Cooperativa Andalucía", brands: ["Visa"] },
  {
    name: "Cooperativa JEP Juventud Ecuatoriana Progresista",
    brands: ["Mastercard", "Visa"],
  },
  {
    name: "Interdin",
    brands: ["Diners Club International", "Discover", "Mastercard", "Visa"],
  },
  { name: "Internacional", brands: ["Mastercard", "Visa"] },
  { name: "Loja", brands: ["Visa"] },
  { name: "Machala", brands: ["Mastercard", "Visa"] },
  { name: "Mutualista Azuay", brands: ["Visa"] },
  { name: "Mutualista Pichincha", brands: ["Mastercard"] },
  { name: "Pichincha", brands: ["Discover", "Mastercard", "Visa"] },
  { name: "Produbanco/Promerica", brands: ["Mastercard", "Visa"] },
  { name: "Rumiñahui", brands: ["Visa"] },
  { name: "Solidario", brands: ["Visa"] },
] as const;

export function normalizeBankSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export interface InstallmentQuote {
  months: InstallmentMonths;
  /** Recargo referencial en basis points (400 = 4%). */
  surchargeBps: number;
  /** Total estimado en centavos incluyendo el recargo referencial. */
  totalCents: number;
  /** Cuota mensual estimada en centavos. */
  monthlyCents: number;
  /** Última cuota ajustada para que `(months - 1) * monthlyCents + lastInstallmentCents === totalCents`. */
  lastInstallmentCents: number;
}

export interface TransferSavings {
  hasDual: boolean;
  /** Precio seguro a mostrar para transferencia/Deuna (nunca mayor al precio con tarjeta). */
  effectiveTransferCents: number | null;
  savingsCents: number;
  discountPct: number;
}

function isSafeNonNegativeCents(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_PRICE_CENTS;
}

export function isInstallmentMonths(months: number): months is InstallmentMonths {
  return (
    Number.isInteger(months) &&
    Object.prototype.hasOwnProperty.call(INSTALLMENT_PLAN_BPS, months)
  );
}

/**
 * Calcula una estimación de cuotas diferidas sobre el precio con tarjeta (en centavos).
 * Devuelve `null` si el precio es inválido, <= 0, el plazo no está soportado o el monto
 * no permite cuotas positivas (>= 1 centavo).
 */
export function calculateInstallmentQuote(
  cardCents: number,
  months: number
): InstallmentQuote | null {
  if (!isSafeNonNegativeCents(cardCents) || cardCents === 0) return null;
  if (!isInstallmentMonths(months)) return null;

  const surchargeBps = INSTALLMENT_PLAN_BPS[months];
  const totalCents = Math.floor(
    (cardCents * (10_000 + surchargeBps) + 5_000) / 10_000
  );
  const monthlyCents = Math.floor(totalCents / months);
  const lastInstallmentCents = totalCents - monthlyCents * (months - 1);

  if (monthlyCents < 1 || lastInstallmentCents < 1) return null;

  return {
    months,
    surchargeBps,
    totalCents,
    monthlyCents,
    lastInstallmentCents,
  };
}

/**
 * Formatea basis points enteros como porcentaje legible (ej. 400 -> "4 %", 575 -> "5.75 %").
 * Si recibe valores inválidos o negativos, devuelve "0 %".
 */
export function formatSurchargePercent(surchargeBps: number): string {
  if (!Number.isInteger(surchargeBps) || surchargeBps < 0) return "0 %";
  const pct = surchargeBps / 100;
  const formatted = Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, "");
  return `${formatted} %`;
}

/**
 * Evalúa el ahorro por pago con transferencia/Deuna frente al precio con tarjeta.
 * Protege contra datos legacy donde `transferCents > cardCents`, `transferCents <= 0` o `cardCents === 0`.
 */
export function calculateTransferSavings(
  cardCents: number | null,
  transferCents: number | null
): TransferSavings {
  if (cardCents == null || !isSafeNonNegativeCents(cardCents)) {
    return {
      hasDual: false,
      effectiveTransferCents: null,
      savingsCents: 0,
      discountPct: 0,
    };
  }

  if (
    transferCents == null ||
    !isSafeNonNegativeCents(transferCents) ||
    transferCents <= 0 ||
    transferCents >= cardCents
  ) {
    return {
      hasDual: false,
      effectiveTransferCents: cardCents,
      savingsCents: 0,
      discountPct: 0,
    };
  }

  const savingsCents = cardCents - transferCents;
  const discountPct = cardCents > 0 ? Math.round((savingsCents / cardCents) * 100) : 0;

  return {
    hasDual: true,
    effectiveTransferCents: transferCents,
    savingsCents,
    discountPct,
  };
}
