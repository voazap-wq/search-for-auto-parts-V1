
import React, { useState, useEffect } from 'react';
import { getOrders, getPayers, getOrderItems } from '../services/apiService';
import type { Order, OrderItem, Payer, Status } from '../types';
import { useStatuses } from '../contexts/StatusesContext';
import { getStatusClasses } from '../utils/helpers';
import { Spinner, ChevronIcon } from './icons';
import { IconWithTooltip } from './PartRow';


const OrderDetails = ({ orderId }: { orderId: string }) => {
    const [items, setItems] = useState<OrderItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const { statuses } = useStatuses();

    useEffect(() => {
        const fetchItems = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const fetchedItems = await getOrderItems(orderId);
                if (Array.isArray(fetchedItems)) {
                    setItems(fetchedItems);
                } else {
                    setItems([]);
                    console.error('Expected an array of order items, but received:', fetchedItems);
                    setError(`Не удалось обработать данные для заказа №${orderId}.`);
                }
            } catch (err: any) {
                setError(err.message || `Не удалось загрузить позиции для заказа №${orderId}.`);
            } finally {
                setIsLoading(false);
            }
        };
        fetchItems();
    }, [orderId]);

    if (isLoading) return <div className="p-4 text-center"><Spinner /></div>;
    if (error) return <p className="p-4 text-red-500 dark:text-red-400">{error}</p>;

    return (
        <div className="p-4 border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
            <h4 className="font-semibold mb-2 text-gray-700 dark:text-gray-300">Позиции заказа:</h4>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                    <thead className="text-left text-gray-500 dark:text-gray-400 font-medium">
                        <tr>
                            <th className="py-2 px-2">Наименование</th>
                            <th className="py-2 px-2">Бренд</th>
                            <th className="py-2 px-2">Артикул</th>
                            <th className="py-2 px-2 text-center">Кол-во</th>
                            <th className="py-2 px-2 text-right">Цена</th>
                            <th className="py-2 px-2">Статус</th>
                        </tr>
                    </thead>
                    <tbody className="text-gray-800 dark:text-gray-200 divide-y dark:divide-gray-600">
                        {items.map((item, index) => {
                            const statusInfo = statuses.get(item.status_id);
                            const statusName = statusInfo ? statusInfo.name : item.status;
                            const statusDescription = statusInfo ? statusInfo.description : '';

                            return (
                                <tr key={`${item.code}-${index}`}>
                                    <td className="py-2 px-2">{item.name}</td>
                                    <td className="py-2 px-2">{item.brand}</td>
                                    <td className="py-2 px-2">{item.code}</td>
                                    <td className="py-2 px-2 text-center">{item.quantity}</td>
                                    <td className="py-2 px-2 text-right">{item.price}</td>
                                    <td className="py-2 px-2">
                                        {statusDescription ? (
                                            <IconWithTooltip tooltipText={statusDescription}>
                                                <span className="cursor-help border-b border-dotted border-gray-500">{statusName}</span>
                                            </IconWithTooltip>
                                        ) : (
                                            <span>{statusName}</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const OrdersComponent = () => {
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
    
    const [payers, setPayers] = useState<Payer[]>([]);
    const [selectedPayerKey, setSelectedPayerKey] = useState('');
    const [isPayersLoading, setIsPayersLoading] = useState(true);

    useEffect(() => {
        const fetchPayers = async () => {
            try {
                const fetchedPayers = await getPayers();
                setPayers(fetchedPayers);
                if (fetchedPayers.length > 0) {
                    setSelectedPayerKey(fetchedPayers[0].payer_key);
                }
            } catch (err: any) {
                 console.error(err.message || 'Не удалось загрузить список плательщиков.');
            } finally {
                setIsPayersLoading(false);
            }
        };
        fetchPayers();
    }, []);

    useEffect(() => {
        if (isPayersLoading) return;

        const fetchOrders = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const fetchedOrders = await getOrders(selectedPayerKey);
                setOrders(fetchedOrders);
            } catch (err: any) {
                setError(err.message || 'Не удалось загрузить заказы.');
            } finally {
                setIsLoading(false);
            }
        };
        fetchOrders();
    }, [selectedPayerKey, isPayersLoading]);

    const toggleOrderDetails = (orderId: string) => {
        setExpandedOrderId(prevId => prevId === orderId ? null : orderId);
    };
    
    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-200">Ваши заказы</h2>
                <div className="w-full max-w-sm">
                    <label htmlFor="order-payer-select" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Плательщик (для Autoeuro)
                    </label>
                    <select
                        id="order-payer-select"
                        value={selectedPayerKey}
                        onChange={e => setSelectedPayerKey(e.target.value)}
                        disabled={isPayersLoading || payers.length === 0}
                        className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 focus:ring-blue-500 focus:border-blue-500"
                    >
                        {isPayersLoading && <option>Загрузка плательщиков...</option>}
                        {!isPayersLoading && payers.length === 0 && <option>Плательщики не найдены</option>}
                        {payers.map(payer => (
                            <option key={payer.payer_key} value={payer.payer_key}>
                                {payer.payer_name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {isLoading && <div className="flex justify-center p-8"><Spinner className="w-10 h-10" /></div>}
            {error && <p className="text-red-600 dark:text-red-400 text-center">{error}</p>}
            {!isLoading && !error && orders.length === 0 && (
                 <p className="text-center text-gray-600 dark:text-gray-400">Заказы не найдены.</p>
            )}
            
            {!isLoading && !error && orders.length > 0 && (
                <div className="space-y-4">
                    {orders.map(order => (
                        <div key={order.order_id} className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg shadow-sm overflow-hidden">
                            <button onClick={() => toggleOrderDetails(order.order_id)} className="w-full flex justify-between items-center p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                                <div className="flex-1 text-left">
                                    <span className="font-semibold text-gray-800 dark:text-gray-200">Заказ №{order.order_id}</span>
                                     <span className="text-sm text-gray-500 dark:text-gray-400 ml-2">({order.supplier})</span>
                                    <span className="text-sm text-gray-500 dark:text-gray-400 ml-4 hidden sm:inline">Дата: {new Date(order.order_date).toLocaleDateString()}</span>
                                </div>
                                <div className="flex items-center gap-4">
                                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusClasses(order.status)}`}>{order.status}</span>
                                <ChevronIcon isExpanded={expandedOrderId === order.order_id} className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                                </div>
                            </button>
                            {expandedOrderId === order.order_id && <OrderDetails orderId={order.order_id} />}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default OrdersComponent;
