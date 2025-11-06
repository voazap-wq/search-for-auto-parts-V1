import React, { useState, useEffect } from 'react';
import { AUTOEURO_API_BASE_URL, AUTOEURO_API_KEY, ROSSKO_API_BASE_URL, ROSSKO_API_KEY1, ROSSKO_API_KEY2 } from '../constants';
import { Spinner, EyeIcon, EyeSlashIcon, TrashIcon, CloseIcon, WarningIcon, InfoIcon } from './icons';
import type { SupplierConfig, RosskoBrokenWave, RosskoDeliveryAddress, RosskoDeliveryType, MarkupRule, RoundingOption } from '../types';
import { getRosskoBrokenWaves, unblockRosskoBrokenWaves, getRosskoCheckoutDetails, getMarkupRules, getRoundingOption } from '../services/apiService';
import ApiLogViewer from './ApiLogViewer';

const AddSupplierModal = ({ onAdd, onCancel, existingNames }: { onAdd: (name: string, type: 'autoeuro' | 'rossko') => void, onCancel: () => void, existingNames: string[] }) => {
    const [name, setName] = useState('');
    const [type, setType] = useState<'autoeuro' | 'rossko'>('autoeuro');
    const [error, setError] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            setError('Название не может быть пустым.');
            return;
        }
        if (existingNames.includes(trimmedName.toLowerCase())) {
            setError('Поставщик с таким именем уже существует.');
            return;
        }
        onAdd(trimmedName, type);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md relative">
                <button onClick={onCancel} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600">
                    <CloseIcon className="w-6 h-6" />
                </button>
                <h3 className="text-lg font-semibold mb-4">Добавить нового поставщика</h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="supplier-name" className="block text-sm font-medium text-gray-700">Название поставщика</label>
                        <input
                            id="supplier-name"
                            type="text"
                            value={name}
                            onChange={(e) => { setName(e.target.value); setError(''); }}
                            className="mt-1 w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900"
                            placeholder="Например, 'Поставщик-Центр'"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="supplier-type" className="block text-sm font-medium text-gray-700">Тип API</label>
                        <select
                            id="supplier-type"
                            value={type}
                            onChange={(e) => setType(e.target.value as 'autoeuro' | 'rossko')}
                            className="mt-1 w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900"
                        >
                            <option value="autoeuro">Autoeuro (1 ключ API)</option>
                            <option value="rossko">Rossko (2 ключа API)</option>
                        </select>
                    </div>
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <div className="flex justify-end gap-3 pt-4">
                        <button type="button" onClick={onCancel} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300">
                            Отмена
                        </button>
                        <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
                            Добавить
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const BrokenWavesManager = ({ supplier }: { supplier: SupplierConfig }) => {
    const [brokenWaves, setBrokenWaves] = useState<RosskoBrokenWave[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isUnblocking, setIsUnblocking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [selectedGuids, setSelectedGuids] = useState<Set<string>>(new Set());

    const loadBrokenWaves = async () => {
        setIsLoading(true);
        setError(null);
        setSuccess(null);
        try {
            const waves = await getRosskoBrokenWaves(supplier);
            setBrokenWaves(waves);
            if (waves.length === 0) {
              setSuccess("Недоступных волн доставки не найдено.");
            }
        } catch (err: any) {
            setError(err.message || "Не удалось загрузить список недоступных волн.");
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleUnblock = async () => {
        setIsUnblocking(true);
        setError(null);
        setSuccess(null);
        try {
            const result = await unblockRosskoBrokenWaves(Array.from(selectedGuids), supplier);
            if (result.success) {
                setSuccess(result.message || "Выбранные волны успешно разблокированы.");
                setSelectedGuids(new Set());
                // Refresh the list, but don't show the loader to avoid flashing
                const waves = await getRosskoBrokenWaves(supplier);
                setBrokenWaves(waves);
            } else {
                throw new Error(result.message || "Не удалось разблокировать волны.");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsUnblocking(false);
        }
    };
    
    const toggleSelection = (guid: string) => {
        setSelectedGuids(prev => {
            const newSet = new Set(prev);
            if (newSet.has(guid)) {
                newSet.delete(guid);
            } else {
                newSet.add(guid);
            }
            return newSet;
        });
    };

    return (
        <div className="p-6 border-t border-gray-200">
            <h4 className="text-md font-semibold text-gray-800 mb-2">Управление недоступными волнами доставки</h4>
            <p className="text-xs text-gray-500 mb-4">
                Здесь можно просмотреть и разблокировать временно недоступные интервалы доставки для Rossko.
            </p>
            <button
                type="button"
                onClick={loadBrokenWaves}
                disabled={isLoading}
                className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300 disabled:bg-gray-100 flex items-center gap-2 text-sm"
            >
                {isLoading ? <Spinner className="w-5 h-5"/> : <WarningIcon className="w-5 h-5 text-orange-500"/> }
                {isLoading ? 'Загрузка...' : 'Загрузить список'}
            </button>

            {error && <p className="text-red-500 text-sm mt-4">{error}</p>}
            {success && !error && <p className="text-green-600 text-sm mt-4">{success}</p>}

            {brokenWaves.length > 0 && (
                <div className="mt-4 space-y-3">
                    <div className="max-h-64 overflow-y-auto pr-2 space-y-2">
                        {brokenWaves.map(wave => (
                            <div key={wave.info.guid} className={`p-3 border rounded-md flex items-center gap-3 transition-colors ${selectedGuids.has(wave.info.guid) ? 'bg-blue-50 border-blue-300' : 'bg-white hover:bg-gray-50'}`}>
                                <input
                                    type="checkbox"
                                    id={`wave-${wave.info.guid}`}
                                    checked={selectedGuids.has(wave.info.guid)}
                                    onChange={() => toggleSelection(wave.info.guid)}
                                    className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-1 self-start cursor-pointer"
                                />
                                <label htmlFor={`wave-${wave.info.guid}`} className="flex-grow cursor-pointer">
                                    <p className="font-semibold text-gray-700">{wave.delivery_point.address}</p>
                                    {wave.info.days?.day?.length > 0 && (
                                        <p className="text-sm text-gray-500">
                                            Дни: {wave.info.days.day.join(', ')}
                                        </p>
                                    )}
                                    <p className="text-sm text-gray-500">Время: {wave.info.from} - {wave.info.to}</p>
                                </label>
                            </div>
                        ))}
                    </div>
                    <div className="pt-4 border-t mt-2">
                        <button
                            type="button"
                            onClick={handleUnblock}
                            disabled={selectedGuids.size === 0 || isUnblocking}
                            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center gap-2 text-sm"
                        >
                            {isUnblocking && <Spinner className="w-5 h-5"/>}
                            Разблокировать ({selectedGuids.size})
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

const MarkupSettings = ({ rules, setRules, roundingOption, setRoundingOption }: { rules: MarkupRule[], setRules: React.Dispatch<React.SetStateAction<MarkupRule[]>>, roundingOption: RoundingOption, setRoundingOption: React.Dispatch<React.SetStateAction<RoundingOption>> }) => {

    const handleRuleChange = (id: string, field: keyof Omit<MarkupRule, 'id'>, value: string) => {
        const numericValue = value === '' ? 0 : parseFloat(value);
        if (isNaN(numericValue) && value !== '') return;

        setRules(currentRules => 
            currentRules.map(rule => 
                rule.id === id ? { ...rule, [field]: value === '' ? 0 : numericValue } : rule
            )
        );
    };

    const addRule = () => {
        const lastRule = rules[rules.length - 1];
        const newFrom = lastRule ? lastRule.to + 1 : 0;
        const newRule: MarkupRule = {
            id: new Date().getTime().toString(),
            from: newFrom,
            to: 0,
            percentage: 0,
        };
        setRules(currentRules => [...currentRules, newRule]);
    };

    const deleteRule = (id: string) => {
        setRules(currentRules => currentRules.filter(rule => rule.id !== id));
    };
    
    const roundingOptionsMap: { [key in RoundingOption]: string } = {
        none: 'Не округлять (оставить копейки)',
        ruble: 'Округлять до рублей (без копеек)',
        ten_rubles: 'Округлять до десятков рублей',
        hundred_rubles: 'Округлять до сотен рублей',
    };

    return (
        <div className="p-6 md:p-8">
            <h3 className="text-xl font-bold text-gray-800 mb-2">Общая наценка</h3>
            <p className="text-sm text-gray-500 mb-6">Настройте диапазоны цен и процент наценки для автоматического расчета продажной стоимости.</p>
            
            <div className="mb-4">
                <button 
                    type="button"
                    onClick={addRule}
                    className="flex items-center gap-2 text-sm text-blue-600 font-medium hover:text-blue-800"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
                    </svg>
                    Добавить наценку от стоимости товара
                </button>
            </div>

            <div className="border rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-blue-600">
                            <tr>
                                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">От</th>
                                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">До</th>
                                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Наценка, %</th>
                                <th scope="col" className="relative px-6 py-3">
                                    <span className="sr-only">Удалить</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {rules.map((rule, index) => (
                                <tr key={rule.id}>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <input 
                                            type="number"
                                            value={rule.from}
                                            onChange={(e) => handleRuleChange(rule.id, 'from', e.target.value)}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <input 
                                            type="number"
                                            value={rule.to}
                                            onChange={(e) => handleRuleChange(rule.id, 'to', e.target.value)}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <input 
                                            type="number"
                                            value={rule.percentage}
                                            onChange={(e) => handleRuleChange(rule.id, 'percentage', e.target.value)}
                                            className="w-full p-2 border border-gray-300 rounded-md"
                                        />
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <button type="button" onClick={() => deleteRule(rule.id)} className="text-red-600 hover:text-red-900 p-1 rounded-full bg-red-100 hover:bg-red-200">
                                           <CloseIcon className="w-5 h-5" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                 {rules.length === 0 && <p className="p-4 text-center text-gray-500">Правила наценки не заданы.</p>}
            </div>

            <div className="mt-8 pt-6 border-t">
                <h4 className="text-lg font-semibold text-gray-700 mb-1">Округление цен</h4>
                 <div className="space-y-2 mt-4">
                    {Object.entries(roundingOptionsMap).map(([key, label]) => (
                        <div key={key} className="flex items-center">
                            <input
                                type="radio"
                                id={`rounding-${key}`}
                                name="rounding"
                                value={key}
                                checked={roundingOption === key}
                                onChange={(e) => setRoundingOption(e.target.value as RoundingOption)}
                                className="h-4 w-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                            />
                            <label htmlFor={`rounding-${key}`} className="ml-3 block text-sm font-medium text-gray-700">
                                {label}
                            </label>
                        </div>
                    ))}
                </div>
            </div>

        </div>
    );
};


const SettingsContent = () => {
    const [suppliers, setSuppliers] = useState<SupplierConfig[]>([]);
    const [selectedSupplierName, setSelectedSupplierName] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
    const [showAddModal, setShowAddModal] = useState(false);
    const [markupRules, setMarkupRules] = useState<MarkupRule[]>([]);
    const [roundingOption, setRoundingOption] = useState<RoundingOption>('ruble');
    const [activeSettingsTab, setActiveSettingsTab] = useState<'suppliers' | 'markup'>('suppliers');
    
    const [rosskoAddresses, setRosskoAddresses] = useState<RosskoDeliveryAddress[]>([]);
    const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
    const [addressError, setAddressError] = useState<string | null>(null);

    useEffect(() => {
        let loadedConfigs: SupplierConfig[] = [];
        try {
            const configStr = localStorage.getItem('supplierConfigs');
            if (configStr) {
                const parsed = JSON.parse(configStr);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    loadedConfigs = parsed.map((c: any) => {
                        // Migration from old formats
                        if (c.apiKey && !c.apiKey1) { c.apiKey1 = c.apiKey; delete c.apiKey; }
                        if (!c.type) { c.type = c.apiKey2 ? 'rossko' : 'autoeuro'; }
                        if (c.addressId && !c.addressIds) {
                            c.addressIds = [c.addressId];
                            delete c.addressId;
                        }
                        return c;
                    });
                }
            }
        } catch (e) {
            console.error("Failed to parse supplier configs", e);
        }

        if (loadedConfigs.length === 0) {
            loadedConfigs = [
                { name: 'Autoeuro', type: 'autoeuro', apiBaseUrl: AUTOEURO_API_BASE_URL, apiKey1: AUTOEURO_API_KEY },
                { name: 'Rossko', type: 'rossko', apiBaseUrl: ROSSKO_API_BASE_URL, apiKey1: ROSSKO_API_KEY1, apiKey2: ROSSKO_API_KEY2 }
            ];
        }
        setSuppliers(loadedConfigs);
        setMarkupRules(getMarkupRules());
        setRoundingOption(getRoundingOption());
        
        // Restore selected supplier from sessionStorage
        const lastSelected = sessionStorage.getItem('lastSelectedSupplier');
        if (lastSelected && loadedConfigs.some(s => s.name === lastSelected)) {
            setSelectedSupplierName(lastSelected);
            sessionStorage.removeItem('lastSelectedSupplier'); // Clean up
        } else if (loadedConfigs.length > 0) {
            setSelectedSupplierName(loadedConfigs[0].name);
        }
    }, []);

    const activeSupplier = suppliers.find(s => s.name === selectedSupplierName);

    useEffect(() => {
        const fetchAddresses = async () => {
            if (!activeSupplier || activeSupplier.type !== 'rossko' || !activeSupplier.apiKey1 || !activeSupplier.apiKey2) {
                setRosskoAddresses([]);
                setAddressError(null);
                return;
            }

            const supplierName = activeSupplier.name;

            setIsLoadingAddresses(true);
            setAddressError(null);
            
            try {
                const details = await getRosskoCheckoutDetails(activeSupplier);
                const addresses: RosskoDeliveryAddress[] = [];
                const uniqueAddressIds = new Set<string>();

                const processAddressList = (list: any) => {
                    if (!list) return;
                    const addrList = Array.isArray(list) ? list : [list];
                    addrList.forEach((addr: RosskoDeliveryAddress) => {
                        if (addr && addr.id && !uniqueAddressIds.has(addr.id)) {
                            let displayName = addr.name || addr.address;
                            if (!displayName) {
                                // Construct address from parts like city, street, house
                                const parts = [addr.city, addr.street, addr.house, addr.office].filter(Boolean);
                                if (parts.length > 0) {
                                    displayName = parts.join(', ');
                                }
                            }
                            
                            if (displayName) {
                                addresses.push({
                                    id: addr.id,
                                    name: displayName,
                                    address: displayName
                                });
                                uniqueAddressIds.add(addr.id);
                            }
                        }
                    });
                };
                
                const potentialAddressSources = [
                    details.AddressList?.Address,
                    details.DeliveryAddress?.address,
                ];

                if (details.DeliveryType?.delivery) {
                    const deliveryTypes = Array.isArray(details.DeliveryType.delivery) ? details.DeliveryType.delivery : [details.DeliveryType.delivery];
                    deliveryTypes.forEach((dt: RosskoDeliveryType) => {
                        if (dt.address_list?.address) potentialAddressSources.push(dt.address_list.address);
                        if (dt.address) potentialAddressSources.push(dt.address);
                    });
                }
                
                for (const source of potentialAddressSources) {
                    if (source) {
                        processAddressList(source);
                    }
                }

                setRosskoAddresses(addresses);

                if (addresses.length > 0) {
                    const currentAddressIds = activeSupplier.addressIds; // Can be undefined or string[]
                    const validSavedIds = (currentAddressIds || []).filter(id => addresses.some(a => a.id === id));

                    // If addressIds has never been set (is undefined), select all available addresses by default.
                    if (currentAddressIds === undefined) {
                         const allAddressIds = addresses.map(a => a.id);
                         setSuppliers(currentSuppliers => {
                            const updated = currentSuppliers.map(s =>
                                s.name === supplierName ? { ...s, addressIds: allAddressIds } : s
                            );
                            localStorage.setItem('supplierConfigs', JSON.stringify(updated));
                            return updated;
                        });
                    } 
                    // If the user has made a selection (even an empty one), just clean up any invalid IDs.
                    else if (validSavedIds.length !== currentAddressIds.length) {
                        setSuppliers(currentSuppliers => {
                            const updated = currentSuppliers.map(s =>
                                s.name === supplierName ? { ...s, addressIds: validSavedIds } : s
                            );
                            localStorage.setItem('supplierConfigs', JSON.stringify(updated));
                            return updated;
                        });
                    }
                } else {
                    setAddressError("Адреса доставки не найдены. Поиск по этому поставщику невозможен. Проверьте ключи API.");
                    setSuppliers(currentSuppliers => {
                        const supplierToUpdate = currentSuppliers.find(s => s.name === supplierName);
                        if (!supplierToUpdate?.addressIds || supplierToUpdate.addressIds.length === 0) {
                            return currentSuppliers;
                        }
                        const updated = currentSuppliers.map(s => s.name === supplierName ? { ...s, addressIds: [] } : s);
                        localStorage.setItem('supplierConfigs', JSON.stringify(updated));
                        return updated;
                    });
                }
            } catch (e: any) {
                setRosskoAddresses([]);
                setAddressError("Ошибка загрузки адресов. Поиск невозможен. Проверьте ключи API.");
                setSuppliers(currentSuppliers => {
                    const supplierToUpdate = currentSuppliers.find(s => s.name === supplierName);
                     if (!supplierToUpdate?.addressIds || supplierToUpdate.addressIds.length === 0) {
                        return currentSuppliers;
                    }
                    const updated = currentSuppliers.map(s => s.name === supplierName ? { ...s, addressIds: [] } : s);
                    localStorage.setItem('supplierConfigs', JSON.stringify(updated));
                    return updated;
                });
            } finally {
                setIsLoadingAddresses(false);
            }
        };

        fetchAddresses();
    }, [activeSupplier?.name, activeSupplier?.apiKey1, activeSupplier?.apiKey2]);

    const handleInputChange = (supplierName: string, field: keyof SupplierConfig, value: string) => {
        setSuppliers(prev =>
            prev.map(s => {
                if (s.name === supplierName) {
                    let updatedValue: string | number | undefined = value;
                    if (field === 'minDeliveryAmount') {
                        const num = parseFloat(value);
                        updatedValue = isNaN(num) ? undefined : num;
                    }
                    return { ...s, [field]: updatedValue };
                }
                return s;
            })
        );
    };
    
    const handleAddressSelection = (supplierName: string, addressId: string) => {
        setSuppliers(prev =>
            prev.map(s => {
                if (s.name === supplierName) {
                    const currentIds = s.addressIds || [];
                    const newIds = currentIds.includes(addressId)
                        ? currentIds.filter(id => id !== addressId)
                        : [...currentIds, addressId];
                    return { ...s, addressIds: newIds };
                }
                return s;
            })
        );
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setSaveSuccess(false);

        localStorage.setItem('supplierConfigs', JSON.stringify(suppliers));
        localStorage.setItem('markupRules', JSON.stringify(markupRules));
        localStorage.setItem('roundingOption', JSON.stringify(roundingOption));
        
        // Save current state to sessionStorage before reloading
        sessionStorage.setItem('lastView', 'settings');
        if (selectedSupplierName) {
            sessionStorage.setItem('lastSelectedSupplier', selectedSupplierName);
        }

        setTimeout(() => {
            setIsSaving(false);
            setSaveSuccess(true);
            window.location.reload();
        }, 500);
    };

    const toggleApiKeyVisibility = (supplierName: string, keyIndex: 1 | 2) => {
        const key = `${supplierName}-${keyIndex}`;
        setVisibleKeys(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleAddSupplier = (name: string, type: 'autoeuro' | 'rossko') => {
        const newSupplier: SupplierConfig = {
            name,
            type,
            apiBaseUrl: '',
            apiKey1: '',
            apiKey2: type === 'rossko' ? '' : undefined,
            note: '',
            minDeliveryAmount: undefined,
            managerPhone: '',
        };
        setSuppliers(prev => [...prev, newSupplier]);
        setSelectedSupplierName(name);
        setShowAddModal(false);
    };

    const handleDeleteSupplier = (nameToDelete: string) => {
        if (suppliers.length <= 1) {
            alert("Нельзя удалить единственного поставщика.");
            return;
        }
        if (window.confirm(`Вы уверены, что хотите удалить поставщика "${nameToDelete}"?`)) {
            setSuppliers(prev => {
                const newSuppliers = prev.filter(s => s.name !== nameToDelete);
                if (selectedSupplierName === nameToDelete) {
                    setSelectedSupplierName(newSuppliers[0]?.name || null);
                }
                return newSuppliers;
            });
        }
    };

    return (
        <>
            {showAddModal && <AddSupplierModal onAdd={handleAddSupplier} onCancel={() => setShowAddModal(false)} existingNames={suppliers.map(s => s.name.toLowerCase())}/>}
            <div className="max-w-6xl mx-auto bg-white rounded-lg shadow-md border">
                 <div className="border-b">
                    <nav className="flex gap-1 p-3">
                         <button type="button" onClick={() => setActiveSettingsTab('suppliers')} className={`px-4 py-2 text-sm font-medium rounded-md ${activeSettingsTab === 'suppliers' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-200'}`}>
                            Поставщики
                        </button>
                        <button type="button" onClick={() => setActiveSettingsTab('markup')} className={`px-4 py-2 text-sm font-medium rounded-md ${activeSettingsTab === 'markup' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-200'}`}>
                            Наценка
                        </button>
                    </nav>
                </div>
                <form onSubmit={handleSave}>
                    {activeSettingsTab === 'suppliers' && (
                        <div className="flex">
                            {/* Sidebar */}
                            <div className="w-1/3 border-r bg-gray-50/50 p-4 flex flex-col">
                                <h3 className="text-lg font-semibold text-gray-700 mb-4 px-2">Поставщики</h3>
                                <div className="flex-grow space-y-1">
                                    {suppliers.map(supplier => (
                                        <div key={supplier.name} className={`flex items-center justify-between group rounded-md ${selectedSupplierName === supplier.name ? 'bg-blue-100' : 'hover:bg-gray-200'}`}>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedSupplierName(supplier.name)}
                                                className={`w-full text-left py-2 px-3 font-medium text-sm rounded-md truncate ${selectedSupplierName === supplier.name ? 'text-blue-700' : 'text-gray-600'}`}
                                            >
                                                {supplier.name}
                                            </button>
                                            <button type="button" onClick={() => handleDeleteSupplier(supplier.name)} className="p-2 text-gray-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity" title="Удалить поставщика">
                                                <TrashIcon className="w-4 h-4"/>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <button type="button" onClick={() => setShowAddModal(true)} className="w-full mt-4 bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300 text-sm font-medium">
                                    + Добавить поставщика
                                </button>
                            </div>

                            {/* Form Area */}
                            <div className="w-2/3 flex flex-col">
                                {activeSupplier ? (
                                    <div className="flex-grow">
                                        <div className="p-8 space-y-6">
                                            {activeSupplier.type === 'autoeuro' && (
                                                <div className="bg-blue-50 border-l-4 border-blue-500 text-blue-800 p-4 rounded-r-md" role="alert">
                                                    <div className="flex">
                                                        <div className="py-1">
                                                            <InfoIcon className="h-5 w-5 text-blue-500 mr-3 flex-shrink-0"/>
                                                        </div>
                                                        <div>
                                                            <p className="font-bold">Инструкция по подключению Autoeuro</p>
                                                            <div className="text-sm text-blue-700 mt-2 space-y-1">
                                                                <p>Для подключения вам потребуется API-ключ и URL-адрес API.</p>
                                                                <ol className="list-decimal list-inside space-y-1 mt-2">
                                                                    <li>Свяжитесь с вашим персональным менеджером в Autoeuro.</li>
                                                                    <li>Запросите у него "<strong>API-ключ для интеграции</strong>".</li>
                                                                    <li>Скопируйте полученный ключ и вставьте его в поле "Ключ API" выше.</li>
                                                                    <li>Убедитесь, что в поле "URL-адрес API" указан правильный адрес: <code className="bg-blue-100 text-blue-900 px-1 py-0.5 rounded text-xs font-mono">https://api.autoeuro.ru/api/v2/json</code>. Ключи без правильного адреса не будут работать.</li>
                                                                </ol>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                            {activeSupplier.type === 'rossko' && (
                                                <div className="bg-blue-50 border-l-4 border-blue-500 text-blue-800 p-4 rounded-r-md" role="alert">
                                                    <div className="flex">
                                                        <div className="py-1">
                                                            <InfoIcon className="h-5 w-5 text-blue-500 mr-3 flex-shrink-0"/>
                                                        </div>
                                                        <div>
                                                            <p className="font-bold">Инструкция по подключению Rossko</p>
                                                            <div className="text-sm text-blue-700 mt-2 space-y-1">
                                                                <p>Для подключения вам потребуется два API-ключа (KEY1 и KEY2) и выбор адреса доставки.</p>
                                                                <ol className="list-decimal list-inside space-y-1 mt-2">
                                                                    <li>Свяжитесь с вашим персональным менеджером в Rossko.</li>
                                                                    <li>Запросите у него "<strong>API-ключи для интеграции</strong>". Вы должны получить два ключа.</li>
                                                                    <li>Скопируйте ключи и вставьте их в поля "Ключ API (KEY 1)" и "Ключ API (KEY 2)" ниже.</li>
                                                                    <li>Убедитесь, что в поле "URL-адрес API" указан правильный адрес: <code className="bg-blue-100 text-blue-900 px-1 py-0.5 rounded text-xs font-mono">http://api.rossko.ru</code>.</li>
                                                                    <li><strong>Важно:</strong> Выберите хотя бы один адрес в разделе "Адреса доставки для поиска". Поиск и оформление заказов без выбранного адреса не будут работать.</li>
                                                                </ol>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                            <div>
                                                <label htmlFor="api-url" className="block text-sm font-medium text-gray-700">URL-адрес API</label>
                                                <div className="mt-1">
                                                    <input type="url" id="api-url" value={activeSupplier.apiBaseUrl} onChange={(e) => handleInputChange(activeSupplier.name, 'apiBaseUrl', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900" required />
                                                </div>
                                                <p className="mt-2 text-xs text-gray-500">Базовый URL для всех запросов к API.</p>
                                            </div>
                                            <div>
                                                <label htmlFor="api-key1" className="block text-sm font-medium text-gray-700">Ключ API {activeSupplier.type === 'rossko' ? '(KEY 1)' : ''}</label>
                                                <div className="mt-1 relative">
                                                    <input type={visibleKeys[`${activeSupplier.name}-1`] ? 'text' : 'password'} id="api-key1" value={activeSupplier.apiKey1} onChange={(e) => handleInputChange(activeSupplier.name, 'apiKey1', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md pr-10 bg-white text-gray-900" required />
                                                    <button type="button" onClick={() => toggleApiKeyVisibility(activeSupplier.name, 1)} className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-500 hover:text-gray-700" title="Показать/скрыть ключ">
                                                        {visibleKeys[`${activeSupplier.name}-1`] ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                                                    </button>
                                                </div>
                                                <p className="mt-2 text-xs text-gray-500">Первый (или единственный) ключ для доступа к API.</p>
                                            </div>
                                            {activeSupplier.type === 'rossko' && (
                                            <>
                                                <div>
                                                    <label htmlFor="api-key2" className="block text-sm font-medium text-gray-700">Ключ API (KEY 2)</label>
                                                    <div className="mt-1 relative">
                                                        <input type={visibleKeys[`${activeSupplier.name}-2`] ? 'text' : 'password'} id="api-key2" value={activeSupplier.apiKey2 || ''} onChange={(e) => handleInputChange(activeSupplier.name, 'apiKey2', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md pr-10 bg-white text-gray-900" required />
                                                        <button type="button" onClick={() => toggleApiKeyVisibility(activeSupplier.name, 2)} className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-500 hover:text-gray-700" title="Показать/скрыть ключ">
                                                            {visibleKeys[`${activeSupplier.name}-2`] ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                                                        </button>
                                                    </div>
                                                    <p className="mt-2 text-xs text-gray-500">Второй ключ, необходимый для API типа Rossko.</p>
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700">Адреса доставки для поиска</label>
                                                    {isLoadingAddresses ? (
                                                        <div className="flex justify-center items-center h-24"><Spinner /></div>
                                                    ) : (
                                                        <>
                                                            {addressError && <p className="mt-2 text-xs text-red-500">{addressError}</p>}
                                                            {rosskoAddresses.length > 0 ? (
                                                                <div className="mt-2 space-y-2 border rounded-md p-3 max-h-48 overflow-y-auto bg-white">
                                                                    {rosskoAddresses.map(addr => (
                                                                        <div key={addr.id} className="flex items-center">
                                                                            <input
                                                                                type="checkbox"
                                                                                id={`addr-${addr.id}`}
                                                                                checked={(activeSupplier.addressIds || []).includes(addr.id)}
                                                                                onChange={() => handleAddressSelection(activeSupplier.name, addr.id)}
                                                                                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                                                                            />
                                                                            <label htmlFor={`addr-${addr.id}`} className="ml-3 block text-sm text-gray-900 cursor-pointer">{addr.name || addr.address}</label>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            ) : (
                                                                !addressError && <p className="mt-2 text-xs text-gray-500">Доступных адресов не найдено.</p>
                                                            )}
                                                        </>
                                                    )}
                                                    <p className="mt-2 text-xs text-gray-500">Эти адреса будут использоваться для поиска запчастей. Вы можете выбрать несколько.</p>
                                                </div>
                                            </>
                                            )}
                                            <hr className="my-2 border-t border-gray-200" />
                                            <div>
                                                <label htmlFor="min-delivery" className="block text-sm font-medium text-gray-700">Минимальная сумма доставки</label>
                                                <div className="mt-1 relative">
                                                    <input type="number" id="min-delivery" value={activeSupplier.minDeliveryAmount ?? ''} onChange={(e) => handleInputChange(activeSupplier.name, 'minDeliveryAmount', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md pr-10 bg-white text-gray-900" placeholder="0" step="any" min="0" />
                                                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-500">
                                                        ₽
                                                    </div>
                                                </div>
                                                <p className="mt-2 text-xs text-gray-500">Минимальная сумма заказа для оформления доставки от этого поставщика.</p>
                                            </div>
                                            <div>
                                                <label htmlFor="manager-phone" className="block text-sm font-medium text-gray-700">Номер менеджера</label>
                                                <div className="mt-1">
                                                    <input type="tel" id="manager-phone" value={activeSupplier.managerPhone || ''} onChange={(e) => handleInputChange(activeSupplier.name, 'managerPhone', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900" placeholder="+7 (999) 999-99-99" />
                                                </div>
                                                <p className="mt-2 text-xs text-gray-500">Контактный номер телефона вашего менеджера у поставщика.</p>
                                            </div>
                                            <div>
                                                <label htmlFor="supplier-note" className="block text-sm font-medium text-gray-700">Примечание</label>
                                                <div className="mt-1">
                                                    <textarea id="supplier-note" rows={3} value={activeSupplier.note || ''} onChange={(e) => handleInputChange(activeSupplier.name, 'note', e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900" placeholder="Любые заметки по работе с поставщиком..."></textarea>
                                                </div>
                                                <p className="mt-2 text-xs text-gray-500">Дополнительная информация о поставщике.</p>
                                            </div>
                                        </div>
                                        {activeSupplier.type === 'rossko' && (
                                            <BrokenWavesManager supplier={activeSupplier} />
                                        )}
                                    </div>
                                ) : (
                                    <div className="p-8 text-center text-gray-500 flex-grow flex items-center justify-center">
                                        <p>Выберите поставщика для редактирования или добавьте нового.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeSettingsTab === 'markup' && (
                         <MarkupSettings rules={markupRules} setRules={setMarkupRules} roundingOption={roundingOption} setRoundingOption={setRoundingOption} />
                    )}

                    <div className="flex items-center justify-end gap-4 p-6 bg-gray-50 border-t rounded-b-lg mt-auto">
                        {saveSuccess && <p className="text-sm text-green-600">Настройки сохранены! Перезагрузка...</p>}
                        <button type="submit" disabled={isSaving} className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 disabled:bg-gray-300 flex items-center gap-2">
                            {isSaving ? <Spinner className="w-5 h-5" /> : null}
                            {isSaving ? 'Сохранение...' : 'Сохранить и перезагрузить'}
                        </button>
                    </div>
                </form>
            </div>
            <p className="text-center text-sm text-gray-500 mt-4">
                Примечание: После сохранения настроек страница будет перезагружена для их применения.
            </p>
        </>
    );
}

const SettingsComponent = () => {
    const [activeTab, setActiveTab] = useState<'settings' | 'debug'>('settings');

    const getTabClass = (tabName: 'settings' | 'debug') => {
        return `px-4 py-2 text-sm font-medium rounded-md ${
            activeTab === tabName
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-200'
        }`;
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-3xl font-bold text-gray-800">Настройки</h2>
                <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-lg">
                    <button onClick={() => setActiveTab('settings')} className={getTabClass('settings')}>
                        Настройки
                    </button>
                    <button onClick={() => setActiveTab('debug')} className={getTabClass('debug')}>
                        Отладка API
                    </button>
                </div>
            </div>
            
            {activeTab === 'settings' && <SettingsContent />}
            {activeTab === 'debug' && <ApiLogViewer />}
        </div>
    );
};

export default SettingsComponent;