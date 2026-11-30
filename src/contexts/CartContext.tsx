import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CartItem } from '@/types';

const CART_STORAGE_KEY = 'little_buds_cart_v1';

function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type CartContextType = {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  updateQuantity: (product_id: string, size: string, color: string, quantity: number) => void;
  removeItem: (product_id: string, size: string, color: string) => void;
  clearCart: () => void;
  subtotal: number;
  itemCount: number;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadStoredCart);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [items]);

  const addItem = (item: CartItem) => {
    setItems((prev) => {
      const existing = prev.find(
        (i) => i.product_id === item.product_id && i.size === item.size && i.color === item.color
      );
      const maxStock = item.max_stock ?? existing?.max_stock;
      if (existing) {
        const nextQty = maxStock ? Math.min(maxStock, existing.quantity + item.quantity) : existing.quantity + item.quantity;
        return prev.map((i) =>
          i.product_id === item.product_id && i.size === item.size && i.color === item.color
            ? {
                ...i,
                max_stock: maxStock,
                unit_price: item.unit_price,
                quantity: nextQty,
                line_total: nextQty * item.unit_price,
              }
            : i
        );
      }
      const initialQty = maxStock ? Math.min(maxStock, item.quantity) : item.quantity;
      if (initialQty <= 0) return prev;
      return [...prev, { ...item, quantity: initialQty, line_total: initialQty * item.unit_price }];
    });
  };

  const updateQuantity = (product_id: string, size: string, color: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(product_id, size, color);
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.product_id !== product_id || i.size !== size || i.color !== color) return i;
        const clampedQty = i.max_stock ? Math.min(i.max_stock, quantity) : quantity;
        return { ...i, quantity: clampedQty, line_total: clampedQty * i.unit_price };
      })
    );
  };

  const removeItem = (product_id: string, size: string, color: string) => {
    setItems((prev) =>
      prev.filter((i) => !(i.product_id === product_id && i.size === size && i.color === color))
    );
  };

  const clearCart = () => setItems([]);

  const subtotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const value: CartContextType = {
    items,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    itemCount,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
