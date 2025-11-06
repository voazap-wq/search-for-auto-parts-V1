
import React from 'react';
import type { SearchPerformanceMetric } from '../types';
import { StatsIcon, CloseIcon } from './icons';

const PerformanceCard: React.FC<{ metric: SearchPerformanceMetric; maxTime: number }> = ({ metric, maxTime }) => {
    const timeInSeconds = (metric.time / 1000).toFixed(2);
    const isSlow = metric.time > 2000 && metric.time <= 5000;
    const isVerySlow = metric.time > 5000;
    const barWidth = maxTime > 0 ? (metric.time / maxTime) * 100 : 0;

    let barColor = 'bg-blue-500';
    if (isVerySlow) barColor = 'bg-red-500';
    else if (isSlow) barColor = 'bg-yellow-400';

    let timeColor = 'text-gray-500 dark:text-gray-400';
    if (isVerySlow) timeColor = 'text-red-600 dark:text-red-400 font-bold';
    else if (isSlow) timeColor = 'text-yellow-600 dark:text-yellow-400 font-bold';

    return (
        <div className={`p-4 border rounded-lg ${metric.status === 'error' ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-700/50' : 'bg-white dark:bg-gray-700/50 border-gray-200 dark:border-gray-700'}`}>
            <div className="flex justify-between items-center mb-2">
                <span className="font-semibold text-gray-800 dark:text-gray-200">{metric.supplier}</span>
                {metric.status === 'success' ? (
                    <span className="text-sm text-gray-600 dark:text-gray-300">Найдено: <span className="font-bold">{metric.count}</span></span>
                ) : (
                    <span className="text-sm font-bold text-red-600 dark:text-red-400">Ошибка</span>
                )}
            </div>
            
            {metric.status === 'success' ? (
                <div>
                    <div className={`flex justify-between items-center text-xs mb-1 ${timeColor}`}>
                        <span>{timeInSeconds} с</span>
                    </div>
                    <div className="flex-grow bg-gray-200 dark:bg-gray-600 rounded-full h-2">
                        <div
                            className={`h-2 rounded-full ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                        ></div>
                    </div>
                </div>
            ) : (
                 <p className="text-xs text-red-500 dark:text-red-400 truncate" title={metric.error}>
                     {metric.error}
                </p>
            )}
        </div>
    );
};

const PerformanceSection: React.FC<{ title: string; metrics: SearchPerformanceMetric[] }> = ({ title, metrics }) => {
    if (!metrics || metrics.length === 0) {
        return null;
    }

    const totalCount = metrics.reduce((acc, m) => acc + m.count, 0);
    const maxTime = Math.max(0, ...metrics.map(m => m.time));

    return (
        <div>
            <h3 className="text-lg font-bold text-gray-800 dark:text-gray-200 mb-1">{title}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Всего найдено: <span className="font-semibold">{totalCount}</span></p>
            <div className="space-y-3">
                {metrics.map(metric => (
                    <PerformanceCard key={metric.supplier} metric={metric} maxTime={maxTime} />
                ))}
            </div>
        </div>
    );
};

const PerformanceReportModal: React.FC<{
    onClose: () => void;
    performanceData: {
        brands: SearchPerformanceMetric[];
        parts: SearchPerformanceMetric[];
    } | null;
}> = ({ onClose, performanceData }) => {
    const maxBrandTime = Math.max(0, ...(performanceData?.brands.map(m => m.time) || [0]));
    const maxPartTime = Math.max(0, ...(performanceData?.parts.map(m => m.time) || [0]));
    const totalTimeInSeconds = ((maxBrandTime + maxPartTime) / 1000).toFixed(2);

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b dark:border-gray-700">
                    <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                        <StatsIcon className="w-6 h-6 text-blue-600"/>
                        Отчет о производительности поиска
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 overflow-y-auto space-y-8">
                    <PerformanceSection title="Поиск брендов" metrics={performanceData?.brands || []} />
                    <PerformanceSection title="Поиск деталей" metrics={performanceData?.parts || []} />
                </div>
                <div className="p-4 border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50 rounded-b-lg">
                    <div className="flex justify-end items-center">
                        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">Общее время поиска:</span>
                        <span className="font-bold text-lg text-gray-800 dark:text-gray-100 ml-2">{totalTimeInSeconds} с</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PerformanceReportModal;
