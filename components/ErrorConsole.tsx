
import React, { useState, useEffect, useMemo } from 'react';
import errorLogger, { LogEntry } from '../utils/errorLogger';
import { ChevronIcon, TrashIcon, WarningIcon } from './icons';

const ErrorConsole = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [copyStatus, setCopyStatus] = useState(false);

  useEffect(() => {
    const unsubscribe = errorLogger.subscribe((newErrors) => {
      if (newErrors.length > logs.length && !isExpanded) {
        setHasUnread(true);
      }
      setLogs(newErrors);
    });

    return () => {
      unsubscribe();
    };
  }, [logs.length, isExpanded]);

  const handleToggleExpand = () => {
    setIsExpanded(prev => !prev);
    if (!isExpanded) {
      setHasUnread(false);
    }
  };

  const handleClear = () => {
    errorLogger.clear();
  };

  const handleCopy = () => {
    const logText = logs
      .map(log => `[${log.timestamp.toISOString()}] ${log.context ? `(${log.context}) ` : ''}- ${log.message}`)
      .join('\n');
    
    navigator.clipboard.writeText(logText).then(() => {
      setCopyStatus(true);
      setTimeout(() => setCopyStatus(false), 2000);
    });
  };
  
  const errorCount = useMemo(() => logs.length, [logs]);

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 font-mono text-sm">
      <div 
        className={`bg-gray-800 text-white shadow-lg transition-all duration-300 ease-in-out ${isExpanded ? 'h-64' : 'h-10'}`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div 
            className="flex items-center justify-between px-4 h-10 bg-gray-900 cursor-pointer select-none"
            onClick={handleToggleExpand}
            role="button"
            aria-expanded={isExpanded}
            aria-controls="error-console-content"
          >
            <div className="flex items-center gap-2">
              <WarningIcon className="w-5 h-5 text-yellow-400" />
              <span className="font-semibold">Журнал ошибок</span>
              {errorCount > 0 && (
                <span className={`flex items-center justify-center text-xs font-bold rounded-full h-5 w-5 ${hasUnread ? 'bg-red-500 animate-pulse' : 'bg-gray-600'}`}>
                  {errorCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              {isExpanded && (
                <>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleCopy(); }}
                    className="text-gray-300 hover:text-white text-xs"
                    aria-label="Копировать все ошибки"
                  >
                    {copyStatus ? 'Скопировано!' : 'Копировать все'}
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleClear(); }}
                    className="flex items-center gap-1 text-gray-300 hover:text-white text-xs"
                    aria-label="Очистить журнал"
                  >
                    <TrashIcon className="w-4 h-4" />
                    Очистить
                  </button>
                </>
              )}
              <ChevronIcon isExpanded={!isExpanded} className="w-5 h-5" title={isExpanded ? "Свернуть" : "Развернуть"} />
            </div>
          </div>
          
          {/* Content */}
          <div 
            id="error-console-content"
            className="flex-grow overflow-y-auto p-2"
            style={{ display: isExpanded ? 'block' : 'none' }}
          >
            {logs.length === 0 ? (
              <p className="text-gray-400 p-2">Ошибок пока нет.</p>
            ) : (
              <ul>
                {logs.map(log => (
                  <li key={log.id} className="border-b border-gray-700 p-2 flex gap-2 items-start hover:bg-gray-700/50">
                    <span className="text-gray-500 whitespace-nowrap">{log.timestamp.toLocaleTimeString()}</span>
                    <span className="text-red-400 font-semibold">{log.context ? `[${log.context}]` : ''}</span>
                    <span className="text-gray-200 break-words">{log.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ErrorConsole;
