import { SupplierConfig } from '../types';

export interface ApiLogEntry {
  id: number;
  timestamp: Date;
  supplierName: string;
  endpoint: string;
  requestParams: any;
  rawResponse?: any;
  processedData?: any;
  error?: string;
  status: 'pending' | 'success' | 'error';
}

type Listener = (logs: ApiLogEntry[]) => void;

const MAX_LOG_ENTRIES = 50; // Set a limit for the number of logs to store

let listeners: Listener[] = [];
let logs: ApiLogEntry[] = [];
let logCounter = 0;

const getLogsFromSession = (): ApiLogEntry[] => {
  try {
    const storedLogs = sessionStorage.getItem('apiLogs');
    if (storedLogs) {
      // При парсинге нужно восстановить объекты Date
      return JSON.parse(storedLogs, (key, value) => {
        if (key === 'timestamp' && typeof value === 'string') {
          return new Date(value);
        }
        return value;
      }).slice(0, MAX_LOG_ENTRIES); // Also slice on load, in case something went wrong before
    }
  } catch (e) {
    console.error("Failed to parse API logs from sessionStorage", e);
  }
  return [];
};

const saveLogsToSession = (newLogs: ApiLogEntry[]) => {
  try {
    // Always ensure we do not exceed the limit when saving
    const logsToSave = newLogs.slice(0, MAX_LOG_ENTRIES);
    sessionStorage.setItem('apiLogs', JSON.stringify(logsToSave));
  } catch (e) {
    // Add a check for the specific quota exceeded error to provide a better message
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
         console.warn('Could not save API logs to sessionStorage: Quota exceeded. Consider clearing logs or reducing MAX_LOG_ENTRIES.');
    } else {
        console.error("Failed to save API logs to sessionStorage", e);
    }
  }
};

// Инициализация логов при загрузке
logs = getLogsFromSession();
logCounter = logs.length > 0 ? Math.max(...logs.map(l => l.id)) + 1 : 0;

const notifyListeners = () => {
  for (const listener of listeners) {
    listener([...logs]);
  }
};

const apiLogger = {
  logRequest: (supplier: SupplierConfig, endpoint: string, params: any): number => {
    const newLog: ApiLogEntry = {
      id: logCounter++,
      timestamp: new Date(),
      supplierName: supplier.name,
      endpoint: endpoint,
      requestParams: params,
      status: 'pending',
    };
    // Prepend the new log and slice the array to enforce the limit
    logs = [newLog, ...logs].slice(0, MAX_LOG_ENTRIES);
    saveLogsToSession(logs);
    notifyListeners();
    return newLog.id;
  },

  logResponse: (logId: number, rawResponse: any, processedData: any): void => {
    logs = logs.map(log => 
      log.id === logId 
        ? { ...log, status: 'success', rawResponse, processedData } 
        : log
    );
    saveLogsToSession(logs);
    notifyListeners();
  },

  logError: (logId: number, error: string, rawResponse?: any): void => {
    logs = logs.map(log => 
      log.id === logId 
        ? { ...log, status: 'error', error, rawResponse } 
        : log
    );
    saveLogsToSession(logs);
    notifyListeners();
  },

  subscribe: (listener: Listener): (() => void) => {
    listeners.push(listener);
    listener([...logs]);

    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  },

  clear: (): void => {
    logs = [];
    sessionStorage.removeItem('apiLogs');
    notifyListeners();
  },

  getLogs: (): ApiLogEntry[] => {
    return [...logs];
  }
};

export default apiLogger;