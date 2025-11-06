
import React, { useState, useEffect, useMemo } from 'react';
import type { CartItem, Payer, RosskoCheckoutDetails, RosskoDelivery, SupplierConfig } from '../types';
import { useCart } from '../contexts/CartContext';
import { createOrder, getPayers, getRosskoCheckoutDetails, createRosskoOrder, getRosskoDeliveryWaves } from '../services/apiService';
import { DEFAULT_DELIVERY_KEY, DELIVERY_OPTIONS } from '../constants';
import { useDropdown } from '../hooks/useDropdown';
import { Spinner, CloseIcon, EyeIcon, EyeSlashIcon, CalendarIcon, UsersIcon } from './icons';
import CalendarComponent from './CalendarComponent';
import { PartsListHeader } from './PartsListComponent';
import { PartRow } from './PartRow';
import { formatPrice } from '../utils/formatters';

const SaveClientBasketModal = ({
    isOpen,
    onClose,
    onSave
}: {
    isOpen: boolean;
    onClose: () => void;
    onSave: (clientName: string, clientPhone: string, vin: string, notes: string) => void;
}) => {
    const [clientName, setClientName] = useState('');
    const [clientPhone, setClientPhone] = useState('');
    const [vin, setVin] = useState('');
    const [notes, setNotes] = useState('');

    if (!isOpen) return null;

    const handleSave = () => {
        if (clientName.trim() && vin.trim()) {
            onSave(clientName, clientPhone, vin, notes);
            // Сброс полей после сохранения
            setClientName('');
            setClientPhone('');
            setVin('');
            setNotes('');
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b dark:border-gray-700">
                    <h3 className="text-lg font-semibold">Сохранить корзину для клиента</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="client-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Имя клиента</label>
                        <input
                            type="text"
                            id="client-name"
                            value={clientName}
                            onChange={e => setClientName(e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            placeholder="Иван"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="client-phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Номер телефона</label>
                        <input
                            type="tel"
                            id="client-phone"
                            value={clientPhone}
                            onChange={e => setClientPhone(e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            placeholder="+7 (999) 999-99-99"
                        />
                    </div>
                    <div>
                        <label htmlFor="client-vin" className="block text-sm font-medium text-gray-700 dark:text-gray-300">VIN-номер</label>
                        <input
                            type="text"
                            id="client-vin"
                            value={vin}
                            onChange={e => setVin(e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            placeholder="XTA210930Y1234567"
                            required
                        />
                    </div>
                     <div>
                        <label htmlFor="client-notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Примечание</label>
                        <textarea
                            id="client-notes"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            rows={3}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            placeholder="Например, 'передние тормозные колодки и диски'"
                        />
                    </div>
                </div>
                <div className="px-6 py-4 bg-gray-50 dark:bg-gray-700/50 border-t dark:border-gray-700 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 dark:bg-gray-600 text-gray-800 dark:text-gray-200 px-4 py-2 rounded-md hover:bg-gray-300 dark:hover:bg-gray-500">
                        Отмена
                    </button>
                    <button onClick={handleSave} className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:bg-blue-300" disabled={!clientName.trim() || !vin.trim()}>
                        Сохранить
                    </button>
                </div>
            </div>
        </div>
    );
};

const OrderPlacementComponent = ({ onBackToSearch, supplierConfigs, showSensitiveData, onToggleSensitiveData, calculateSellingPrice, onSaveClientBasket }: { onBackToSearch: () => void; supplierConfigs: SupplierConfig[], showSensitiveData: boolean, onToggleSensitiveData: () => void, calculateSellingPrice: (price: number | string) => number, onSaveClientBasket: (name: string, phone: string, vin: string, notes: string) => void }) => {
    const { cart, clearCart, removeFromCart } = useCart();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    
    // Autoeuro state
    const [deliveryKey, setDeliveryKey] = useState(DEFAULT_DELIVERY_KEY);
    const [payerKey, setPayerKey] = useState('');
    const [waitAllGoods, setWaitAllGoods] = useState<0 | 1>(0);
    const [comment, setComment] = useState('');
    const [deliveryDate, setDeliveryDate] = useState('');
    const [payers, setPayers] = useState<Payer[]>([]);
    const [isPayersLoading, setIsPayersLoading] = useState(true);
    const [payersError, setPayersError] = useState<string | null>(null);

    // Rossko state
    const [rosskoCheckoutDetails, setRosskoCheckoutDetails] = useState<RosskoCheckoutDetails | null>(null);
    const [isRosskoDetailsLoading, setIsRosskoDetailsLoading] = useState(true);
    const [rosskoPaymentId, setRosskoPaymentId] = useState('');
    const [rosskoRequisiteId, setRosskoRequisiteId] = useState('');
    const [contactName, setContactName] = useState('Тест');
    const [contactPhone, setContactPhone] = useState('89165270101');
    const [rosskoComment, setRosskoComment] = useState('');
    const [deliveryParts, setDeliveryParts] = useState(true);
    
    const getToday_YYYY_MM_DD = () => {
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const [rosskoDeliveryDate, setRosskoDeliveryDate] = useState(getToday_YYYY_MM_DD());
    const [rosskoDeliveries, setRosskoDeliveries] = useState<RosskoDelivery[]>([]);
    const [selectedRosskoDeliveryId, setSelectedRosskoDeliveryId] = useState<string | null>(null);
    const [isRosskoDeliveriesLoading, setIsRosskoDeliveriesLoading] = useState(false);
    const [rosskoDeliveriesError, setRosskoDeliveriesError] = useState<string | null>(null);

    const paymentOptions = rosskoCheckoutDetails?.PaymentType?.payment;
    const companyOptions = rosskoCheckoutDetails?.CompanyList?.company;

    const calendarDropdown = useDropdown();
    const deliveryDateCalendarDropdown = useDropdown();
    
    const supplierTypeMap = useMemo(() => new Map(supplierConfigs.map(c => [c.name, c.type])), [supplierConfigs]);

    const hasAutoeuroItems = useMemo(() => cart.some(item => supplierTypeMap.get(item.supplier) === 'autoeuro'), [cart, supplierTypeMap]);
    const hasRosskoItems = useMemo(() => cart.some(item => supplierTypeMap.get(item.supplier) === 'rossko'), [cart, supplierTypeMap]);

    useEffect(() => {
        if (hasAutoeuroItems) {
            const fetchPayers = async () => {
                try {
                    setIsPayersLoading(true);
                    setPayersError(null);
                    const fetchedPayers = await getPayers();
                    setPayers(fetchedPayers);
                    if (fetchedPayers.length > 0) {
                        setPayerKey(fetchedPayers[0].payer_key);
                    }
                } catch (err: any) {
                    setPayersError(err.message || 'Не удалось загрузить список плательщиков.');
                } finally {
                    setIsPayersLoading(false);
                }
            };
            fetchPayers();
        }
    }, [hasAutoeuroItems]);

    useEffect(() => {
        if (hasRosskoItems) {
            const fetchRosskoDetails = async () => {
                setIsRosskoDetailsLoading(true);
                try {
                    const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
                    if (!rosskoConfig) throw new Error("Поставщик Rossko не настроен");

                    const details = await getRosskoCheckoutDetails(rosskoConfig);
                    setRosskoCheckoutDetails(details);
                    
                    if (details?.PaymentType?.payment) {
                        const paymentTypes = Array.isArray(details.PaymentType.payment) ? details.PaymentType.payment : [details.PaymentType.payment];
                        if (paymentTypes.length > 0) {
                            setRosskoPaymentId(String(paymentTypes[0].id));
                        }
                    }

                    if (details?.CompanyList?.company) {
                        const companies = Array.isArray(details.CompanyList.company) ? details.CompanyList.company : [details.CompanyList.company];
                        if (companies.length > 0) {
                            setRosskoRequisiteId(String(companies[0].id));
                        }
                    }
                } catch (err: any) {
                    setError(prev => (prev ? `${prev}\n` : '') + `Ошибка загрузки данных для Rossko: ${err.message}`);
                } finally {
                    setIsRosskoDetailsLoading(false);
                }
            };
            fetchRosskoDetails();
        }
    }, [hasRosskoItems, supplierConfigs]);

    useEffect(() => {
        if (hasRosskoItems) {
            const fetchRosskoWaves = async () => {
                setIsRosskoDeliveriesLoading(true);
                setRosskoDeliveriesError(null);
                setRosskoDeliveries([]);
                setSelectedRosskoDeliveryId(null);
                try {
                    const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
                    if (!rosskoConfig) throw new Error("Поставщик Rossko не настроен");
                    if (!rosskoConfig.addressIds || rosskoConfig.addressIds.length === 0) throw new Error("Адрес доставки для Rossko не указан в настройках");

                    const waves = await getRosskoDeliveryWaves({
                        date: rosskoDeliveryDate,
                        address_id: rosskoConfig.addressIds[0],
                    }, rosskoConfig);
                    
                    setRosskoDeliveries(waves);
                    if (waves.length > 0) {
                        setSelectedRosskoDeliveryId(waves[0].id);
                    }
                } catch (err: any) {
                    setRosskoDeliveriesError(`Ошибка загрузки способов доставки Rossko: ${err.message}`);
                } finally {
                    setIsRosskoDeliveriesLoading(false);
                }
            };
            fetchRosskoWaves();
        }
    }, [hasRosskoItems, supplierConfigs, rosskoDeliveryDate]);

    const groupedCart = useMemo(() => {
        return cart.reduce((acc, item) => {
            (acc[item.supplier] = acc[item.supplier] || []).push(item);
            return acc;
        }, {} as Record<string, CartItem[]>);
    }, [cart]);

    const totalAmount = useMemo(() => {
        return cart.reduce((sum, item) => sum + parseFloat(item.price) * item.quantity, 0);
    }, [cart]);

    const handleOrderSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        setIsLoading(true);
        setError(null);
        setOrderSuccess(null);

        const promises = [];
        const results: { supplier: string; success: boolean; data?: any; error?: string }[] = [];

        if (hasAutoeuroItems) {
            if (!payerKey) {
                setError("Пожалуйста, выберите плательщика для Autoeuro.");
                setIsLoading(false);
                return;
            }
            const autoeuroItems = cart.filter(item => supplierTypeMap.get(item.supplier) === 'autoeuro');
            const items = autoeuroItems.map(item => ({
                offer_key: item.offer_key,
                quantity: item.quantity,
            }));
            promises.push(
                createOrder({ deliveryKey, payerKey, items, waitAllGoods, comment, deliveryDate: deliveryDate || undefined })
                    .then(result => results.push({ supplier: 'Autoeuro', success: true, data: result }))
                    .catch(err => results.push({ supplier: 'Autoeuro', success: false, error: err.message }))
            );
        }

        if (hasRosskoItems) {
            const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
            if (!rosskoPaymentId || !rosskoRequisiteId || !contactName || !contactPhone || !selectedRosskoDeliveryId || !rosskoConfig?.addressIds || rosskoConfig.addressIds.length === 0) {
                setError("Пожалуйста, заполните все данные для заказа Rossko, включая способ и адрес доставки в настройках.");
                setIsLoading(false);
                return;
            }
             if (!rosskoConfig) {
                 setError("Поставщик Rossko не настроен");
                 setIsLoading(false);
                 return;
            }
            const rosskoItems = cart.filter(item => supplierTypeMap.get(item.supplier) === 'rossko');
            
            promises.push(
                createRosskoOrder({
                    paymentId: rosskoPaymentId,
                    requisiteId: rosskoRequisiteId,
                    contact: { name: contactName, phone: contactPhone, comment: rosskoComment },
                    deliveryParts,
                    items: rosskoItems,
                    deliveryId: selectedRosskoDeliveryId,
                    addressId: rosskoConfig.addressIds[0],
                }, rosskoConfig)
                    .then(result => results.push({ supplier: 'Rossko', success: true, data: result }))
                    .catch(err => results.push({ supplier: 'Rossko', success: false, error: err.message }))
            );
        }

        await Promise.all(promises);
        setIsLoading(false);
        
        const successfulSuppliers = results.filter(r => r.success).map(r => r.supplier);
        const successMessages = results
            .filter(r => r.success)
            .map(r => {
                if (r.supplier === 'Autoeuro') return `Заказ для Autoeuro №${r.data.order_id} успешно создан!`;
                if (r.supplier === 'Rossko') return `Заказ для Rossko №${r.data.order_ids.join(', ')} успешно создан!`;
                return '';
            });
        
        const errorMessages = results
            .filter(r => !r.success)
            .map(r => `Ошибка при создании заказа для ${r.supplier}: ${r.error}`);

        if (successMessages.length > 0) {
            setOrderSuccess(successMessages.join('\n'));
            // Remove only successfully ordered items from cart
             const successfulOfferKeys = cart
                .filter(item => {
                    const type = supplierTypeMap.get(item.supplier);
                    return (type === 'autoeuro' && successfulSuppliers.includes('Autoeuro')) ||
                           (type === 'rossko' && successfulSuppliers.includes('Rossko'));
                })
                .map(item => item.offer_key);
            successfulOfferKeys.forEach(key => removeFromCart(key));
        }
        
        if (errorMessages.length > 0) {
            setError(errorMessages.join('\n'));
        }
    };
    
    const handleDateChange = (date: string) => {
        setDeliveryDate(date);
        calendarDropdown.setIsOpen(false);
    };

    const formatDateForDisplay = (dateStr: string): string => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const [year, month, day] = parts;
        return `${day}.${month}.${year}`;
    };

    const formatTime = (isoString: string) => new Date(isoString).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    if (orderSuccess && cart.length === 0) {
        return (
            <div className="text-center p-8 bg-white dark:bg-gray-800 rounded-lg shadow-md">
                <p className="text-green-600 dark:text-green-400 font-semibold text-lg mb-4 whitespace-pre-wrap">{orderSuccess}</p>
                {error && <p className="text-red-600 dark:text-red-400 mb-4 whitespace-pre-wrap">{error}</p>}
                <button onClick={onBackToSearch} className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700">Вернуться к поиску</button>
            </div>
        );
    }
    
    if (cart.length === 0 && !orderSuccess) {
       return (
            <div className="text-center p-8 bg-white dark:bg-gray-800 rounded-lg shadow-md">
                <p className="text-gray-600 dark:text-gray-300 font-semibold text-lg mb-4">Ваша корзина пуста</p>
                <button onClick={onBackToSearch} className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700">Начать поиск</button>
            </div>
        );
    }

    return (
        <div className="space-y-8">
             <SaveClientBasketModal 
                isOpen={isSaveModalOpen}
                onClose={() => setIsSaveModalOpen(false)}
                onSave={(name, phone, vin, notes) => {
                    onSaveClientBasket(name, phone, vin, notes);
                    setIsSaveModalOpen(false);
                }}
            />
            <div className="flex justify-between items-center">
                <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-200">Оформление заказа</h2>
                <div className="flex items-center gap-4">
                    <button
                        type="button"
                        onClick={onToggleSensitiveData}
                        className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200"
                        title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
                    >
                        {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                        <span className="hidden sm:inline">Клиентский вид</span>
                    </button>
                    <button onClick={onBackToSearch} className="text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                        Вернуться к поиску
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                <div className="lg:col-span-2 space-y-6">
                    {Object.entries(groupedCart).map(([supplier, items]) => (
                        <div key={supplier} className="bg-white dark:bg-gray-800 p-4 sm:p-6 rounded-lg shadow-md">
                            <h3 className="text-xl font-semibold border-b dark:border-gray-700 pb-3 text-gray-700 dark:text-gray-300">
                                Состав заказа: <span className="font-bold text-blue-600 dark:text-blue-400">{supplier}</span>
                            </h3>
                            <div className="mt-4 -mx-4 sm:-mx-6">
                                <PartsListHeader showSensitiveData={showSensitiveData} />
                                {items.map(item => {
                                    const sellingPrice = calculateSellingPrice(item.price);
                                    const partWithPrice = { ...item, sellingPrice };
                                    return (
                                        <PartRow
                                            key={item.offer_key}
                                            part={partWithPrice}
                                            isBestOffer={false}
                                            onRemove={removeFromCart}
                                            supplierConfigs={supplierConfigs}
                                            showSensitiveData={showSensitiveData}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>


                {/* Right Column: Summary & Form */}
                <div className="lg:col-span-1 bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md h-fit sticky top-24">
                    <h3 className="text-xl font-semibold border-b dark:border-gray-700 pb-3 mb-4 text-gray-700 dark:text-gray-300">Детали заказа</h3>
                    <form onSubmit={handleOrderSubmit} className="space-y-4">
                        {/* Autoeuro Fields */}
                        {hasAutoeuroItems && (
                            <div className="p-4 border dark:border-gray-700 rounded-md space-y-4">
                                <h4 className="font-semibold text-gray-600 dark:text-gray-400">Настройки для Autoeuro</h4>
                                <div>
                                    <label htmlFor="delivery_key" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Способ доставки</label>
                                    <select id="delivery_key" value={deliveryKey} onChange={e => setDeliveryKey(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500">
                                        {Object.entries(DELIVERY_OPTIONS).map(([key, name]) => (
                                            <option key={key} value={key}>{name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="payer_key" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Плательщик</label>
                                    <select id="payer_key" value={payerKey} onChange={e => setPayerKey(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500" disabled={isPayersLoading || payers.length === 0}>
                                        {isPayersLoading && <option>Загрузка...</option>}
                                        {!isPayersLoading && payers.length === 0 && <option>Плательщики не найдены</option>}
                                        {payers.map((payer) => ( <option key={payer.payer_key} value={payer.payer_key}>{payer.payer_name}</option> ))}
                                    </select>
                                    {payersError && <p className="text-red-500 dark:text-red-400 text-xs mt-1">{payersError}</p>}
                                </div>
                                <div>
                                    <label htmlFor="delivery_date_button" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Желаемая дата получения</label>
                                    <div className="relative" ref={calendarDropdown.ref}>
                                        <button type="button" id="delivery_date_button" onClick={() => calendarDropdown.setIsOpen(!calendarDropdown.isOpen)} className="w-full p-2 text-left bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex justify-between items-center">
                                            <span className={deliveryDate ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}>{deliveryDate ? formatDateForDisplay(deliveryDate) : 'ДД.ММ.ГГГГ'}</span>
                                            <CalendarIcon className="w-5 h-5 text-gray-400" />
                                        </button>
                                        {deliveryDate && ( <button type="button" onClick={() => setDeliveryDate('')} className="absolute inset-y-0 right-8 flex items-center pr-2 text-gray-400 hover:text-gray-600" title="Очистить дату"><CloseIcon className="h-4 w-4" /></button>)}
                                        {calendarDropdown.isOpen && ( <div className="absolute z-10 mt-2 right-0 sm:right-auto sm:left-0"><CalendarComponent value={deliveryDate} onChange={handleDateChange} /></div>)}
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="comment" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Комментарий (Autoeuro)</label>
                                    <textarea id="comment" value={comment} onChange={e => setComment(e.target.value)} rows={2} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500"></textarea>
                                </div>
                                <div className="flex items-center">
                                    <input id="wait_all_goods" type="checkbox" checked={waitAllGoods === 1} onChange={e => setWaitAllGoods(e.target.checked ? 1 : 0)} className="h-4 w-4 accent-blue-600 text-blue-600 border-gray-300 dark:border-gray-500 rounded focus:ring-blue-500 bg-white dark:bg-gray-700" />
                                    <label htmlFor="wait_all_goods" className="ml-2 block text-sm text-gray-900 dark:text-gray-300">Доставить весь заказ Autoeuro сразу</label>
                                </div>
                            </div>
                        )}

                        {/* Rossko Fields */}
                        {hasRosskoItems && (
                            <div className="p-4 border dark:border-gray-700 rounded-md space-y-4">
                                <h4 className="font-semibold text-gray-600 dark:text-gray-400">Настройки для Rossko</h4>
                                {isRosskoDetailsLoading ? <Spinner/> :
                                <>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Способ и дата доставки</label>
                                    <div className="relative" ref={deliveryDateCalendarDropdown.ref}>
                                        <button type="button" onClick={() => deliveryDateCalendarDropdown.setIsOpen(!deliveryDateCalendarDropdown.isOpen)} className="w-full p-2 text-left bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md flex justify-between items-center">
                                            <span>{formatDateForDisplay(rosskoDeliveryDate)}</span>
                                            <CalendarIcon className="w-5 h-5 text-gray-400" />
                                        </button>
                                        {deliveryDateCalendarDropdown.isOpen && (
                                            <div className="absolute z-10 mt-2 right-0">
                                                <CalendarComponent value={rosskoDeliveryDate} onChange={(date) => { setRosskoDeliveryDate(date); deliveryDateCalendarDropdown.setIsOpen(false); }} />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {isRosskoDeliveriesLoading && <div className="flex justify-center"><Spinner /></div>}
                                {rosskoDeliveriesError && <p className="text-red-500 dark:text-red-400 text-sm">{rosskoDeliveriesError}</p>}
                                {!isRosskoDeliveriesLoading && !rosskoDeliveriesError && rosskoDeliveries.length === 0 && (
                                    <p className="text-gray-500 dark:text-gray-400 text-sm">Нет доступных способов доставки на выбранную дату.</p>
                                )}
                                <div className="space-y-3 max-h-48 overflow-y-auto pr-2">
                                    {rosskoDeliveries.map(delivery => (
                                        <div key={delivery.id} className={`p-3 border rounded-md cursor-pointer ${selectedRosskoDeliveryId === delivery.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'border-gray-200 dark:border-gray-700 hover:border-gray-400 dark:hover:border-gray-500'}`} onClick={() => setSelectedRosskoDeliveryId(delivery.id)}>
                                            <div className="flex items-start">
                                                <input
                                                    type="radio"
                                                    id={`delivery-${delivery.id}`}
                                                    name="rossko_delivery"
                                                    value={delivery.id}
                                                    checked={selectedRosskoDeliveryId === delivery.id}
                                                    onChange={() => setSelectedRosskoDeliveryId(delivery.id)}
                                                    className="h-4 w-4 accent-blue-600 text-blue-600 mt-1 border-gray-300 dark:border-gray-500 focus:ring-blue-500 bg-white dark:bg-gray-700"
                                                />
                                                <div className="ml-3 text-sm flex-1">
                                                    <label htmlFor={`delivery-${delivery.id}`} className="font-medium text-gray-800 dark:text-gray-200 cursor-pointer">{delivery.name}</label>
                                                    {delivery.waves.map((wave, index) => (
                                                        <p key={index} className="text-gray-500 dark:text-gray-400">
                                                            Доставка: {formatTime(wave.deliveryStart)} - {formatTime(wave.deliveryEnd)}. Заказ до: {formatTime(wave.timeLimit)}
                                                        </p>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div>
                                    <label htmlFor="contact_name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Контактное лицо</label>
                                    <input id="contact_name" type="text" value={contactName} onChange={e => setContactName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500" required />
                                </div>
                                <div>
                                    <label htmlFor="contact_phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Контактный телефон</label>
                                    <input id="contact_phone" type="tel" value={contactPhone} onChange={e => setContactPhone(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500" required />
                                </div>
                                <div>
                                    <label htmlFor="rossko_payment" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Способ оплаты</label>
                                    <select id="rossko_payment" value={rosskoPaymentId} onChange={e => setRosskoPaymentId(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500">
                                        {((paymentOptions && (Array.isArray(paymentOptions) ? paymentOptions : [paymentOptions])) || []).map((p: any) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="rossko_requisite" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Реквизиты</label>
                                    <select id="rossko_requisite" value={rosskoRequisiteId} onChange={e => setRosskoRequisiteId(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500">
                                       {((companyOptions && (Array.isArray(companyOptions) ? companyOptions : [companyOptions])) || []).map((c: any) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                                    </select>
                                </div>
                                 <div>
                                    <label htmlFor="rossko_comment" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Комментарий (Rossko)</label>
                                    <textarea id="rossko_comment" value={rosskoComment} onChange={e => setRosskoComment(e.target.value)} rows={2} className="w-full p-2 border border-gray-300 rounded-md bg-white dark:bg-gray-700 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500"></textarea>
                                </div>
                                <div className="flex items-center">
                                    <input id="delivery_parts" type="checkbox" checked={deliveryParts} onChange={e => setDeliveryParts(e.target.checked)} className="h-4 w-4 accent-blue-600 text-blue-600 border-gray-300 dark:border-gray-500 rounded focus:ring-blue-500 bg-white dark:bg-gray-700" />
                                    <label htmlFor="delivery_parts" className="ml-2 block text-sm text-gray-900 dark:text-gray-300">Доставлять по частям (Rossko)</label>
                                </div>
                                </>
                                }
                            </div>
                        )}
                        
                        <div className="pt-4 border-t dark:border-gray-700 mt-4">
                            <div className="flex justify-between items-center text-lg font-bold text-gray-800 dark:text-gray-200 mb-4">
                                <span>Итого:</span>
                                <span>{formatPrice(totalAmount)} ₽</span>
                            </div>
                            {error && <p className="text-red-500 dark:text-red-400 text-sm mb-3 text-center whitespace-pre-wrap">{error}</p>}
                            {orderSuccess && !error && <p className="text-green-600 dark:text-green-400 text-sm mb-3 text-center whitespace-pre-wrap">{orderSuccess}</p>}
                             <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsSaveModalOpen(true)}
                                    className="w-full bg-blue-600 text-white px-6 py-3 rounded-md hover:bg-blue-700 flex items-center justify-center gap-2 text-lg font-semibold"
                                >
                                    <UsersIcon className="w-5 h-5" />
                                    <span>Сохранить</span>
                                </button>
                                <button type="submit" disabled={isLoading} className="w-full bg-green-600 text-white px-6 py-3 rounded-md hover:bg-green-700 disabled:bg-green-300 flex items-center justify-center gap-2 text-lg font-semibold">
                                    {isLoading ? <Spinner className="w-6 h-6" /> : 'Оформить заказ'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default OrderPlacementComponent;
