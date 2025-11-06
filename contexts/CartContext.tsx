
import React, { useState, useEffect, createContext, useContext, useCallback, useMemo } from 'react';
import type { CartItem, Part } from '../types';

interface CartContextType {
  cart: CartItem[];
  addToCart: (part: Part, quantity: number) => void;
  removeFromCart: (offer_key: string) => void;
  updateQuantity: (offer_key: string, quantity: number) => void;
  clearCart: () => void;
  loadCart: (items: Part[]) => void;
  cartCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

type CartProviderProps = {
  children: React.ReactNode;
};

export const CartProvider: React.FC<CartProviderProps> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('cart');
      return savedCart ? JSON.parse(savedCart) : [];
    } catch (error) {
      console.error('Could not parse cart from localStorage', error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  const addToCart = useCallback((part: Part, quantity: number) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(item => item.offer_key === part.offer_key);
      if (existingItem) {
        return prevCart.map(item =>
          item.offer_key === part.offer_key
            ? { ...item, quantity: quantity }
            : item
        );
      }
      return [...prevCart, { ...part, quantity }];
    });
  }, []);

  const removeFromCart = useCallback((offer_key: string) => {
    setCart(prevCart => prevCart.filter(item => item.offer_key !== offer_key));
  }, []);

  const updateQuantity = useCallback((offer_key: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(offer_key);
    } else {
      setCart(prevCart =>
        prevCart.map(item =>
          item.offer_key === offer_key ? { ...item, quantity } : item
        )
      );
    }
  }, [removeFromCart]);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const loadCart = useCallback((items: Part[]) => {
    const newCartItems = items.map(item => ({ ...item, quantity: 1 }));
    setCart(newCartItems);
  }, []);

  const cartCount = useMemo(() => cart.reduce((count, item) => count + item.quantity, 0), [cart]);

  const value = { cart, addToCart, removeFromCart, updateQuantity, clearCart, loadCart, cartCount };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
