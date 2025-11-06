
import React, { useState, useEffect, createContext, useContext, useCallback } from 'react';
import type { Part } from '../types';

interface FavoritesContextType {
  favorites: Part[];
  addFavorite: (part: Part) => void;
  removeFavorite: (offer_key: string) => void;
  isFavorite: (offer_key: string) => boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [favorites, setFavorites] = useState<Part[]>(() => {
    try {
      const savedFavorites = localStorage.getItem('favorites');
      return savedFavorites ? JSON.parse(savedFavorites) : [];
    } catch (error) {
      console.error('Could not parse favorites from localStorage', error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('favorites', JSON.stringify(favorites));
  }, [favorites]);

  const addFavorite = useCallback((part: Part) => {
    setFavorites(prev => [...prev, part]);
  }, []);

  const removeFavorite = useCallback((offer_key: string) => {
    setFavorites(prev => prev.filter(item => item.offer_key !== offer_key));
  }, []);

  const isFavorite = useCallback((offer_key: string) => {
    return favorites.some(item => item.offer_key === offer_key);
  }, [favorites]);

  const value = { favorites, addFavorite, removeFavorite, isFavorite };

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};
