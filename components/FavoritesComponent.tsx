
import React, { useMemo } from 'react';
import { getSupplierConfigs } from '../services/apiService';
import type { Part, PartGroupType } from '../types';
import { useFavorites } from '../contexts/FavoritesContext';
import { EyeIcon, EyeSlashIcon, UsersIcon } from './icons';
import { PartGroup } from './PartGroup';
import { PartsListHeader } from './PartsListComponent';

const FavoritesComponent = ({ showSensitiveData, onToggleSensitiveData, calculateSellingPrice }: { showSensitiveData: boolean, onToggleSensitiveData: () => void, calculateSellingPrice: (price: number | string) => number }) => {
  const { favorites } = useFavorites();
  const supplierConfigs = useMemo(() => getSupplierConfigs(), []);
  
  const favoriteGroups = useMemo(() => {
    const favoritesWithPrice = favorites.map(p => ({
        ...p,
        sellingPrice: calculateSellingPrice(p.price)
    }));

    const groups = new Map<string, (Part & {sellingPrice: number})[]>();
    favoritesWithPrice.forEach(part => {
        const key = part.product_id;
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        groups.get(key)!.push(part);
    });

    return Array.from(groups.values()).map(group => {
        const sortedGroup = group.sort((a,b) => parseFloat(a.price) - parseFloat(b.price));
        const bestOffer = sortedGroup[0];
        const otherOffers = sortedGroup.slice(1);
        return {
            productId: bestOffer.product_id,
            brand: bestOffer.brand,
            code: bestOffer.code,
            name: bestOffer.name,
            bestOffer,
            otherOffers,
        };
    });
  }, [favorites, calculateSellingPrice]);

  if (favorites.length === 0) {
    return (
      <div className="text-center p-8 bg-white dark:bg-gray-800 rounded-lg shadow-md">
        <p className="text-gray-600 dark:text-gray-300 font-semibold text-lg">У вас нет избранных товаров</p>
        <p className="text-gray-500 dark:text-gray-400 mt-2">Вы можете добавить товары в избранное со страницы поиска.</p>
      </div>
    );
  }

  return (
    <div>
        <div className="flex justify-between items-center mb-6">
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-200">Избранное</h2>
            <button
                type="button"
                onClick={onToggleSensitiveData}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200"
                title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
            >
                {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                <span className="hidden sm:inline">Клиентский вид</span>
            </button>
        </div>
      <PartsListHeader showSensitiveData={showSensitiveData} />
      <div className="space-y-2">
        {favoriteGroups.map(group => (
            <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
        ))}
      </div>
    </div>
  );
};

export default FavoritesComponent;
