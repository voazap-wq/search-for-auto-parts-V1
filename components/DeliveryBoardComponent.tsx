
import React, { useState, useEffect } from 'react';
import { getOrders, getPayers } from '../services/apiService';
import type { Order, Payer, View } from '../types';
import { Spinner, TruckIcon } from './icons';
import { getStatusClasses } from '../utils/helpers';

// Статусы, которые считаются "в работе"
const IN_PROGRESS_STATUSES_KEYWORDS = [
    'комплектуется',
    'резерв',
    'обработке',
    'поступление',
    'на складе',
    'ждёт подтверждения',
    'готово к отгрузке',
];

const DeliveryBoardComponent = ({ onNavigate }: { onNavigate: (view: View) => void }) => {
    const [deliveries, setDeliveries] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Логика для получения ключа плательщика, необходимого для запроса заказов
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
                console.error("Не удалось загрузить плательщиков для Autoeuro:", err.message);
                // Не устанавливаем глобальную ошибку, т.к. заказы Rossko могут загрузиться
            } finally {
                setIsPayersLoading(false);
            }
        };
        fetchPayers();
    }, []);
    
    useEffect(() => {
        if (isPayersLoading) return; // Ждем, пока загрузятся плательщики

        const fetchAndFilterOrders = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const allOrders = await getOrders(selectedPayerKey);
                
                const inProgressOrders = allOrders.filter(order => {
                    const lowerCaseStatus = order.status.toLowerCase();
                    return IN_PROGRESS_STATUSES_KEYWORDS.some(keyword => lowerCaseStatus.includes(keyword));
                });

                setDeliveries(inProgressOrders);
            } catch (err: any) {
                setError(err.message || "Не удалось загрузить список доставок.");
            } finally {
                setIsLoading(false);
            }
        };

        fetchAndFilterOrders();
    }, [selectedPayerKey, isPayersLoading]);

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex justify-center items-center h-40">
                    <Spinner className="w-8 h-8 text-blue-600" />
                </div>
            );
        }

        if (error) {
            return <p className="text-center text-red-500 py-10">{error}</p>;
        }

        if (deliveries.length === 0) {
            return (
                <div className="text-center py-10">
                    <TruckIcon className="w-12 h-12 mx-auto text-gray-300" />
                    <p className="mt-2 text-gray-500">Активных доставок нет.</p>
                </div>
            );
        }

        return (
            <div className="space-y-0">
                {deliveries.map((delivery) => (
                    <div key={delivery.order_id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center py-4 border-b last:border-b-0">
                        <div className="mb-2 sm:mb-0">
                            <span className={`inline-block px-2 py-1 text-xs font-semibold rounded-full ${getStatusClasses(delivery.status)}`}>
                                {delivery.status}
                            </span>
                            <p className="text-xs text-gray-500 mt-1">{delivery.supplier}</p>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:gap-8 text-sm w-full sm:w-auto sm:justify-end">
                             <p className="font-medium text-gray-800 whitespace-nowrap">
                                {new Date(delivery.order_date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
                             </p>
                             <p className="text-gray-500 whitespace-nowrap">Заказ: {delivery.order_id}</p>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-gray-800">Табло доставок</h2>
                <span className="text-sm font-medium text-gray-500">Активных: {deliveries.length}</span>
            </div>
            
            {renderContent()}

            <div className="mt-8 text-center">
                <button 
                    onClick={() => onNavigate('orders')}
                    className="bg-blue-100 text-blue-700 font-semibold px-6 py-3 rounded-lg hover:bg-blue-200 transition-colors"
                >
                    Посмотреть все заказы
                </button>
            </div>
        </div>
    );
};

export default DeliveryBoardComponent;
