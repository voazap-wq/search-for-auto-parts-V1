
import React, { useState, useMemo, useEffect } from 'react';
import type { Part, SearchPerformanceMetric, SupplierConfig, SearchSettings, PartGroupType } from '../types';
import { useDropdown } from '../hooks/useDropdown';
import { PartGroup } from './PartGroup';
import { FilterIcon, TruckIcon, SortIcon, ChevronIcon, StatsIcon, EyeIcon, EyeSlashIcon } from './icons';

export const PartsListHeader = ({ showSensitiveData }: { showSensitiveData: boolean }) => {
  return (
    <div className="flex items-center justify-between p-3 border-b-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="w-5 flex-shrink-0" /> {/* Spacer for left icons */}
        <div>{`Производитель / ${showSensitiveData ? 'Артикул / ' : ''}Наименование`}</div>
      </div>
      <div className="flex items-center gap-4 flex-shrink-0 ml-4">
        <div className="w-28 flex-shrink-0" /> {/* Spacer for right icons */}
        <div className="w-44">Доставка</div>
        {showSensitiveData && <div className="w-24">Поставщик</div>}
        <div className="w-12 text-center">Кол-во</div>
        <div className="w-12 text-center">Кратность</div>
        <div className={`flex text-sm ${showSensitiveData ? 'w-48' : 'w-24 justify-end'}`}>
            {showSensitiveData && <div className="w-24 text-right pr-2">Закупка</div>}
            <div className="w-24 text-right">Продажа</div>
        </div>
        <div className="w-44 text-center"></div>
      </div>
    </div>
  );
};

interface PartsListComponentProps {
    parts: Part[];
    performanceData: {
        brands: SearchPerformanceMetric[];
        parts: SearchPerformanceMetric[];
    };
    onShowPerformance: () => void;
    supplierConfigs: SupplierConfig[];
    showSensitiveData: boolean;
    onToggleSensitiveData: () => void;
    calculateSellingPrice: (price: number | string) => number;
    searchSettings: SearchSettings;
}

