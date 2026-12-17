"use client";

import { useId, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CreditCard,
  Info,
  Landmark,
  Truck,
  Wrench,
} from "lucide-react";
import InstallmentInfoModal from "@/components/products/InstallmentInfoModal";
import { BUSINESS, MAX_LINE_QUANTITY, buildWhatsAppUrl } from "@/lib/constants";
import {
  INSTALLMENT_MONTH_OPTIONS,
  calculateInstallmentQuote,
  calculateTransferSavings,
  formatSurchargePercent,
  type InstallmentMonths,
  type InstallmentQuote,
} from "@/lib/installments";
import { MAX_PRICE_CENTS, formatUSD } from "@/lib/money";
import type { Product } from "@/types";

interface ProductPricingPanelProps {
  product: Product;
  /**
   * Flag de compra en línea resuelto por el padre (`priceCents != null && showOnWeb !== false`).
   * Este componente nunca re-deriva `buyable` para mantener coherencia con carrito y checkout.
   */
  buyable: boolean;
  soldOut: boolean;
  /** Cantidad seleccionada por el cliente (default 1). Escala precios, ahorro y cuotas en vivo. */
  quantity?: number;
  /** Activa layout más compacto para el modal de vista rápida. */
  compact?: boolean;
}

const TRUST_HIGHLIGHTS = [
  "Garantía Local",
  "Envíos a todo Ecuador",
  "Asesoría Especializada",
] as const;

function sanitizeQuantity(
  quantity: number | undefined,
  stock?: number | null
): number {
  if (quantity == null || !Number.isInteger(quantity) || quantity < 1) return 1;
  const cap =
    stock != null && stock > 0
      ? Math.min(stock, MAX_LINE_QUANTITY)
      : MAX_LINE_QUANTITY;
  return Math.min(quantity, cap);
}

