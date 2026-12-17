"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CreditCard,
  Info,
  Landmark,
  Loader2,
  Lock,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wrench,
} from "lucide-react";
import SafeImage from "@/components/ui/SafeImage";
import { useCart } from "@/components/cart/CartProvider";
import SuccessConfetti from "@/components/checkout/SuccessConfetti";
import InstallmentInfoModal from "@/components/products/InstallmentInfoModal";
import { BUSINESS, buildWhatsAppUrl } from "@/lib/constants";
import type { ShippingZonePrice, TransferSettings } from "@/lib/pricing";
import {
  validateCheckoutCustomer,
  type CheckoutFieldErrors,
} from "@/lib/checkout-validation";
import { computeTaxBreakdown, formatUSD } from "@/lib/money";
import type { CartItem, CheckoutCustomer, PaymentMethod } from "@/types";

const inputBase =
  "min-h-11 w-full rounded-xl border bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#1F1D1A] placeholder:text-[#6E6A63] transition-colors focus:outline-none focus:ring-2";
const inputClass = `${inputBase} border-[#E2DDD3] focus:border-[#7A6336] focus:ring-[#C9B079]/35`;
const inputErrorClass = `${inputBase} border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-400/30`;

const PAYPHONE_JS =
  "https://cdn.payphonetodoesposible.com/box/v2.0/payphone-payment-box.js";
const PAYPHONE_CSS =
  "https://cdn.payphonetodoesposible.com/box/v2.0/payphone-payment-box.css";

declare global {
  interface Window {
    PPaymentButtonBox?: new (config: Record<string, unknown>) => {
      render(elementId: string): void;
    };
  }
}

interface CheckoutClientProps {
  payphoneToken: string;
  payphoneStoreId: string;
  shippingZones: ShippingZonePrice[];
  installationCents: number;
  installationTransferCents: number;
  shippingEnabled: boolean;
  installationEnabled: boolean;
  shippingDescription: string;
  installationDescription: string;
  transfer: TransferSettings;
}

interface OrderResult {
  orderId: string;
  clientTransactionId: string;
  paymentMethod: PaymentMethod;
  totalCents: number;
  subtotalCents: number;
  taxCents: number;
  shippingCents: number;
  installationCents: number;
  shippingZoneLabel: string | null;
}

