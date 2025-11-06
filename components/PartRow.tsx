
import React, { useState, useEffect, useMemo } from 'react';
import type { CartItem, Part, SupplierConfig } from '../types';
import { useCart } from '../contexts/CartContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { formatPrice, formatDeliveryDateTime, formatRosskoDeliveryTime, formatOrderBeforeTime } from '../utils/formatters';
import { isFastDelivery } from '../utils/helpers';
import { CameraIcon, InfoIcon, ReturnIcon, RibbonIcon, FastTruckIcon, StatsIcon, WarningIcon, TrashIcon, BoxHeartIcon, CartIcon } from './icons';

interface PartRowProps {
  part: Part & { sellingPrice?: number; isStale?: boolean };
  isBestOffer: boolean;
  onRemove?: (offer_key: string) => void;
  supplierConfigs: SupplierConfig[];
  showSensitiveData: boolean;
}

interface IconWithTooltipProps {
  children: React.ReactNode;
  tooltipText: string;
}

export const IconWithTooltip: React.FC<IconWithTooltipProps> = ({ children, tooltipText }) => {
  return (
    <div className="relative group flex justify-center items-center">
      {children}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white dark:text-gray-200 text-xs rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-300 whitespace-nowrap z-10 pointer-events-none">
        {tooltipText}
        <svg className="absolute text-gray-800 dark:text-gray-900 h-2 w-full left-0 top-full" x="0px" y="0px" viewBox="0 0 255 255">
          <polygon className="fill-current" points="0,0 127.5,127.5 255,0"/>
        </svg>
      </div>
    </div>
  );
};