export default function ProductPricingPanel({
  product,
  buyable,
  soldOut,
  quantity = 1,
  compact = false,
}: ProductPricingPanelProps) {
  const [selectedMonths, setSelectedMonths] = useState<InstallmentMonths>(3);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoButtonRef = useRef<HTMLButtonElement>(null);
  const infoDialogId = useId();

  const safeQty = sanitizeQuantity(quantity, product.stock);

  const unitCardCents =
    buyable &&
    product.priceCents != null &&
    Number.isInteger(product.priceCents) &&
    product.priceCents >= 0 &&
    product.priceCents <= MAX_PRICE_CENTS
      ? product.priceCents
      : null;
  const rawTransferCents = buyable ? (product.transferPriceCents ?? null) : null;
  const { hasDual, effectiveTransferCents, savingsCents, discountPct } =
    calculateTransferSavings(unitCardCents, rawTransferCents);

  const unitTransferCents = effectiveTransferCents ?? unitCardCents;
  const displayCardCents = unitCardCents != null ? unitCardCents * safeQty : null;
  const displayTransferCents =
    unitTransferCents != null ? unitTransferCents * safeQty : null;
  const displaySavingsCents = savingsCents * safeQty;

  const lowStock =
    buyable && product.stock != null && product.stock > 0 && product.stock <= 3;

  // Precalcula cotizaciones válidas por plazo sobre el total actual. Si el total supera MAX_PRICE_CENTS,
  // escala la cuota unitaria para no desmontar el simulador.
  const quotesByMonths: Partial<Record<InstallmentMonths, InstallmentQuote>> = {};
  let maxAvailableMonths: InstallmentMonths | null = null;
  if (unitCardCents != null && unitCardCents > 0 && displayCardCents != null) {
    const useTotalDirectly = displayCardCents <= MAX_PRICE_CENTS;
    const sourceCents = useTotalDirectly ? displayCardCents : unitCardCents;
    const scale = useTotalDirectly ? 1 : safeQty;

    for (const months of INSTALLMENT_MONTH_OPTIONS) {
      const q = calculateInstallmentQuote(sourceCents, months);
      if (q) {
        quotesByMonths[months] =
          scale === 1
            ? q
            : {
                ...q,
                totalCents: q.totalCents * scale,
                monthlyCents: q.monthlyCents * scale,
                lastInstallmentCents: q.lastInstallmentCents * scale,
              };
        maxAvailableMonths = months;
      }
    }
  }

  const fallbackMonths =
    INSTALLMENT_MONTH_OPTIONS.find((months) => quotesByMonths[months] != null) ??
    null;
  const activeQuote =
    quotesByMonths[selectedMonths] ??
    (fallbackMonths != null ? quotesByMonths[fallbackMonths] : undefined) ??
    null;

  const qtyText = safeQty > 1 ? ` (${safeQty} unidades)` : "";
  const financingMessage = activeQuote
    ? `Hola Fraylin, quiero cotizar por volumen o proyecto: *${product.name}*${qtyText} (Ref. ${product.id}) — referencia diferido ${activeQuote.months} meses.`
    : `Hola Fraylin, quiero cotizar por volumen o proyecto: *${product.name}*${qtyText} (Ref. ${product.id}).`;

  const financingHref = buildWhatsAppUrl(
    BUSINESS.whatsapp[0].number,
    financingMessage
  );

  return (
    <div className="space-y-3">
      {/* Barra de confianza superior */}
      <ul
        aria-label="Beneficios y respaldo Fraylin"
        className={`flex flex-wrap items-center rounded-xl border border-[#E6E1D6] bg-[#F2EFE9]/90 px-3.5 py-2.5 text-xs font-medium text-[#1F1D1A] ${
          compact ? "gap-x-3.5 gap-y-1.5" : "justify-between gap-x-4 gap-y-2"
        }`}
      >
        {TRUST_HIGHLIGHTS.map((item) => (
          <li key={item} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-700/12 text-emerald-700">
              <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>

      {/* Tarjeta principal de precios y simulador */}
      {buyable && unitCardCents != null && displayCardCents != null && displayTransferCents != null ? (
        <section
          aria-label="Opciones de precio y cuotas con tarjeta"
          className="overflow-hidden rounded-2xl border-[1.5px] border-[#C9B079] bg-white shadow-sm"
        >
          {/* Región viva accesible para anunciar cambios de cantidad o plazo */}
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {safeQty > 1
              ? `${safeQty} unidades. Con tarjeta ${formatUSD(displayCardCents)} (${formatUSD(unitCardCents)} c/u). `
              : `Con tarjeta ${formatUSD(displayCardCents)}. `}
            {hasDual
              ? `Transferencia ${formatUSD(displayTransferCents)}. Ahorras ${formatUSD(displaySavingsCents)}. `
              : `Transferencia ${formatUSD(displayTransferCents)}. `}
            {activeQuote
              ? `Cuota estimada a ${activeQuote.months} meses: ${formatUSD(activeQuote.monthlyCents)} al mes, total estimado ${formatUSD(activeQuote.totalCents)}. Diferido según banco emisor.`
              : ""}
          </p>

          {/* Comparativa superior: Con tarjeta vs Transferencia / Deuna */}
          <div
            className={`grid grid-cols-1 divide-y divide-[#E6E1D6] ${
              compact
                ? "sm:grid-cols-2 sm:divide-x sm:divide-y-0"
                : "min-[460px]:grid-cols-2 min-[460px]:divide-x min-[460px]:divide-y-0"
            }`}
          >
            {/* Columna izquierda: Con tarjeta */}
            <div className={compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"}>
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F1D1A]">
                  <CreditCard
                    className="size-3.5 shrink-0 text-[#7A6336]"
                    aria-hidden="true"
                  />
                  <span>Con tarjeta</span>
                </div>
                {maxAvailableMonths != null && (
                  <div className="rounded-lg border border-[#C9B079]/60 bg-[#1F1D1A] px-2 py-1 text-[11px] leading-tight text-[#F4F1EA]">
                    <p className="font-semibold text-[#C9B079]">
                      Hasta {maxAvailableMonths} meses
                    </p>
                    <p className="text-[11px] text-[#F4F1EA]">*Según banco</p>
                  </div>
                )}
              </div>

              <p
                className={`mt-2.5 font-bold tracking-tight text-[#7A6336] tabular-nums ${
                  compact ? "text-2xl sm:text-[1.75rem]" : "text-3xl sm:text-[2rem]"
                } leading-none`}
              >
                {formatUSD(displayCardCents)}
              </p>

              <p className="mt-2 text-xs text-[#6E6A63] tabular-nums">
                {safeQty > 1
                  ? `${formatUSD(unitCardCents)} c/u × ${safeQty} · IVA incluido`
                  : "Precio contado · IVA incluido"}
              </p>
            </div>

            {/* Columna derecha: Transferencia / Deuna */}
            <div
              className={`flex flex-col justify-between bg-[#F4F1EA]/55 ${
                compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"
              }`}
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F1D1A]">
                  <Landmark
                    className="size-3.5 shrink-0 text-[#7A6336]"
                    aria-hidden="true"
                  />
                  <span>Transferencia / Deuna</span>
                </div>
                {hasDual && (
                  <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap">
                    {discountPct > 0 ? `−${discountPct}%` : "Mejor precio"}
                  </span>
                )}
              </div>

              <div className="mt-2.5">
                <p
                  className={`font-bold tracking-tight text-[#1F1D1A] tabular-nums ${
                    compact ? "text-2xl sm:text-[1.75rem]" : "text-3xl sm:text-[2rem]"
                  } leading-none`}
                >
                  {formatUSD(displayTransferCents)}
                </p>
                <p className="mt-2 text-xs text-[#6E6A63] tabular-nums">
                  {hasDual
                    ? safeQty > 1
                      ? `Ahorras ${formatUSD(displaySavingsCents)} · ${formatUSD(unitTransferCents!)} c/u`
                      : `Ahorras ${formatUSD(displaySavingsCents)}`
                    : safeQty > 1
                      ? `${formatUSD(unitTransferCents!)} c/u · Sin recargo`
                      : "Sin recargo adicional"}
                </p>
              </div>
            </div>
          </div>

          {/* Bloque inferior: Simulador interactivo de cuotas con tarjeta */}
          {activeQuote && (
            <div
              className={`border-t border-[#E6E1D6] bg-white ${
                compact ? "space-y-3 p-3.5 sm:p-4" : "space-y-3.5 p-4 sm:p-5"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-0.5">
                  <span className="text-sm font-bold text-[#1F1D1A]">
                    Cuotas con tarjeta
                  </span>
                  <button
                    ref={infoButtonRef}
                    type="button"
                    onClick={() => setInfoOpen(true)}
                    aria-label="Ver bancos y condiciones de diferidos con Payphone"
                    aria-haspopup="dialog"
                    aria-expanded={infoOpen}
                    aria-controls={infoDialogId}
                    className="inline-flex size-11 items-center justify-center rounded-full text-[#7A6336] transition-colors hover:bg-[#F2EFE9] hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336] focus-visible:ring-offset-2"
                  >
                    <Info className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="inline-flex items-baseline gap-1 text-right">
                  <span
                    className={`font-bold tracking-tight text-[#1F1D1A] tabular-nums ${
                      compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"
                    }`}
                  >
                    {formatUSD(activeQuote.monthlyCents)}
                  </span>
                  <span className="text-xs font-medium text-[#6E6A63]">
                    / mes
                  </span>
                </p>
              </div>

              {/* Selector de plazos */}
              <div
                role="group"
                aria-label="Seleccionar plazo de cuotas en meses"
                className={`grid gap-2 ${
                  compact
                    ? "grid-cols-2 min-[420px]:grid-cols-4"
                    : "grid-cols-2 sm:grid-cols-4"
                }`}
              >
                {INSTALLMENT_MONTH_OPTIONS.map((months) => {
                  const available = Boolean(quotesByMonths[months]);
                  const active = activeQuote.months === months;
                  return (
                    <button
                      key={months}
                      type="button"
                      disabled={!available}
                      aria-pressed={active}
                      aria-label={
                        available
                          ? `${months} meses`
                          : `${months} meses, no disponible para este precio`
                      }
                      onClick={() => {
                        if (available) setSelectedMonths(months);
                      }}
                      className={`min-h-[44px] rounded-xl border px-1.5 py-2 text-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                        active
                          ? "border-[#7A6336] bg-[#C9B079]/30 font-bold text-[#1F1D1A] shadow-xs"
                          : "border-[#E6E1D6] bg-[#F4F1EA]/60 font-medium text-[#1F1D1A] hover:border-[#C9B079] hover:bg-[#F2EFE9]"
                      }`}
                    >
                      {months} meses
                    </button>
                  );
                })}
              </div>

              {/* Nota breve y clara */}
              <p className="text-xs leading-relaxed text-[#6E6A63] break-words">
                {safeQty > 1 ? `Cuota referencial (${safeQty} u. · incluye ` : "Cuota referencial (incluye "}
                <strong className="font-semibold text-[#1F1D1A]">
                  {formatSurchargePercent(activeQuote.surchargeBps)}
                </strong>{" "}
                estimado). Total en{" "}
                <strong className="font-semibold text-[#1F1D1A]">
                  {activeQuote.months} meses: {formatUSD(activeQuote.totalCents)}
                </strong>{" "}
                · Según banco emisor.
              </p>
            </div>
          )}

          {/* CTA corto de proyecto / compra por volumen */}
          <div
            className={`border-t border-[#E6E1D6] bg-[#F4F1EA]/35 ${
              compact ? "px-3.5 py-2.5 sm:px-4" : "px-4 py-3 sm:px-5"
            }`}
          >
            <a
              href={financingHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Cotizar compra por volumen o proyecto por WhatsApp (se abre en una pestaña nueva)"
              className="group inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#7A6336] transition-colors hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336] focus-visible:ring-offset-2"
            >
              <span>¿Compra por volumen o proyecto? Cotiza por WhatsApp</span>
              <ArrowRight
                className="size-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
          </div>
        </section>
      ) : (
        <section
          aria-label="Disponibilidad bajo cotización"
          className="rounded-2xl border border-[#C9B079]/70 bg-[#F4F1EA]/60 p-4 sm:p-5"
        >
          <p className="text-sm font-semibold text-[#1F1D1A]">
            Precio bajo cotización
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#6E6A63]">
            Escríbenos para calcular metraje, envío e instalación.
          </p>
        </section>
      )}

      {/* Badges de estado: stock, envío gratis e instalación gratis */}
      {(soldOut ||
        lowStock ||
        (buyable && product.stock != null && product.stock > 0 && !lowStock) ||
        product.freeShipping ||
        product.freeInstallation) && (
        <div className="flex flex-wrap items-center gap-2">
          {soldOut && (
            <span className="inline-flex items-center rounded-full bg-[#1F1D1A] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#F4F1EA] uppercase">
              Agotado
            </span>
          )}
          {lowStock && (
            <span className="inline-flex items-center rounded-full bg-[#C9B079]/35 px-2.5 py-1 text-[11px] font-bold text-[#1F1D1A]">
              ¡Últimas {product.stock} unidades!
            </span>
          )}
          {buyable && product.stock != null && product.stock > 0 && !lowStock && (
            <span className="inline-flex items-center rounded-full border border-[#E6E1D6] bg-[#F2EFE9] px-2.5 py-1 text-xs font-medium text-[#1F1D1A]">
              Stock disponible: {product.stock}
            </span>
          )}
          {product.freeShipping && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
              <Truck className="size-3.5 shrink-0" aria-hidden="true" />
              Envío gratis
            </span>
          )}
          {product.freeInstallation && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
              <Wrench className="size-3.5 shrink-0" aria-hidden="true" />
              Instalación gratis
            </span>
          )}
        </div>
      )}

      {buyable && unitCardCents != null && (
        <InstallmentInfoModal
          id={infoDialogId}
          open={infoOpen}
          onClose={() => {
            setInfoOpen(false);
            infoButtonRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