interface OrderCartSnapshotFlags {
  allFreeShipping: boolean;
  allFreeInstallation: boolean;
  freeShippingCount: number;
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function buildTransferMessage(
  order: OrderResult,
  items: CartItem[],
  customer: CheckoutCustomer
): string {
  const lines = items.map((item) => {
    const unitCents = item.transferPriceCents ?? item.priceCents;
    return `• ${item.quantity} × ${item.name} — ${formatUSD(unitCents * item.quantity)}`;
  });
  const extraLines: string[] = [];
  if (order.shippingCents > 0) {
    extraLines.push(
      `Envío (${order.shippingZoneLabel}): ${formatUSD(order.shippingCents)}`
    );
  } else if (order.shippingZoneLabel) {
    extraLines.push(`Envío (${order.shippingZoneLabel}): Gratis`);
  }
  if (order.installationCents > 0) {
    extraLines.push(`Instalación: ${formatUSD(order.installationCents)}`);
  }
  return [
    `Hola, quiero pagar mi pedido ${order.clientTransactionId} por transferencia o Deuna.`,
    "",
    ...lines,
    "",
    ...extraLines,
    `Total: ${formatUSD(order.totalCents)}`,
    `Nombre: ${customer.name}`,
    `Entrega: ${customer.address}`,
    "",
    "Adjunto el comprobante de pago a continuación.",
  ].join("\n");
}

function CheckoutTopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E1D6] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <Link
          href="/"
          aria-label="Fraylin Acabados — Ir al inicio"
          className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
        >
          <Image
            src="/logotipo.png"
            alt=""
            width={36}
            height={36}
            className="size-9 rounded-lg border border-[#E6E1D6] object-cover"
            priority
          />
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-[0.18em] text-[#7A6336] uppercase">
              FRAYLIN
            </span>
            <span className="hidden text-[10px] font-medium tracking-[0.12em] text-[#6E6A63] uppercase sm:block">
              Acabados arquitectónicos
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-4">
          <span className="hidden items-center gap-1.5 text-xs font-medium text-[#6E6A63] sm:inline-flex">
            <Lock className="size-3.5 text-[#7A6336]" aria-hidden="true" />
            Checkout seguro
          </span>
          <Link
            href="/catalogo"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F1D1A] transition-colors hover:border-[#C9B079] hover:bg-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Catálogo</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

function TransferInfo({ transfer }: { transfer: TransferSettings }) {
  const rows: [string, string][] = [
    ["Banco", transfer.bankName],
    ["Tipo de cuenta", transfer.accountType],
    ["Número de cuenta", transfer.accountNumber],
    ["Titular", transfer.accountHolder],
    ["Cédula / RUC", transfer.accountId],
  ].filter(([, value]) => value.trim().length > 0) as [string, string][];

  return (
    <div className="flex flex-col gap-3.5 rounded-xl border border-[#E6E1D6] bg-[#F4F1EA]/60 p-4">
      {transfer.qrImageUrl && (
        <div className="relative mx-auto size-36 overflow-hidden rounded-xl border border-[#E6E1D6] bg-white p-1.5">
          <SafeImage
            src={transfer.qrImageUrl}
            alt="Código QR de Deuna"
            fill
            className="object-contain"
            sizes="144px"
          />
        </div>
      )}
      {rows.length > 0 && (
        <dl className="divide-y divide-[#E6E1D6]/70 text-sm">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0"
            >
              <dt className="text-xs text-[#6E6A63]">{label}</dt>
              <dd className="text-right text-xs font-semibold text-[#1F1D1A]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {transfer.instructions && (
        <p className="text-xs leading-relaxed text-[#6E6A63]">
          {transfer.instructions}
        </p>
      )}
      <p className="rounded-lg border border-[#C9B079]/50 bg-white px-3 py-2 text-xs text-[#6E6A63]">
        Usa únicamente estos datos. Verificamos tu comprobante manualmente antes
        de despachar; no se realizan cobros automáticos.
      </p>
    </div>
  );
}

interface SummaryPanelProps {
  summaryItems: CartItem[];
  summaryCount: number;
  displayTotal: number;
  displaySubtotal: number;
  displayShippingCents: number;
  displayInstallationCents: number;
  includedTaxCents: number;
  allFreeShipping: boolean;
  allFreeInstallation: boolean;
  shippingEnabled: boolean;
  freeShippingCount: number;
  order: { shippingZoneLabel: string | null } | null;
  selectedZoneLabel: string;
  isTransfer: boolean;
  transferSavingsCents: number;
}

function SummaryPanel({
  summaryItems,
  summaryCount,
  displayTotal,
  displaySubtotal,
  displayShippingCents,
  displayInstallationCents,
  includedTaxCents,
  allFreeShipping,
  allFreeInstallation,
  shippingEnabled,
  freeShippingCount,
  order,
  selectedZoneLabel,
  isTransfer,
  transferSavingsCents,
}: SummaryPanelProps) {
  const lineCents = (item: CartItem) =>
    isTransfer ? (item.transferPriceCents ?? item.priceCents) : item.priceCents;

  return (
    <div className="space-y-5">
      {/* Lista de productos estilo Gymshark/Shopify con badge circular de cantidad */}
      <ul
        aria-label="Productos en tu pedido"
        className="max-h-[42vh] space-y-4 overflow-y-auto pt-2 pr-3"
      >
        {summaryItems.map((item) => (
          <li key={item.productId} className="flex items-center gap-3.5">
            <div className="relative size-16 shrink-0">
              <div className="relative size-16 overflow-hidden rounded-xl border border-[#E6E1D6] bg-white">
                <SafeImage
                  src={item.image}
                  alt={item.name}
                  fill
                  className="object-cover"
                  sizes="64px"
                />
              </div>
              <span
                aria-label={`${item.quantity} ${item.quantity === 1 ? "unidad" : "unidades"}`}
                className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1F1D1A] px-1 text-[11px] font-bold text-[#F4F1EA] tabular-nums shadow-xs"
              >
                {item.quantity}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-medium leading-snug text-[#1F1D1A]">
                {item.name}
              </p>
              <p className="mt-0.5 text-xs text-[#6E6A63] tabular-nums">
                {formatUSD(lineCents(item))} c/u
              </p>
            </div>

            <p className="shrink-0 text-sm font-semibold text-[#1F1D1A] tabular-nums">
              {formatUSD(lineCents(item) * item.quantity)}
            </p>
          </li>
        ))}
      </ul>

      {/* Desglose de montos */}
      <div className="space-y-2.5 border-t border-[#E6E1D6] pt-4 text-sm">
        <div className="flex items-center justify-between gap-3 text-[#6E6A63]">
          <span>
            Subtotal · {summaryCount}{" "}
            {summaryCount === 1 ? "artículo" : "artículos"}
          </span>
          <span className="font-medium text-[#1F1D1A] tabular-nums">
            {formatUSD(displaySubtotal)}
          </span>
        </div>

        {(shippingEnabled ||
          allFreeShipping ||
          freeShippingCount > 0 ||
          order) && (
          <div className="flex items-center justify-between gap-3 text-[#6E6A63]">
            <span className="min-w-0 truncate">
              Envío
              {order
                ? order.shippingZoneLabel && ` · ${order.shippingZoneLabel}`
                : !allFreeShipping && shippingEnabled && ` · ${selectedZoneLabel}`}
            </span>
            <span
              className={`shrink-0 font-medium tabular-nums ${
                displayShippingCents === 0
                  ? "font-semibold text-emerald-700"
                  : "text-[#1F1D1A]"
              }`}
            >
              {displayShippingCents > 0
                ? formatUSD(displayShippingCents)
                : "Gratis"}
            </span>
          </div>
        )}

        {(allFreeInstallation || displayInstallationCents > 0) && (
          <div className="flex items-center justify-between gap-3 text-[#6E6A63]">
            <span>Instalación</span>
            <span
              className={`shrink-0 font-medium tabular-nums ${
                displayInstallationCents === 0
                  ? "font-semibold text-emerald-700"
                  : "text-[#1F1D1A]"
              }`}
            >
              {displayInstallationCents > 0
                ? formatUSD(displayInstallationCents)
                : "Gratis"}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 text-xs text-[#6E6A63]">
          <span>IVA incluido (15%)</span>
          <span className="tabular-nums">{formatUSD(includedTaxCents)}</span>
        </div>
      </div>

      {/* Total final estilo USD $XX.XX */}
      <div className="border-t border-[#E6E1D6] pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-base font-bold text-[#1F1D1A]">Total</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs font-medium tracking-wider text-[#6E6A63] uppercase">
              USD
            </span>
            <span className="text-2xl font-bold tracking-tight text-[#1F1D1A] tabular-nums">
              {formatUSD(displayTotal)}
            </span>
          </div>
        </div>

        {!order && isTransfer && transferSavingsCents > 0 && (
          <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
            Ahorras {formatUSD(transferSavingsCents)} pagando por transferencia / Deuna
          </p>
        )}

        <p className="mt-3 text-xs text-[#6E6A63]">
          Coordinamos horario de entrega por WhatsApp al confirmar tu pago.
        </p>
      </div>
    </div>
  );
}

function ProcessingOverlay({
  step,
  method,
  totalCents,
}: {
  step: number;
  method: PaymentMethod;
  totalCents: number;
}) {
  const circumference = 2 * Math.PI * 34;
  const isDone = step >= 3;

  const steps = [
    { id: 1, label: "Verificando disponibilidad" },
    { id: 2, label: "Creando tu pedido" },
    {
      id: 3,
      label:
        method === "transferencia"
          ? "Abriendo WhatsApp"
          : "Preparando pasarela Payphone",
    },
  ];

  return (
    <div
      role="status"
      aria-live="polite"
      className="ck-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="absolute inset-0 bg-[#1F1D1A]/70 backdrop-blur-sm" />
      <div className="ck-card relative flex w-full max-w-xs flex-col items-center gap-7 rounded-3xl border border-[#E6E1D6] bg-white px-8 py-10 shadow-2xl">
        <div className="relative flex size-[84px] items-center justify-center">
          <svg
            className="absolute inset-0 size-full"
            viewBox="0 0 84 84"
            aria-hidden="true"
          >
            <circle
              cx="42"
              cy="42"
              r="35"
              fill="none"
              stroke={isDone ? "#d1fae5" : "#F2EFE9"}
              strokeWidth="5.5"
              style={{ transition: "stroke 0.4s ease" }}
            />
            <circle
              cx="42"
              cy="42"
              r="35"
              fill="none"
              stroke={isDone ? "#059669" : "#C9B079"}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={isDone ? `${circumference} 0` : "55 165"}
              className={isDone ? "" : "ck-spin"}
              style={{
                transformOrigin: "42px 42px",
                transform: "rotate(-90deg)",
                transition: isDone
                  ? "stroke-dasharray 0.55s ease, stroke 0.35s ease"
                  : undefined,
              }}
            />
          </svg>
          <div
            className={`relative z-10 flex size-11 items-center justify-center rounded-full transition-colors duration-300 ${
              isDone ? "bg-emerald-50" : "bg-[#F4F1EA]"
            }`}
          >
            {isDone ? (
              <Check className="size-5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Loader2
                className="size-5 animate-spin text-[#7A6336] motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div className="text-center">
          <p
            className="text-2xl font-bold text-[#1F1D1A] tabular-nums"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {formatUSD(totalCents)}
          </p>
          <p
            className={`mt-1.5 text-xs font-medium transition-colors duration-300 ${
              isDone ? "text-emerald-700" : "text-[#6E6A63]"
            }`}
          >
            {isDone ? "¡Pedido creado!" : "Procesando tu pedido…"}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5">
          {steps.map((s) => {
            const done = step > s.id;
            const active = step === s.id;
            const pending = step < s.id;
            return (
              <div
                key={s.id}
                className="flex items-center gap-3"
                style={pending ? { opacity: 0.35 } : undefined}
              >
                <div
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                    done
                      ? "bg-emerald-600 text-white"
                      : active
                        ? "bg-[#C9B079] text-[#1F1D1A]"
                        : "bg-[#E6E1D6]"
                  }`}
                >
                  {done ? (
                    <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
                  ) : active ? (
                    <div className="size-2 rounded-full bg-[#1F1D1A]" />
                  ) : null}
                </div>
                <span
                  className={`text-sm ${
                    active
                      ? "font-semibold text-[#1F1D1A]"
                      : "text-[#6E6A63]"
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const FIELD_ORDER: (keyof CheckoutCustomer)[] = [
  "name",
  "phone",
  "email",
  "address",
];

const FIELD_IDS: Record<keyof CheckoutCustomer, string> = {
  name: "checkout-name",
  phone: "checkout-phone",
  email: "checkout-email",
  address: "checkout-address",
};

export default function CheckoutClient({
  payphoneToken,
  payphoneStoreId,
  shippingZones,
  installationCents: INSTALLATION_CENTS,
  installationTransferCents: INSTALLATION_TRANSFER_CENTS,
  shippingEnabled,
  installationEnabled,
  shippingDescription,
  installationDescription,
  transfer,
}: CheckoutClientProps) {
  const {
    items,
    totalCents,
    transferTotalCents,
    clear,
    allFreeShipping,
    allFreeInstallation,
    freeShippingCount,
    freeInstallationCount,
  } = useCart();

  const [customer, setCustomer] = useState<CheckoutCustomer>({
    name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [method, setMethod] = useState<PaymentMethod>(
    payphoneToken ? "payphone" : "transferencia"
  );
  const [shippingZoneId, setShippingZoneId] = useState<string>(
    shippingZones[0]?.id ?? ""
  );
  const [installationRequested, setInstallationRequested] = useState(false);
  const [summaryOpenMobile, setSummaryOpenMobile] = useState(false);
  const [installmentInfoOpen, setInstallmentInfoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [processingStep, setProcessingStep] = useState(0);
  const [order, setOrder] = useState<OrderResult | null>(null);
  const [orderItems, setOrderItems] = useState<CartItem[]>([]);
  const [orderCustomer, setOrderCustomer] = useState<CheckoutCustomer | null>(
    null
  );
  const [orderFlags, setOrderFlags] = useState<OrderCartSnapshotFlags | null>(
    null
  );
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [payphoneJsReady, setPayphoneJsReady] = useState(false);

  const submitLock = useRef(false);
  const widgetRendered = useRef(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const installmentBtnRef = useRef<HTMLButtonElement>(null);
  const installmentDialogId = useId();
  const mobileSummaryId = useId();

  // Carga de hoja de estilos de Payphone sin bloquear el montaje si ya está en caché.
  useEffect(() => {
    if (!order || order.paymentMethod !== "payphone" || !payphoneToken) return;
    const existing = document.querySelector<HTMLLinkElement>(
      'link[data-payphone-css="true"]'
    );
    if (existing) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = PAYPHONE_CSS;
    link.dataset.payphoneCss = "true";
    document.head.appendChild(link);
  }, [order, payphoneToken]);

  useEffect(() => {
    if (!order || order.paymentMethod !== "payphone") return;
    if (!payphoneJsReady || !payphoneToken) return;
    if (!window.PPaymentButtonBox) return;
    if (widgetRendered.current) return;
    const host = document.getElementById("pp-button");
    if (!host) return;

    host.replaceChildren();
    try {
      new window.PPaymentButtonBox({
        token: payphoneToken,
        ...(payphoneStoreId ? { storeId: payphoneStoreId } : {}),
        clientTransactionId: order.clientTransactionId,
        amount: order.totalCents,
        // IVA incluido en todo el total: la base gravada es subtotalCents y el
        // impuesto taxCents. amountWithoutTax queda en 0 para cumplir el invariante
        // amount === amountWithTax + tax + amountWithoutTax.
        amountWithTax: order.subtotalCents,
        amountWithoutTax: 0,
        tax: order.taxCents,
        service: 0,
        tip: 0,
        currency: "USD",
        reference: `Pedido Fraylin ${order.clientTransactionId}`,
        lang: "es",
      }).render("pp-button");
      widgetRendered.current = true;
    } catch {
      widgetRendered.current = false;
    }
  }, [order, payphoneJsReady, payphoneToken, payphoneStoreId]);

  if (items.length === 0 && !order) {
    return (
      <div className="min-h-dvh bg-[#F4F1EA]">
        <CheckoutTopBar />
        <main
          id="contenido-principal"
          tabIndex={-1}
          className="mx-auto flex min-h-[75dvh] max-w-md flex-col items-center justify-center gap-6 px-4 py-16 text-center outline-none"
        >
          <div className="flex size-20 items-center justify-center rounded-full border border-[#E6E1D6] bg-white">
            <ShoppingBag className="size-8 text-[#7A6336]" aria-hidden="true" />
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[#1F1D1A]"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Tu carrito está vacío
            </h1>
            <p className="mt-2 text-sm text-[#6E6A63]">
              Agrega productos desde el catálogo para continuar con tu compra.
            </p>
          </div>
          <Link
            href="/catalogo"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1F1D1A] px-6 py-3 text-sm font-semibold text-[#F4F1EA] transition-colors hover:bg-[#7A6336]"
          >
            Explorar catálogo
          </Link>
        </main>
      </div>
    );
  }

  const updateCustomer = (field: keyof CheckoutCustomer, value: string) => {
    setCustomer((c) => ({ ...c, [field]: value }));
    setFieldErrors((errors) => {
      if (!errors[field]) return errors;
      const next = { ...errors };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    setError(null);

    const validation = validateCheckoutCustomer(customer);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    setFieldErrors({});

    submitLock.current = true;
    setSubmitting(true);
    setProcessingStep(1);
    try {
      await delay(420);
      setProcessingStep(2);

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: validation.normalized,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
          paymentMethod: method,
          ...(!allFreeShipping && { shippingZoneId }),
          ...(!allFreeInstallation && { installationRequested }),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo crear el pedido");
        requestAnimationFrame(() => errorSummaryRef.current?.focus());
        return;
      }

      const createdOrder: OrderResult = data;
      const itemsSnapshot = [...items];
      setOrderItems(itemsSnapshot);
      setOrderCustomer(validation.normalized);
      setOrderFlags({
        allFreeShipping,
        allFreeInstallation,
        freeShippingCount,
      });
      setProcessingStep(3);

      await delay(780);

      if (createdOrder.paymentMethod === "transferencia") {
        const url = buildWhatsAppUrl(
          BUSINESS.whatsapp[0].number,
          buildTransferMessage(createdOrder, itemsSnapshot, validation.normalized)
        );
        setWhatsappUrl(url);
        clear();
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        sessionStorage.setItem(
          "fraylin_order",
          JSON.stringify({
            orderId: createdOrder.orderId,
            clientTransactionId: createdOrder.clientTransactionId,
          })
        );
      }

      setOrder(createdOrder);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
    } finally {
      submitLock.current = false;
      setSubmitting(false);
      setProcessingStep(0);
    }
  };

  const summaryItems = order ? orderItems : items;
  const summaryCount = summaryItems.reduce((sum, item) => sum + item.quantity, 0);
  const summaryAllFreeShipping = order
    ? (orderFlags?.allFreeShipping ?? false)
    : allFreeShipping;
  const summaryAllFreeInstallation = order
    ? (orderFlags?.allFreeInstallation ?? false)
    : allFreeInstallation;
  const summaryFreeShippingCount = order
    ? (orderFlags?.freeShippingCount ?? 0)
    : freeShippingCount;

  const isTransfer = order
    ? order.paymentMethod === "transferencia"
    : method === "transferencia";
  const selectedZone =
    shippingZones.find((z) => z.id === shippingZoneId) ?? shippingZones[0];

  const cardShippingCents = allFreeShipping
    ? 0
    : shippingEnabled && selectedZone
      ? selectedZone.cents
      : 0;
  const transferShippingCents = allFreeShipping
    ? 0
    : shippingEnabled && selectedZone
      ? selectedZone.transferCents
      : 0;
  const effectiveShippingCents = isTransfer
    ? transferShippingCents
    : cardShippingCents;

  const uniqueCartItems = [
    ...new Map(items.map((i) => [i.productId, i])).values(),
  ];
  const cardInstallationSum = uniqueCartItems.reduce((sum, item) => {
    if (item.freeInstallation) return sum;
    return sum + (item.installationCents ?? INSTALLATION_CENTS);
  }, 0);
  const transferInstallationSum = uniqueCartItems.reduce((sum, item) => {
    if (item.freeInstallation) return sum;
    return sum + (item.installationTransferCents ?? INSTALLATION_TRANSFER_CENTS);
  }, 0);
  const cartInstallationSum = isTransfer
    ? transferInstallationSum
    : cardInstallationSum;

  const cardInstallCents = allFreeInstallation
    ? 0
    : installationEnabled && installationRequested
      ? cardInstallationSum
      : 0;
  const transferInstallCents = allFreeInstallation
    ? 0
    : installationEnabled && installationRequested
      ? transferInstallationSum
      : 0;
  const effectiveInstallationCents = isTransfer
    ? transferInstallCents
    : cardInstallCents;

  const productSubtotalCents = isTransfer ? transferTotalCents : totalCents;
  const grandTotalCents =
    productSubtotalCents + effectiveShippingCents + effectiveInstallationCents;

  const cardGrandTotal = totalCents + cardShippingCents + cardInstallCents;
  const transferGrandTotal =
    transferTotalCents + transferShippingCents + transferInstallCents;
  const transferSavingsCents = Math.max(0, cardGrandTotal - transferGrandTotal);

  const displayShippingCents = order?.shippingCents ?? effectiveShippingCents;
  const displayInstallationCents =
    order?.installationCents ?? effectiveInstallationCents;
  const displayTotal = order?.totalCents ?? grandTotalCents;
  const displaySubtotal =
    order != null
      ? Math.max(
          0,
          order.totalCents - order.shippingCents - order.installationCents
        )
      : productSubtotalCents;
  const includedTaxCents =
    order != null ? order.taxCents : computeTaxBreakdown(displayTotal).taxCents;

  const summaryPanelProps: SummaryPanelProps = {
    summaryItems,
    summaryCount,
    displayTotal,
    displaySubtotal,
    displayShippingCents,
    displayInstallationCents,
    includedTaxCents,
    allFreeShipping: summaryAllFreeShipping,
    allFreeInstallation: summaryAllFreeInstallation,
    shippingEnabled,
    freeShippingCount: summaryFreeShippingCount,
    order,
    selectedZoneLabel: selectedZone?.label ?? "",
    isTransfer,
    transferSavingsCents,
  };

  const activeFieldErrors = FIELD_ORDER.filter((k) => Boolean(fieldErrors[k]));
  const displayCustomer = orderCustomer ?? customer;

  return (
    <div className="min-h-dvh bg-white lg:bg-[linear-gradient(to_right,#FFFFFF_0%,#FFFFFF_50%,#F4F1EA_50%,#F4F1EA_100%)]">
      <style>{`
        @keyframes ckOverlayIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes ckCardIn {
          from { opacity: 0; transform: translateY(18px) scale(0.96); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes ckSpin {
          from { transform: rotate(-90deg); }
          to   { transform: rotate(270deg); }
        }
        .ck-overlay { animation: ckOverlayIn 0.2s ease both; }
        .ck-card { animation: ckCardIn 0.28s cubic-bezier(0.22,1,0.36,1) both; }
        .ck-spin { animation: ckSpin 1.1s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .ck-overlay, .ck-card, .ck-spin { animation: none !important; }
        }
      `}</style>

      <CheckoutTopBar />

      {processingStep > 0 && (
        <ProcessingOverlay
          step={processingStep}
          method={method}
          totalCents={grandTotalCents}
        />
      )}

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto max-w-6xl outline-none lg:grid lg:min-h-[calc(100dvh-4.0625rem)] lg:grid-cols-12"
      >
        {/* Acordeón móvil del resumen (dentro de <main> y fuera del <form>) */}
        <div className="border-b border-[#E6E1D6] bg-[#F4F1EA] lg:hidden">
          <button
            type="button"
            onClick={() => setSummaryOpenMobile((v) => !v)}
            aria-expanded={summaryOpenMobile}
            aria-controls={mobileSummaryId}
            className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A6336]"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#7A6336]">
              <span>
                {summaryOpenMobile
                  ? "Ocultar resumen del pedido"
                  : "Mostrar resumen del pedido"}
              </span>
              <ChevronDown
                className={`size-4 transition-transform duration-200 ${
                  summaryOpenMobile ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </span>
            <span className="text-base font-bold text-[#1F1D1A] tabular-nums">
              {formatUSD(displayTotal)}
            </span>
          </button>
          <div
            id={mobileSummaryId}
            hidden={!summaryOpenMobile}
            className="border-t border-[#E6E1D6] px-4 py-5 sm:px-8"
          >
            <SummaryPanel {...summaryPanelProps} />
          </div>
        </div>

        {/* ── Columna izquierda: Formulario o Paso de pago activo ── */}
        <div className="bg-white px-4 py-7 sm:px-8 lg:col-span-7 lg:py-10 lg:pr-12">
          {!order ? (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="mx-auto max-w-xl lg:mx-0 lg:max-w-none"
            >
              <fieldset
                disabled={submitting}
                className="flex flex-col gap-8 disabled:opacity-70"
              >
                {/* Resumen de errores enfocable */}
                {(error || activeFieldErrors.length > 0) && (
                  <div
                    ref={errorSummaryRef}
                    tabIndex={-1}
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 outline-none focus:ring-2 focus:ring-red-400"
                  >
                    {error && <p className="font-medium">{error}</p>}
                    {activeFieldErrors.length > 0 && (
                      <div className={error ? "mt-2" : ""}>
                        <p className="font-semibold">
                          Revisa los siguientes campos:
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                          {activeFieldErrors.map((field) => (
                            <li key={field}>
                              <a
                                href={`#${FIELD_IDS[field]}`}
                                className="underline hover:text-red-950"
                              >
                                {fieldErrors[field]}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* 1 · Contacto y entrega */}
                <section className="space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h1
                      className="text-xl font-bold text-[#1F1D1A] sm:text-2xl"
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      Datos de entrega
                    </h1>
                    <span className="text-xs text-[#6E6A63]">
                      Paso 1 de 2
                    </span>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={FIELD_IDS.name}
                        className="text-xs font-semibold text-[#1F1D1A]"
                      >
                        Nombre completo
                      </label>
                      <input
                        id={FIELD_IDS.name}
                        required
                        autoComplete="name"
                        placeholder="Ej. María Pérez"
                        value={customer.name}
                        onChange={(e) => updateCustomer("name", e.target.value)}
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={
                          fieldErrors.name ? "checkout-name-err" : undefined
                        }
                        className={
                          fieldErrors.name ? inputErrorClass : inputClass
                        }
                      />
                      {fieldErrors.name && (
                        <span
                          id="checkout-name-err"
                          className="text-xs text-red-600"
                        >
                          {fieldErrors.name}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={FIELD_IDS.phone}
                        className="text-xs font-semibold text-[#1F1D1A]"
                      >
                        Teléfono / WhatsApp
                      </label>
                      <input
                        id={FIELD_IDS.phone}
                        required
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="098 4025 792"
                        value={customer.phone}
                        onChange={(e) =>
                          updateCustomer("phone", e.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.phone)}
                        aria-describedby={
                          fieldErrors.phone ? "checkout-phone-err" : undefined
                        }
                        className={
                          fieldErrors.phone ? inputErrorClass : inputClass
                        }
                      />
                      {fieldErrors.phone && (
                        <span
                          id="checkout-phone-err"
                          className="text-xs text-red-600"
                        >
                          {fieldErrors.phone}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <label
                        htmlFor={FIELD_IDS.email}
                        className="text-xs font-semibold text-[#1F1D1A]"
                      >
                        Correo electrónico
                      </label>
                      <input
                        id={FIELD_IDS.email}
                        required
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="correo@ejemplo.com"
                        value={customer.email}
                        onChange={(e) =>
                          updateCustomer("email", e.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={
                          fieldErrors.email ? "checkout-email-err" : undefined
                        }
                        className={
                          fieldErrors.email ? inputErrorClass : inputClass
                        }
                      />
                      {fieldErrors.email && (
                        <span
                          id="checkout-email-err"
                          className="text-xs text-red-600"
                        >
                          {fieldErrors.email}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <label
                        htmlFor={FIELD_IDS.address}
                        className="text-xs font-semibold text-[#1F1D1A]"
                      >
                        Dirección de entrega
                      </label>
                      <input
                        id={FIELD_IDS.address}
                        required
                        autoComplete="street-address"
                        placeholder="Calle, número, sector y referencia"
                        value={customer.address}
                        onChange={(e) =>
                          updateCustomer("address", e.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.address)}
                        aria-describedby={
                          fieldErrors.address
                            ? "checkout-address-err"
                            : undefined
                        }
                        className={
                          fieldErrors.address ? inputErrorClass : inputClass
                        }
                      />
                      {fieldErrors.address && (
                        <span
                          id="checkout-address-err"
                          className="text-xs text-red-600"
                        >
                          {fieldErrors.address}
                        </span>
                      )}
                    </div>
                  </div>
                </section>

                {/* 2 · Envío */}
                {allFreeShipping ? (
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5">
                    <Truck
                      className="size-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-900">
                        Envío gratis incluido
                      </p>
                      <p className="text-xs text-emerald-700">
                        Todos los productos de tu pedido tienen envío sin costo
                        adicional.
                      </p>
                    </div>
                  </div>
                ) : shippingEnabled ? (
                  <fieldset className="space-y-3">
                    <legend className="text-xs font-bold tracking-[0.12em] text-[#1F1D1A] uppercase">
                      Zona de envío
                    </legend>
                    {shippingDescription && (
                      <p className="text-xs leading-relaxed text-[#6E6A63]">
                        {shippingDescription}
                      </p>
                    )}
                    {freeShippingCount > 0 && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <Truck className="size-3.5" aria-hidden="true" />
                        {freeShippingCount} producto
                        {freeShippingCount !== 1 ? "s" : ""} con envío gratis —
                        el costo aplica al resto
                      </p>
                    )}
                    <div className="divide-y divide-[#E6E1D6] overflow-hidden rounded-xl border border-[#E2DDD3] bg-white">
                      {shippingZones.map((zone) => {
                        const selected = shippingZoneId === zone.id;
                        const zoneCents = isTransfer
                          ? zone.transferCents
                          : zone.cents;
                        return (
                          <label
                            key={zone.id}
                            className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors ${
                              selected
                                ? "bg-[#F4F1EA]/80"
                                : "hover:bg-[#F4F1EA]/40"
                            }`}
                          >
                            <span className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="shippingZone"
                                value={zone.id}
                                checked={selected}
                                onChange={() => setShippingZoneId(zone.id)}
                                className="size-4 accent-[#1F1D1A]"
                              />
                              <span className="text-sm font-medium text-[#1F1D1A]">
                                {zone.label}
                              </span>
                            </span>
                            <span
                              className={`text-sm font-semibold tabular-nums ${
                                zoneCents === 0
                                  ? "text-emerald-700"
                                  : "text-[#1F1D1A]"
                              }`}
                            >
                              {zoneCents > 0 ? formatUSD(zoneCents) : "Gratis"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : null}

                {/* 3 · Instalación */}
                {allFreeInstallation ? (
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5">
                    <Wrench
                      className="size-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-900">
                        Instalación profesional gratis
                      </p>
                      <p className="text-xs text-emerald-700">
                        Incluida sin costo adicional en todos tus productos.
                      </p>
                    </div>
                  </div>
                ) : installationEnabled ? (
                  <section className="space-y-3">
                    <h2 className="font-sans text-xs font-bold tracking-[0.12em] text-[#1F1D1A] uppercase">
                      Instalación profesional
                    </h2>
                    <label
                      className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-colors ${
                        installationRequested
                          ? "border-[#1F1D1A] bg-[#F4F1EA]/70"
                          : "border-[#E2DDD3] bg-white hover:border-[#C9B079]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={installationRequested}
                        onChange={(e) =>
                          setInstallationRequested(e.target.checked)
                        }
                        className="mt-0.5 size-4 shrink-0 accent-[#1F1D1A]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1F1D1A]">
                            Agregar instalación profesional
                          </span>
                          <span className="shrink-0 text-sm font-bold text-[#7A6336] tabular-nums">
                            +{formatUSD(cartInstallationSum)}
                          </span>
                        </div>
                        {installationDescription && (
                          <p className="mt-1 text-xs text-[#6E6A63]">
                            {installationDescription}
                          </p>
                        )}
                        {freeInstallationCount > 0 && (
                          <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <Wrench className="size-3" aria-hidden="true" />
                            {freeInstallationCount} producto
                            {freeInstallationCount !== 1 ? "s" : ""} ya incluye
                            {freeInstallationCount !== 1 ? "n" : ""} instalación
                            gratis
                          </p>
                        )}
                      </div>
                    </label>
                  </section>
                ) : null}

                {/* 4 · Pago (estilo Gymshark: 2 tarjetas horizontales + panel contextual) */}
                <fieldset className="space-y-3">
                  <legend className="text-xs font-bold tracking-[0.12em] text-[#1F1D1A] uppercase">
                    Pago
                  </legend>
                  <p className="text-xs text-[#6E6A63]">
                    Todas las transacciones son seguras y están encriptadas.
                  </p>

                  <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                    {payphoneToken && (
                      <label
                        className={`flex cursor-pointer flex-col justify-between gap-3 rounded-xl p-4 transition-all ${
                          method === "payphone"
                            ? "border-2 border-[#1F1D1A] bg-[#F4F1EA]/55"
                            : "border border-[#E2DDD3] bg-white hover:border-[#C9B079]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#7A6336]">
                            <CreditCard className="size-4" aria-hidden="true" />
                          </span>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="payphone"
                            checked={method === "payphone"}
                            onChange={() => setMethod("payphone")}
                            className="size-4 accent-[#1F1D1A]"
                          />
                        </div>
                        <div>
                          <span className="block text-sm font-semibold text-[#1F1D1A]">
                            Tarjeta de crédito / débito
                          </span>
                          <span className="mt-1 block text-[11px] text-[#6E6A63]">
                            Visa · Mastercard · Diners · Discover
                          </span>
                        </div>
                      </label>
                    )}

                    <label
                      className={`flex cursor-pointer flex-col justify-between gap-3 rounded-xl p-4 transition-all ${
                        method === "transferencia"
                          ? "border-2 border-[#1F1D1A] bg-[#F4F1EA]/55"
                          : "border border-[#E2DDD3] bg-white hover:border-[#C9B079]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#7A6336]">
                          <Landmark className="size-4" aria-hidden="true" />
                        </span>
                        <div className="flex items-center gap-2">
                          {transferSavingsCents > 0 && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap">
                              −{formatUSD(transferSavingsCents)}
                            </span>
                          )}
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="transferencia"
                            checked={method === "transferencia"}
                            onChange={() => setMethod("transferencia")}
                            className="size-4 accent-[#1F1D1A]"
                          />
                        </div>
                      </div>
                      <div>
                        <span className="block text-sm font-semibold text-[#1F1D1A]">
                          Transferencia / Deuna
                        </span>
                        <span className="mt-1 block text-[11px] text-[#6E6A63]">
                          Confirmación directa por WhatsApp
                        </span>
                      </div>
                    </label>
                  </div>

                  {/* Detalle contextual del método seleccionado */}
                  {method === "payphone" && payphoneToken && (
                    <div className="rounded-xl border border-[#E6E1D6] bg-[#F4F1EA]/50 p-4 space-y-2.5">
                      <p className="text-xs leading-relaxed text-[#6E6A63]">
                        Al continuar se abrirá la pasarela segura de{" "}
                        <strong className="font-semibold text-[#1F1D1A]">
                          Payphone
                        </strong>{" "}
                        en esta misma pantalla. Disponible pago corriente o
                        diferido con intereses (3, 6, 9 y 12 meses).
                      </p>
                      <button
                        ref={installmentBtnRef}
                        type="button"
                        onClick={() => setInstallmentInfoOpen(true)}
                        aria-haspopup="dialog"
                        aria-expanded={installmentInfoOpen}
                        aria-controls={installmentDialogId}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-xs font-semibold text-[#7A6336] transition-colors hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
                      >
                        <Info className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Ver bancos y condiciones de diferidos</span>
                      </button>
                    </div>
                  )}

                  {method === "transferencia" && transfer.enabled && (
                    <TransferInfo transfer={transfer} />
                  )}
                </fieldset>

                {/* Botón principal full-width estilo Gymshark en paleta Fraylin */}
                <div className="space-y-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#1F1D1A] px-6 py-3.5 text-base font-semibold text-[#F4F1EA] shadow-sm transition-colors duration-200 hover:bg-[#7A6336] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336] focus-visible:ring-offset-2 disabled:opacity-60"
                  >
                    {method === "payphone" ? (
                      <Lock className="size-4" aria-hidden="true" />
                    ) : (
                      <MessageCircle className="size-4" aria-hidden="true" />
                    )}
                    <span>
                      {method === "transferencia"
                        ? `Continuar por WhatsApp · ${formatUSD(grandTotalCents)}`
                        : `Pagar ahora · ${formatUSD(grandTotalCents)}`}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[#6E6A63]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck
                        className="size-3.5 text-[#7A6336]"
                        aria-hidden="true"
                      />
                      Compra protegida
                    </span>
                    <span>Garantía Local Fraylin</span>
                    <span>Quito, Ecuador</span>
                  </div>
                </div>
              </fieldset>
            </form>
          ) : (
            /* ── Paso 2: Pedido creado — listo para completar el pago ── */
            <div className="mx-auto flex max-w-xl flex-col gap-6 lg:mx-0 lg:max-w-none">
              {/* Caja resumen compacta de entrega (estilo Gymshark "Enviar a / Envío") */}
              <div className="divide-y divide-[#E6E1D6] rounded-xl border border-[#E6E1D6] bg-white text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="shrink-0 text-[#6E6A63]">Pedido</span>
                  <span className="font-mono font-bold text-[#1F1D1A]">
                    #{order.clientTransactionId}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <span className="shrink-0 text-[#6E6A63]">Contacto</span>
                  <span className="min-w-0 truncate text-right font-medium text-[#1F1D1A]">
                    {displayCustomer.name} · {displayCustomer.phone}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <span className="shrink-0 text-[#6E6A63]">Enviar a</span>
                  <span className="min-w-0 text-right font-medium text-[#1F1D1A]">
                    {displayCustomer.address}
                  </span>
                </div>
                {order.shippingZoneLabel && (
                  <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[#6E6A63]">Envío</span>
                    <span className="text-right font-medium text-[#1F1D1A] tabular-nums">
                      {order.shippingZoneLabel} ·{" "}
                      {order.shippingCents > 0
                        ? formatUSD(order.shippingCents)
                        : "Gratis"}
                    </span>
                  </div>
                )}
              </div>

              {order.paymentMethod === "payphone" && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h1
                        className="text-xl font-bold text-[#1F1D1A] sm:text-2xl"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        Completa tu pago
                      </h1>
                      <p className="mt-0.5 text-xs text-[#6E6A63]">
                        Todas las transacciones son seguras y están encriptadas.
                      </p>
                    </div>
                    <button
                      ref={installmentBtnRef}
                      type="button"
                      onClick={() => setInstallmentInfoOpen(true)}
                      aria-haspopup="dialog"
                      aria-expanded={installmentInfoOpen}
                      aria-controls={installmentDialogId}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#E6E1D6] bg-[#F4F1EA]/70 px-3 py-1.5 text-xs font-semibold text-[#7A6336] transition-colors hover:border-[#C9B079] hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
                    >
                      <Info className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Bancos y diferidos</span>
                    </button>
                  </div>

                  {/* Contenedor de Cajita de Pagos Payphone (sin overflow-hidden para no recortar controles) */}
                  <div className="space-y-4 rounded-2xl border-[1.5px] border-[#C9B079] bg-white p-5 shadow-xs sm:p-6">
                    <div className="flex items-center justify-between gap-3 border-b border-[#E6E1D6] pb-3.5">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#1F1D1A]">
                        <CreditCard
                          className="size-4 text-[#7A6336]"
                          aria-hidden="true"
                        />
                        Pasarela Payphone
                      </span>
                      <span className="text-lg font-bold text-[#1F1D1A] tabular-nums">
                        {formatUSD(order.totalCents)}
                      </span>
                    </div>

                    {payphoneToken ? (
                      <div className="space-y-3">
                        <Script
                          src={PAYPHONE_JS}
                          onReady={() => setPayphoneJsReady(true)}
                        />
                        {!payphoneJsReady && (
                          <div
                            className="flex items-center justify-center gap-2.5 rounded-xl bg-[#F4F1EA]/70 py-8 text-sm text-[#6E6A63]"
                            aria-live="polite"
                          >
                            <Loader2
                              className="size-4 animate-spin text-[#7A6336] motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                            <span>Cargando pasarela de pago…</span>
                          </div>
                        )}
                        <div id="pp-button" />
                      </div>
                    ) : (
                      <p className="rounded-xl border border-[#C9B079]/60 bg-[#F4F1EA] p-4 text-sm text-[#1F1D1A]">
                        Los pagos en línea aún no están configurados. Contáctanos
                        por WhatsApp mencionando el pedido{" "}
                        <span className="font-mono font-bold">
                          {order.clientTransactionId}
                        </span>
                        .
                      </p>
                    )}
                  </div>
                </section>
              )}

              {order.paymentMethod === "transferencia" && (
                <section className="space-y-5">
                  <SuccessConfetti count={90} />
                  <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-4">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Check
                        className="size-5 stroke-[2.5]"
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <h1
                        className="text-lg font-bold text-emerald-950"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        ¡Pedido registrado!
                      </h1>
                      <p className="text-xs text-emerald-800">
                        Envía tu comprobante por WhatsApp para confirmar tu
                        despacho.
                      </p>
                    </div>
                  </div>

                  {transfer.enabled && <TransferInfo transfer={transfer} />}

                  <div className="flex flex-col gap-3">
                    <a
                      href={
                        whatsappUrl ??
                        buildWhatsAppUrl(
                          BUSINESS.whatsapp[0].number,
                          `Hola, quiero pagar mi pedido ${order.clientTransactionId} por transferencia o Deuna.`
                        )
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      <span>Enviar comprobante por WhatsApp</span>
                    </a>
                    <Link
                      href={`/seguimiento/${order.clientTransactionId}`}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1F1D1A] px-5 py-3 text-sm font-semibold text-[#F4F1EA] transition-colors hover:bg-[#7A6336]"
                    >
                      <Package className="size-4" aria-hidden="true" />
                      <span>Seguir mi pedido</span>
                    </Link>
                    <Link
                      href="/catalogo"
                      className="py-1 text-center text-xs font-medium text-[#6E6A63] underline hover:text-[#1F1D1A]"
                    >
                      Volver al catálogo
                    </Link>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* ── Columna derecha sticky (desktop): Resumen estilo Gymshark en crema Fraylin ── */}
        <aside
          aria-label="Resumen del pedido"
          className="hidden bg-[#F4F1EA] lg:col-span-5 lg:block lg:border-l lg:border-[#E6E1D6] lg:py-10 lg:pr-8 lg:pl-10"
        >
          <div className="sticky top-24">
            <SummaryPanel {...summaryPanelProps} />
          </div>
        </aside>
      </main>

      <InstallmentInfoModal
        id={installmentDialogId}
        open={installmentInfoOpen}
        onClose={() => {
          setInstallmentInfoOpen(false);
          installmentBtnRef.current?.focus();
        }}
      />
    </div>
  );
}
