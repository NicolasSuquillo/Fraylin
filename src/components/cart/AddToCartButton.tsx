"use client";

import { useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { useCart } from "./CartProvider";
import { MAX_LINE_QUANTITY } from "@/lib/constants";
import { calculateTransferSavings } from "@/lib/installments";
import type { Product } from "@/types";

interface AddToCartButtonProps {
  product: Product;
  qty?: number;
  onQtyChange?: (next: number) => void;
}

export default function AddToCartButton({
  product,
  qty: qtyProp,
  onQtyChange,
}: AddToCartButtonProps) {
  const { addItem } = useCart();
  const [internalQty, setInternalQty] = useState(1);
  const [added, setAdded] = useState(false);

  const stock = product.stock ?? null;
  const soldOut = stock === 0;
  const maxQty = Math.min(
    stock != null ? stock : MAX_LINE_QUANTITY,
    MAX_LINE_QUANTITY
  );
  const controlled = qtyProp !== undefined;
  const rawQty = controlled ? qtyProp : internalQty;
  const qty = Math.max(1, Math.min(rawQty, Math.max(1, maxQty)));

  const setQty = (next: number) => {
    const clamped = Math.max(1, Math.min(next, Math.max(1, maxQty)));
    if (controlled) {
      onQtyChange?.(clamped);
    } else {
      setInternalQty(clamped);
    }
  };

  if (soldOut) {
    return (
      <div className="w-full text-center px-4 py-3 bg-stone-100 text-text-secondary font-semibold rounded-lg">
        Agotado
      </div>
    );
  }

  const handleAdd = () => {
    const { effectiveTransferCents } = calculateTransferSavings(
      product.priceCents ?? null,
      product.transferPriceCents ?? null
    );
    addItem(
      {
        productId: product.id,
        name: product.name,
        priceCents: product.priceCents!,
        transferPriceCents: effectiveTransferCents ?? product.priceCents!,
        image: product.images[0]?.src ?? "",
        stock: product.stock,
        freeShipping: product.freeShipping,
        freeInstallation: product.freeInstallation,
        installationCents: product.installationCents,
        installationTransferCents: product.installationTransferCents,
      },
      qty
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center border border-stone-200 rounded-lg">
        <button
          type="button"
          onClick={() => setQty(qty - 1)}
          disabled={qty <= 1}
          aria-label="Disminuir cantidad"
          className="w-9 h-10 flex items-center justify-center hover:bg-brand-primary/10 disabled:opacity-40 transition-colors"
        >
          <Minus size={14} />
        </button>
        <span className="w-8 text-center text-sm font-medium tabular-nums">{qty}</span>
        <button
          type="button"
          onClick={() => setQty(qty + 1)}
          disabled={qty >= maxQty}
          aria-label="Aumentar cantidad"
          className="w-9 h-10 flex items-center justify-center hover:bg-brand-primary/10 disabled:opacity-40 transition-colors"
        >
          <Plus size={14} />
        </button>
      </div>
      <button
        type="button"
        onClick={handleAdd}
        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-primary text-neutral-dark hover:bg-brand-dark hover:text-accent-cream font-semibold rounded-lg transition-colors"
      >
        <ShoppingCart size={16} />
        {added ? "¡Agregado!" : "Agregar al carrito"}
      </button>
    </div>
  );
}
