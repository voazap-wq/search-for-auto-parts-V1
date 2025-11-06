
import React, { useState, useEffect, useRef } from 'react';
import { searchBrandsByCode, searchParts, getSearchSettings } from '../services/apiService';
import type { Brand, Part, SearchPerformanceMetric, SearchSettings } from '../types';
import { Spinner, SearchIcon, SettingsIcon } from './icons';
import { useDropdown } from '../hooks/useDropdown';
import { DEFAULT_DELIVERY_KEY } from '../constants';

interface SearchComponentProps {
    onSearchResults: (data: { parts: Part[], performance: SearchPerformanceMetric[] }) => void;
    onBrandSearchPerformance: (performance: SearchPerformanceMetric[]) => void;
    onSettingsChange: (settings: SearchSettings) => void;
}

const SearchSettingsPanel: React.FC<{
    initialSettings: SearchSettings;
    onSave: (settings: SearchSettings) => void;
}> = ({ initialSettings, onSave }) => {
    const [localSettings, setLocalSettings] = useState(initialSettings);

    const handleChange = (field: keyof SearchSettings, value: string) => {
        const numValue = parseInt(value, 10);
        setLocalSettings(prev => ({ ...prev, [field]: isNaN(numValue) || numValue < 0 ? 0 : numValue }));
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(localSettings);
    };

    return (
        <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-md shadow-lg z-20">
            <form onSubmit={handleSave}>
                <div className="p-4 border-b dark:border-gray-700">
                    <h3 className="font-semibold text-gray-800 dark:text-gray-200">Настройка поиска</h3>
                </div>
                <div className="p-4 space-y-4">
                    <div>
                        <label htmlFor="max-price-offers" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Макс. кол-во предложений с мин. ценой</label>
                        <input
                            type="number"
                            id="max-price-offers"
                            value={localSettings.maxPriceOffers}
                            onChange={(e) => handleChange('maxPriceOffers', e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">(0 - не ограничивать)</p>
                    </div>
                    <div>
                        <label htmlFor="max-delivery-offers" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Макс. кол-во предложений с мин. сроком</label>
                        <input
                            type="number"
                            id="max-delivery-offers"
                            value={localSettings.maxDeliveryOffers}
                            onChange={(e) => handleChange('maxDeliveryOffers', e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">(0 - не ограничивать)</p>
                    </div>
                    <div>
                        <label htmlFor="request-timeout" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Таймаут запроса от поставщика, с</label>
                        <input
                            type="number"
                            id="request-timeout"
                            value={localSettings.requestTimeout}
                            onChange={(e) => handleChange('requestTimeout', e.target.value)}
                            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mt-1 bg-white dark:bg-gray-700"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">(0 - не ограничивать, по умолч. 15с)</p>
                    </div>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 border-t dark:border-gray-700 text-right">
                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 text-sm">
                        Применить
                    </button>
                </div>
            </form>
        </div>
    );
};

const SearchComponent: React.FC<SearchComponentProps> = ({ onSearchResults, onBrandSearchPerformance, onSettingsChange }) => {
  const [code, setCode] = useState('sp1416');
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brandSearchPerformance, setBrandSearchPerformance] = useState<SearchPerformanceMetric[]>([]);
  
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isSuggestionsVisible, setIsSuggestionsVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLUListElement>(null);
  const settingsDropdown = useDropdown();

  const [currentSearchSettings, setCurrentSearchSettings] = useState<SearchSettings>(getSearchSettings());

  const handleSettingsSave = (newSettings: SearchSettings) => {
      setCurrentSearchSettings(newSettings);
      onSettingsChange(newSettings);
      settingsDropdown.setIsOpen(false);
  };

  useEffect(() => {
    try {
      const history = JSON.parse(localStorage.getItem('searchHistory') || '[]');
      setSearchHistory(history);
    } catch (e) {
      console.error("Failed to parse search history from localStorage", e);
      setSearchHistory([]);
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        inputRef.current && !inputRef.current.contains(event.target as Node) &&
        suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node)
      ) {
        setIsSuggestionsVisible(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const addToHistory = (searchTerm: string) => {
    if (!searchTerm) return;
    const newHistory = [
      searchTerm,
      ...searchHistory.filter(item => item.toLowerCase() !== searchTerm.toLowerCase())
    ].slice(0, 10);
    setSearchHistory(newHistory);
    localStorage.setItem('searchHistory', JSON.stringify(newHistory));
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) return;
    
    addToHistory(trimmedCode);
    setIsSuggestionsVisible(false);

    setIsLoading(true);
    setError(null);
    setBrandSearchPerformance([]);
    setBrands(null);
    onSearchResults({ parts: [], performance: [] });
    try {
      const { brands: foundBrands, performance } = await searchBrandsByCode(trimmedCode);
      setBrandSearchPerformance(performance);
      onBrandSearchPerformance(performance);
      setBrands(foundBrands);
      
      const searchErrors = performance.filter(p => p.status === 'error');
      if (foundBrands.length === 0 && searchErrors.length === 0) {
        setError('Детали по вашему запросу не найдены. Попробуйте изменить артикул или бренд.');
      }
    } catch (err: any) {
      setError(err.message || 'Не удалось найти бренды.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCode(value);
    if (value.trim()) {
      const filteredSuggestions = searchHistory.filter(item =>
        item.toLowerCase().startsWith(value.toLowerCase().trim())
      );
      setSuggestions(filteredSuggestions);
      setIsSuggestionsVisible(filteredSuggestions.length > 0);
    } else {
      setSuggestions(searchHistory);
      setIsSuggestionsVisible(searchHistory.length > 0);
    }
  };
  
  const handleSuggestionClick = (suggestion: string) => {
    setCode(suggestion);
    setIsSuggestionsVisible(false);
    inputRef.current?.focus();
  };

  const handleBrandSelect = async (brand: Brand) => {
    setIsLoading(true);
    setError(null);
    setBrandSearchPerformance([]); // Clear brand-level errors when selecting a brand
    try {
      const { parts, performance } = await searchParts(brand.brand, brand.code, DEFAULT_DELIVERY_KEY);
      onSearchResults({ parts, performance });
      
      const partSearchErrors = performance.filter(p => p.status === 'error');
      if (parts.length === 0 && partSearchErrors.length === 0) {
        setError('Детали по вашему запросу не найдены. Попробуйте изменить артикул или бренд.');
      }
    } catch (err: any) {
      setError(err.message || 'Не удалось найти детали.');
      onSearchResults({ parts: [], performance: [] }); // Clear previous results on total failure
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };
  
  const brandSearchErrors = brandSearchPerformance.filter(p => p.status === 'error');

  return (
    <div className="mb-8">
      <form onSubmit={handleSearch} className="flex items-center gap-2 mb-4">
        <div className="relative flex-grow">
          <input
            ref={inputRef}
            type="text"
            value={code}
            onChange={handleInputChange}
            onFocus={() => {
              const currentSuggestions = code.trim() ? searchHistory.filter(item => item.toLowerCase().startsWith(code.toLowerCase().trim())) : searchHistory;
              setSuggestions(currentSuggestions);
              if(currentSuggestions.length > 0) setIsSuggestionsVisible(true);
            }}
            placeholder="Введите артикул детали"
            className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 dark:border-gray-600 text-gray-900 dark:text-gray-100 dark:placeholder-gray-400"
            autoComplete="off"
          />
          {isSuggestionsVisible && suggestions.length > 0 && (
            <ul ref={suggestionsRef} className="absolute z-10 w-full bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-md mt-1 shadow-lg max-h-60 overflow-y-auto">
              {suggestions.map((item, index) => (
                <li
                  key={index}
                  className="px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer text-gray-700 dark:text-gray-300"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSuggestionClick(item);
                  }}
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" disabled={isLoading} className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center gap-2">
          {isLoading ? <Spinner className="w-5 h-5" /> : <SearchIcon className="w-5 h-5" />}
          Найти
        </button>
         <div className="relative" ref={settingsDropdown.ref}>
            <button
                type="button"
                onClick={() => settingsDropdown.setIsOpen(p => !p)}
                className="p-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                title="Настройки поиска"
            >
                <SettingsIcon className="w-5 h-5" />
            </button>
            {settingsDropdown.isOpen && (
                <SearchSettingsPanel
                    initialSettings={currentSearchSettings}
                    onSave={handleSettingsSave}
                />
            )}
        </div>
      </form>

      {error && <p className="text-red-500 dark:text-red-400 text-center p-4 bg-red-50 dark:bg-red-900/20 rounded-md mb-4">{error}</p>}

      {brandSearchErrors.length > 0 && (
          <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 text-red-700 dark:text-red-300 p-4 my-4 rounded-md" role="alert">
              <p className="font-bold">Возникли ошибки при поиске по некоторым поставщикам:</p>
              <ul className="mt-2 list-disc list-inside text-sm">
                  {brandSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
              </ul>
          </div>
      )}

      {brands && (
        <div>
          <h3 className="font-semibold text-lg mb-2 text-gray-700 dark:text-gray-300">Выберите бренд:</h3>
          <div className="flex flex-wrap gap-2">
            {brands.map(brand => (
              <button
                key={brand.code}
                onClick={() => handleBrandSelect(brand)}
                disabled={isLoading}
                className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-md hover:bg-gray-300 dark:hover:bg-gray-600 disabled:bg-gray-100 dark:disabled:bg-gray-800"
              >
                {brand.brand}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchComponent;
