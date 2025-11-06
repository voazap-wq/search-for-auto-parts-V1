
import React, { useState, useEffect, createContext, useContext } from 'react';
import { getStatuses } from '../services/apiService';
import type { Status } from '../types';

interface StatusesContextType {
  statuses: Map<number, Status>;
  isLoading: boolean;
  error: string | null;
}

const StatusesContext = createContext<StatusesContextType | undefined>(undefined);

export const useStatuses = () => {
  const context = useContext(StatusesContext);
  if (!context) {
    throw new Error('useStatuses must be used within a StatusesProvider');
  }
  return context;
};

export const StatusesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [statuses, setStatuses] = useState<Map<number, Status>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStatuses = async () => {
      try {
        const statusesList = await getStatuses();
        const statusesMap = new Map<number, Status>();
        statusesList.forEach(status => {
          statusesMap.set(status.status_id, status);
        });
        setStatuses(statusesMap);
      } catch (err: any) {
        setError(err.message || 'Не удалось загрузить справочник статусов.');
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchStatuses();
  }, []);

  const value = { statuses, isLoading, error };

  return <StatusesContext.Provider value={value}>{children}</StatusesContext.Provider>;
};