export const QuantityInput = ({
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  disabled = false,
}: {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) => {
  const handleDecrement = () => {
    const newValue = Math.max(min, value - step);
    onChange(newValue);
  };

  const handleIncrement = () => {
    // If current value is 0, first increment should be the step value itself (minimum order quantity)
    const newValue = value === 0 ? step : value + step;
    onChange(Math.min(max, newValue));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    if (rawValue === '') {
        onChange(0); // If user clears input, it means quantity 0
        return;
    }
    let newValue = parseInt(rawValue, 10);
    // If input is not a number (e.g., "abc"), do nothing, wait for blur or next valid input
    if (!isNaN(newValue)) {
      onChange(newValue);
    }
  };

  const handleBlur = () => {
    let newValue = value;
    
    if (newValue < min) {
      newValue = 0; 
    } else if (newValue > max) {
      newValue = max; // Cap at max
    }
    
    // Ensure value is a multiple of step if it's not 0
    if (newValue > 0) {
      const remainder = newValue % step;
      if (remainder !== 0) {
          // Round down to the nearest valid step
          newValue = newValue - remainder;
      }
    }
    
    if (newValue !== value) {
        onChange(newValue);
    }
  };

  return (
    <div className={`flex items-center h-9 relative isolate ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
      <button
        type="button"
        onClick={handleDecrement}
        disabled={disabled || value <= min}
        className="w-9 h-full flex items-center justify-center bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-l-md text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10"
        aria-label="Уменьшить количество"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
      </button>
      <input
        type="text"
        value={value === 0 ? '' : value}
        placeholder="0"
        onChange={handleInputChange}
        onBlur={handleBlur}
        disabled={disabled}
        className="w-12 h-full text-center font-semibold text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-700 border-t border-b border-gray-300 dark:border-gray-600 -ml-px focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10 relative placeholder-gray-400 dark:placeholder-gray-500"
        aria-live="polite"
      />
      <button
        type="button"
        onClick={handleIncrement}
        disabled={disabled || value >= max}
        className="w-9 h-full flex items-center justify-center bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-r-md text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors -ml-px focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10"
        aria-label="Увеличить количество"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
      </button>
    </div>
  );
};


export const PartRow: React.FC<PartRowProps> = ({ part, isBestOffer, onRemove, supplierConfigs, showSensitiveData }) => {
  const { cart, addToCart, removeFromCart, updateQuantity } = useCart();
  const { addFavorite, removeFavorite, isFavorite } = useFavorites();
  const packing = parseInt(part.packing, 10) || 1;
  
  const itemInCart = useMemo(() => cart.find(item => item.offer_key === part.offer_key), [cart, part.offer_key]);
  const isFavorited = isFavorite(part.offer_key);
  const supplierConfig = useMemo(() => supplierConfigs.find(c => c.name === part.supplier), [supplierConfigs, part.supplier]);

  const [quantity, setQuantity] = useState(itemInCart ? itemInCart.quantity : 0);

  useEffect(() => {
    // If the part is a CartItem, its quantity is the source of truth.
    const currentQuantity = 'quantity' in part ? (part as CartItem).quantity : (itemInCart ? itemInCart.quantity : 0);
    setQuantity(currentQuantity);
  }, [itemInCart, part]);

  const handleQuantityChange = (newQuantity: number) => {
    // In cart view, `updateQuantity` is used directly.
    if (onRemove) {
        updateQuantity(part.offer_key, newQuantity);
    } else { // In search view
        setQuantity(newQuantity);
        if (newQuantity > 0) {
            addToCart(part, newQuantity);
        } else {
            removeFromCart(part.offer_key);
        }
    }
  };

  const toggleFavorite = () => {
    if (isFavorited) {
      removeFavorite(part.offer_key);
    } else {
      addFavorite(part);
    }
  };


  const rowClasses = `flex items-center justify-between p-3 border-t border-gray-200 dark:border-gray-700 first:border-t-0 ${isBestOffer ? 'bg-green-50 dark:bg-green-900/30' : 'bg-white dark:bg-gray-800'} ${part.isStale ? 'opacity-70' : ''}`;
  
  const formattedDeliveryTime = formatDeliveryDateTime(part.delivery_time_max || part.delivery_time);
  const formattedRosskoTime = formatRosskoDeliveryTime(part.delivery_time_start, part.delivery_time_max);
  const formattedOrderBeforeTime = formatOrderBeforeTime(part.order_before);
  const fastDelivery = isFastDelivery(part.delivery_time);

  return (
    <div className={rowClasses}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="flex flex-col items-center gap-2 text-gray-500 dark:text-gray-400">
           <button onClick={toggleFavorite} className="transition-colors hover:text-blue-500 dark:hover:text-blue-400" title={isFavorited ? "Удалить из избранного" : "Добавить в избранное"}>
            <BoxHeartIcon className={`w-5 h-5 ${isFavorited ? 'text-blue-600 dark:text-blue-500' : ''}`} filled={isFavorited} />
           </button>
          <CameraIcon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {part.isStale && (
                <IconWithTooltip tooltipText="Позиция больше недоступна. Цена, срок и количество могут быть неактуальны.">
                    <WarningIcon className="w-5 h-5 text-orange-500 flex-shrink-0" />
                </IconWithTooltip>
            )}
            <span className="font-bold text-gray-800 dark:text-gray-200 truncate">{part.brand}</span>
            {showSensitiveData && <a href="#" className="text-blue-600 dark:text-blue-400 hover:underline truncate">{part.code}</a>}
            <InfoIcon className="w-4 h-4 text-gray-500 dark:text-gray-400 flex-shrink-0" />
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{part.name}</p>
        </div>
      </div>
      
      <div className="flex items-center gap-4 flex-shrink-0 ml-4">
         <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 w-28 justify-start flex-shrink-0">
            <IconWithTooltip tooltipText={part.return == 1 ? 'Возможен возврат' : 'Возврат невозможен'}>
              <ReturnIcon className={`w-5 h-5 ${part.return == 1 ? 'text-green-600' : 'text-red-500'}`} />
            </IconWithTooltip>
            {part.dealer === 1 && (
              <IconWithTooltip tooltipText="Официальный дилер">
                <RibbonIcon className="w-5 h-5 text-blue-600" />
              </IconWithTooltip>
            )}
            {fastDelivery && (
              <IconWithTooltip tooltipText="Быстрая доставка (в течение 24 часов)">
                <FastTruckIcon className="w-5 h-5 text-red-500" />
              </IconWithTooltip>
            )}
            <IconWithTooltip tooltipText={`Статистика отказов: ${part.rejects}%`}>
              <StatsIcon className="w-5 h-5 text-orange-500" />
            </IconWithTooltip>
            {part.rejects > 20 && (
              <IconWithTooltip tooltipText={`Высокий процент отказов: ${part.rejects}%`}>
                <WarningIcon className="w-5 h-5 text-red-500" />
              </IconWithTooltip>
            )}
        </div>
        <div className="text-sm w-44">
          {part.supplier === 'Rossko' && formattedRosskoTime ? (
            <>
              <p className="font-semibold text-gray-800 dark:text-gray-200">
                {formattedRosskoTime}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Локальный склад Росско
              </p>
            </>
          ) : formattedDeliveryTime ? (
            <p className="font-semibold text-gray-800 dark:text-gray-200">
              {`Ожидаемая дата получения: ${formattedDeliveryTime}`}
            </p>
          ) : null}
          {formattedOrderBeforeTime && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {formattedOrderBeforeTime}
            </p>
          )}
          {part.warehouse_name && (
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate" title={part.warehouse_name}>
              Склад: {part.warehouse_name}
            </p>
          )}
        </div>
        {showSensitiveData && (
          <div className="text-sm w-24">
              <div className="text-gray-700 dark:text-gray-300 truncate font-medium" title={part.supplier}>{part.supplier}</div>
              {supplierConfig?.minDeliveryAmount && supplierConfig.minDeliveryAmount > 0 && (
                  <div className="text-xs text-red-500 truncate" title={`Мин. заказ: ${formatPrice(supplierConfig.minDeliveryAmount)} ₽`}>
                      от {formatPrice(supplierConfig.minDeliveryAmount)} ₽
                  </div>
              )}
          </div>
        )}
        <div className="text-sm text-gray-800 dark:text-gray-300 w-12 text-center">{part.amount}</div>
        <div className="text-sm text-gray-800 dark:text-gray-300 w-12 text-center">{part.packing}</div>
        
        <div className={`flex text-sm ${showSensitiveData ? '' : 'justify-end'}`}>
            {showSensitiveData && <div className="w-24 text-right font-semibold text-gray-700 dark:text-gray-300 pr-2">{formatPrice(part.price)} ₽</div>}
            <div className="w-24 text-right font-bold text-lg text-green-700 dark:text-green-400">{formatPrice(part.sellingPrice ?? 0)} ₽</div>
        </div>

        <div className="w-44 flex items-center justify-end gap-2">
          <QuantityInput
            value={quantity}
            onChange={handleQuantityChange}
            min={0}
            max={part.amount}
            step={packing}
            disabled={part.isStale}
          />
          {onRemove ? (
             <button onClick={() => onRemove(part.offer_key)} title="Удалить из заказа" className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 p-2">
                 <TrashIcon className="w-5 h-5" />
             </button>
          ) : (
            <div className="w-10 h-10 flex items-center justify-center">
              {itemInCart ? (
                <div
                  className="flex items-center justify-center w-9 h-9 border-2 border-green-500 rounded-full transition-all duration-300"
                  title="В корзине"
                >
                  <CartIcon className="w-5 h-5 text-green-500" />
                </div>
              ) : (
                <div className="w-9 h-9"></div> 
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