const PartsListComponent: React.FC<PartsListComponentProps> = ({ parts, performanceData, onShowPerformance, supplierConfigs, showSensitiveData, onToggleSensitiveData, calculateSellingPrice, searchSettings }) => {
  const [sortOption, setSortOption] = useState('price-asc');
  const [selectedBrands, setSelectedBrands] = useState<Set<string>>(new Set());
  const [brandSortType, setBrandSortType] = useState<'alpha' | 'price'>('alpha');
  const [showInStockOnly, setShowInStockOnly] = useState(false);
  const [selectedSuppliers, setSelectedSuppliers] = useState<Set<string>>(new Set());
  
  const brandDropdown = useDropdown();
  const sortDropdown = useDropdown();
  const supplierDropdown = useDropdown();

  const availableSuppliers = useMemo(() => supplierConfigs.map(c => c.name), [supplierConfigs]);

  useEffect(() => {
    if (availableSuppliers.length > 0) {
        setSelectedSuppliers(new Set(availableSuppliers));
    }
  }, [availableSuppliers]);

  const sortOptions: { [key: string]: string } = {
    'price-asc': 'Дешевые позиции',
    'price-desc': 'Дорогие позиции',
    'delivery-asc': 'По сроку поставки',
  };
  
  const hasPerformanceData = (performanceData?.brands?.length || 0) > 0 || (performanceData?.parts?.length || 0) > 0;

  const hasPerformanceIssues = useMemo(() => {
    const allMetrics = [...(performanceData?.brands || []), ...(performanceData?.parts || [])];
    if (allMetrics.length === 0) return false;
    return allMetrics.some(metric => metric.status === 'error' || metric.time > 5000);
  }, [performanceData]);

  const partsFilteredBySupplierAndStock = useMemo(() => {
    let result = parts;
    if (selectedSuppliers.size > 0 && selectedSuppliers.size < availableSuppliers.length) {
        result = result.filter(p => selectedSuppliers.has(p.supplier));
    }
    if (showInStockOnly) {
      result = result.filter(p => p.stock > 0);
    }
    return result;
  }, [parts, selectedSuppliers, showInStockOnly, availableSuppliers.length]);


  const availableBrands = useMemo(() => {
    const brandMap = new Map<string, { brand: string; minPrice: number }>();
    partsFilteredBySupplierAndStock.forEach(part => {
        const price = parseFloat(part.price);
        if (!brandMap.has(part.brand) || price < brandMap.get(part.brand)!.minPrice) {
            brandMap.set(part.brand, { brand: part.brand, minPrice: price });
        }
    });

    const sortedBrands = Array.from(brandMap.values());

    if (brandSortType === 'alpha') {
        sortedBrands.sort((a, b) => a.brand.localeCompare(b.brand));
    } else {
        sortedBrands.sort((a, b) => a.minPrice - b.minPrice);
    }
    return sortedBrands;
  }, [partsFilteredBySupplierAndStock, brandSortType]);

  const handleBrandSelection = (brand: string) => {
      setSelectedBrands(prev => {
          const newSet = new Set(prev);
          if (newSet.has(brand)) {
              newSet.delete(brand);
          } else {
              newSet.add(brand);
          }
          return newSet;
      });
  };

  const handleSelectAllBrands = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.checked) {
          setSelectedBrands(new Set(availableBrands.map(b => b.brand)));
      } else {
          setSelectedBrands(new Set());
      }
  };

  const handleSupplierSelection = (supplierName: string) => {
    setSelectedSuppliers(prev => {
        const newSet = new Set(prev);
        if (newSet.has(supplierName)) {
            newSet.delete(supplierName);
        } else {
            newSet.add(supplierName);
        }
        return newSet;
    });
  };

  const handleSelectAllSuppliers = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
        setSelectedSuppliers(new Set(availableSuppliers));
    } else {
        setSelectedSuppliers(new Set());
    }
  };

  const getDeliveryDays = (delivery_time: string | null): number => {
    if (!delivery_time) return Infinity;
    const match = delivery_time.match(/\d+/);
    return match ? parseInt(match[0], 10) : Infinity;
  };
  
  const { originalGroups, crossGroups } = useMemo(() => {
    let filteredParts = partsFilteredBySupplierAndStock;

    if (selectedBrands.size > 0) {
      filteredParts = filteredParts.filter(p => selectedBrands.has(p.brand));
    }

    const partsWithSellingPrice = filteredParts.map(p => ({
        ...p,
        sellingPrice: calculateSellingPrice(p.price)
    }));
    
    if (partsWithSellingPrice.length === 0) return { originalGroups: [], crossGroups: [] };
    
    const partSorter = (a: Part, b: Part) => {
        const [key, direction] = sortOption.split('-');
        let comparison = 0;
        switch (key) {
            case 'price':
                comparison = parseFloat(a.price) - parseFloat(b.price);
                break;
            case 'delivery':
                comparison = getDeliveryDays(a.delivery_time) - getDeliveryDays(b.delivery_time);
                break;
            default:
                return 0;
        }
        return direction === 'desc' ? comparison * -1 : comparison;
    };
    
    const processParts = (partsList: (Part & { sellingPrice: number })[]): PartGroupType[] => {
        const groups = new Map<string, (Part & { sellingPrice: number })[]>();
        partsList.forEach(part => {
            const key = part.product_id;
            if (!groups.has(key)) {
                groups.set(key, []);
            }
            groups.get(key)!.push(part);
        });

        const partGroups = Array.from(groups.values()).map(group => {
            let offersToShow: (Part & { sellingPrice: number })[] = [];
            const offerMap = new Map<string, Part & { sellingPrice: number }>();

            const hasPriceLimit = searchSettings.maxPriceOffers > 0;
            const hasDeliveryLimit = searchSettings.maxDeliveryOffers > 0;
            
            if (!hasPriceLimit && !hasDeliveryLimit) {
                offersToShow = [...group];
            } else {
                if (hasPriceLimit) {
                    const priceSorted = [...group].sort((a,b) => parseFloat(a.price) - parseFloat(b.price));
                    priceSorted.slice(0, searchSettings.maxPriceOffers).forEach(o => offerMap.set(o.offer_key, o));
                }
                if (hasDeliveryLimit) {
                    const deliverySorted = [...group].sort((a,b) => getDeliveryDays(a.delivery_time) - getDeliveryDays(b.delivery_time));
                    deliverySorted.slice(0, searchSettings.maxDeliveryOffers).forEach(o => offerMap.set(o.offer_key, o));
                }
                offersToShow = Array.from(offerMap.values());
            }

            if (offersToShow.length === 0) return null;

            const sortedGroup = offersToShow.sort(partSorter);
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
        }).filter((g): g is PartGroupType => g !== null);
        
        return [...partGroups].sort((a, b) => partSorter(a.bestOffer, b.bestOffer));
    };
    
    const originalParts = partsWithSellingPrice.filter(p => !p.cross);
    const crossParts = partsWithSellingPrice.filter(p => p.cross);

    return {
        originalGroups: processParts(originalParts),
        crossGroups: processParts(crossParts),
    };
  }, [partsFilteredBySupplierAndStock, sortOption, selectedBrands, calculateSellingPrice, searchSettings]);

  const partSearchErrors = useMemo(() => {
    return performanceData?.parts?.filter(p => p.status === 'error') || [];
  }, [performanceData]);

  if (parts.length === 0) {
    if (partSearchErrors.length > 0) {
      return (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 text-red-700 dark:text-red-300 p-4 my-4 rounded-md" role="alert">
          <p className="font-bold">Возникли ошибки при поиске деталей по некоторым поставщикам:</p>
          <ul className="mt-2 list-disc list-inside text-sm">
            {partSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
          </ul>
        </div>
      );
    }
    return <p className="text-center text-gray-500 dark:text-gray-400">Нет деталей для отображения. Начните поиск выше.</p>;
  }

  const allBrandsSelected = selectedBrands.size > 0 && selectedBrands.size === availableBrands.length;
  const allSuppliersSelected = selectedSuppliers.size === availableSuppliers.length;

  return (
    <div>
        <div className="flex justify-between items-center mb-4 bg-gray-100 dark:bg-gray-800/50 p-2 rounded-md border dark:border-gray-700">
          <div className="flex items-center gap-2">
            {/* Brand Filter Dropdown */}
            <div className="relative" ref={brandDropdown.ref}>
                <button onClick={() => brandDropdown.setIsOpen(!brandDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-800 dark:text-gray-200">
                    <FilterIcon className="w-4 h-4" />
                    <span>Каталоги</span>
                    <ChevronIcon isExpanded={brandDropdown.isOpen} className="w-4 h-4" />
                </button>
                {brandDropdown.isOpen && (
                    <div className="absolute z-20 mt-2 w-80 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-md shadow-lg">
                        <div className="p-3 border-b dark:border-gray-700">
                            <div className="flex justify-between items-center mb-2">
                                <span className="font-semibold text-sm">Выберите каталоги:</span>
                                <div>
                                    <button onClick={() => setBrandSortType('alpha')} className={`text-sm ${brandSortType === 'alpha' ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-500 dark:text-gray-400'}`}>По алф. ↓</button>
                                    <span className="mx-1 text-gray-300 dark:text-gray-600">|</span>
                                    <button onClick={() => setBrandSortType('price')} className={`text-sm ${brandSortType === 'price' ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-500 dark:text-gray-400'}`}>По цене</button>
                                </div>
                            </div>
                            <div className="flex items-center">
                                <input type="checkbox" id="all-brands" checked={allBrandsSelected} onChange={handleSelectAllBrands} className="h-4 w-4 accent-blue-600 bg-white dark:bg-gray-700 border-gray-400 dark:border-gray-500 rounded focus:ring-blue-500" />
                                <label htmlFor="all-brands" className="ml-2 text-sm font-medium">Все каталоги</label>
                            </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-3">
                            {availableBrands.map(({ brand, minPrice }) => (
                                <div key={brand} className="flex items-center justify-between mb-2">
                                  <div className="flex items-center">
                                    <input
                                      type="checkbox"
                                      id={`brand-${brand}`}
                                      checked={selectedBrands.has(brand)}
                                      onChange={() => handleBrandSelection(brand)}
                                      className="h-4 w-4 accent-blue-600 bg-white dark:bg-gray-700 border-gray-400 dark:border-gray-500 rounded focus:ring-blue-500"
                                    />
                                    <label htmlFor={`brand-${brand}`} className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">{brand}</label>
                                  </div>
                                  <span className="text-sm text-gray-500 dark:text-gray-400">от {minPrice.toLocaleString('ru-RU')} р.</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Supplier Filter Dropdown */}
            <div className="relative" ref={supplierDropdown.ref}>
                <button onClick={() => supplierDropdown.setIsOpen(!supplierDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-800 dark:text-gray-200">
                    <TruckIcon className="w-4 h-4" />
                    <span>Поставщики ({selectedSuppliers.size})</span>
                    <ChevronIcon isExpanded={supplierDropdown.isOpen} className="w-4 h-4" />
                </button>
                {supplierDropdown.isOpen && (
                    <div className="absolute z-20 mt-2 w-64 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-md shadow-lg">
                        <div className="p-3 border-b dark:border-gray-700">
                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    id="all-suppliers"
                                    checked={allSuppliersSelected}
                                    onChange={handleSelectAllSuppliers}
                                    className="h-4 w-4 accent-blue-600 bg-white dark:bg-gray-700 border-gray-400 dark:border-gray-500 rounded focus:ring-blue-500"
                                />
                                <label htmlFor="all-suppliers" className="ml-2 text-sm font-medium">Все поставщики</label>
                            </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-3">
                            {availableSuppliers.map(supplier => (
                                <div key={supplier} className="flex items-center mb-2">
                                    <input
                                        type="checkbox"
                                        id={`supplier-${supplier}`}
                                        checked={selectedSuppliers.has(supplier)}
                                        onChange={() => handleSupplierSelection(supplier)}
                                        className="h-4 w-4 accent-blue-600 bg-white dark:bg-gray-700 border-gray-400 dark:border-gray-500 rounded focus:ring-blue-500"
                                    />
                                    <label htmlFor={`supplier-${supplier}`} className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">{supplier}</label>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            
            <button
              onClick={() => setShowInStockOnly(prev => !prev)}
              className={`flex items-center gap-2 px-4 py-2 border rounded-md text-sm transition-colors ${
                showInStockOnly
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200'
              }`}
            >
              <TruckIcon className="w-4 h-4" />
              <span>На складе</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            {/* Sort Dropdown */}
            <div className="relative" ref={sortDropdown.ref}>
                <button onClick={() => sortDropdown.setIsOpen(!sortDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-800 dark:text-gray-200">
                    <SortIcon className="w-4 h-4" />
                    <span>{sortOptions[sortOption]}</span>
                     <ChevronIcon isExpanded={sortDropdown.isOpen} className="w-4 h-4" />
                </button>
                {sortDropdown.isOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-56 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-md shadow-lg">
                        <div className="p-2">
                          <p className="text-sm text-gray-500 dark:text-gray-400 px-2 py-1">Сортировать по:</p>
                          {Object.entries(sortOptions).map(([key, value]) => (
                               <button
                                  key={key}
                                  onClick={() => { setSortOption(key); sortDropdown.setIsOpen(false); }}
                                  className={`w-full text-left px-4 py-2 text-sm rounded ${sortOption === key ? 'bg-blue-500 text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                              >
                                  {value}
                              </button>
                          ))}
                        </div>
                    </div>
                )}
            </div>
            {hasPerformanceData && (
                 <button 
                    onClick={onShowPerformance} 
                    className={`relative flex items-center gap-2 px-4 py-2 border rounded-md text-sm transition-colors ${
                        hasPerformanceIssues 
                        ? 'bg-red-100 border-red-300 text-red-700 dark:bg-red-900/40 dark:border-red-700 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-900/60 animate-pulse' 
                        : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200'
                    }`} 
                    title="Отчет о производительности поиска"
                >
                    <StatsIcon className={`w-4 h-4 ${hasPerformanceIssues ? 'text-red-700 dark:text-red-300' : ''}`} />
                    <span>Отчет</span>
                </button>
            )}
            <button
                type="button"
                onClick={onToggleSensitiveData}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200"
                title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
            >
                {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                <span className="hidden sm:inline">Клиент</span>
            </button>
          </div>
        </div>

        {partSearchErrors.length > 0 && (
          <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 text-red-700 dark:text-red-300 p-4 mb-4 rounded-md" role="alert">
              <p className="font-bold">Возникли ошибки при поиске деталей по некоторым поставщикам:</p>
              <ul className="mt-2 list-disc list-inside text-sm">
                  {partSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
              </ul>
          </div>
        )}

        <div className="space-y-6 mt-1">
            {originalGroups.length > 0 && (
                <div>
                  <h3 className="text-xl font-semibold mb-3 text-gray-800 dark:text-gray-200">Запрошенный артикул</h3>
                  <PartsListHeader showSensitiveData={showSensitiveData} />
                  {originalGroups.map(group => <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />)}
                </div>
            )}
            {crossGroups.length > 0 && (
                <div>
                  <h3 className="text-xl font-semibold mb-3 text-gray-800 dark:text-gray-200">Аналоги</h3>
                  <PartsListHeader showSensitiveData={showSensitiveData} />
                  {crossGroups.map(group => <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />)}
                </div>
            )}
        </div>
    </div>
  );
};

export default PartsListComponent;
