import React, { useState, useEffect, useMemo } from 'react';
import { getBalance, getRosskoSettlements, getSupplierConfigs } from '../services/apiService';
import type { Balance, RosskoSettlementsResult, SupplierConfig, RosskoCustomer, RosskoDocument } from '../types';
import { Spinner, ChevronIcon, UsersIcon, DocumentIcon } from './icons';

const formatPrice = (price: string | number) => {
  const num = typeof price === 'string' ? parseFloat(price) : price;
  if (isNaN(num)) return price;
  return num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ru-RU');
};

const getStatusClasses = (status: string): string => {
    const lowerStatus = status.toLowerCase();
    if (lowerStatus.includes('оплачено') || lowerStatus.includes('проведено')) {
        return 'bg-green-100 text-green-800';
    }
    if (lowerStatus.includes('просрочено')) {
        return 'bg-red-100 text-red-800';
    }
    if (lowerStatus.includes('обрабатывается')) {
        return 'bg-yellow-100 text-yellow-800';
    }
    return 'bg-gray-100 text-gray-800';
};


// Sub-components for different supplier types
const AutoeuroBalanceView = ({ data }: { data: Balance }) => (
    <div className="p-6">
        {data.active === 0 && (
            <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700">
                <p className="font-bold">Внимание!</p>
                <p>Ваша учетная запись заблокирована. Пожалуйста, свяжитесь с вашим менеджером.</p>
            </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-gray-50 p-4 rounded-lg text-center">
                <p className="text-sm font-medium text-gray-500">Текущий баланс</p>
                <p className="text-3xl font-bold text-gray-800 mt-1">{formatPrice(data.balance)} ₽</p>
                <p className="text-xs text-gray-400">{data.balance < 0 ? 'Ваш долг' : 'Аванс'}</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg text-center">
                <p className="text-sm font-medium text-gray-500">Сумма кредита</p>
                <p className="text-3xl font-bold text-gray-800 mt-1">{formatPrice(data.credit)} ₽</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg text-center">
                <p className="text-sm font-medium text-gray-500">В заказах</p>
                <p className="text-3xl font-bold text-gray-800 mt-1">{formatPrice(data.ordered)} ₽</p>
                <p className="text-xs text-gray-400">Не готово к отгрузке</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg text-center">
                <p className="text-sm font-medium text-gray-500">Зарезервировано</p>
                <p className="text-3xl font-bold text-gray-800 mt-1">{formatPrice(data.reserved)} ₽</p>
                <p className="text-xs text-gray-400">Готово к отгрузке</p>
            </div>
            <div className="md:col-span-2 lg:col-span-4 bg-blue-50 border-2 border-blue-200 p-4 rounded-lg text-center">
                    <p className="text-sm font-medium text-blue-500">Доступно для заказов</p>
                <p className={`text-4xl font-extrabold mt-1 ${data.limit > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatPrice(data.limit)} ₽
                </p>
            </div>
            {data.pay_tomorrow > 0 && (
                    <div className="md:col-span-2 lg:col-span-4 bg-orange-50 border-2 border-orange-200 p-4 rounded-lg text-center">
                        <p className="text-sm font-medium text-orange-500">К оплате завтра</p>
                    <p className="text-2xl font-bold text-orange-700 mt-1">
                        {formatPrice(data.pay_tomorrow)} ₽
                    </p>
                    <p className="text-xs text-orange-400">Во избежание блокировки</p>
                </div>
            )}
        </div>
    </div>
);

const RosskoBalanceView = ({ data, onPageChange, offset = 0, totalDocuments = 0 }: { data: RosskoSettlementsResult; onPageChange: (newOffset: number) => void; offset: number; totalDocuments: number; }) => {
    const customers = useMemo(() => {
        const cust = data.Info?.Customers;
        if (!cust) return [];
        return Array.isArray(cust) ? cust : [cust];
    }, [data.Info?.Customers]);

    const documents = useMemo(() => {
        const docs = data.Documents?.List;
        if (!docs) return [];
        return Array.isArray(docs) ? docs : [docs];
    }, [data.Documents?.List]);

    const limit = parseInt(data.Documents?.limit || '20', 10);
    const currentPage = Math.floor(offset / limit) + 1;
    const totalPages = Math.ceil(totalDocuments / limit);

    return (
        <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="text-sm font-medium text-gray-500 mb-2">Общая информация</h4>
                    <div className="space-y-1 text-gray-800">
                        <div className="flex justify-between"><span>Общий баланс:</span> <span className="font-bold">{formatPrice(data.Info?.balance || 0)} {data.Info?.currency}</span></div>
                        <div className="flex justify-between"><span>Тип взаиморасчетов:</span> <span>{data.Info?.type}</span></div>
                    </div>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="text-sm font-medium text-gray-500 mb-2 flex items-center gap-2"><UsersIcon className="w-4 h-4" /> Контрагенты</h4>
                    <div className="space-y-1 text-gray-800">
                        {customers.length > 0 ? customers.map(c => (
                            <div key={c.id} className="flex justify-between text-sm">
                                <span>{c.name}</span>
                                <span className="font-semibold">{formatPrice(c.balance)} {data.Info?.currency}</span>
                            </div>
                        )) : <p className="text-sm text-gray-500">Нет данных о контрагентах.</p>}
                    </div>
                </div>
            </div>

            <div>
                <h4 className="text-lg font-semibold text-gray-700 mb-4 flex items-center gap-2"><DocumentIcon className="w-5 h-5"/>Финансовые документы</h4>
                <div className="overflow-x-auto bg-white rounded-md border">
                    <table className="min-w-full text-sm">
                        <thead className="bg-gray-100 text-left">
                            <tr>
                                <th className="p-3 font-medium text-gray-600">Дата</th>
                                <th className="p-3 font-medium text-gray-600">Документ</th>
                                <th className="p-3 font-medium text-gray-600">Контрагент</th>
                                <th className="p-3 font-medium text-gray-600 text-right">Сумма</th>
                                <th className="p-3 font-medium text-gray-600 text-center">Статус</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {documents.length > 0 ? documents.map((doc, index) => (
                                <tr key={`${doc.date}-${doc.name}-${index}`} className="hover:bg-gray-50">
                                    <td className="p-3 text-gray-700 whitespace-nowrap">{formatDate(doc.date)}</td>
                                    <td className="p-3 text-gray-800">{doc.name}</td>
                                    <td className="p-3 text-gray-600">{doc.payer}</td>
                                    <td className="p-3 text-gray-800 text-right font-semibold">{formatPrice(doc.credit)}</td>
                                    <td className="p-3 text-center">
                                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusClasses(doc.status)}`}>
                                            {doc.status}
                                        </span>
                                    </td>
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan={5} className="p-6 text-center text-gray-500">Документы не найдены.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                 {totalDocuments > limit && (
                    <div className="flex justify-between items-center mt-4 text-sm">
                        <button
                            onClick={() => onPageChange(offset - limit)}
                            disabled={currentPage === 1}
                            className="px-4 py-2 bg-white border rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Назад
                        </button>
                        <span className="text-gray-600">
                            Страница {currentPage} из {totalPages}
                        </span>
                        <button
                            onClick={() => onPageChange(offset + limit)}
                            disabled={currentPage === totalPages}
                            className="px-4 py-2 bg-white border rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Вперед
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};


interface FinancialsState {
    supplierName: string;
    type: 'autoeuro' | 'rossko';
    data: Balance | RosskoSettlementsResult | null;
    isLoading: boolean;
    error: string | null;
    offset: number;
    totalDocuments: number;
}

const BalanceComponent = () => {
    const [financials, setFinancials] = useState<FinancialsState[]>([]);
    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const [expandedSupplier, setExpandedSupplier] = useState<string | null>(null);

    useEffect(() => {
        const fetchAllFinancials = async () => {
            setIsInitialLoading(true);
            const configs = getSupplierConfigs();
            
            if (configs.length > 0) {
                setExpandedSupplier(configs[0].name);
            }

            const results = await Promise.allSettled(configs.map(config => {
                if (config.type === 'autoeuro') return getBalance();
                if (config.type === 'rossko') return getRosskoSettlements(config, 0);
                return Promise.reject(new Error(`Unsupported supplier type: ${config.type}`));
            }));

            const newFinancials: FinancialsState[] = configs.map((config, index) => {
                const result = results[index];
                if (result.status === 'fulfilled') {
                    const data = result.value;
                    let totalDocs = 0;
                    let offset = 0;
                    if (config.type === 'rossko' && data) {
                        const rosskoData = data as RosskoSettlementsResult;
                        totalDocs = parseInt(rosskoData.Documents?.total || '0', 10);
                        offset = parseInt(rosskoData.Documents?.offset || '0', 10);
                    }
                    return {
                        supplierName: config.name, type: config.type, data,
                        isLoading: false, error: null,
                        totalDocuments: totalDocs, offset: offset,
                    };
                } else {
                    return {
                        supplierName: config.name, type: config.type, data: null,
                        isLoading: false, error: (result.reason as Error).message || 'Неизвестная ошибка',
                        totalDocuments: 0, offset: 0,
                    };
                }
            });
            
            setFinancials(newFinancials);
            setIsInitialLoading(false);
        };

        fetchAllFinancials();
    }, []);

    const handleRosskoPageChange = async (supplierName: string, newOffset: number) => {
        setFinancials(prev => prev.map(f => f.supplierName === supplierName ? { ...f, isLoading: true } : f));
        
        const config = getSupplierConfigs().find(c => c.name === supplierName);
        if (!config || config.type !== 'rossko') return;

        try {
            const newData = await getRosskoSettlements(config, newOffset);
            setFinancials(prev => prev.map(f => {
                if (f.supplierName === supplierName) {
                    return {
                        ...f,
                        isLoading: false,
                        error: null,
                        data: newData,
                        offset: parseInt(newData.Documents?.offset || '0', 10),
                        totalDocuments: parseInt(newData.Documents?.total || '0', 10),
                    };
                }
                return f;
            }));
        } catch (e: any) {
            setFinancials(prev => prev.map(f => f.supplierName === supplierName ? { ...f, isLoading: false, error: e.message } : f));
        }
    };
    
    if (isInitialLoading) {
        return <div className="p-8 flex justify-center"><Spinner className="w-10 h-10" /></div>;
    }

    return (
        <div>
            <h2 className="text-3xl font-bold mb-6 text-gray-800">Финансы</h2>
            <div className="space-y-4">
                {financials.map(fin => (
                    <div key={fin.supplierName} className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden">
                        <button 
                            onClick={() => setExpandedSupplier(prev => prev === fin.supplierName ? null : fin.supplierName)}
                            className="w-full flex justify-between items-center p-4 hover:bg-gray-50 transition-colors"
                        >
                            <span className="font-bold text-lg text-gray-800">{fin.supplierName}</span>
                            <div className="flex items-center gap-4">
                                {fin.isLoading && <Spinner className="w-5 h-5"/>}
                                {fin.error && <span className="text-xs text-red-500 font-semibold">Ошибка загрузки</span>}
                                <ChevronIcon isExpanded={expandedSupplier === fin.supplierName} className="w-6 h-6 text-gray-400" />
                            </div>
                        </button>
                        {expandedSupplier === fin.supplierName && (
                            <div className="border-t">
                                {fin.error && <p className="p-6 text-red-500 text-center">{fin.error}</p>}
                                {!fin.error && fin.data && fin.type === 'autoeuro' && <AutoeuroBalanceView data={fin.data as Balance} />}
                                {!fin.error && fin.data && fin.type === 'rossko' && (
                                    <RosskoBalanceView 
                                        data={fin.data as RosskoSettlementsResult} 
                                        onPageChange={(newOffset) => handleRosskoPageChange(fin.supplierName, newOffset)}
                                        offset={fin.offset}
                                        totalDocuments={fin.totalDocuments}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default BalanceComponent;