import React, { useState, useEffect } from 'react';
import apiLogger, { ApiLogEntry } from '../utils/apiLogger';
import { ChevronIcon, Spinner, TrashIcon } from './icons';

const CodeBlock = ({ data }: { data: any }) => {
    if (data === undefined) {
        return <pre className="text-xs text-gray-500">Нет данных</pre>;
    }
    
    let formattedData;
    if (typeof data === 'string') {
        try {
            const parsedJson = JSON.parse(data);
            formattedData = JSON.stringify(parsedJson, null, 2);
        } catch (e) {
            // If not JSON, it might be XML or just a string
            formattedData = data;
        }
    } else {
        formattedData = JSON.stringify(data, null, 2);
    }

    return (
        <pre className="text-xs bg-gray-800 text-white p-3 rounded-md overflow-x-auto max-h-60">
            <code>{formattedData}</code>
        </pre>
    );
};

interface LogEntryItemProps {
    log: ApiLogEntry;
}

const LogEntryItem: React.FC<LogEntryItemProps> = ({ log }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    const statusClasses = {
        pending: { border: 'border-yellow-500', bg: 'bg-yellow-50', text: 'text-yellow-700' },
        success: { border: 'border-green-500', bg: 'bg-green-50', text: 'text-green-700' },
        error:   { border: 'border-red-500',   bg: 'bg-red-50',   text: 'text-red-700'   },
    };
    
    const statusInfo = statusClasses[log.status];

    return (
        <div className={`bg-white rounded-lg shadow-sm border-l-4 ${statusInfo.border} mb-3 overflow-hidden`}>
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full text-left p-3 flex justify-between items-center hover:bg-gray-50 transition-colors"
            >
                <div>
                    <span className="font-bold text-gray-800">{log.supplierName}</span>
                    <span className="text-gray-600 text-sm ml-2">{log.endpoint}</span>
                </div>
                <div className="flex items-center gap-4">
                    <span className="text-xs text-gray-400">
                        {log.timestamp.toLocaleTimeString()}
                    </span>
                    <ChevronIcon isExpanded={isExpanded} className="w-5 h-5 text-gray-500" />
                </div>
            </button>

            {isExpanded && (
                <div className="p-4 bg-gray-50 border-t space-y-4">
                    <div>
                        <h4 className="font-semibold text-xs text-gray-600 mb-2 uppercase tracking-wider">Параметры запроса</h4>
                        <CodeBlock data={log.requestParams} />
                    </div>

                    {log.status !== 'pending' && (
                        <>
                            <div>
                                <h4 className="font-semibold text-xs text-gray-600 mb-2 uppercase tracking-wider">
                                    {log.status === 'error' ? 'Ответ с ошибкой от API' : 'Сырой ответ API'}
                                </h4>
                                {log.status === 'error' && <p className="text-red-600 text-xs mb-2">{log.error}</p>}
                                <CodeBlock data={log.rawResponse} />
                            </div>
                            <div>
                                <h4 className="font-semibold text-xs text-gray-600 mb-2 uppercase tracking-wider">Обработанный результат</h4>
                                {log.status === 'error' ? (
                                     <CodeBlock data={{ message: "Обработка не производилась из-за ошибки запроса." }} />
                                ) : (
                                    <CodeBlock data={log.processedData} />
                                )}
                            </div>
                        </>
                    )}
                     {log.status === 'pending' && (
                        <div className="flex items-center gap-2 text-sm text-yellow-600 p-2">
                            <Spinner className="w-4 h-4" />
                            <span>В процессе...</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const ApiLogViewer = () => {
    const [logs, setLogs] = useState<ApiLogEntry[]>([]);

    useEffect(() => {
        const unsubscribe = apiLogger.subscribe(setLogs);
        return () => unsubscribe();
    }, []);

    const handleClear = () => {
        apiLogger.clear();
    };
    
    const handleRefresh = () => {
        // Since the logger already pushes updates, this is just for manual refresh if needed.
        // It reads directly from the source of truth.
        setLogs(apiLogger.getLogs());
    }

    return (
        <div className="bg-gray-100 p-4 rounded-b-lg">
             <div className="flex justify-between items-center mb-4">
                <div>
                    <h3 className="text-lg font-semibold text-gray-800">Журнал API запросов</h3>
                    <p className="text-sm text-gray-500">Логи сохраняются в течение текущей сессии.</p>
                </div>
                <div className="flex gap-2">
                     <button onClick={handleRefresh} className="bg-white text-gray-700 px-4 py-2 rounded-md hover:bg-gray-50 border text-sm">
                        Обновить
                    </button>
                    <button onClick={handleClear} className="bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600 flex items-center gap-2 text-sm">
                        <TrashIcon className="w-4 h-4"/>
                        Очистить журнал
                    </button>
                </div>
            </div>
            <div className="max-h-[60vh] overflow-y-auto pr-2">
                {logs.length === 0 ? (
                    <div className="text-center py-12 text-gray-500">
                        <p>Журнал пуст.</p>
                        <p className="text-sm">Выполните поиск, чтобы увидеть здесь API-запросы.</p>
                    </div>
                ) : (
                    logs.map(log => <LogEntryItem key={log.id} log={log} />)
                )}
            </div>
        </div>
    );
};

export default ApiLogViewer;
