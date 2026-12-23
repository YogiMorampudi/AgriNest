import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ProduceListing } from "./types";

export interface CartItem {
  listing: ProduceListing;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  addItem: (listing: ProduceListing, quantity?: number) => void;
  updateQuantity: (listingId: string, quantity: number) => void;
  removeItem: (listingId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = useCallback((listing: ProduceListing, quantity?: number) => {
    const minQty = Math.max(1, Number(listing.min_order_quantity) || 1);
    const maxQty = Math.max(minQty, Number(listing.quantity_available) || minQty);
    const addQty = quantity && quantity > 0 ? quantity : minQty;
    setItems((prev) => {
      const existing = prev.find((i) => i.listing.id === listing.id);
      if (existing) {
        return prev.map((i) =>
          i.listing.id === listing.id
            ? { ...i, quantity: Math.min(maxQty, i.quantity + addQty) }
            : i,
        );
      }
      return [...prev, { listing, quantity: Math.min(maxQty, addQty) }];
    });
  }, []);

  const updateQuantity = useCallback((listingId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.listing.id !== listingId));
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.listing.id !== listingId) return i;
        const maxQty = Math.max(1, Number(i.listing.quantity_available) || quantity);
        return { ...i, quantity: Math.min(maxQty, quantity) };
      }),
    );
  }, []);

  const removeItem = useCallback((listingId: string) => {
    setItems((prev) => prev.filter((i) => i.listing.id !== listingId));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * Number(item.listing.price_per_unit || 0), 0),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        count: items.length,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
