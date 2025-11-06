import React, { useState, useMemo } from 'react';
// FIX: Import the View type to ensure type safety for navigation.
import type { ClientBasket, Part, PartGroupType, SupplierConfig, View } from '../types';
import { ChevronIcon, TrashIcon, UsersIcon, PhoneIcon, EyeIcon, EyeSlashIcon, RefreshIcon, Spinner } from './icons';
import { PartGroup, PartsListHeader } from '../App';
import { searchParts } from '../services/apiService';
import { DEFAULT_DELIVERY_KEY } from '../constants';


interface ClientBasketsProps {
    baskets: ClientBasket[];
    onDelete: (id: string) => void;
    onUpdate: (updatedBasket: ClientBasket) => void;
    onLoad: (basket: ClientBasket) => void;
    // FIX: Update the onNavigate prop to use the specific View type instead of a generic string.
    onNavigate: (view: View) => void;
    supplierConfigs: SupplierConfig[];
    calculateSellingPrice: (price: number | string) => number;
    isLoading: boolean;
    error: string | null;
}

const BasketDetailsView = ({ items, supplierConfigs, showSensitiveData, calculateSellingPrice }: { items: (Part & { isStale?: boolean })[], supplierConfigs: SupplierConfig[], showSensitiveData: boolean, calculateSellingPrice: (price: number | string) => number }) => {
    const partGroups = useMemo(() => {
        const partsWithSellingPrice = items.map(p => ({
            ...p,
            sellingPrice: calculateSellingPrice(p.price)
        }));

        const groups = new Map<string, (Part & { sellingPrice: number; isStale?: boolean })[]>();
        partsWithSellingPrice.forEach(part => {
            const key = part.product_id;
            if (!groups.has(key)) {
                groups.set(key, []);
            }
            groups.get(key)!.push(part);
        });

        const partGroupsResult = Array.from(groups.values()).map(group => {
            const sortedGroup = [...group].sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
            if (sortedGroup.length === 0) return null;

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

        return partGroupsResult.sort((a, b) => parseFloat(a.bestOffer.price) - parseFloat(b.bestOffer.price));
    }, [items, calculateSellingPrice]);

    return (
        <div className="border-t">
            <PartsListHeader showSensitiveData={showSensitiveData} />
            <div className="p-2 bg-gray-50">
                {partGroups.map(group => (
                    <PartGroup 
                        key={group.productId} 
                        group={group} 
                        supplierConfigs={supplierConfigs} 
                        showSensitiveData={showSensitiveData} 
                    />
                ))}
            </div>
        </div>
    );
};


const ClientBasketsComponent: React.FC<ClientBasketsProps> = ({ baskets, onDelete, onUpdate, onLoad, onNavigate, supplierConfigs, calculateSellingPrice, isLoading, error }) => {
    const [expandedBasketId, setExpandedBasketId] = useState<string | null>(null);
    const [showSensitiveData, setShowSensitiveData] = useState(true);
    const [refreshingBasketId, setRefreshingBasketId] = useState<string | null>(null);


    const toggleBasketDetails = (basketId: string) => {
        setExpandedBasketId(prevId => (prevId === basketId ? null : basketId));
    };
    
    const handleRefresh = async (basketToRefresh: ClientBasket) => {
        setRefreshingBasketId(basketToRefresh.id);
        try {
            const uniquePartsToSearch = [...new Map(basketToRefresh.items.map(item =>
                [`${item.brand}|${item.code}`, { brand: item.brand, code: item.code }]
            )).values()];

            const searchPromises = uniquePartsToSearch.map(part => 
                searchParts(part.brand, part.code, DEFAULT_DELIVERY_KEY)
            );
            const searchResults = await Promise.all(searchPromises);
            
            const allAvailableParts = searchResults.flatMap(result => result.parts);
            const availablePartsMap = new Map(allAvailableParts.map(p => [p.offer_key, p]));

            const newItems = basketToRefresh.items.map(oldItem => {
                const updatedItem = availablePartsMap.get(oldItem.offer_key);
                if (updatedItem) {
                    return updatedItem;
                } else {
                    return { ...oldItem, isStale: true };
                }
            });

            const updatedBasket: ClientBasket = {
                ...basketToRefresh,
                items: newItems,
                lastRefreshed: new Date().toISOString(),
            };
            onUpdate(updatedBasket);
        } catch (error: any) {
            console.error("Failed to refresh basket", error);
            alert(`Не удалось обновить корзину: ${error.message}`);
        } finally {
            setRefreshingBasketId(null);
        }
    };
    
    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-40">
                <Spinner className="w-8 h-8 text-blue-600" />
                <p className="ml-4 text-gray-600">Загрузка клиентских корзин...</p>
            </div>
        );
    }

    if (error) {
         return (
             <div className="text-center p-8 bg-red-50 rounded-lg shadow-md border border-red-200">
                <h2 className="text-2xl font-bold text-red-700">Ошибка</h2>
                <p className="text-red-600 mt-2">{error}</p>
            </div>
         );
    }

    if (baskets.length === 0) {
        return (
            <div className="text-center p-8 bg-white rounded-lg shadow-md">
                <UsersIcon className="w-12 h-12 mx-auto text-gray-300 mb-4" />
                <h2 className="text-2xl font-bold text-gray-800">Клиентские корзины пусты</h2>
                <p className="text-gray-500 mt-2">Вы можете сохранять корзины для клиентов со страницы оформления заказа.</p>
                <button
                    onClick={() => onNavigate('search')}
                    className="mt-6 bg-blue-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
                >
                    Перейти к поиску
                </button>
            </div>
        );
    }
    
    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                 <h2 className="text-3xl font-bold text-gray-800">Клиентские корзины</h2>
                 <button
                    type="button"
                    onClick={() => setShowSensitiveData(p => !p)}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                    title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
                >
                    {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                    <span className="hidden sm:inline">Клиентский вид</span>
                </button>
            </div>
            <div className="space-y-4">
                {baskets.map(basket => (
                    <div key={basket.id} className="bg-white border rounded-lg shadow-sm overflow-hidden">
                        <div className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center">
                            <div className="flex-grow mb-4 sm:mb-0">
                                <p className="font-bold text-lg text-gray-800">{basket.clientName}</p>
                                {basket.clientPhone && (
                                    <p className="text-sm text-gray-600 flex items-center gap-1.5 mt-1">
                                        <PhoneIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                        <span className="font-medium">{basket.clientPhone}</span>
                                    </p>
                                )}
                                <p className="text-sm text-gray-600 mt-1">VIN: <span className="font-mono bg-gray-100 px-1 rounded">{basket.vin}</span></p>
                                <p className="text-xs text-gray-400 mt-1">
                                    Создано: {new Date(basket.createdAt).toLocaleString('ru-RU')} | Позиций: {basket.items.length}
                                    {basket.createdByEmail && <span className="font-semibold"> | Создал: {basket.createdByEmail}</span>}
                                    {basket.lastRefreshed && (
                                        <span className="text-blue-600"> | Обновлено: {new Date(basket.lastRefreshed).toLocaleString('ru-RU')}</span>
                                    )}
                                </p>
                                {basket.notes && <p className="text-sm text-gray-500 mt-2 italic">Примечание: {basket.notes}</p>}
                            </div>
                            <div className="flex items-center gap-2 self-start sm:self-center">
                                <button onClick={() => onDelete(basket.id)} className="p-2 text-gray-400 hover:text-red-600 transition-colors" title="Удалить корзину">
                                    <TrashIcon className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={() => handleRefresh(basket)}
                                    disabled={refreshingBasketId === basket.id}
                                    className="bg-white border border-gray-300 text-gray-700 font-semibold px-4 py-2 rounded-md hover:bg-gray-50 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-wait text-sm flex items-center gap-1.5"
                                    title="Обновить цены и наличие позиций"
                                >
                                    {refreshingBasketId === basket.id ? (
                                        <>
                                            <Spinner className="w-4 h-4" />
                                            <span>Обновление...</span>
                                        </>
                                    ) : (
                                        <>
                                            <RefreshIcon className="w-4 h-4" />
                                            <span>Обновить</span>
                                        </>
                                    )}
                                </button>
                                <button onClick={() => onLoad(basket)} className="bg-blue-600 text-white font-semibold px-4 py-2 rounded-md hover:bg-blue-700 text-sm">
                                    Загрузить в корзину
                                </button>
                                <button onClick={() => toggleBasketDetails(basket.id)} className="p-2 text-gray-500" title="Показать/скрыть детали">
                                     <ChevronIcon isExpanded={expandedBasketId === basket.id} className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        {expandedBasketId === basket.id && <BasketDetailsView items={basket.items} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} calculateSellingPrice={calculateSellingPrice} />}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ClientBasketsComponent;