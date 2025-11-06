
import React, { useState } from 'react';
import type { PartGroupType, SupplierConfig } from '../types';
import { ChevronIcon } from './icons';
import { PartRow } from './PartRow';

interface PartGroupProps {
  group: PartGroupType;
  supplierConfigs: SupplierConfig[];
  showSensitiveData: boolean;
}

export const PartGroup: React.FC<PartGroupProps> = ({ group, supplierConfigs, showSensitiveData }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 mb-2 overflow-hidden">
      <PartRow part={group.bestOffer} isBestOffer={true} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
      
      {isExpanded && group.otherOffers.map(offer => (
        <PartRow key={offer.offer_key} part={offer} isBestOffer={false} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
      ))}
      
      {group.otherOffers.length > 0 && (
        <div className="text-right p-2 bg-gray-50 dark:bg-gray-700/50 border-t border-gray-200 dark:border-gray-700">
          <button onClick={() => setIsExpanded(!isExpanded)} className="text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium">
            {isExpanded ? 'Скрыть' : `Показать все предложения (еще ${group.otherOffers.length})`}
             <ChevronIcon isExpanded={isExpanded} className="w-4 h-4 inline-block ml-1" />
          </button>
        </div>
      )}
    </div>
  );
};
