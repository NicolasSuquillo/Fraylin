"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Info, Search, X } from "lucide-react";
import {
  INSTALLMENT_MONTH_OPTIONS,
  PAYPHONE_ALLOWED_BANKS,
  normalizeBankSearch,
} from "@/lib/installments";

interface InstallmentInfoModalProps {
  open: boolean;
  onClose: () => void;
  id?: string;
}

export default function InstallmentInfoModal({
  open,
  onClose,
  id,
}: InstallmentInfoModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const [query, setQuery] = useState("");

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    const prevOverflow = document.body.style.overflow;
    if (!dialog.open) {
      dialog.showModal();
    }
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) {
        dialog.close();
      }
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const visibleBanks = useMemo(() => {
    const q = normalizeBankSearch(query);
    if (!q) return PAYPHONE_ALLOWED_BANKS;
    return PAYPHONE_ALLOWED_BANKS.filter(
      (bank) =>
        normalizeBankSearch(bank.name).includes(q) ||
        bank.brands.some((brand) => normalizeBankSearch(brand).includes(q))
    );
  }, [query]);

  function handleClose() {
    setQuery("");
    onCloseRef.current();
  }

  return (
    <dialog
      id={id}
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dialogRef.current?.close();
        }
      }}
      className="m-auto w-[min(100vw-1.5rem,30rem)] max-h-[min(86dvh,40rem)] overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white p-0 text-[#1F1D1A] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <div className="flex max-h-[min(86dvh,40rem)] min-h-0 flex-col">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E6E1D6] bg-[#F4F1EA]/70 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#C9B079]/25 text-[#7A6336]">
              <Info className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-bold leading-snug text-[#1F1D1A]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                Diferidos con tarjeta · Payphone
              </h2>
              <p className="text-xs text-[#6E6A63]">
                Plazos y bancos habilitados
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Cerrar condiciones de diferidos"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[#E6E1D6] bg-white text-[#6E6A63] transition-colors hover:border-[#C9B079] hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Contenido */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          {/* Condiciones generales */}
          <section className="space-y-1.5 rounded-xl border border-[#E6E1D6] bg-[#F4F1EA]/60 p-3.5">
            <h3 className="font-sans text-xs font-bold tracking-wide text-[#7A6336] uppercase">
              Condiciones generales
            </h3>
            <p className="text-xs leading-relaxed text-[#6E6A63]">
              La disponibilidad de plazos puede variar según el procesador y la
              configuración vigente. Para que aparezca la opción de diferido, el
              valor de tu compra debe ser igual o mayor al mínimo definido por
              tu banco emisor y Payphone.
            </p>
          </section>

          {/* Plazos disponibles */}
          <section className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-sans text-xs font-bold tracking-wide text-[#1F1D1A] uppercase">
                Plazos disponibles
              </h3>
              <span className="text-xs text-[#6E6A63]">
                Diferidos con intereses
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
              {INSTALLMENT_MONTH_OPTIONS.map((months) => (
                <div
                  key={months}
                  className="rounded-lg border border-[#C9B079]/70 bg-[#C9B079]/15 px-2 py-1.5 text-center text-xs font-semibold text-[#1F1D1A] whitespace-nowrap"
                >
                  {months} meses
                </div>
              ))}
            </div>
          </section>

          {/* Bancos permitidos */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-sans text-xs font-bold tracking-wide text-[#1F1D1A] uppercase">
                Bancos permitidos
              </h3>
              <p role="status" className="text-xs text-[#6E6A63]">
                {visibleBanks.length === 0
                  ? "Sin coincidencias"
                  : `${visibleBanks.length} de ${PAYPHONE_ALLOWED_BANKS.length}`}
              </p>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6E6A63]"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar banco, cooperativa o marca de tarjeta"
                placeholder="Buscar banco o tarjeta (ej. Pichincha, Visa)…"
                className="min-h-11 w-full rounded-xl border border-[#E2DDD3] bg-white pr-11 pl-9 text-base sm:text-sm text-[#1F1D1A] placeholder:text-[#6E6A63] transition-colors focus:border-[#C9B079] focus:outline-none focus:ring-2 focus:ring-[#C9B079]/25"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpiar búsqueda de bancos"
                  className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-[#6E6A63] hover:bg-[#F2EFE9] hover:text-[#1F1D1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A6336]"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {visibleBanks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E6E1D6] py-6 text-center text-xs text-[#6E6A63]">
                Ningún banco o tarjeta coincide con “{query.trim()}”.
              </p>
            ) : (
              <ul className="divide-y divide-[#E6E1D6]/80 rounded-xl border border-[#E6E1D6] bg-white">
                {visibleBanks.map((bank) => (
                  <li
                    key={bank.name}
                    className="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <span className="text-xs font-semibold text-[#1F1D1A] leading-snug">
                      {bank.name}
                    </span>
                    <div className="flex flex-wrap gap-1 sm:justify-end">
                      {bank.brands.map((brand) => (
                        <span
                          key={brand}
                          className="inline-flex items-center rounded-md border border-[#E6E1D6] bg-[#F2EFE9] px-1.5 py-0.5 text-[11px] font-medium text-[#1F1D1A] whitespace-nowrap"
                        >
                          {brand}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
